export const SCHEMA_VERSION = 1 as const;

/**
 * Runtime representation of a conversation element currently present in Gemini's sidebar DOM.
 */
export interface ScannedChat {
  chatId: string;
  title: string;
  href: string;
  element: HTMLElement;
  linkElement: HTMLAnchorElement | null;
  isActive: boolean;
  domIndex: number;
}

/**
 * User-created inline folder rendered as a flat-list sibling in Gemini's sidebar.
 */
export interface Folder {
  id: string;
  name: string;
  color: string;
  collapsed: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

/**
 * Persisted metadata keyed strictly by stable chatId (never by title or DOM position).
 */
export interface ChatMeta {
  chatId: string;
  color?: string;
  folderId?: string | null;
  /** When true, Auto-Rules will not override the user's manual folder/color choice */
  manualOverride?: boolean;
  updatedAt: number;
}

/**
 * Automatic prefix matching rule (e.g., "pkm-" -> PKM folder + blue left border).
 */
export interface AutoRule {
  id: string;
  prefix: string;
  folderId: string;
  color?: string;
  caseSensitive: boolean;
  enabled: boolean;
  createdAt: number;
}

/**
 * Root persisted state stored in browser.storage.local via wxt/storage.
 */
export interface StorageState {
  schemaVersion: number;
  folders: Folder[];
  chats: Record<string, ChatMeta>;
  autoRules: AutoRule[];
  updatedAt: number;
}

/**
 * Portable JSON backup format for syncing between Firefox and Chrome.
 */
export interface ExportPayload {
  schemaVersion: number;
  exportedAt: string;
  source: 'gemini-idea-sorter';
  state: StorageState;
}

export function createDefaultStorageState(now = Date.now()): StorageState {
  return {
    schemaVersion: SCHEMA_VERSION,
    folders: [],
    chats: {},
    autoRules: [],
    updatedAt: now,
  };
}
