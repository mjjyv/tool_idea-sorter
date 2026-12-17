import { storage } from 'wxt/storage';
import { COLOR_PRESETS, normalizeHexColor } from '../config/colors';
import {
  createDefaultStorageState,
  SCHEMA_VERSION,
  type AutoRule,
  type ChatMeta,
  type Folder,
  type StorageState,
} from '../types/schema';

export const STORAGE_KEY = 'local:ideaSorterState' as const;

export interface StorageAdapter {
  getValue(): Promise<StorageState | null>;
  setValue(value: StorageState): Promise<void>;
  watch(callback: (newValue: StorageState | null) => void): () => void;
}

export interface AutoAssignment {
  chatId: string;
  folderId: string;
  color?: string;
}

export interface CreateAutoRuleInput {
  prefix: string;
  folderId: string;
  color?: string | null;
  caseSensitive?: boolean;
  enabled?: boolean;
}

export interface IdeaSorterStore {
  getState(): Promise<StorageState>;
  setState(state: StorageState): Promise<StorageState>;
  updateState(
    updater: (current: StorageState) => StorageState,
  ): Promise<StorageState>;
  setChatColor(chatId: string, color: string | null): Promise<StorageState>;
  setChatFolder(
    chatId: string,
    folderId: string | null,
    options?: { manual?: boolean },
  ): Promise<StorageState>;
  createFolder(
    name: string,
    color?: string,
  ): Promise<{ state: StorageState; folder: Folder }>;
  updateFolder(
    folderId: string,
    patch: Partial<Pick<Folder, 'name' | 'color' | 'collapsed' | 'order'>>,
  ): Promise<StorageState>;
  toggleFolderCollapsed(folderId: string): Promise<StorageState>;
  deleteFolder(folderId: string): Promise<StorageState>;
  createAutoRule(
    input: CreateAutoRuleInput,
  ): Promise<{ state: StorageState; rule: AutoRule }>;
  updateAutoRule(
    ruleId: string,
    patch: Partial<
      Pick<AutoRule, 'prefix' | 'folderId' | 'color' | 'caseSensitive' | 'enabled'>
    >,
  ): Promise<StorageState>;
  deleteAutoRule(ruleId: string): Promise<StorageState>;
  applyAutoAssignments(assignments: AutoAssignment[]): Promise<StorageState>;
  watch(callback: (state: StorageState) => void): () => void;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function cloneState(state: StorageState): StorageState {
  const chats: Record<string, ChatMeta> = {};
  for (const [id, meta] of Object.entries(state.chats)) {
    chats[id] = { ...meta };
  }
  return {
    schemaVersion: state.schemaVersion,
    folders: state.folders.map((folder) => ({ ...folder })),
    chats,
    autoRules: state.autoRules.map((rule) => ({ ...rule })),
    updatedAt: state.updatedAt,
  };
}

export function normalizeStorageState(raw: unknown): StorageState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultStorageState();
  }

  const candidate = raw as Partial<StorageState>;
  const folders = Array.isArray(candidate.folders)
    ? candidate.folders
        .filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string')
        .map((f, index) => ({
          id: f.id,
          name: f.name.trim() || 'Thư mục',
          color: normalizeHexColor(f.color) ?? COLOR_PRESETS[0].hex,
          collapsed: Boolean(f.collapsed),
          order: typeof f.order === 'number' ? f.order : index,
          createdAt: typeof f.createdAt === 'number' ? f.createdAt : Date.now(),
          updatedAt: typeof f.updatedAt === 'number' ? f.updatedAt : Date.now(),
        }))
    : [];

  const validFolderIds = new Set(folders.map((f) => f.id));

  const chats: Record<string, ChatMeta> = {};
  if (candidate.chats && typeof candidate.chats === 'object') {
    for (const [chatId, entry] of Object.entries(candidate.chats)) {
      if (!chatId || !entry || typeof entry !== 'object') continue;
      const color = normalizeHexColor(entry.color) ?? undefined;
      const rawFolderId =
        typeof entry.folderId === 'string' && validFolderIds.has(entry.folderId)
          ? entry.folderId
          : entry.folderId === null
            ? null
            : undefined;
      const manualOverride = entry.manualOverride ? true : undefined;

      if (!color && !rawFolderId && !manualOverride) continue;

      chats[chatId] = {
        chatId,
        ...(color ? { color } : {}),
        ...(rawFolderId !== undefined ? { folderId: rawFolderId } : {}),
        ...(manualOverride ? { manualOverride: true } : {}),
        updatedAt:
          typeof entry.updatedAt === 'number' ? entry.updatedAt : Date.now(),
      };
    }
  }

  const autoRules = Array.isArray(candidate.autoRules)
    ? candidate.autoRules
        .filter(
          (r) =>
            r &&
            typeof r.id === 'string' &&
            typeof r.prefix === 'string' &&
            r.prefix.trim().length > 0 &&
            typeof r.folderId === 'string' &&
            validFolderIds.has(r.folderId),
        )
        .map((r) => ({
          id: r.id,
          prefix: r.prefix.trim(),
          folderId: r.folderId,
          ...(normalizeHexColor(r.color)
            ? { color: normalizeHexColor(r.color)! }
            : {}),
          caseSensitive: Boolean(r.caseSensitive),
          enabled: r.enabled !== false,
          createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
        }))
    : [];

  return {
    schemaVersion:
      typeof candidate.schemaVersion === 'number'
        ? candidate.schemaVersion
        : SCHEMA_VERSION,
    folders,
    chats,
    autoRules,
    updatedAt:
      typeof candidate.updatedAt === 'number' ? candidate.updatedAt : Date.now(),
  };
}

/**
 * Resolves the effective left-border color for a chat.
 * Explicit chat color takes precedence; falls back to its folder's default color.
 */
export function resolveChatColor(
  state: StorageState,
  chatId: string,
): string | null {
  const meta = state.chats[chatId];
  if (!meta) return null;

  const directColor = normalizeHexColor(meta.color);
  if (directColor) return directColor;

  if (meta.folderId) {
    const folder = state.folders.find((f) => f.id === meta.folderId);
    if (folder) {
      return normalizeHexColor(folder.color);
    }
  }

  return null;
}

export function createWxtStorageAdapter(): StorageAdapter {
  const item = storage.defineItem<StorageState>(STORAGE_KEY, {
    fallback: createDefaultStorageState(),
  });

  return {
    async getValue() {
      return item.getValue();
    },
    async setValue(value: StorageState) {
      await item.setValue(value);
    },
    watch(callback) {
      return item.watch((newValue) => {
        callback(newValue);
      });
    },
  };
}

export function createMemoryStorageAdapter(
  initialState?: StorageState,
): StorageAdapter {
  let current: StorageState | null = initialState
    ? cloneState(initialState)
    : null;
  const listeners = new Set<(newValue: StorageState | null) => void>();

  return {
    async getValue() {
      return current ? cloneState(current) : null;
    },
    async setValue(value: StorageState) {
      current = cloneState(value);
      for (const listener of listeners) {
        listener(cloneState(current));
      }
    },
    watch(callback) {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
  };
}

export function createStore(
  adapter: StorageAdapter = createWxtStorageAdapter(),
): IdeaSorterStore {
  let writeQueue: Promise<unknown> = Promise.resolve();

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const next = writeQueue.then(task, task);
    writeQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };

  const getState = async (): Promise<StorageState> => {
    const raw = await adapter.getValue();
    return normalizeStorageState(raw);
  };

  const setState = async (state: StorageState): Promise<StorageState> => {
    return enqueue(async () => {
      const normalized = normalizeStorageState({
        ...state,
        updatedAt: Date.now(),
      });
      await adapter.setValue(normalized);
      return normalized;
    });
  };

  const updateState = async (
    updater: (current: StorageState) => StorageState,
  ): Promise<StorageState> => {
    return enqueue(async () => {
      const current = await getState();
      const draft = cloneState(current);
      const updated = normalizeStorageState({
        ...updater(draft),
        updatedAt: Date.now(),
      });
      await adapter.setValue(updated);
      return updated;
    });
  };

  const setChatColor = async (
    chatId: string,
    color: string | null,
  ): Promise<StorageState> => {
    const trimmedId = chatId.trim();
    if (!trimmedId) {
      return getState();
    }

    const normalizedColor = color === null ? null : normalizeHexColor(color);
    if (color !== null && !normalizedColor) {
      return getState();
    }

    return updateState((state) => {
      const existing = state.chats[trimmedId];
      const now = Date.now();

      if (normalizedColor) {
        state.chats[trimmedId] = {
          ...existing,
          chatId: trimmedId,
          color: normalizedColor,
          updatedAt: now,
        };
      } else if (existing) {
        const nextMeta: ChatMeta = {
          ...existing,
          updatedAt: now,
        };
        delete nextMeta.color;

        if (!nextMeta.folderId && !nextMeta.manualOverride) {
          delete state.chats[trimmedId];
        } else {
          state.chats[trimmedId] = nextMeta;
        }
      }

      return state;
    });
  };

  const setChatFolder = async (
    chatId: string,
    folderId: string | null,
    options?: { manual?: boolean },
  ): Promise<StorageState> => {
    const trimmedId = chatId.trim();
    if (!trimmedId) return getState();

    const isManual = options?.manual !== false;

    return updateState((state) => {
      if (folderId !== null && !state.folders.some((f) => f.id === folderId)) {
        return state;
      }

      const existing = state.chats[trimmedId];
      const now = Date.now();

      if (folderId === null) {
        if (!isManual && !existing?.color) {
          delete state.chats[trimmedId];
          return state;
        }
        state.chats[trimmedId] = {
          ...existing,
          chatId: trimmedId,
          folderId: null,
          ...(isManual ? { manualOverride: true } : {}),
          updatedAt: now,
        };
      } else {
        state.chats[trimmedId] = {
          ...existing,
          chatId: trimmedId,
          folderId,
          ...(isManual ? { manualOverride: true } : {}),
          updatedAt: now,
        };
      }

      return state;
    });
  };

  const createFolder = async (
    name: string,
    color?: string,
  ): Promise<{ state: StorageState; folder: Folder }> => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error('Folder name cannot be empty');
    }

    let createdFolder!: Folder;
    const state = await updateState((draft) => {
      const now = Date.now();
      const maxOrder = draft.folders.reduce(
        (max, f) => Math.max(max, f.order),
        -1,
      );
      const defaultColor =
        normalizeHexColor(color) ??
        COLOR_PRESETS[draft.folders.length % COLOR_PRESETS.length].hex;

      createdFolder = {
        id: generateId('fld'),
        name: trimmedName,
        color: defaultColor,
        collapsed: false,
        order: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
      };
      draft.folders.push(createdFolder);
      return draft;
    });

    return { state, folder: createdFolder };
  };

  const updateFolder = async (
    folderId: string,
    patch: Partial<Pick<Folder, 'name' | 'color' | 'collapsed' | 'order'>>,
  ): Promise<StorageState> => {
    return updateState((draft) => {
      const folder = draft.folders.find((f) => f.id === folderId);
      if (!folder) return draft;

      if (typeof patch.name === 'string' && patch.name.trim().length > 0) {
        folder.name = patch.name.trim();
      }
      if (patch.color !== undefined) {
        const normalized = normalizeHexColor(patch.color);
        if (normalized) folder.color = normalized;
      }
      if (typeof patch.collapsed === 'boolean') {
        folder.collapsed = patch.collapsed;
      }
      if (typeof patch.order === 'number') {
        folder.order = patch.order;
      }
      folder.updatedAt = Date.now();
      return draft;
    });
  };

  const toggleFolderCollapsed = async (
    folderId: string,
  ): Promise<StorageState> => {
    return updateState((draft) => {
      const folder = draft.folders.find((f) => f.id === folderId);
      if (!folder) return draft;
      folder.collapsed = !folder.collapsed;
      folder.updatedAt = Date.now();
      return draft;
    });
  };

  const deleteFolder = async (folderId: string): Promise<StorageState> => {
    return updateState((draft) => {
      draft.folders = draft.folders.filter((f) => f.id !== folderId);
      draft.autoRules = draft.autoRules.filter((r) => r.folderId !== folderId);

      const now = Date.now();
      for (const [chatId, meta] of Object.entries(draft.chats)) {
        if (meta.folderId !== folderId) continue;
        const nextMeta: ChatMeta = {
          ...meta,
          updatedAt: now,
        };
        delete nextMeta.folderId;
        delete nextMeta.manualOverride;

        if (!nextMeta.color) {
          delete draft.chats[chatId];
        } else {
          draft.chats[chatId] = nextMeta;
        }
      }

      return draft;
    });
  };

  const createAutoRule = async (
    input: CreateAutoRuleInput,
  ): Promise<{ state: StorageState; rule: AutoRule }> => {
    const trimmedPrefix = input.prefix.trim();
    if (!trimmedPrefix) {
      throw new Error('Rule prefix cannot be empty');
    }

    let createdRule!: AutoRule;
    const state = await updateState((draft) => {
      if (!draft.folders.some((f) => f.id === input.folderId)) {
        throw new Error(`Target folder not found: ${input.folderId}`);
      }

      const normalizedColor = normalizeHexColor(input.color) ?? undefined;
      createdRule = {
        id: generateId('rule'),
        prefix: trimmedPrefix,
        folderId: input.folderId,
        ...(normalizedColor ? { color: normalizedColor } : {}),
        caseSensitive: Boolean(input.caseSensitive),
        enabled: input.enabled !== false,
        createdAt: Date.now(),
      };
      draft.autoRules.push(createdRule);
      return draft;
    });

    return { state, rule: createdRule };
  };

  const updateAutoRule = async (
    ruleId: string,
    patch: Partial<
      Pick<AutoRule, 'prefix' | 'folderId' | 'color' | 'caseSensitive' | 'enabled'>
    >,
  ): Promise<StorageState> => {
    return updateState((draft) => {
      const rule = draft.autoRules.find((r) => r.id === ruleId);
      if (!rule) return draft;

      if (typeof patch.prefix === 'string' && patch.prefix.trim().length > 0) {
        rule.prefix = patch.prefix.trim();
      }
      if (
        typeof patch.folderId === 'string' &&
        draft.folders.some((f) => f.id === patch.folderId)
      ) {
        rule.folderId = patch.folderId;
      }
      if (patch.color !== undefined) {
        const normalized = normalizeHexColor(patch.color);
        if (normalized) {
          rule.color = normalized;
        } else {
          delete rule.color;
        }
      }
      if (typeof patch.caseSensitive === 'boolean') {
        rule.caseSensitive = patch.caseSensitive;
      }
      if (typeof patch.enabled === 'boolean') {
        rule.enabled = patch.enabled;
      }

      return draft;
    });
  };

  const deleteAutoRule = async (ruleId: string): Promise<StorageState> => {
    return updateState((draft) => {
      draft.autoRules = draft.autoRules.filter((r) => r.id !== ruleId);
      return draft;
    });
  };

  const applyAutoAssignments = async (
    assignments: AutoAssignment[],
  ): Promise<StorageState> => {
    if (assignments.length === 0) return getState();

    return updateState((draft) => {
      const validFolderIds = new Set(draft.folders.map((f) => f.id));
      const now = Date.now();
      let changed = false;

      for (const item of assignments) {
        if (!item.chatId || !validFolderIds.has(item.folderId)) continue;
        const existing = draft.chats[item.chatId];
        if (existing?.manualOverride) continue;

        const nextColor = normalizeHexColor(item.color) ?? existing?.color;
        const sameFolder = existing?.folderId === item.folderId;
        const sameColor = (existing?.color ?? undefined) === (nextColor ?? undefined);
        if (sameFolder && sameColor) continue;

        draft.chats[item.chatId] = {
          ...existing,
          chatId: item.chatId,
          folderId: item.folderId,
          ...(nextColor ? { color: nextColor } : {}),
          updatedAt: now,
        };
        changed = true;
      }

      return changed ? draft : draft;
    });
  };

  const watch = (callback: (state: StorageState) => void): (() => void) => {
    return adapter.watch((newValue) => {
      callback(normalizeStorageState(newValue));
    });
  };

  return {
    getState,
    setState,
    updateState,
    setChatColor,
    setChatFolder,
    createFolder,
    updateFolder,
    toggleFolderCollapsed,
    deleteFolder,
    createAutoRule,
    updateAutoRule,
    deleteAutoRule,
    applyAutoAssignments,
    watch,
  };
}
