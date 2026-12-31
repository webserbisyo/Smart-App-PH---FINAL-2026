import * as React from 'react';
import { createPortal } from 'react-dom';
import { PrintPaper } from '@smartapp/ui/compositions/print-paper';
import { useTicketPaper } from '../orders/ticket-paper.js';
import type { PrintDoc } from './print-doc.js';

export { PrintPaper };

// If a picture never answers, print anyway after this long.
const PICTURE_WAIT_MS = 2500;

function BrowserPrint({ doc, onDone }: { doc: PrintDoc; onDone: () => void }) {
  const paper = useTicketPaper();
  const wanted = doc.filter((b) => b.kind === 'qr' || b.kind === 'logo').length;
  const [there, setThere] = React.useState(0);
  const [late, setLate] = React.useState(false);
  const count = React.useCallback(() => setThere((n) => n + 1), []);
  const ready = late || there >= wanted;

  React.useEffect(() => {
    const id = window.setTimeout(() => setLate(true), PICTURE_WAIT_MS);
    return () => window.clearTimeout(id);
  }, []);

  React.useEffect(() => {
    if (!ready) return;
    window.addEventListener('afterprint', onDone, { once: true });
    const id = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('afterprint', onDone);
    };
  }, [ready, onDone]);

  return (
    <div data-slot="print-ticket" data-paper={paper} className="hidden print:block">
      <PrintPaper doc={doc} paper="58" className="w-full px-1 shadow-none" onPicture={count} />
    </div>
  );
}

/** Prints a paper through the browser's own window, for a device with no receipt printer connected. */
export function useBrowserPrint() {
  const [job, setJob] = React.useState<{ doc: PrintDoc; n: number } | null>(null);
  const print = React.useCallback(
    (doc: PrintDoc) => setJob((prev) => ({ doc, n: (prev?.n ?? 0) + 1 })),
    [],
  );
  const done = React.useCallback(() => setJob(null), []);
  const node = job
    ? createPortal(<BrowserPrint key={job.n} doc={job.doc} onDone={done} />, document.body)
    : null;
  return { print, node };
}
