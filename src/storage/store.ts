import { storage } from 'wxt/storage';
import { normalizeHexColor } from '../config/colors';
import {
  createDefaultStorageState,
  SCHEMA_VERSION,
  type ChatMeta,
  type StorageState,
} from '../types/schema';

export const STORAGE_KEY = 'local:ideaSorterState' as const;

export interface StorageAdapter {
  getValue(): Promise<StorageState | null>;
  setValue(value: StorageState): Promise<void>;
  watch(callback: (newValue: StorageState | null) => void): () => void;
}

export interface IdeaSorterStore {
  getState(): Promise<StorageState>;
  setState(state: StorageState): Promise<StorageState>;
  updateState(
    updater: (current: StorageState) => StorageState,
  ): Promise<StorageState>;
  setChatColor(chatId: string, color: string | null): Promise<StorageState>;
  watch(callback: (state: StorageState) => void): () => void;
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
          name: f.name,
          color: normalizeHexColor(f.color) ?? '#4285f4',
          collapsed: Boolean(f.collapsed),
          order: typeof f.order === 'number' ? f.order : index,
          createdAt: typeof f.createdAt === 'number' ? f.createdAt : Date.now(),
          updatedAt: typeof f.updatedAt === 'number' ? f.updatedAt : Date.now(),
        }))
    : [];

  const chats: Record<string, ChatMeta> = {};
  if (candidate.chats && typeof candidate.chats === 'object') {
    for (const [chatId, entry] of Object.entries(candidate.chats)) {
      if (!chatId || !entry || typeof entry !== 'object') continue;
      const color = normalizeHexColor(entry.color) ?? undefined;
      const folderId =
        typeof entry.folderId === 'string' && entry.folderId.length > 0
          ? entry.folderId
          : entry.folderId === null
            ? null
            : undefined;

      if (!color && !folderId && !entry.manualOverride) continue;

      chats[chatId] = {
        chatId,
        ...(color ? { color } : {}),
        ...(folderId !== undefined ? { folderId } : {}),
        ...(entry.manualOverride ? { manualOverride: true } : {}),
        updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : Date.now(),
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
            typeof r.folderId === 'string',
        )
        .map((r) => ({
          id: r.id,
          prefix: r.prefix,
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
 * Explicit chat color takes precedence; falls back to its folder's default color (Phase 3).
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
    watch,
  };
}
