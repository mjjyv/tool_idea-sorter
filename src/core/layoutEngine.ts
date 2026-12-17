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

export interface FlatListLayoutSummary {
  collapsedChatCount: number;
  uncategorizedCount: number;
}

function getSortedFolders(folders: readonly Folder[]): Folder[] {
  return [...folders].sort((a, b) => {
    const orderDiff = a.order - b.order;
    if (orderDiff !== 0) return orderDiff;
    return a.createdAt - b.createdAt;
  });
}

function insertHeaderAtStart(
  container: HTMLElement,
  headerEl: HTMLElement,
): void {
  // Insert extension-owned sibling headers at the beginning so Gemini's own
  // trailing <gem-nav-list-item> and Angular anchors remain untouched at the tail.
  if (container.firstChild) {
    container.insertBefore(headerEl, container.firstChild);
  } else {
    container.appendChild(headerEl);
  }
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
}: FlatListLayoutOptions): FlatListLayoutSummary {
  if (!container || !container.isConnected) {
    return { collapsedChatCount: 0, uncategorizedCount: 0 };
  }

  const sortedFolders = getSortedFolders(state.folders);

  if (sortedFolders.length === 0) {
    cleanupFlatListLayout(container, chats);
    return { collapsedChatCount: 0, uncategorizedCount: chats.length };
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
  let collapsedChatCount = 0;
  const collapsedElements = new Set<HTMLElement>();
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
        collapsedChatCount += 1;
        collapsedElements.add(chat.element);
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

  // Sweep any recycled/stale element in container that still carries COLLAPSED_ATTR
  // so no uncategorized or reassigned conversation can ever remain hidden.
  for (const child of Array.from(container.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.getAttribute(EXTENSION_ATTRS.ownedNode) === 'true') continue;
    if (child.hasAttribute(COLLAPSED_ATTR) && !collapsedElements.has(child)) {
      child.removeAttribute(COLLAPSED_ATTR);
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
      insertHeaderAtStart(container, headerEl);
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
      insertHeaderAtStart(container, uncatEl);
    }
  } else if (existingUncategorized) {
    existingUncategorized.remove();
  }

  return { collapsedChatCount, uncategorizedCount };
}

/**
 * Finds all scrollable sidebar ancestors that may drive Gemini's infinite-scroll pagination.
 */
export function findScrollableSidebarAncestors(
  container: HTMLElement | null,
): HTMLElement[] {
  const result: HTMLElement[] = [];
  let cur = container?.parentElement ?? null;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const tag = cur.tagName.toLowerCase();
    const overflowY = window.getComputedStyle(cur).overflowY;
    if (
      tag === 'infinite-scroller' ||
      overflowY === 'auto' ||
      overflowY === 'scroll' ||
      overflowY === 'overlay'
    ) {
      result.push(cur);
    }
    cur = cur.parentElement;
  }
  return result;
}

/**
 * Prevents infinite-scroll starvation when collapsed folders shrink the sidebar
 * below viewport height (leaving no scrollbar for the user to trigger page 2+).
 * Rate-limited and stops automatically once history stops growing or overflow resumes.
 */
export class SidebarPaginationGuard {
  private readonly cooldownMs: number;
  private readonly maxStallPulses: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastChatCount = -1;
  private stallCount = 0;

  constructor(options?: { cooldownMs?: number; maxStallPulses?: number }) {
    this.cooldownMs = options?.cooldownMs ?? 500;
    this.maxStallPulses = options?.maxStallPulses ?? 3;
  }

  public reset(): void {
    this.clearTimer();
    this.lastChatCount = -1;
    this.stallCount = 0;
  }

  public stop(): void {
    this.clearTimer();
  }

  public check(
    container: HTMLElement | null,
    collapsedChatCount: number,
    totalChatCount: number,
  ): void {
    if (!container || !container.isConnected || collapsedChatCount === 0) {
      this.clearTimer();
      return;
    }

    if (totalChatCount > this.lastChatCount) {
      this.lastChatCount = totalChatCount;
      this.stallCount = 0;
    } else if (this.stallCount >= this.maxStallPulses) {
      return;
    }

    if (this.timer !== null) return;

    this.timer = setTimeout(() => {
      this.timer = null;
      if (!container.isConnected) return;

      const scrollers = findScrollableSidebarAncestors(container);
      const activeScrollers = scrollers.filter((el) => el.clientHeight > 0);
      if (activeScrollers.length === 0) return;

      // When collapsed folders leave the sidebar shorter than (or barely at) viewport height,
      // nudge Gemini's native scroll pagination listeners so older uncategorized chats still load.
      const starvedScrollers = activeScrollers.filter(
        (el) => el.scrollHeight <= el.clientHeight + 120,
      );
      if (starvedScrollers.length === 0) {
        this.stallCount = 0;
        return;
      }

      this.stallCount += 1;
      for (const scroller of starvedScrollers) {
        scroller.dispatchEvent(new Event('scroll', { bubbles: false }));
      }
      window.dispatchEvent(new Event('resize'));

      // Schedule a follow-up check in case Gemini's scroller finishes hydrating slightly later
      if (this.stallCount < this.maxStallPulses) {
        this.check(container, collapsedChatCount, this.lastChatCount);
      }
    }, this.cooldownMs);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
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
