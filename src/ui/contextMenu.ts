import { COLOR_PRESETS, normalizeHexColor } from '../config/colors';
import { EXTENSION_ATTRS } from '../config/selectors';
import type { ScannedChat } from '../types/schema';

export interface ContextMenuOpenRequest {
  chat: ScannedChat;
  currentColor: string | null;
  x: number;
  y: number;
}

export interface ContextMenuCallbacks {
  onSelectColor: (chatId: string, color: string | null) => void | Promise<void>;
}

const VIEWPORT_MARGIN = 8;

/**
 * Minimalist floating menu triggered via right-click or hover dot button
 * on any Gemini conversation item.
 */
export class ChatContextMenu {
  private readonly callbacks: ContextMenuCallbacks;
  private menuEl: HTMLDivElement | null = null;
  private cleanupListeners: (() => void) | null = null;

  constructor(callbacks: ContextMenuCallbacks) {
    this.callbacks = callbacks;
  }

  public open(request: ContextMenuOpenRequest): void {
    this.close();

    const menu = document.createElement('div');
    menu.className = 'idea-sorter-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute(EXTENSION_ATTRS.ownedNode, 'true');

    // Header: truncated conversation title
    const header = document.createElement('div');
    header.className = 'idea-sorter-menu-header';
    header.textContent = request.chat.title || request.chat.chatId;
    header.title = request.chat.title || request.chat.chatId;
    menu.appendChild(header);

    // Section label
    const sectionLabel = document.createElement('div');
    sectionLabel.className = 'idea-sorter-menu-section-label';
    sectionLabel.textContent = 'Viền màu trái';
    menu.appendChild(sectionLabel);

    // Preset swatch grid
    const grid = document.createElement('div');
    grid.className = 'idea-sorter-swatch-grid';

    const activeColor = normalizeHexColor(request.currentColor);

    for (const preset of COLOR_PRESETS) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'idea-sorter-swatch';
      swatch.setAttribute('role', 'menuitemradio');
      swatch.setAttribute('aria-label', preset.name);
      swatch.setAttribute(
        'aria-checked',
        activeColor === preset.hex ? 'true' : 'false',
      );
      swatch.title = preset.name;
      swatch.style.backgroundColor = preset.hex;

      swatch.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        void this.callbacks.onSelectColor(request.chat.chatId, preset.hex);
        this.close();
      });

      grid.appendChild(swatch);
    }

    menu.appendChild(grid);

    // Actions footer: custom color picker + clear color
    const actions = document.createElement('div');
    actions.className = 'idea-sorter-menu-actions';

    const customLabel = document.createElement('label');
    customLabel.className = 'idea-sorter-menu-btn';
    customLabel.setAttribute('role', 'menuitem');

    const customText = document.createElement('span');
    customText.textContent = 'Màu tùy chỉnh...';
    customLabel.appendChild(customText);

    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.className = 'idea-sorter-color-input';
    colorInput.value = activeColor ?? COLOR_PRESETS[0].hex;
    colorInput.setAttribute('aria-label', 'Chọn màu tùy chỉnh');

    colorInput.addEventListener('input', () => {
      void this.callbacks.onSelectColor(request.chat.chatId, colorInput.value);
    });
    colorInput.addEventListener('change', () => {
      void this.callbacks.onSelectColor(request.chat.chatId, colorInput.value);
      this.close();
    });

    customLabel.appendChild(colorInput);
    actions.appendChild(customLabel);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'idea-sorter-menu-btn';
    clearBtn.setAttribute('role', 'menuitem');
    clearBtn.textContent = 'Xóa màu viền';
    clearBtn.disabled = !activeColor;
    clearBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      void this.callbacks.onSelectColor(request.chat.chatId, null);
      this.close();
    });

    actions.appendChild(clearBtn);
    menu.appendChild(actions);

    // Mount off-screen first, measure, and clamp inside viewport
    menu.style.left = `${request.x}px`;
    menu.style.top = `${request.y}px`;
    document.body.appendChild(menu);
    this.menuEl = menu;

    this.positionWithinViewport(menu, request.x, request.y);
    this.bindDismissListeners();
  }

  public close(): void {
    this.cleanupListeners?.();
    this.cleanupListeners = null;
    this.menuEl?.remove();
    this.menuEl = null;
  }

  public isOpen(): boolean {
    return this.menuEl !== null && this.menuEl.isConnected;
  }

  private positionWithinViewport(
    menu: HTMLDivElement,
    rawX: number,
    rawY: number,
  ): void {
    const rect = menu.getBoundingClientRect();
    const maxX = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - rect.width - VIEWPORT_MARGIN,
    );
    const maxY = Math.max(
      VIEWPORT_MARGIN,
      window.innerHeight - rect.height - VIEWPORT_MARGIN,
    );

    const clampedX = Math.min(Math.max(VIEWPORT_MARGIN, rawX), maxX);
    const clampedY = Math.min(Math.max(VIEWPORT_MARGIN, rawY), maxY);

    menu.style.left = `${clampedX}px`;
    menu.style.top = `${clampedY}px`;
  }

  private bindDismissListeners(): void {
    const onPointerDown = (event: Event) => {
      const target = event.target as Node | null;
      if (this.menuEl && target && this.menuEl.contains(target)) return;
      this.close();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        this.close();
      }
    };

    const onScrollOrResize = (event: Event) => {
      const target = event.target as Node | null;
      if (this.menuEl && target && this.menuEl.contains(target)) return;
      this.close();
    };

    // Defer pointer listener by one microtask so the opening click doesn't close immediately
    let active = false;
    const arm = () => {
      active = true;
    };
    queueMicrotask(arm);

    const guardedPointerDown = (event: Event) => {
      if (!active) return;
      onPointerDown(event);
    };

    document.addEventListener('mousedown', guardedPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    window.addEventListener('scroll', onScrollOrResize, {
      capture: true,
      passive: true,
    });

    this.cleanupListeners = () => {
      document.removeEventListener('mousedown', guardedPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }
}
