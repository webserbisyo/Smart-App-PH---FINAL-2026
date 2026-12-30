import * as React from 'react';
import { createPortal } from 'react-dom';
import { CircleIcon } from 'lucide-react';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { cn } from 'cn';
import { useTicketPaper } from '../orders/ticket-paper.js';
import {
  type PrintBlock,
  type PrintDoc,
  type RollPaper,
  stampRows,
  type TextSize,
} from './print-doc.js';

/** The printer's sizes on a screen. */
const TEXT: Readonly<Record<TextSize, string>> = {
  16: 'text-xs',
  18: 'text-xs',
  20: 'text-sm',
  24: 'text-xl',
  26: 'text-lg leading-tight',
  40: 'text-3xl tracking-widest',
};

const weight = (block: { size: TextSize; bold?: boolean }) =>
  block.bold ? (block.size >= 24 ? 'font-extrabold' : 'font-bold') : undefined;

/** A small breath, a line's breath, or room to sign with a pen. */
const gapOf = (size: number) => (size > 24 ? 'h-9' : size > 6 ? 'h-1.5' : 'h-0.5');

/** A picture that has to be there before the browser prints: its picture is in, or never will be. */
type OnPicture = (() => void) | undefined;

function Block({ block, onPicture }: { block: PrintBlock; onPicture: OnPicture }) {
  switch (block.kind) {
    case 'logo':
      return (
        <img
          src={block.src}
          alt=""
          className="mx-auto mb-1 size-16 rounded-lg object-contain"
          {...(onPicture ? { onLoad: onPicture, onError: onPicture } : {})}
        />
      );
    case 'text':
      return (
        <p
          className={cn(
            'break-words',
            TEXT[block.size],
            weight(block),
            block.center && 'text-center text-balance',
            block.indent && 'pl-4',
          )}
        >
          {block.text}
        </p>
      );
    case 'pair':
      return (
        <p
          className={cn(
            'flex items-baseline justify-between gap-3 tabular-nums',
            TEXT[block.size],
            weight(block),
          )}
        >
          <span className="min-w-0 break-words">{block.left}</span>
          <span className="shrink-0">{block.right}</span>
        </p>
      );
    case 'box':
      return (
        <p className="border-2 border-paper-foreground px-2 py-1 text-center text-sm font-bold">
          {block.text}
        </p>
      );
    case 'stamps':
      return (
        <div aria-hidden="true" className="flex flex-col items-center gap-1 py-1">
          {stampRows(block.have, block.goal).map((row, r) => (
            <span key={r} className="flex gap-1">
              {row.map((full, i) => (
                // An icon, not a coloured shape: browsers leave backgrounds out when they print.
                <CircleIcon
                  key={i}
                  strokeWidth={3}
                  className={cn('size-4', full && 'fill-paper-foreground')}
                />
              ))}
            </span>
          ))}
        </div>
      );
    case 'qr':
      return (
        <QRCode
          value={block.value}
          size={112}
          level="M"
          className="mx-auto pt-1"
          {...(onPicture ? { onGenerated: onPicture, onError: onPicture } : {})}
        >
          <QRCodeSvg role="img" aria-label={block.label} />
        </QRCode>
      );
    case 'rule':
      return <hr className="my-2 border-t border-dashed border-paper-foreground/40" />;
    case 'gap':
      return <span aria-hidden="true" className={gapOf(block.size)} />;
  }
}

/**
 * A paper on the screen as it comes out of the printer (T234): black on white whatever the dashboard's look is, as narrow or
 * wide as the roll. The same blocks go to the printer and to the saved picture, so what the owner sees is what they get.
 */
export function PrintPaper({
  doc,
  paper,
  className,
  onPicture,
}: {
  doc: PrintDoc;
  paper: RollPaper;
  className?: string | undefined;
  onPicture?: OnPicture;
}) {
  return (
    <div
      data-slot="print-paper"
      className={cn(
        'mx-auto flex max-w-full flex-col gap-0.5 bg-paper px-5 py-6 text-paper-foreground shadow-lg transition-all duration-slow motion-reduce:transition-none',
        paper === '80' ? 'w-80' : 'w-64',
        className,
      )}
    >
      {doc.map((block, i) => (
        <Block key={i} block={block} onPicture={onPicture} />
      ))}
    </div>
  );
}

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
