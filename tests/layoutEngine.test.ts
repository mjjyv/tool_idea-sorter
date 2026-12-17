import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EXTENSION_ATTRS, GEMINI_SELECTORS } from '../src/config/selectors';
import { evaluateAutoRules } from '../src/core/autoRuleEngine';
import {
  findChatListContainer,
  scanChatsInContainer,
} from '../src/core/domScanner';
import {
  COLLAPSED_ATTR,
  IN_FOLDER_ATTR,
  LAYOUT_ATTR,
  ORDER_STRIDE,
  SidebarPaginationGuard,
  applyFlatListLayout,
  cleanupFlatListLayout,
} from '../src/core/layoutEngine';
import { createMemoryStorageAdapter, createStore } from '../src/storage/store';
import {
  FOLDER_ID_ATTR,
  UNCATEGORIZED_HEADER_ATTR,
} from '../src/ui/folderHeader';
import { TOOLBAR_CLASS, ToolbarActionsController } from '../src/ui/toolbarActions';

const DOM02_HTML = readFileSync(
  resolve(__dirname, '../references/DOM02.html'),
  'utf-8',
);

describe('Non-Destructive Flat-List Layout Engine & Toolbar on real DOM02.html', () => {
  beforeEach(() => {
    document.body.innerHTML = DOM02_HTML;
  });

  it('groups chats via CSS order and sibling Folder Headers without re-parenting any Angular node', async () => {
    const store = createStore(createMemoryStorageAdapter());
    const { folder: pkmFolder } = await store.createFolder('PKM', '#4285f4');
    const { folder: agentFolder } = await store.createFolder('Agent', '#a142f4');
    await store.createAutoRule({ prefix: 'pkm-', folderId: pkmFolder.id });
    await store.createAutoRule({ prefix: 'agent-', folderId: agentFolder.id });

    const container = findChatListContainer(document)!;
    const chats = scanChatsInContainer(container);
    const originalParents = new Map(
      chats.map((c) => [c.chatId, c.element.parentElement]),
    );
    const originalMatMenus = Array.from(container.querySelectorAll('mat-menu'));
    expect(originalMatMenus).toHaveLength(33);

    let state = await store.getState();
    const { assignments } = evaluateAutoRules(chats, state);
    state = await store.applyAutoAssignments(assignments);

    const onToggleCollapse = vi.fn();
    applyFlatListLayout({
      container,
      chats,
      state,
      folderCallbacks: {
        onToggleCollapse,
        onEditFolder: () => {},
        onDeleteFolder: () => {},
      },
    });

    // Container marked flat-list
    expect(container.getAttribute(LAYOUT_ATTR)).toBe('flat-list');

    // CRITICAL GUARDRAIL: Every native chat item AND every <mat-menu> keeps its exact original parent
    for (const chat of chats) {
      expect(chat.element.parentElement).toBe(originalParents.get(chat.chatId));
      expect(chat.element.parentElement).toBe(container);
    }
    for (const menu of originalMatMenus) {
      expect(menu.parentElement).toBe(container);
    }

    // 66 native Angular children + 2 folder headers + 1 uncategorized divider = 69 siblings
    expect(container.children.length).toBe(69);

    const pkmHeader = container.querySelector(
      `[${FOLDER_ID_ATTR}="${pkmFolder.id}"]`,
    ) as HTMLDivElement;
    const agentHeader = container.querySelector(
      `[${FOLDER_ID_ATTR}="${agentFolder.id}"]`,
    ) as HTMLDivElement;
    const uncatHeader = container.querySelector(
      `[${UNCATEGORIZED_HEADER_ATTR}="true"]`,
    ) as HTMLDivElement;

    expect(pkmHeader).not.toBeNull();
    expect(agentHeader).not.toBeNull();
    expect(uncatHeader).not.toBeNull();
    expect(pkmHeader.getAttribute(EXTENSION_ATTRS.ownedNode)).toBe('true');

    // Verify CSS order bands: PKM header (10000) < PKM chats < Agent header (20000) < Agent chats < Uncategorized (30000) < uncategorized chats
    expect(Number(pkmHeader.style.order)).toBe(ORDER_STRIDE);
    expect(Number(agentHeader.style.order)).toBe(2 * ORDER_STRIDE);
    expect(Number(uncatHeader.style.order)).toBe(3 * ORDER_STRIDE);

    const pkmChat = chats.find((c) => c.chatId === 'b7ddd99571c6d1d6')!;
    const agentChat = chats.find((c) => c.chatId === '1aab4cd8ca91ed4c')!;
    const uncatChat = chats.find((c) => c.chatId === '427b0a44bd812088')!;

    expect(Number(pkmChat.element.style.order)).toBeGreaterThan(ORDER_STRIDE);
    expect(Number(pkmChat.element.style.order)).toBeLessThan(2 * ORDER_STRIDE);
    expect(pkmChat.element.getAttribute(IN_FOLDER_ATTR)).toBe('true');
    expect(pkmChat.element.hasAttribute(COLLAPSED_ATTR)).toBe(false);

    expect(Number(agentChat.element.style.order)).toBeGreaterThan(
      2 * ORDER_STRIDE,
    );
    expect(Number(agentChat.element.style.order)).toBeLessThan(3 * ORDER_STRIDE);

    expect(Number(uncatChat.element.style.order)).toBeGreaterThan(
      3 * ORDER_STRIDE,
    );
    expect(uncatChat.element.hasAttribute(IN_FOLDER_ATTR)).toBe(false);

    // Clicking folder header triggers collapse toggle
    pkmHeader.click();
    expect(onToggleCollapse).toHaveBeenCalledWith(pkmFolder.id);

    // Collapse PKM folder -> PKM chats get data-idea-sorter-collapsed="true", Agent chats stay visible
    state = await store.toggleFolderCollapsed(pkmFolder.id);
    applyFlatListLayout({
      container,
      chats,
      state,
      folderCallbacks: {
        onToggleCollapse,
        onEditFolder: () => {},
        onDeleteFolder: () => {},
      },
    });
    expect(pkmChat.element.getAttribute(COLLAPSED_ATTR)).toBe('true');
    expect(agentChat.element.hasAttribute(COLLAPSED_ATTR)).toBe(false);

    // Simulating Angular removing a chat works cleanly without removeChild errors
    expect(() => container.removeChild(pkmChat.element)).not.toThrow();

    // Deleting all folders cleans up layout completely
    state = await store.deleteFolder(pkmFolder.id);
    state = await store.deleteFolder(agentFolder.id);
    applyFlatListLayout({
      container,
      chats: chats.filter((c) => c.element.isConnected),
      state,
      folderCallbacks: {
        onToggleCollapse,
        onEditFolder: () => {},
        onDeleteFolder: () => {},
      },
    });

    expect(container.hasAttribute(LAYOUT_ATTR)).toBe(false);
    expect(
      container.querySelectorAll(`[${EXTENSION_ATTRS.ownedNode}="true"]`),
    ).toHaveLength(0);
    expect(agentChat.element.style.order).toBe('');

    cleanupFlatListLayout(container);
  });

  it('mounts 2 compact toolbar buttons right before Gemini native filter_alt button', async () => {
    const store = createStore(createMemoryStorageAdapter());
    let state = await store.getState();

    const toolbar = new ToolbarActionsController({
      getState: () => state,
      onCreateFolder: async (name, color) => {
        const res = await store.createFolder(name, color);
        state = res.state;
        return res.folder;
      },
      onUpdateFolder: async (id, patch) => {
        state = await store.updateFolder(id, patch);
      },
      onDeleteFolder: async (id) => {
        state = await store.deleteFolder(id);
      },
      onCreateAutoRule: async (input) => {
        const res = await store.createAutoRule(input);
        state = res.state;
      },
      onToggleAutoRule: async (id, enabled) => {
        state = await store.updateAutoRule(id, { enabled });
      },
      onDeleteAutoRule: async (id) => {
        state = await store.deleteAutoRule(id);
      },
      onReapplyAutoRules: async () => 0,
    });

    const mounted = toolbar.ensureMounted(document);
    expect(mounted).not.toBeNull();
    expect(mounted?.classList.contains(TOOLBAR_CLASS)).toBe(true);
    expect(mounted?.querySelectorAll('button')).toHaveLength(2);

    const actionsHost = document.querySelector(
      GEMINI_SELECTORS.chatsHeaderActions,
    )!;
    const filterBtn = actionsHost.querySelector(GEMINI_SELECTORS.filterButton)!;

    // Toolbar is placed directly before Gemini's native filter button
    expect(mounted?.nextElementSibling).toBe(filterBtn);

    // Calling ensureMounted again does not duplicate toolbar
    toolbar.ensureMounted(document);
    expect(actionsHost.querySelectorAll(`.${TOOLBAR_CLASS}`)).toHaveLength(1);

    toolbar.cleanup(document);
    expect(actionsHost.querySelector(`.${TOOLBAR_CLASS}`)).toBeNull();
  });

  it('sweeps stale collapsed attributes and keeps Gemini trailing DOM tail intact', async () => {
    const store = createStore(createMemoryStorageAdapter());
    const { folder } = await store.createFolder('PKM', '#4285f4');
    await store.toggleFolderCollapsed(folder.id);

    const container = findChatListContainer(document)!;
    const chats = scanChatsInContainer(container);
    const uncatChat = chats[0];
    // Simulate a recycled Angular node carrying stale collapsed flag
    uncatChat.element.setAttribute(COLLAPSED_ATTR, 'true');

    const lastNativeChildBefore = container.lastElementChild;
    const state = await store.getState();

    applyFlatListLayout({
      container,
      chats,
      state,
      folderCallbacks: {
        onToggleCollapse: () => {},
        onEditFolder: () => {},
        onDeleteFolder: () => {},
      },
    });

    // Stale collapsed flag is unconditionally stripped from uncategorized chat
    expect(uncatChat.element.hasAttribute(COLLAPSED_ATTR)).toBe(false);
    // Gemini's own tail node stays at the end (headers are prepended, not appended)
    expect(container.lastElementChild).toBe(lastNativeChildBefore);
  });

  it('nudges native scroll pagination when collapsed folders shrink sidebar below viewport height and stops after stall cap', async () => {
    const scroller = document.createElement('div');
    scroller.style.overflowY = 'auto';
    Object.defineProperty(scroller, 'clientHeight', { value: 800 });
    Object.defineProperty(scroller, 'scrollHeight', { value: 420 });

    const list = document.createElement('mat-nav-list');
    scroller.appendChild(list);
    document.body.appendChild(scroller);

    const onScroll = vi.fn();
    scroller.addEventListener('scroll', onScroll);

    const guard = new SidebarPaginationGuard({
      cooldownMs: 20,
      maxStallPulses: 2,
    });

    guard.check(list, 15, 33);
    await new Promise((r) => setTimeout(r, 35));
    expect(onScroll).toHaveBeenCalledTimes(1);

    // Second check with same chat count fires once more, then hits stall cap
    guard.check(list, 15, 33);
    await new Promise((r) => setTimeout(r, 35));
    expect(onScroll).toHaveBeenCalledTimes(2);

    guard.check(list, 15, 33);
    await new Promise((r) => setTimeout(r, 35));
    expect(onScroll).toHaveBeenCalledTimes(2);

    // When new chats arrive, stall counter resets
    guard.check(list, 15, 50);
    await new Promise((r) => setTimeout(r, 35));
    expect(onScroll).toHaveBeenCalledTimes(3);

    guard.stop();
  });
});
