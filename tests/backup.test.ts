import { describe, expect, it } from 'vitest';
import {
  createMemoryStorageAdapter,
  createStore,
  parseImportPayload,
} from '../src/storage/store';
import { ToolbarActionsController } from '../src/ui/toolbarActions';

describe('JSON Backup Export / Import (Firefox ↔ Chrome sync)', () => {
  it('round-trips 100% of folders, collapsed state, chat colors, manual overrides, and autoRules via replace mode', async () => {
    const firefoxStore = createStore(createMemoryStorageAdapter());

    const { folder: pkm } = await firefoxStore.createFolder('PKM', '#4285f4');
    const { folder: agent } = await firefoxStore.createFolder('Agent', '#a142f4');
    await firefoxStore.toggleFolderCollapsed(agent.id);

    await firefoxStore.setChatFolder('427b0a44bd812088', pkm.id, {
      manual: true,
    });
    await firefoxStore.setChatColor('427b0a44bd812088', '#ea4335');
    await firefoxStore.setChatColor('713c13a82cd96262', '#34a853');

    await firefoxStore.createAutoRule({
      prefix: 'pkm-',
      folderId: pkm.id,
      caseSensitive: false,
    });
    await firefoxStore.createAutoRule({
      prefix: 'agent-',
      folderId: agent.id,
      color: '#fbbc04',
      caseSensitive: true,
      enabled: false,
    });

    const exportedJson = await firefoxStore.exportJson();
    const parsed = JSON.parse(exportedJson);
    expect(parsed.source).toBe('gemini-idea-sorter');
    expect(parsed.schemaVersion).toBe(1);
    expect(typeof parsed.exportedAt).toBe('string');

    // Import into a brand-new Chrome store
    const chromeStore = createStore(createMemoryStorageAdapter());
    const { state: restored, stats } = await chromeStore.importJson(
      exportedJson,
      'replace',
    );

    expect(stats).toEqual({ folders: 2, chats: 2, autoRules: 2 });

    const original = await firefoxStore.getState();
    expect(restored.folders).toEqual(original.folders);
    expect(restored.chats).toEqual(original.chats);
    expect(restored.autoRules).toEqual(original.autoRules);
  });

  it('merges backups without duplicating folders of the same name and remaps chat/rule folderIds', async () => {
    const localStore = createStore(createMemoryStorageAdapter());
    const { folder: localPkm } = await localStore.createFolder('PKM', '#4285f4');
    await localStore.setChatFolder('local-chat-1', localPkm.id, { manual: true });
    await localStore.createAutoRule({ prefix: 'pkm-', folderId: localPkm.id });

    const remoteStore = createStore(createMemoryStorageAdapter());
    const { folder: remotePkm } = await remoteStore.createFolder(
      'pkm',
      '#00acc1',
    );
    const { folder: remoteAnim } = await remoteStore.createFolder(
      'Animation',
      '#e91e63',
    );
    await remoteStore.setChatFolder('remote-chat-1', remotePkm.id, {
      manual: true,
    });
    await remoteStore.setChatFolder('remote-chat-2', remoteAnim.id, {
      manual: true,
    });
    await remoteStore.createAutoRule({ prefix: 'pkm-', folderId: remotePkm.id });
    await remoteStore.createAutoRule({
      prefix: 'animation-',
      folderId: remoteAnim.id,
    });

    const remoteJson = await remoteStore.exportJson();
    const { state: merged } = await localStore.importJson(remoteJson, 'merge');

    // PKM deduplicated by case-insensitive name -> total 2 folders (PKM + Animation)
    expect(merged.folders).toHaveLength(2);
    expect(merged.chats['local-chat-1']?.folderId).toBe(localPkm.id);
    // remote-chat-1 remapped from remotePkm.id -> localPkm.id
    expect(merged.chats['remote-chat-1']?.folderId).toBe(localPkm.id);
    expect(merged.chats['remote-chat-2']?.folderId).toBe(remoteAnim.id);

    // Duplicate "pkm-" rule skipped; "animation-" rule added -> total 2 rules
    expect(merged.autoRules).toHaveLength(2);
  });

  it('rejects invalid JSON, wrong source, missing fields, and unsupported schema versions', () => {
    expect(parseImportPayload('')).toMatchObject({ ok: false });
    expect(parseImportPayload('{invalid json')).toMatchObject({ ok: false });
    expect(parseImportPayload('[]')).toMatchObject({ ok: false });
    expect(
      parseImportPayload(JSON.stringify({ source: 'other-ext', state: {} })),
    ).toMatchObject({ ok: false });
    expect(
      parseImportPayload(
        JSON.stringify({
          source: 'gemini-idea-sorter',
          schemaVersion: 99,
          state: { folders: [], chats: {}, autoRules: [] },
        }),
      ),
    ).toMatchObject({ ok: false });
    expect(
      parseImportPayload(JSON.stringify({ foo: 'bar' })),
    ).toMatchObject({ ok: false });
  });

  it('renders Backup tab inside Settings modal with live stats and import/export controls', async () => {
    document.body.innerHTML = '';
    const store = createStore(createMemoryStorageAdapter());
    const { folder } = await store.createFolder('PKM', '#4285f4');
    await store.setChatFolder('chat-1', folder.id);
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
      onExportJson: async () => store.exportJson(),
      onImportJson: async (raw, mode) => {
        const res = await store.importJson(raw, mode);
        state = res.state;
        return res.stats;
      },
    });

    toolbar.openSettingsModal('backup');

    const statsEl = document.querySelector('.idea-sorter-backup-stats');
    expect(statsEl?.textContent).toContain('1 thư mục');
    expect(statsEl?.textContent).toContain('1 hội thoại');

    const exportBtn = document.querySelector(
      'button[data-action="export-json"]',
    ) as HTMLButtonElement;
    const importBtn = document.querySelector(
      'button[data-action="import-json"]',
    ) as HTMLButtonElement;
    expect(exportBtn.disabled).toBe(false);
    expect(importBtn.disabled).toBe(false);

    toolbar.closeModal();
  });
});
