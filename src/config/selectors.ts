/**
 * Centralized CSS selectors & regex patterns for Gemini Web (https://gemini.google.com/*).
 * Derived from real DOM snapshots in references/DOM01.html and references/DOM02.html.
 *
 * Guardrail: NEVER hardcode Gemini DOM selectors outside this file so UI changes
 * from Google can be patched in one place.
 */
export const GEMINI_SELECTORS = {
  /** Expandable section "Tất cả" wrapping all conversations */
  chatsSection:
    'expandable-section[data-test-id="chats-expandable-section"], expandable-section[storagekey="chats"]',

  /** Header row of the "Tất cả" expandable section */
  chatsHeaderRow: '.expandable-section-header-row',

  /** Toggle button for expanding/collapsing "Tất cả" */
  chatsHeaderToggle:
    'button.expandable-section-header[aria-controls="sidenav-section-content-chats"]',

  /** Header action bar beside the native filter icon in "Tất cả" */
  chatsHeaderActions:
    'expandable-section[data-test-id="chats-expandable-section"] .chats-header-actions, expandable-section[storagekey="chats"] .chats-header-actions, .expandable-section-header-actions .chats-header-actions',

  /** Native Gemini filter button (filter_alt) */
  filterButton:
    'gem-icon-button.conversation-filter-button, gem-icon-button[fonticonname="filter_alt"]',

  /** Content wrapper of the "Tất cả" section */
  chatsSectionContent: '#sidenav-section-content-chats',

  /** Conversations list component */
  conversationsWrapper: 'conversations-list[data-test-id="all-conversations"]',

  /**
   * Flex list container (<mat-nav-list>) directly containing <gem-nav-list-item>
   * and sibling <mat-menu> nodes managed by Angular.
   */
  chatListContainer:
    'conversations-list[data-test-id="all-conversations"] mat-nav-list.gds-sidenav-list, #sidenav-section-content-chats mat-nav-list, conversations-list mat-nav-list',

  /** Individual conversation item (direct child of chatListContainer) */
  chatItem: 'gem-nav-list-item[data-test-id="conversation"]',

  /** Anchor tag inside a conversation item holding /app/<id> or /gem/<gemId>/<id> */
  chatLink:
    'a.gem-nav-list-item[href*="/app/"], a.gem-nav-list-item[href*="/gem/"], a[href*="/app/"], a[href*="/gem/"]',

  /** Visible title element inside a conversation item */
  chatTitle: '.title-text',

  /** Native trailing actions wrapper shown on hover (contains native 3-dot button) */
  nativeHoverActions: '.hovered-trailing-content',

  /** Native 3-dot conversation menu button */
  nativeActionsButton: 'gem-icon-button[data-test-id="actions-menu-button"]',
} as const;

export const GEMINI_PATTERNS = {
  /**
   * Matches stable chat IDs from default (/app/<id>), multi-account (/u/0/app/<id>),
   * and Gem conversation (/gem/<gemId>/<id>, /u/0/gem/<gemId>/<id>) URLs.
   */
  chatHrefRegex: /\/(?:app|gem\/[a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)/,

  /**
   * Fallback parser for Gemini's data-conversation-id attribute (e.g. "c_427b0a44bd812088").
   */
  conversationAttrRegex: /^(?:c_)?([a-zA-Z0-9_-]+)$/,
} as const;

export const EXTENSION_ATTRS = {
  /** Marks DOM nodes created by this extension so MutationObserver ignores them */
  ownedNode: 'data-idea-sorter-owned',

  /** Caches the resolved stable chatId on each scanned conversation item */
  chatId: 'data-idea-sorter-chat-id',
} as const;
