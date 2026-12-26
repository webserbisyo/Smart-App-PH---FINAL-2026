import * as React from 'react';
import { DownloadIcon, InfoIcon } from 'lucide-react';
import {
  addMemberWords,
  csvText,
  formatManila,
  memberListWords,
  type ListedMember,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { Notice } from '@/app/notice';
import { useCardMessage } from './card-message.js';

const W = memberListWords;
const PAGE = 50;

/** The new members with their starter PINs, shown once: a file with everyone, or one message at a time. */
export function ListDone({
  made,
  skipped,
  sharedPin,
  onKept,
}: {
  made: readonly ListedMember[];
  skipped: number;
  sharedPin: string | null;
  // The owner has the PINs now, so closing no longer asks.
  onKept: () => void;
}) {
  const card = useCardMessage();
  const [shown, setShown] = React.useState(PAGE);
  const [first] = made;
  const download = () => {
    const text = csvText([
      W.columns,
      ...made.map((m) => [m.name, m.phone, m.memberCode, W.pinCell(m.pin), card(m).message]),
    ]);
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = W.file(new Date().toISOString().slice(0, 10));
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onKept();
  };
  return (
    <div className="flex flex-col gap-4">
      {first ? (
        <>
          <Notice tone="info" icon={<InfoIcon className="size-4" />}>
            {sharedPin ? `${W.shared(sharedPin)} ` : null}
            {W.pinsOnce(formatManila(first.until, 'date'))}
          </Notice>
          <div className="flex flex-col gap-1.5">
            <Button variant="outline" className="h-12 gap-2 text-base font-bold" onClick={download}>
              <DownloadIcon aria-hidden="true" />
              {W.download}
            </Button>
            <p className="text-center text-sm text-muted-foreground">{W.downloadHint}</p>
          </div>
        </>
      ) : null}
      {skipped > 0 ? <p className="text-sm text-muted-foreground">{W.skipped(skipped)}</p> : null}
      {first ? (
        <ul className="divide-y rounded-xl border">
          {made.slice(0, shown).map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold">{m.name}</p>
                <p className="text-muted-foreground tabular-nums">{m.phone}</p>
              </div>
              <span className="shrink-0 rounded-lg bg-member-soft px-2 py-1 font-mono text-base font-bold tracking-widest text-member-text">
                <span className="sr-only">{addMemberWords.pinTitle} </span>
                {m.pin}
              </span>
              <CopyButton
                iconOnly
                value={card(m).message}
                label={W.copyOne(m.name)}
                className="size-11 shrink-0"
              />
            </li>
          ))}
        </ul>
      ) : null}
      {made.length > shown ? (
        <Button variant="outline" className="h-11" onClick={() => setShown((n) => n + PAGE)}>
          {W.more(Math.min(PAGE, made.length - shown))}
        </Button>
      ) : null}
    </div>
  );
}
