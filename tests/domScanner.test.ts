import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DomScanner,
  extractChatIdFromAttribute,
  extractChatIdFromHref,
  findChatListContainer,
  scanChatsInContainer,
  type ScanResult,
} from '../src/core/domScanner';
import { EXTENSION_ATTRS } from '../src/config/selectors';

const DOM02_HTML = readFileSync(
  resolve(__dirname, '../references/DOM02.html'),
  'utf-8',
);

describe('ID extraction', () => {
  it('extracts stable chatId from default and multi-account hrefs', () => {
    expect(extractChatIdFromHref('/app/427b0a44bd812088')).toBe(
      '427b0a44bd812088',
    );
    expect(extractChatIdFromHref('/u/0/app/713c13a82cd96262')).toBe(
      '713c13a82cd96262',
    );
    expect(extractChatIdFromHref('/u/2/app/abc_123-XYZ?hl=vi')).toBe(
      'abc_123-XYZ',
    );
    expect(
      extractChatIdFromHref('https://gemini.google.com/u/1/app/deadbeef01'),
    ).toBe('deadbeef01');
    expect(extractChatIdFromHref('/gem/gem_abc123/chat_998877')).toBe(
      'chat_998877',
    );
    expect(extractChatIdFromHref('/u/0/gem/gem_abc123/chat_445566')).toBe(
      'chat_445566',
    );
    expect(extractChatIdFromHref('/scheduled')).toBeNull();
    expect(extractChatIdFromHref(null)).toBeNull();
  });

  it('extracts fallback chatId from data-conversation-id attribute', () => {
    expect(extractChatIdFromAttribute('c_427b0a44bd812088')).toBe(
      '427b0a44bd812088',
    );
    expect(extractChatIdFromAttribute('427b0a44bd812088')).toBe(
      '427b0a44bd812088',
    );
    expect(extractChatIdFromAttribute('')).toBeNull();
  });
});

describe('Real Gemini DOM02.html scanning', () => {
  beforeEach(() => {
    document.body.innerHTML = DOM02_HTML;
  });

  it('locates chatListContainer and scans all 33 real conversations without touching mat-menu siblings', () => {
    const container = findChatListContainer(document);
    expect(container).not.toBeNull();
    expect(container?.tagName).toBe('MAT-NAV-LIST');
    expect(container?.children.length).toBe(66);

    const chats = scanChatsInContainer(container!);
    expect(chats).toHaveLength(33);

    expect(chats[0]).toMatchObject({
      chatId: '427b0a44bd812088',
      title: 'Xây dựng extension quản lý chat',
      href: '/app/427b0a44bd812088',
      isActive: true,
      domIndex: 0,
    });

    expect(chats[7]).toMatchObject({
      chatId: '1aab4cd8ca91ed4c',
      title: 'agent-Điều phối Tác tử AI',
      isActive: false,
    });

    expect(chats[32]).toMatchObject({
      chatId: 'd8668ad13e857c88',
      title: 'animation-Nhánh • Tổng Quan Animation',
    });

    // Non-destructive verification: container child count remains 66 (33 items + 33 mat-menu)
    expect(container?.children.length).toBe(66);
  });

  it('debounces MutationObserver updates on infinite scroll, renames, and ignores extension-owned nodes', async () => {
    const flushObserver = () =>
      new Promise<void>((resolve) => setTimeout(resolve, 10));
    const waitDebounce = () =>
      new Promise<void>((resolve) => setTimeout(resolve, 60));

    const results: ScanResult[] = [];
    const scanner = new DomScanner({
      debounceMs: 35,
      root: document,
      onScan: (res) => results.push(res),
    });

    scanner.start();
    expect(results).toHaveLength(1);
    expect(results[0].chats).toHaveLength(33);

    const container = scanner.getListContainer()!;

    // 1. Extension-owned sibling (e.g. future Folder Header) should NOT trigger a rescan
    const ownedHeader = document.createElement('div');
    ownedHeader.setAttribute(EXTENSION_ATTRS.ownedNode, 'true');
    ownedHeader.textContent = 'PKM Folder';
    container.appendChild(ownedHeader);

    await waitDebounce();
    expect(results).toHaveLength(1);

    // 2. Simulate infinite scroll appending multiple new multi-account conversation items rapidly
    const newItem1 = document.createElement('gem-nav-list-item');
    newItem1.setAttribute('data-test-id', 'conversation');
    newItem1.setAttribute('data-conversation-id', 'c_newchat999');
    newItem1.innerHTML =
      '<a class="gem-nav-list-item" href="/u/1/app/newchat999" aria-label="pkm-New Infinite Scroll Chat"><span class="title-text">pkm-New Infinite Scroll Chat</span></a>';
    container.appendChild(newItem1);

    const newItem2 = document.createElement('gem-nav-list-item');
    newItem2.setAttribute('data-test-id', 'conversation');
    newItem2.setAttribute('data-conversation-id', 'c_newchat1000');
    newItem2.innerHTML =
      '<a class="gem-nav-list-item" href="/u/0/app/newchat1000" aria-label="agent-Second Batched Chat"><span class="title-text">agent-Second Batched Chat</span></a>';
    container.appendChild(newItem2);

    // Before debounce window expires, no extra scan should have fired yet
    await flushObserver();
    expect(results).toHaveLength(1);

    // After debounce window, both mutations collapse into 1 single scan
    await waitDebounce();
    expect(results).toHaveLength(2);
    expect(results[1].chats).toHaveLength(35);
    expect(results[1].chats[33]).toMatchObject({
      chatId: 'newchat999',
      title: 'pkm-New Infinite Scroll Chat',
      href: '/u/1/app/newchat999',
    });
    expect(results[1].chats[34]).toMatchObject({
      chatId: 'newchat1000',
      title: 'agent-Second Batched Chat',
      href: '/u/0/app/newchat1000',
    });

    // 3. Simulate renaming an existing conversation
    const titleSpan = newItem1.querySelector('.title-text')!;
    titleSpan.textContent = 'agent-Renamed Chat';
    await waitDebounce();

    expect(results).toHaveLength(3);
    expect(results[2].chats[33].title).toBe('agent-Renamed Chat');

    scanner.stop();
  });

  it('automatically re-attaches when sidebar container mounts asynchronously (SPA boot)', async () => {
    document.body.innerHTML = '<div id="app-root"></div>';

    const results: ScanResult[] = [];
    const scanner = new DomScanner({
      debounceMs: 35,
      root: document,
      onScan: (res) => results.push(res),
    });

    scanner.start();
    expect(results).toHaveLength(0);

    // Mount Gemini sidebar asynchronously
    document.getElementById('app-root')!.innerHTML = DOM02_HTML;
    await new Promise<void>((resolve) => setTimeout(resolve, 20));

    expect(results).toHaveLength(1);
    expect(results[0].reason).toBe('reattach');
    expect(results[0].chats).toHaveLength(33);

    scanner.stop();
  });

  it('falls back to link-based container and item scanning if data-test-id attributes change', () => {
    document.body.innerHTML = `
      <mat-nav-list role="navigation">
        <gem-nav-list-item>
          <a href="/app/fallback123" aria-label="Fallback Chat 1">
            <span class="title-text">Fallback Chat 1</span>
          </a>
        </gem-nav-list-item>
        <gem-nav-list-item>
          <a href="/u/1/app/fallback456" aria-label="Fallback Chat 2">
            <span class="title-text">Fallback Chat 2</span>
          </a>
        </gem-nav-list-item>
      </mat-nav-list>
    `;

    const container = findChatListContainer(document);
    expect(container).not.toBeNull();
    const chats = scanChatsInContainer(container!);
    expect(chats).toHaveLength(2);
    expect(chats[0]).toMatchObject({
      chatId: 'fallback123',
      title: 'Fallback Chat 1',
    });
    expect(chats[1]).toMatchObject({
      chatId: 'fallback456',
      title: 'Fallback Chat 2',
    });
  });
});
