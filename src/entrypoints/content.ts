import '../ui/styles.css';
import { EXTENSION_ATTRS } from '../config/selectors';
import { evaluateAutoRules } from '../core/autoRuleEngine';
import { cleanupChatColors, renderChatColors } from '../core/colorRenderer';
import { DomScanner, type ScanResult } from '../core/domScanner';
import {
  applyFlatListLayout,
  cleanupFlatListLayout,
  SidebarPaginationGuard,
} from '../core/layoutEngine';
import { createStore, resolveChatColor } from '../storage/store';
import {
  createDefaultStorageState,
  type Folder,
  type ScannedChat,
  type StorageState,
} from '../types/schema';
import { ChatContextMenu } from '../ui/contextMenu';
import { ToolbarActionsController } from '../ui/toolbarActions';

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
    let latestContainer: HTMLElement | null = null;
    let latestChats: ScannedChat[] = [];
    let currentState: StorageState = createDefaultStorageState();

    const store = createStore();
    const paginationGuard = new SidebarPaginationGuard();

    document.documentElement.setAttribute('data-idea-sorter-active', '1.0.1');
    console.log(`${LOG_PREFIX} Loaded on ${window.location.href}`);

    const folderCallbacks = {
      onToggleCollapse: async (folderId: string) => {
        currentState = await store.toggleFolderCollapsed(folderId);
        paginationGuard.reset();
        applyRender();
      },
      onEditFolder: (folder: Folder) => {
        toolbar.openFolderModal(folder);
      },
      onDeleteFolder: (folder: Folder) => {
        toolbar.openDeleteFolderModal(folder);
      },
    };

    const runAutoRules = async (): Promise<number> => {
      if (latestChats.length === 0 || currentState.autoRules.length === 0) {
        return 0;
      }
      const { assignments, matchedChatIds } = evaluateAutoRules(
        latestChats,
        currentState,
      );
      if (assignments.length > 0) {
        currentState = await store.applyAutoAssignments(assignments);
        applyRender();
      }
      return matchedChatIds.length;
    };

    const toolbar = new ToolbarActionsController({
      getState: () => currentState,
      onCreateFolder: async (name, color) => {
        const res = await store.createFolder(name, color);
        currentState = res.state;
        applyRender();
        return res.folder;
      },
      onUpdateFolder: async (folderId, patch) => {
        currentState = await store.updateFolder(folderId, patch);
        applyRender();
      },
      onDeleteFolder: async (folderId) => {
        currentState = await store.deleteFolder(folderId);
        applyRender();
      },
      onCreateAutoRule: async (input) => {
        const res = await store.createAutoRule(input);
        currentState = res.state;
        await runAutoRules();
        applyRender();
      },
      onToggleAutoRule: async (ruleId, enabled) => {
        currentState = await store.updateAutoRule(ruleId, { enabled });
        if (enabled) {
          await runAutoRules();
        }
        applyRender();
      },
      onDeleteAutoRule: async (ruleId) => {
        currentState = await store.deleteAutoRule(ruleId);
        applyRender();
      },
      onReapplyAutoRules: async () => runAutoRules(),
      onExportJson: async () => store.exportJson(),
      onImportJson: async (rawJson, mode) => {
        const res = await store.importJson(rawJson, mode);
        currentState = res.state;
        applyRender();
        await runAutoRules();
        return res.stats;
      },
    });

    const openMenuForChat = (chat: ScannedChat, x: number, y: number) => {
      const assignedFolderId = currentState.chats[chat.chatId]?.folderId ?? null;
      const validFolderId =
        assignedFolderId &&
        currentState.folders.some((f) => f.id === assignedFolderId)
          ? assignedFolderId
          : null;

      contextMenu.open({
        chat,
        currentColor: resolveChatColor(currentState, chat.chatId),
        currentFolderId: validFolderId,
        folders: currentState.folders,
        x,
        y,
      });
    };

    const applyRender = () => {
      toolbar.ensureMounted(document);

      const layoutSummary = applyFlatListLayout({
        container: latestContainer,
        chats: latestChats,
        state: currentState,
        folderCallbacks,
      });

      paginationGuard.check(
        latestContainer,
        layoutSummary.collapsedChatCount,
        latestChats.length,
      );

      if (latestChats.length > 0) {
        renderChatColors({
          chats: latestChats,
          state: currentState,
          onDotClick: (chat, rect) => {
            openMenuForChat(chat, rect.right + 4, rect.bottom + 4);
          },
        });
      }
    };

    const contextMenu = new ChatContextMenu({
      onSelectColor: async (chatId, color) => {
        currentState = await store.setChatColor(chatId, color);
        applyRender();
      },
      onSelectFolder: async (chatId, folderId) => {
        currentState = await store.setChatFolder(chatId, folderId, {
          manual: true,
        });
        applyRender();
      },
      onRequestCreateFolder: (chatId) => {
        toolbar.openFolderModal(undefined, async (folder) => {
          currentState = await store.setChatFolder(chatId, folder.id, {
            manual: true,
          });
          applyRender();
        });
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
        latestContainer = result.container;
        latestChats = result.chats;
        applyRender();
        void runAutoRules();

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
      paginationGuard.reset();
      scanner.rescan();
    });

    ctx.onInvalidated(() => {
      scanner.stop();
      paginationGuard.stop();
      unwatch();
      contextMenu.close();
      toolbar.cleanup(document);
      cleanupFlatListLayout(latestContainer, latestChats);
      cleanupChatColors(document);
      document.removeEventListener('contextmenu', onContextMenu, true);
      document.documentElement.removeAttribute('data-idea-sorter-active');
    });
  },
});
