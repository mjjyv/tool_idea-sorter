import { EXTENSION_ATTRS } from '../config/selectors';
import type { Folder, ScannedChat, StorageState } from '../types/schema';
import {
  createOrUpdateFolderHeader,
  createOrUpdateUncategorizedHeader,
  FOLDER_ID_ATTR,
  UNCATEGORIZED_HEADER_ATTR,
  type FolderHeaderCallbacks,
} from '../ui/folderHeader';

export const LAYOUT_ATTR = 'data-idea-sorter-layout';
export const COLLAPSED_ATTR = 'data-idea-sorter-collapsed';
export const IN_FOLDER_ATTR = 'data-idea-sorter-in-folder';

/**
 * CSS `order` stride per folder band (supports up to 9,999 chats per folder).
 */
export const ORDER_STRIDE = 10000;

export interface FlatListLayoutOptions {
  container: HTMLElement | null;
  chats: readonly ScannedChat[];
  state: StorageState;
  folderCallbacks: FolderHeaderCallbacks;
}

function getSortedFolders(folders: readonly Folder[]): Folder[] {
  return [...folders].sort((a, b) => {
    const orderDiff = a.order - b.order;
    if (orderDiff !== 0) return orderDiff;
    return a.createdAt - b.createdAt;
  });
}

/**
 * Applies the Non-Destructive Flat-List layout directly inside Gemini's <mat-nav-list>.
 *
 * Guardrails:
 * - NEVER moves or re-parents Gemini's native <gem-nav-list-item> or <mat-menu> nodes.
 * - Inserts Folder Header elements strictly as siblings marked data-idea-sorter-owned="true".
 * - Uses CSS `order` to group chats beneath their Folder Header and `display: none !important`
 *   (via data-idea-sorter-collapsed="true") when a folder is collapsed.
 */
export function applyFlatListLayout({
  container,
  chats,
  state,
  folderCallbacks,
}: FlatListLayoutOptions): void {
  if (!container || !container.isConnected) return;

  const sortedFolders = getSortedFolders(state.folders);

  if (sortedFolders.length === 0) {
    cleanupFlatListLayout(container, chats);
    return;
  }

  if (container.getAttribute(LAYOUT_ATTR) !== 'flat-list') {
    container.setAttribute(LAYOUT_ATTR, 'flat-list');
  }

  // Index folders for O(1) lookup
  const folderIndexMap = new Map<string, number>();
  const folderCounts = new Map<string, number>();
  sortedFolders.forEach((folder, idx) => {
    folderIndexMap.set(folder.id, idx);
    folderCounts.set(folder.id, 0);
  });

  // Compute CSS order & visibility for each native chat item without re-parenting
  let uncategorizedCount = 0;
  const uncategorizedBaseOrder = (sortedFolders.length + 1) * ORDER_STRIDE;

  for (const chat of chats) {
    const assignedFolderId = state.chats[chat.chatId]?.folderId ?? null;
    const folderIndex =
      assignedFolderId !== null ? folderIndexMap.get(assignedFolderId) : undefined;

    if (folderIndex !== undefined) {
      const folder = sortedFolders[folderIndex];
      folderCounts.set(folder.id, (folderCounts.get(folder.id) ?? 0) + 1);

      const chatOrder = String((folderIndex + 1) * ORDER_STRIDE + 1 + chat.domIndex);
      if (chat.element.style.order !== chatOrder) {
        chat.element.style.order = chatOrder;
      }
      if (chat.element.getAttribute(IN_FOLDER_ATTR) !== 'true') {
        chat.element.setAttribute(IN_FOLDER_ATTR, 'true');
      }

      if (folder.collapsed) {
        if (chat.element.getAttribute(COLLAPSED_ATTR) !== 'true') {
          chat.element.setAttribute(COLLAPSED_ATTR, 'true');
        }
      } else if (chat.element.hasAttribute(COLLAPSED_ATTR)) {
        chat.element.removeAttribute(COLLAPSED_ATTR);
      }
    } else {
      uncategorizedCount += 1;
      const chatOrder = String(uncategorizedBaseOrder + 1 + chat.domIndex);
      if (chat.element.style.order !== chatOrder) {
        chat.element.style.order = chatOrder;
      }
      if (chat.element.hasAttribute(IN_FOLDER_ATTR)) {
        chat.element.removeAttribute(IN_FOLDER_ATTR);
      }
      if (chat.element.hasAttribute(COLLAPSED_ATTR)) {
        chat.element.removeAttribute(COLLAPSED_ATTR);
      }
    }
  }

  // Reconcile sibling Folder Header nodes inside container
  const existingHeaders = new Map<string, HTMLDivElement>();
  let existingUncategorized: HTMLDivElement | null = null;

  for (const child of Array.from(container.children)) {
    if (!(child instanceof HTMLDivElement)) continue;
    if (child.getAttribute(EXTENSION_ATTRS.ownedNode) !== 'true') continue;

    const fId = child.getAttribute(FOLDER_ID_ATTR);
    if (fId) {
      existingHeaders.set(fId, child);
      continue;
    }

    if (child.getAttribute(UNCATEGORIZED_HEADER_ATTR) === 'true') {
      existingUncategorized = child;
    }
  }

  const activeFolderIds = new Set<string>();
  sortedFolders.forEach((folder, idx) => {
    activeFolderIds.add(folder.id);
    const existing = existingHeaders.get(folder.id) ?? null;
    const headerEl = createOrUpdateFolderHeader(
      existing,
      folder,
      folderCounts.get(folder.id) ?? 0,
      folderCallbacks,
    );

    const headerOrder = String((idx + 1) * ORDER_STRIDE);
    if (headerEl.style.order !== headerOrder) {
      headerEl.style.order = headerOrder;
    }

    if (!existing) {
      container.appendChild(headerEl);
    }
  });

  // Remove headers for deleted folders
  for (const [fId, headerEl] of existingHeaders.entries()) {
    if (!activeFolderIds.has(fId)) {
      headerEl.remove();
    }
  }

  // Reconcile optional subtle "Chưa phân loại" divider when uncategorized chats exist
  if (uncategorizedCount > 0) {
    const uncatEl = createOrUpdateUncategorizedHeader(
      existingUncategorized,
      uncategorizedCount,
    );
    const dividerOrder = String(uncategorizedBaseOrder);
    if (uncatEl.style.order !== dividerOrder) {
      uncatEl.style.order = dividerOrder;
    }
    if (!existingUncategorized) {
      container.appendChild(uncatEl);
    }
  } else if (existingUncategorized) {
    existingUncategorized.remove();
  }
}

/**
 * Restores Gemini's list container and chat items back to natural ordering and
 * removes all extension-injected sibling headers.
 */
export function cleanupFlatListLayout(
  container: HTMLElement | null,
  chats?: readonly ScannedChat[],
): void {
  if (container) {
    container.removeAttribute(LAYOUT_ATTR);
    for (const child of Array.from(container.children)) {
      if (child.getAttribute(EXTENSION_ATTRS.ownedNode) === 'true') {
        child.remove();
      }
    }
  }

  const items = chats
    ? chats.map((c) => c.element)
    : container
      ? Array.from(
          container.querySelectorAll(`[${EXTENSION_ATTRS.chatId}]`),
        ).filter((el): el is HTMLElement => el instanceof HTMLElement)
      : [];

  for (const el of items) {
    el.style.removeProperty('order');
    el.removeAttribute(COLLAPSED_ATTR);
    el.removeAttribute(IN_FOLDER_ATTR);
  }
}
