import '../ui/styles.css';
import { EXTENSION_ATTRS } from '../config/selectors';
import { cleanupChatColors, renderChatColors } from '../core/colorRenderer';
import { DomScanner, type ScanResult } from '../core/domScanner';
import { createStore, resolveChatColor } from '../storage/store';
import {
  createDefaultStorageState,
  type ScannedChat,
  type StorageState,
} from '../types/schema';
import { ChatContextMenu } from '../ui/contextMenu';

const LOG_PREFIX = '[Gemini Idea Sorter]';

function buildSnapshotSignature(result: ScanResult): string {
  const containerStatus = result.container ? 'mounted' : 'missing';
  const items = result.chats
    .map((chat) => `${chat.chatId}::${chat.title}::${chat.isActive ? '1' : '0'}`)
    .join('\n');
  return `${containerStatus}|${items}`;
}

export default defineContentScript({
  matches: ['https://gemini.google.com/*'],
  runAt: 'document_idle',

  async main(ctx) {
    let lastSignature: string | null = null;
    let latestChats: ScannedChat[] = [];
    let currentState: StorageState = createDefaultStorageState();

    const store = createStore();

    document.documentElement.setAttribute('data-idea-sorter-active', 'phase-2');
    console.log(`${LOG_PREFIX} Loaded on ${window.location.href}`);

    const openMenuForChat = (chat: ScannedChat, x: number, y: number) => {
      contextMenu.open({
        chat,
        currentColor: resolveChatColor(currentState, chat.chatId),
        x,
        y,
      });
    };

    const applyRender = () => {
      if (latestChats.length === 0) return;
      renderChatColors({
        chats: latestChats,
        state: currentState,
        onDotClick: (chat, rect) => {
          openMenuForChat(chat, rect.right + 4, rect.bottom + 4);
        },
      });
    };

    const contextMenu = new ChatContextMenu({
      onSelectColor: async (chatId, color) => {
        currentState = await store.setChatColor(chatId, color);
        applyRender();
      },
    });

    const onContextMenu = (event: MouseEvent) => {
      // Hold Shift + Right-Click to keep access to native browser context menu
      if (event.shiftKey) return;

      const target = event.target as Element | null;
      const itemEl = target?.closest(`[${EXTENSION_ATTRS.chatId}]`);
      if (!itemEl) return;

      const chatId = itemEl.getAttribute(EXTENSION_ATTRS.chatId);
      if (!chatId) return;

      const chat = latestChats.find((c) => c.chatId === chatId);
      if (!chat) return;

      event.preventDefault();
      event.stopPropagation();
      openMenuForChat(chat, event.clientX, event.clientY);
    };

    document.addEventListener('contextmenu', onContextMenu, true);

    const scanner = new DomScanner({
      debounceMs: 150,
      onScan: (result) => {
        latestChats = result.chats;
        applyRender();

        const signature = buildSnapshotSignature(result);
        if (signature === lastSignature) return;
        lastSignature = signature;

        const summary = result.chats.map(({ chatId, title }) => ({
          chatId,
          title,
        }));

        console.log(
          `${LOG_PREFIX} Scanned ${summary.length} conversations (${result.reason})`,
          summary,
        );
      },
    });

    const unwatch = store.watch((nextState) => {
      currentState = nextState;
      applyRender();
    });

    // Hydrate persisted colors before first paint if fast, and re-apply once ready
    try {
      currentState = await store.getState();
    } catch (err) {
      console.warn(`${LOG_PREFIX} Failed to load storage state`, err);
    }

    if (ctx.isInvalid) {
      unwatch();
      document.removeEventListener('contextmenu', onContextMenu, true);
      return;
    }

    scanner.start();
    applyRender();

    ctx.addEventListener(window, 'wxt:locationchange', () => {
      contextMenu.close();
      scanner.rescan();
    });

    ctx.onInvalidated(() => {
      scanner.stop();
      unwatch();
      contextMenu.close();
      document.removeEventListener('contextmenu', onContextMenu, true);
      cleanupChatColors(document);
      document.documentElement.removeAttribute('data-idea-sorter-active');
    });
  },
});
