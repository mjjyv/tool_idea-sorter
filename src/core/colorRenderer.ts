import { EXTENSION_ATTRS } from '../config/selectors';
import { resolveChatColor } from '../storage/store';
import type { ScannedChat, StorageState } from '../types/schema';

export const COLOR_ATTR = 'data-idea-sorter-color';
export const DOT_BUTTON_CLASS = 'idea-sorter-dot-btn';

export interface ColorRenderOptions {
  chats: ScannedChat[];
  state: StorageState;
  onDotClick: (chat: ScannedChat, anchorRect: DOMRect) => void;
}

/**
 * Applies left-border colors and ensures a tiny non-obstructive hover dot button
 * exists on each scanned Gemini conversation item.
 *
 * Non-destructive: never modifies Gemini's class list or re-parents Angular nodes.
 */
export function renderChatColors({
  chats,
  state,
  onDotClick,
}: ColorRenderOptions): void {
  for (const chat of chats) {
    const color = resolveChatColor(state, chat.chatId);
    applyBorderColor(chat.element, color);
    ensureHoverDotButton(chat, color, onDotClick);
  }
}

export function applyBorderColor(
  element: HTMLElement,
  color: string | null,
): void {
  if (color) {
    if (element.getAttribute(COLOR_ATTR) !== color) {
      element.setAttribute(COLOR_ATTR, color);
    }
    if (element.style.getPropertyValue('--idea-sorter-color') !== color) {
      element.style.setProperty('--idea-sorter-color', color);
    }
  } else {
    if (element.hasAttribute(COLOR_ATTR)) {
      element.removeAttribute(COLOR_ATTR);
    }
    if (element.style.getPropertyValue('--idea-sorter-color')) {
      element.style.removeProperty('--idea-sorter-color');
    }
  }
}

function ensureHoverDotButton(
  chat: ScannedChat,
  color: string | null,
  onDotClick: (chat: ScannedChat, anchorRect: DOMRect) => void,
): void {
  let btn = Array.from(chat.element.children).find(
    (child): child is HTMLButtonElement =>
      child instanceof HTMLButtonElement &&
      child.classList.contains(DOT_BUTTON_CLASS) &&
      child.getAttribute(EXTENSION_ATTRS.ownedNode) === 'true',
  );

  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = DOT_BUTTON_CLASS;
    btn.setAttribute(EXTENSION_ATTRS.ownedNode, 'true');
    btn.setAttribute('aria-label', 'Gắn màu viền trái');
    btn.title = 'Gắn màu viền trái';

    const dot = document.createElement('span');
    dot.className = 'idea-sorter-dot-indicator';
    dot.setAttribute('aria-hidden', 'true');
    btn.appendChild(dot);

    chat.element.appendChild(btn);
  }

  // Keep click handler bound to the latest ScannedChat snapshot (e.g., updated title)
  btn.onclick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onDotClick(chat, btn!.getBoundingClientRect());
  };

  if (color) {
    btn.setAttribute('data-has-color', 'true');
    btn.style.setProperty('--idea-sorter-dot-color', color);
  } else {
    btn.removeAttribute('data-has-color');
    btn.style.removeProperty('--idea-sorter-dot-color');
  }
}

/**
 * Cleans up all extension-injected color attributes and hover dot buttons.
 */
export function cleanupChatColors(root: ParentNode = document): void {
  const buttons = root.querySelectorAll(
    `button.${DOT_BUTTON_CLASS}[${EXTENSION_ATTRS.ownedNode}="true"]`,
  );
  for (const btn of buttons) {
    btn.remove();
  }

  const tagged = root.querySelectorAll(`[${COLOR_ATTR}]`);
  for (const el of tagged) {
    if (el instanceof HTMLElement) {
      el.removeAttribute(COLOR_ATTR);
      el.style.removeProperty('--idea-sorter-color');
    }
  }
}
