import * as React from 'react';
import { askWords, formatPeso, type Ask } from '@smartapp/core';
import { useAsk, useWaitingAsks } from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { useCan, useIsMe } from '../me.js';
import { useNow } from '../orders/use-now.js';
import { useSupport } from '../support.js';
import { useIsPro } from '../use-is-pro.js';
import { AskCard, firstName } from './ask-card.js';

const W = askWords;
// A tap meant for the page must not land on Yes of a question that opened in the same moment.
const READY_AFTER_MS = 700;
const LOOK_AGAIN_MS = 1_000;

/** Whether this login answers questions: the owner and the managers of a shop on Pro, never our support. */
function useAnswersAsks(): boolean {
  const may = useCan('asks:answer');
  const { pro } = useIsPro();
  return useSupport() === null && may && pro;
}

/** A window of their own work is open: another one on top of it would take its taps and could close it. */
const WINDOWS = ['dialog', 'alert-dialog', 'drawer', 'sheet', 'dropdown-menu', 'popover']
  .map((slot) => `[data-slot="${slot}-content"]`)
  .join(',');
const somethingOpen = (): boolean => document.querySelector(WINDOWS) !== null;

/**
 * The owner's and the manager's side of a question (T230): it opens by itself on whatever page they are on, like a
 * call. With their own window open it waits behind a note, and opens once that window is closed. Closing it
 * leaves the question on Home.
 */
export function AskSheet() {
  const answers = useAnswersAsks();
  const asks = useWaitingAsks({ enabled: answers, live: true });
  const waiting = (asks.data ?? []).filter((a) => a.status === 'waiting');
  // The questions they closed: each one opens by itself once.
  const [closed, setClosed] = React.useState<ReadonlySet<string>>(() => new Set());
  // The one on the screen; kept while the window slides away.
  const [shown, setShown] = React.useState<Ask | null>(null);
  const [open, setOpen] = React.useState(false);
  const next = waiting.find((a) => !closed.has(a.id));

  const nextId = next?.id;

  const close = (id: string) => {
    setClosed((old) => new Set(old).add(id));
    setOpen(false);
  };
  const tryNow = React.useEffectEvent((look: number) => {
    if (!next) return;
    if (!somethingOpen()) {
      setShown(next);
      setOpen(true);
    } else if (look === 1) {
      // The first look may still see the last question sliding away.
      notify({
        title: W.note(next.cause, firstName(next.by), formatPeso(next.amount)),
        tone: 'info',
      });
    }
  });
  React.useEffect(() => {
    if (open || !nextId) return;
    let look = 0;
    const first = window.setTimeout(() => tryNow(look), 0);
    const again = window.setInterval(() => tryNow((look += 1)), LOOK_AGAIN_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [open, nextId]);

  if (!shown) return null;
  return (
    <ResponsiveDialog
      open={open && answers}
      onOpenChange={(o) => (o ? undefined : close(shown.id))}
      title={W.needsYes(firstName(shown.by))}
      description={waiting.length > 1 ? W.moreAfter(waiting.length - 1) : undefined}
    >
      <Shown key={shown.id} ask={shown} live={open} onClose={() => close(shown.id)} />
    </ResponsiveDialog>
  );
}

/** The question on the screen, watched closely: when someone else answers first, it says so and goes away. */
function Shown({ ask, live, onClose }: { ask: Ask; live: boolean; onClose: () => void }) {
  const now = useNow(15_000);
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), READY_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  const newest = useAsk(live ? ask.id : null).data;
  const isMe = useIsMe();
  const over = live && newest !== undefined && newest.status !== 'waiting' ? newest : null;
  const leave = React.useEffectEvent((after: Ask) => {
    // Their own answer says so itself (AskCard).
    if (!after.answer || !isMe(after.answer.by)) notify({ title: overText(after), tone: 'info' });
    onClose();
  });
  React.useEffect(() => {
    if (over) leave(over);
  }, [over]);
  return <AskCard ask={ask} now={now} ready={ready} onDone={onClose} className="pt-3 pb-1" />;
}

function overText(ask: Ask): string {
  if (ask.answer) return W.answeredFirst(firstName(ask.answer.by), ask.status !== 'no');
  return ask.status === 'ended' ? W.tooLate : W.stopped(firstName(ask.by));
}
