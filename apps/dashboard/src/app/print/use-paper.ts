import { errorWords, receiptWords } from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';
import { readTicketPaper } from '../orders/ticket-paper.js';
import { PAPER_DOTS, type PrintDoc } from './print-doc.js';
import { useBrowserPrint } from './print-paper.js';
import { printDirect, rollOf, usePrinter, wakePrinter } from './printer.js';

/**
 * Prints any of our papers: straight on this device's own printer when it has one, else through the browser's print
 * window. `build` runs on the tap, so what comes out is as fresh as it can be.
 */
export function usePaperPrinter() {
  const printer = usePrinter();
  const browser = useBrowserPrint();

  const print = async (key: string, build: () => Promise<PrintDoc>): Promise<void> => {
    // A printer that needs a tap to come back gets this one.
    if (printer.status === 'ready' || (printer.status === 'asleep' && (await wakePrinter()))) {
      await printDirect(key, build);
      return;
    }
    if (printer.status === 'asleep') return;
    try {
      browser.print(await build());
    } catch (error) {
      notify({ title: errorWords(errorCodeOf(error)), tone: 'error' });
    }
  };

  /** The paper as a picture, for the printer's own app on a phone that can't reach it from the browser (every iPhone). */
  const save = async (build: () => Promise<{ doc: PrintDoc; name: string }>): Promise<void> => {
    try {
      const [{ doc, name }, { drawDoc }, { savePicture }] = await Promise.all([
        build(),
        import('./draw-doc.js'),
        import('@smartapp/ui/lib/save-qr'),
      ]);
      const picture = await drawDoc(doc, PAPER_DOTS[rollOf(readTicketPaper())]);
      await savePicture(picture, name, { phoneOnly: true });
    } catch {
      notify({ title: receiptWords.print.saveFailed, tone: 'error' });
    }
  };

  return { print, save, printer, node: browser.node };
}
