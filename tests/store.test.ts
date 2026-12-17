import { describe, expect, it, vi } from 'vitest';
import { normalizeHexColor } from '../src/config/colors';
import {
  createMemoryStorageAdapter,
  createStore,
  resolveChatColor,
} from '../src/storage/store';
import { createDefaultStorageState } from '../src/types/schema';

describe('Color normalization', () => {
  it('normalizes 3-digit and 6-digit hex colors and rejects invalid values', () => {
    expect(normalizeHexColor('#4285F4')).toBe('#4285f4');
    expect(normalizeHexColor('  #abc  ')).toBe('#aabbcc');
    expect(normalizeHexColor('red')).toBeNull();
    expect(normalizeHexColor('#12345')).toBeNull();
    expect(normalizeHexColor(null)).toBeNull();
  });
});

describe('IdeaSorterStore', () => {
  it('persists and clears chat colors cleanly', async () => {
    const adapter = createMemoryStorageAdapter();
    const store = createStore(adapter);

    const initial = await store.getState();
    expect(initial.chats).toEqual({});

    await store.setChatColor('427b0a44bd812088', '#4285F4');
    const afterSet = await store.getState();
    expect(afterSet.chats['427b0a44bd812088']?.color).toBe('#4285f4');
    expect(resolveChatColor(afterSet, '427b0a44bd812088')).toBe('#4285f4');

    // Clear color should prune empty ChatMeta record
    await store.setChatColor('427b0a44bd812088', null);
    const afterClear = await store.getState();
    expect(afterClear.chats['427b0a44bd812088']).toBeUndefined();
    expect(resolveChatColor(afterClear, '427b0a44bd812088')).toBeNull();
  });

  it('preserves folderId when clearing explicit chat color and falls back to folder color', async () => {
    const seed = createDefaultStorageState();
    seed.folders.push({
      id: 'folder-pkm',
      name: 'PKM',
      color: '#34a853',
      collapsed: false,
      order: 0,
      createdAt: 1,
      updatedAt: 1,
    });
    seed.chats['abc123'] = {
      chatId: 'abc123',
      folderId: 'folder-pkm',
      color: '#ea4335',
      updatedAt: 1,
    };

    const store = createStore(createMemoryStorageAdapter(seed));
    expect(resolveChatColor(await store.getState(), 'abc123')).toBe('#ea4335');

    const updated = await store.setChatColor('abc123', null);
    expect(updated.chats['abc123']?.folderId).toBe('folder-pkm');
    expect(updated.chats['abc123']?.color).toBeUndefined();
    expect(resolveChatColor(updated, 'abc123')).toBe('#34a853');
  });

  it('serializes concurrent color updates without losing writes and notifies watchers', async () => {
    const store = createStore(createMemoryStorageAdapter());
    const watcher = vi.fn();
    const unwatch = store.watch(watcher);

    await Promise.all([
      store.setChatColor('chat-1', '#4285f4'),
      store.setChatColor('chat-2', '#ea4335'),
      store.setChatColor('chat-3', '#34a853'),
    ]);

    const finalState = await store.getState();
    expect(finalState.chats['chat-1']?.color).toBe('#4285f4');
    expect(finalState.chats['chat-2']?.color).toBe('#ea4335');
    expect(finalState.chats['chat-3']?.color).toBe('#34a853');
    expect(watcher).toHaveBeenCalledTimes(3);

    unwatch();
  });

  it('supports Folder & AutoRule CRUD and cascades cleanup when deleting a folder', async () => {
    const store = createStore(createMemoryStorageAdapter());

    const { folder } = await store.createFolder('PKM', '#4285f4');
    await store.updateFolder(folder.id, { name: 'PKM Notes', color: '#00acc1' });
    await store.setChatFolder('chat-a', folder.id, { manual: true });
    await store.setChatColor('chat-a', '#ea4335');
    await store.setChatFolder('chat-b', folder.id, { manual: true });
    const { rule } = await store.createAutoRule({
      prefix: 'pkm-',
      folderId: folder.id,
    });

    let state = await store.getState();
    expect(state.folders[0]).toMatchObject({
      id: folder.id,
      name: 'PKM Notes',
      color: '#00acc1',
    });
    expect(state.autoRules).toHaveLength(1);
    expect(state.autoRules[0].id).toBe(rule.id);

    // Deleting folder removes linked rules, clears folderId on chats, keeps explicit color on chat-a, prunes empty chat-b
    state = await store.deleteFolder(folder.id);
    expect(state.folders).toHaveLength(0);
    expect(state.autoRules).toHaveLength(0);
    expect(state.chats['chat-a']).toMatchObject({
      chatId: 'chat-a',
      color: '#ea4335',
    });
    expect(state.chats['chat-a']?.folderId).toBeUndefined();
    expect(state.chats['chat-b']).toBeUndefined();
  });
});
