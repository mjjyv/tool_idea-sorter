import { EXTENSION_ATTRS } from '../config/selectors';
import type { Folder } from '../types/schema';

export const FOLDER_HEADER_CLASS = 'idea-sorter-folder-header';
export const FOLDER_ID_ATTR = 'data-idea-sorter-folder-id';
export const UNCATEGORIZED_HEADER_ATTR = 'data-idea-sorter-uncategorized-header';

export interface FolderHeaderCallbacks {
  onToggleCollapse: (folderId: string) => void;
  onEditFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
}

function createSvgIcon(pathD: string, viewBox = '0 0 24 24'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', pathD);
  svg.appendChild(path);
  return svg;
}

/**
 * Creates or updates an inline Folder Header sibling element rendered directly
 * inside Gemini's <mat-nav-list> container (Non-Destructive Flat-List).
 */
export function createOrUpdateFolderHeader(
  existingEl: HTMLDivElement | null,
  folder: Folder,
  chatCount: number,
  callbacks: FolderHeaderCallbacks,
): HTMLDivElement {
  let header = existingEl;

  if (!header) {
    header = document.createElement('div');
    header.className = FOLDER_HEADER_CLASS;
    header.setAttribute('role', 'button');
    header.tabIndex = 0;
    header.setAttribute(EXTENSION_ATTRS.ownedNode, 'true');
    header.setAttribute(FOLDER_ID_ATTR, folder.id);

    const chevron = document.createElement('span');
    chevron.className = 'idea-sorter-folder-chevron';
    chevron.appendChild(createSvgIcon('M9 18l6-6-6-6'));
    header.appendChild(chevron);

    const colorDot = document.createElement('span');
    colorDot.className = 'idea-sorter-folder-dot';
    colorDot.setAttribute('aria-hidden', 'true');
    header.appendChild(colorDot);

    const nameEl = document.createElement('span');
    nameEl.className = 'idea-sorter-folder-name';
    header.appendChild(nameEl);

    const countEl = document.createElement('span');
    countEl.className = 'idea-sorter-folder-count';
    header.appendChild(countEl);

    const actions = document.createElement('span');
    actions.className = 'idea-sorter-folder-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'idea-sorter-folder-action-btn';
    editBtn.setAttribute('data-action', 'edit');
    editBtn.setAttribute('aria-label', 'Sửa thư mục');
    editBtn.title = 'Sửa thư mục';
    editBtn.appendChild(
      createSvgIcon('M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'),
    );
    actions.appendChild(editBtn);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'idea-sorter-folder-action-btn';
    deleteBtn.setAttribute('data-action', 'delete');
    deleteBtn.setAttribute('aria-label', 'Xóa thư mục');
    deleteBtn.title = 'Xóa thư mục';
    deleteBtn.appendChild(
      createSvgIcon('M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6'),
    );
    actions.appendChild(deleteBtn);

    header.appendChild(actions);
  }

  header.setAttribute(FOLDER_ID_ATTR, folder.id);
  header.setAttribute('aria-expanded', folder.collapsed ? 'false' : 'true');
  header.setAttribute('data-collapsed', folder.collapsed ? 'true' : 'false');
  header.style.setProperty('--idea-sorter-folder-color', folder.color);

  const nameEl = header.querySelector('.idea-sorter-folder-name');
  if (nameEl && nameEl.textContent !== folder.name) {
    nameEl.textContent = folder.name;
    (nameEl as HTMLElement).title = folder.name;
  }

  const countEl = header.querySelector('.idea-sorter-folder-count');
  const countText = String(chatCount);
  if (countEl && countEl.textContent !== countText) {
    countEl.textContent = countText;
  }

  header.onclick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (target?.closest('.idea-sorter-folder-action-btn')) return;
    event.preventDefault();
    event.stopPropagation();
    callbacks.onToggleCollapse(folder.id);
  };

  header.onkeydown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      callbacks.onToggleCollapse(folder.id);
    }
  };

  const editBtn = header.querySelector(
    'button[data-action="edit"]',
  ) as HTMLButtonElement | null;
  if (editBtn) {
    editBtn.onclick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      callbacks.onEditFolder(folder);
    };
  }

  const deleteBtn = header.querySelector(
    'button[data-action="delete"]',
  ) as HTMLButtonElement | null;
  if (deleteBtn) {
    deleteBtn.onclick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      callbacks.onDeleteFolder(folder);
    };
  }

  return header;
}

/**
 * Subtle flat-list divider shown above uncategorized chats when at least 1 folder exists.
 */
export function createOrUpdateUncategorizedHeader(
  existingEl: HTMLDivElement | null,
  count: number,
): HTMLDivElement {
  let el = existingEl;
  if (!el) {
    el = document.createElement('div');
    el.className = 'idea-sorter-uncategorized-header';
    el.setAttribute(EXTENSION_ATTRS.ownedNode, 'true');
    el.setAttribute(UNCATEGORIZED_HEADER_ATTR, 'true');

    const label = document.createElement('span');
    label.className = 'idea-sorter-uncategorized-label';
    label.textContent = 'Chưa phân loại';
    el.appendChild(label);

    const countEl = document.createElement('span');
    countEl.className = 'idea-sorter-folder-count';
    el.appendChild(countEl);
  }

  const countEl = el.querySelector('.idea-sorter-folder-count');
  const text = String(count);
  if (countEl && countEl.textContent !== text) {
    countEl.textContent = text;
  }

  return el;
}
