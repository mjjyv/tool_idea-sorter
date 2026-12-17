import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { COLOR_PRESETS } from '../src/config/colors';
import { EXTENSION_ATTRS, GEMINI_SELECTORS } from '../src/config/selectors';
import {
  COLOR_ATTR,
  DOT_BUTTON_CLASS,
  cleanupChatColors,
  renderChatColors,
} from '../src/core/colorRenderer';
import {
  findChatListContainer,
  scanChatsInContainer,
} from '../src/core/domScanner';
import {
  createMemoryStorageAdapter,
  createStore,
  resolveChatColor,
} from '../src/storage/store';
import { ChatContextMenu } from '../src/ui/contextMenu';

const DOM02_HTML = readFileSync(
  resolve(__dirname, '../references/DOM02.html'),
  'utf-8',
);

describe('Left-border color tagging & Context Menu on real DOM02.html', () => {
  beforeEach(() => {
    document.body.innerHTML = DOM02_HTML;
  });

  it('applies left-border color and hover dot non-destructively without disturbing native 3-dot buttons', async () => {
    const store = createStore(createMemoryStorageAdapter());
    await store.setChatColor('427b0a44bd812088', '#4285f4');
    const state = await store.getState();

    const container = findChatListContainer(document)!;
    const chats = scanChatsInContainer(container);
    expect(chats).toHaveLength(33);

    renderChatColors({
      chats,
      state,
      onDotClick: () => {},
    });

    // Container still has exact 66 native Angular children (33 items + 33 mat-menu)
    expect(container.children.length).toBe(66);

    const firstChat = chats[0];
    expect(firstChat.element.getAttribute(COLOR_ATTR)).toBe('#4285f4');
    expect(firstChat.element.style.getPropertyValue('--idea-sorter-color')).toBe(
      '#4285f4',
    );

    // Native 3-dot action button remains intact
    const nativeBtn = firstChat.element.querySelector(
      GEMINI_SELECTORS.nativeActionsButton,
    );
    expect(nativeBtn).not.toBeNull();

    // Hover dot button exists once and is marked extension-owned
    const dotButtons = firstChat.element.querySelectorAll(
      `button.${DOT_BUTTON_CLASS}`,
    );
    expect(dotButtons).toHaveLength(1);
    expect(dotButtons[0].getAttribute(EXTENSION_ATTRS.ownedNode)).toBe('true');
    expect(dotButtons[0].getAttribute('data-has-color')).toBe('true');

    // Re-rendering does not duplicate hover dot buttons
    renderChatColors({
      chats,
      state,
      onDotClick: () => {},
    });
    expect(
      firstChat.element.querySelectorAll(`button.${DOT_BUTTON_CLASS}`),
    ).toHaveLength(1);

    // Cleanup removes all injected attributes and buttons cleanly
    cleanupChatColors(document);
    expect(firstChat.element.hasAttribute(COLOR_ATTR)).toBe(false);
    expect(
      firstChat.element.querySelector(`button.${DOT_BUTTON_CLASS}`),
    ).toBeNull();
  });

  it('opens context menu from hover dot click, updates & persists color, and clears color cleanly', async () => {
    const adapter = createMemoryStorageAdapter();
    const store = createStore(adapter);
    let state = await store.getState();

    const container = findChatListContainer(document)!;
    const chats = scanChatsInContainer(container);

    const menu = new ChatContextMenu({
      onSelectColor: async (chatId, color) => {
        state = await store.setChatColor(chatId, color);
        renderChatColors({
          chats,
          state,
          onDotClick: (chat, rect) => {
            menu.open({
              chat,
              currentColor: resolveChatColor(state, chat.chatId),
              currentFolderId: state.chats[chat.chatId]?.folderId ?? null,
              folders: state.folders,
              x: rect.right + 4,
              y: rect.bottom + 4,
            });
          },
        });
      },
    });

    const rerender = () =>
      renderChatColors({
        chats,
        state,
        onDotClick: (chat, rect) => {
          menu.open({
            chat,
            currentColor: resolveChatColor(state, chat.chatId),
            currentFolderId: state.chats[chat.chatId]?.folderId ?? null,
            folders: state.folders,
            x: rect.right + 4,
            y: rect.bottom + 4,
          });
        },
      });

    rerender();

    // Click hover dot on 2nd chat
    const secondChat = chats[1];
    const dotBtn = secondChat.element.querySelector(
      `button.${DOT_BUTTON_CLASS}`,
    ) as HTMLButtonElement;
    dotBtn.click();

    expect(menu.isOpen()).toBe(true);
    const swatches = document.querySelectorAll(
      '.idea-sorter-menu .idea-sorter-swatch',
    );
    expect(swatches).toHaveLength(COLOR_PRESETS.length);

    // Select 3rd color preset (#34a853)
    (swatches[2] as HTMLButtonElement).click();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));

    expect(menu.isOpen()).toBe(false);
    expect(secondChat.element.getAttribute(COLOR_ATTR)).toBe(
      COLOR_PRESETS[2].hex,
    );

    // Simulate page reload (fresh DOM + fresh store instance reading same storage)
    document.body.innerHTML = DOM02_HTML;
    const reloadedStore = createStore(adapter);
    const reloadedState = await reloadedStore.getState();
    const reloadedChats = scanChatsInContainer(findChatListContainer(document)!);
    renderChatColors({
      chats: reloadedChats,
      state: reloadedState,
      onDotClick: (chat, rect) => {
        menu.open({
          chat,
          currentColor: resolveChatColor(reloadedState, chat.chatId),
          currentFolderId: reloadedState.chats[chat.chatId]?.folderId ?? null,
          folders: reloadedState.folders,
          x: rect.right + 4,
          y: rect.bottom + 4,
        });
      },
    });

    expect(reloadedChats[1].element.getAttribute(COLOR_ATTR)).toBe(
      COLOR_PRESETS[2].hex,
    );

    // Re-open menu and clear color
    menu.open({
      chat: reloadedChats[1],
      currentColor: resolveChatColor(reloadedState, reloadedChats[1].chatId),
      currentFolderId:
        reloadedState.chats[reloadedChats[1].chatId]?.folderId ?? null,
      folders: reloadedState.folders,
      x: 100,
      y: 100,
    });
    const clearBtn = Array.from(
      document.querySelectorAll('.idea-sorter-menu-btn'),
    ).find((el) => el.textContent?.includes('Xóa màu')) as HTMLButtonElement;
    expect(clearBtn.disabled).toBe(false);
    clearBtn.click();

    await new Promise((r) => setTimeout(r, 0));
    expect((await reloadedStore.getState()).chats[reloadedChats[1].chatId]).toBeUndefined();
  });

  it('closes context menu when pressing Escape', () => {
    const container = findChatListContainer(document)!;
    const chats = scanChatsInContainer(container);
    const menu = new ChatContextMenu({ onSelectColor: () => {} });

    menu.open({
      chat: chats[0],
      currentColor: null,
      currentFolderId: null,
      folders: [],
      x: 50,
      y: 50,
    });
    expect(menu.isOpen()).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(menu.isOpen()).toBe(false);
  });
});
