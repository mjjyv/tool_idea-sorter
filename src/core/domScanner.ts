import {
  EXTENSION_ATTRS,
  GEMINI_PATTERNS,
  GEMINI_SELECTORS,
} from '../config/selectors';
import type { ScannedChat } from '../types/schema';

export type ScanReason = 'initial' | 'mutation' | 'manual' | 'reattach';

export interface ScanResult {
  container: HTMLElement | null;
  chats: ScannedChat[];
  reason: ScanReason;
}

export interface DomScannerOptions {
  /** Debounce window (ms) for MutationObserver callbacks. Defaults to 150ms. */
  debounceMs?: number;
  /** Root node to search for Gemini's sidebar container. Defaults to document. */
  root?: ParentNode;
  /** Invoked whenever a scan completes. */
  onScan: (result: ScanResult) => void;
}

/**
 * Extracts a stable chatId from a Gemini conversation href.
 * Supports both default (/app/<id>) and multi-account (/u/0/app/<id>, /u/1/app/<id>) paths.
 */
export function extractChatIdFromHref(
  href: string | null | undefined,
): string | null {
  if (!href) return null;
  const match = GEMINI_PATTERNS.chatHrefRegex.exec(href);
  return match?.[1] ?? null;
}

/**
 * Fallback extractor for Gemini's data-conversation-id attribute (e.g. "c_427b0a44bd812088").
 */
export function extractChatIdFromAttribute(
  attrValue: string | null | undefined,
): string | null {
  if (!attrValue) return null;
  const trimmed = attrValue.trim();
  const match = GEMINI_PATTERNS.conversationAttrRegex.exec(trimmed);
  return match?.[1] ?? null;
}

/**
 * Resolves the stable chatId for a conversation DOM node.
 * Prefers href extraction per spec, with data-conversation-id as fallback.
 */
export function extractChatId(
  itemEl: Element,
  linkEl?: HTMLAnchorElement | null,
): string | null {
  const anchor =
    linkEl ??
    (itemEl.querySelector(GEMINI_SELECTORS.chatLink) as HTMLAnchorElement | null);

  const fromHref = extractChatIdFromHref(anchor?.getAttribute('href'));
  if (fromHref) return fromHref;

  return extractChatIdFromAttribute(itemEl.getAttribute('data-conversation-id'));
}

/**
 * Extracts the human-readable conversation title from a chat item.
 * Title is strictly display/auto-rule metadata and NEVER used as storage key.
 */
export function extractChatTitle(
  itemEl: Element,
  linkEl?: HTMLAnchorElement | null,
): string {
  const titleEl = itemEl.querySelector(GEMINI_SELECTORS.chatTitle);
  const titleText = titleEl?.textContent?.trim();
  if (titleText) return titleText;

  const anchor =
    linkEl ??
    (itemEl.querySelector(GEMINI_SELECTORS.chatLink) as HTMLAnchorElement | null);
  const ariaLabel = anchor?.getAttribute('aria-label')?.trim();
  return ariaLabel ?? '';
}

/**
 * Locates Gemini's native conversation list container (<mat-nav-list>).
 * Uses primary selectors first, with a resilient fallback walking up from any chat link.
 */
export function findChatListContainer(
  root: ParentNode = document,
): HTMLElement | null {
  const direct = root.querySelector(GEMINI_SELECTORS.chatListContainer);
  if (direct instanceof HTMLElement) return direct;

  const firstLink = root.querySelector(GEMINI_SELECTORS.chatLink);
  if (firstLink) {
    const fallbackContainer = firstLink.closest(
      'mat-nav-list, [role="navigation"]',
    );
    if (fallbackContainer instanceof HTMLElement) return fallbackContainer;
  }

  return null;
}

/**
 * Non-destructively scans all currently rendered conversation items inside a container.
 */
export function scanChatsInContainer(container: ParentNode): ScannedChat[] {
  let nodes: Element[] = Array.from(
    container.querySelectorAll(GEMINI_SELECTORS.chatItem),
  );

  // Fallback if Gemini changes data-test-id="conversation"
  if (nodes.length === 0) {
    const links = container.querySelectorAll(GEMINI_SELECTORS.chatLink);
    const resolved = new Set<Element>();
    for (const link of links) {
      const host = link.closest('gem-nav-list-item') ?? link;
      resolved.add(host);
    }
    nodes = Array.from(resolved);
  }

  const seen = new Set<string>();
  const chats: ScannedChat[] = [];

  let domIndex = 0;
  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) continue;

    const linkElement = (
      node.matches(GEMINI_SELECTORS.chatLink)
        ? node
        : node.querySelector(GEMINI_SELECTORS.chatLink)
    ) as HTMLAnchorElement | null;
    const chatId = extractChatId(node, linkElement);
    if (!chatId || seen.has(chatId)) continue;

    seen.add(chatId);

    if (node.getAttribute(EXTENSION_ATTRS.chatId) !== chatId) {
      node.setAttribute(EXTENSION_ATTRS.chatId, chatId);
    }

    const title = extractChatTitle(node, linkElement);
    const href = linkElement?.getAttribute('href') ?? '';
    const isActive = Boolean(
      linkElement &&
        (linkElement.classList.contains('is-active') ||
          linkElement.getAttribute('aria-current') === 'page'),
    );

    chats.push({
      chatId,
      title,
      href,
      element: node,
      linkElement,
      isActive,
      domIndex,
    });
    domIndex += 1;
  }

  return chats;
}

function isOwnedElement(node: Node | null): boolean {
  if (!node) return false;
  if (node instanceof Element) {
    return (
      node.hasAttribute(EXTENSION_ATTRS.ownedNode) ||
      Boolean(node.closest(`[${EXTENSION_ATTRS.ownedNode}]`))
    );
  }
  return Boolean(node.parentElement?.closest(`[${EXTENSION_ATTRS.ownedNode}]`));
}

function isRelevantMutation(mutation: MutationRecord): boolean {
  if (mutation.type === 'attributes') {
    const attr = mutation.attributeName ?? '';
    if (attr.startsWith('data-idea-sorter-')) return false;
    if (isOwnedElement(mutation.target)) return false;
    return true;
  }

  if (mutation.type === 'characterData') {
    return !isOwnedElement(mutation.target);
  }

  if (mutation.type === 'childList') {
    if (isOwnedElement(mutation.target)) return false;
    const nodes = [...mutation.addedNodes, ...mutation.removedNodes];
    if (nodes.length === 0) return false;
    return nodes.some((n) => !isOwnedElement(n));
  }

  return false;
}

/**
 * Observes Gemini's SPA sidebar and conversation list with debouncing (default 150ms)
 * to keep chat metadata synchronized across infinite scroll, new chats, renames,
 * deletions, and Angular re-renders.
 */
export class DomScanner {
  private readonly debounceMs: number;
  private readonly root: ParentNode;
  private readonly onScan: (result: ScanResult) => void;

  private listContainer: HTMLElement | null = null;
  private listObserver: MutationObserver | null = null;
  private rootObserver: MutationObserver | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private chats: ScannedChat[] = [];
  private running = false;

  constructor(options: DomScannerOptions) {
    this.debounceMs = options.debounceMs ?? 150;
    this.root = options.root ?? document;
    this.onScan = options.onScan;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;

    this.attachIfAvailable('initial');
    this.startRootObserver();
  }

  public stop(): void {
    this.running = false;
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.listObserver?.disconnect();
    this.listObserver = null;
    this.rootObserver?.disconnect();
    this.rootObserver = null;
    this.listContainer = null;
  }

  public rescan(): ScanResult {
    if (!this.listContainer || !this.listContainer.isConnected) {
      this.attachIfAvailable('reattach');
    }
    return this.executeScan('manual');
  }

  public getListContainer(): HTMLElement | null {
    return this.listContainer && this.listContainer.isConnected
      ? this.listContainer
      : null;
  }

  public getChats(): ScannedChat[] {
    return this.chats;
  }

  private startRootObserver(): void {
    const observeTarget =
      this.root instanceof Document
        ? this.root.body ?? this.root.documentElement
        : this.root;

    if (!observeTarget) return;

    this.rootObserver = new MutationObserver(() => {
      if (!this.running) return;
      if (this.listContainer && this.listContainer.isConnected) return;
      this.attachIfAvailable('reattach');
    });

    this.rootObserver.observe(observeTarget, {
      childList: true,
      subtree: true,
    });
  }

  private attachIfAvailable(reason: 'initial' | 'reattach'): void {
    const container = findChatListContainer(this.root);
    if (!container) return;

    if (this.listContainer === container && this.listObserver) {
      return;
    }

    this.listObserver?.disconnect();
    this.listContainer = container;

    this.listObserver = new MutationObserver((mutations) => {
      if (!this.running) return;
      if (!mutations.some(isRelevantMutation)) return;
      this.scheduleScan('mutation');
    });

    this.listObserver.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href', 'aria-label', 'data-conversation-id', 'class'],
    });

    this.executeScan(reason);
  }

  private scheduleScan(reason: ScanReason): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      if (!this.running) return;
      this.executeScan(reason);
    }, this.debounceMs);
  }

  private executeScan(reason: ScanReason): ScanResult {
    const activeContainer = this.getListContainer();
    const chats = activeContainer ? scanChatsInContainer(activeContainer) : [];
    this.chats = chats;

    const result: ScanResult = {
      container: activeContainer,
      chats,
      reason,
    };

    this.onScan(result);
    return result;
  }
}
