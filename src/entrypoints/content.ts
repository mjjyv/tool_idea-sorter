import { DomScanner, type ScanResult } from '../core/domScanner';

const LOG_PREFIX = '[Gemini Idea Sorter]';

function buildSnapshotSignature(result: ScanResult): string {
  return result.chats
    .map((chat) => `${chat.chatId}::${chat.title}::${chat.isActive ? '1' : '0'}`)
    .join('\n');
}

export default defineContentScript({
  matches: ['https://gemini.google.com/*'],
  runAt: 'document_idle',

  main(ctx) {
    let lastSignature = '';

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

        console.info(
          `${LOG_PREFIX} Scanned ${summary.length} conversations (${result.reason})`,
          summary,
        );
      },
    });

    scanner.start();

    ctx.onInvalidated(() => {
      scanner.stop();
    });
  },
});
