import * as React from 'react';
import { BellRingIcon } from 'lucide-react';
import { ringWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { CARD } from '../home/home-card.js';
import { RingSheet } from './ring-sheet.js';
import { useRingHere } from './use-ring-here.js';

const W = ringWords;

/** On a manager's Home while their own phone stays quiet; the menu under their face keeps the switch after that. */
export function RingCard() {
  const { may, here } = useRingHere();
  const [open, setOpen] = React.useState(false);
  // A phone that can't ring at all is not asked for anything.
  const show = may && here.known && !here.on && here.state !== 'unsupported';
  if (!show && !open) return null;
  return (
    <>
      {show ? (
        <section aria-label={W.card} className={cn(CARD, 'flex-row items-center gap-3 p-3.5')}>
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
          >
            <BellRingIcon className="size-5.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold">{W.card}</h2>
            <p className="text-sm text-muted-foreground">{W.cardLine}</p>
          </div>
          <Button className="h-11 shrink-0 px-4 font-bold" onClick={() => setOpen(true)}>
            {W.set}
          </Button>
        </section>
      ) : null}
      <RingSheet here={here} open={open} onOpenChange={setOpen} />
    </>
  );
}
