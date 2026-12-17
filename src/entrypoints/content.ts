import { DomScanner, type ScanResult } from '../core/domScanner';

const LOG_PREFIX = '[Gemini Idea Sorter]';

function buildSnapshotSignature(result: ScanResult): string {
  const containerStatus = result.container ? 'mounted' : 'missing';
  const items = result.chats
    .map((chat) => `${chat.chatId}::${chat.title}::${chat.isActive ? '1' : '0'}`)
    .join('\n');
  return `${containerStatus}|${items}`;
}

export default defineContentScript({
  matches: ['https://gemini.google.com/*'],
  runAt: 'document_idle',

  main(ctx) {
    let lastSignature: string | null = null;

    document.documentElement.setAttribute('data-idea-sorter-active', 'phase-1');
    console.log(`${LOG_PREFIX} Loaded on ${window.location.href}`);

    const scanner = new DomScanner({
      debounceMs: 150,
      onScan: (result) => {
        const signature = buildSnapshotSignature(result);
        if (signature === lastSignature) return;
        lastSignature = signature;

        const summary = result.chats.map(({ chatId, title }) => ({
          chatId,
          title,
        }));

        console.log(
          `${LOG_PREFIX} Scanned ${summary.length} conversations (${result.reason})`,
          summary,
        );
      },
    });

    scanner.start();

    // Rescan on SPA route transitions (/app -> /app/<ID> -> /u/0/app/<ID>)
    ctx.addEventListener(window, 'wxt:locationchange', () => {
      scanner.rescan();
    });

    ctx.onInvalidated(() => {
      scanner.stop();
      document.documentElement.removeAttribute('data-idea-sorter-active');
    });
  },
});
