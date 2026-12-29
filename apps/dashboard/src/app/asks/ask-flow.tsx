import * as React from 'react';
import { HandCoinsIcon, ShieldCheckIcon } from 'lucide-react';
import {
  askWords,
  errorWords,
  formatPeso,
  giveBackWords,
  giveLaterWords,
  ordersWords,
  type Ask,
  type OwnerOrder,
} from '@smartapp/core';
import { errorCodeOf, useAsk, useStopAsk, useYesNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { holdLock } from '../lock.js';
import { useStaff } from '../me.js';
import { StepTrack, type TrackStep } from '../step-track.js';
import { useOnlineStatus } from '../use-online-status.js';
import { firstName, whyText } from './ask-card.js';
import { AskWait } from './ask-wait.js';
import { GiveLaterForm } from './give-later-form.js';
import { GiveStep, type GiveStepProps } from './give-step.js';
import { countOf, partsOfAsk, takesStamp } from './money-look.js';
import { OrderHead } from './order-head.js';

const YES_AND_GIVE: readonly TrackStep[] = [
  { icon: ShieldCheckIcon, label: askWords.steps.yes },
  { icon: HandCoinsIcon, label: askWords.steps.give },
];

export interface AskFlowProps {
  askId: string;
  // When this device asked; undefined when the question was found again on the order.
  since?: number | undefined;
  detail: OwnerOrder | undefined;
  // What came before the question: picking the items, or the reason.
  first?: TrackStep | undefined;
  // Back to that step, for another reason or amount.
  onAgain?: (() => void) | undefined;
  onClose: () => void;
  // The money went out, or was promised for later.
  onDone: (ask: Ask, how: 'given' | 'promised') => void;
}

/**
 * From the question to the money (T230), the same for items, a cancel and change: wait, a no, "Give it back
 * later", and the yes that lets the cash go. The answer moves the screen on by itself.
 */
export function AskFlow({ askId, since, detail, first, onAgain, onClose, onDone }: AskFlowProps) {
  const query = useAsk(askId);
  const stop = useStopAsk();
  const yesNow = useYesNow();
  const give = useAsyncAction();
  const online = useOnlineStatus();
  const me = useStaff()?.person ?? null;
  const [later, setLater] = React.useState(false);
  // How the money goes back, kept as it was at the tap: the order's own numbers move once it is out.
  const [given, setGiven] = React.useState<Pick<GiveStepProps, 'parts' | 'stamp'> | null>(null);
  // A shared tablet locks after two quiet minutes, just when "Give it back later" shows.
  React.useEffect(() => holdLock(), []);
  const ask = query.data;
  if (!ask) {
    if (query.isError)
      return (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-sm text-muted-foreground">{errorWords(errorCodeOf(query.error))}</p>
          <Button variant="outline" className="h-11" onClick={() => void query.refetch()}>
            {ordersWords.states.tryAgain}
          </Button>
        </div>
      );
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-18 rounded-2xl" />
        <Skeleton className="h-14 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }
  const steps = first ? [first, ...YES_AND_GIVE] : YES_AND_GIVE;
  // The button's own check shows before the window closes, so the step stays while it is pressed.
  const giving = ask.status === 'yes' || give.busy;
  const settled = !giving && ['used', 'promised', 'sent'].includes(ask.status);
  const canPromise =
    ask.cause !== 'smaller_order' &&
    ask.answer === null &&
    (ask.status === 'waiting' || ask.status === 'ended');
  const amount = formatPeso(ask.amount);

  const failed = (err: unknown) => {
    const code = errorCodeOf(err);
    notify({ title: errorWords(code), tone: 'error' });
    // The yes ran out, or the order is not the one they said yes to: show what it is now.
    if (code === 'order_changed' && onAgain) onAgain();
    else void query.refetch();
  };
  const going = given ?? {
    parts: partsOfAsk(ask, detail),
    stamp: ask.cause === 'returned' && takesStamp(ask.order, detail, countOf(ask.items)),
  };
  const giveIt = () => {
    setGiven(going);
    give
      .run(() => yesNow.mutateAsync({ id: ask.id }))
      .then(() => onDone(ask, 'given'))
      .catch((err: unknown) => {
        setGiven(null);
        failed(err);
      });
  };
  // An answer that was faster stays, and the order shows it.
  const neverMind = () => {
    onClose();
    stop.mutateAsync({ id: ask.id }).catch(failed);
  };

  let body: React.ReactNode;
  if (later && (canPromise || ask.status === 'promised')) {
    body = (
      <GiveLaterForm
        ask={ask}
        phone={detail?.customerPhone ?? null}
        onBack={() => setLater(false)}
        onPromised={() => onDone(ask, 'promised')}
      />
    );
  } else if (settled) {
    body = (
      <div className="flex flex-col gap-4 py-2 text-center">
        <p role="status" className="text-xl font-extrabold tabular-nums">
          {ask.status === 'promised' ? giveLaterWords.promised(amount) : giveBackWords.done(amount)}
        </p>
        <Button className="h-12 text-base font-bold" onClick={onClose}>
          {askWords.ok}
        </Button>
      </div>
    );
  } else if (giving) {
    body = (
      <GiveStep
        order={ask.order}
        amount={ask.amount}
        {...going}
        phone={detail?.customerPhone ?? null}
        items={ask.items}
        why={whyText(ask)}
        yes={ask.answer?.by ?? null}
        me={me ? firstName(me) : null}
        status={give.status}
        disabled={!online}
        onGive={giveIt}
      />
    );
  } else {
    body = (
      <AskWait
        ask={ask}
        since={since ?? new Date(ask.askedAt).getTime()}
        onStop={neverMind}
        onClose={onClose}
        onAgain={onAgain}
        onLater={canPromise ? () => setLater(true) : undefined}
      />
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <OrderHead order={ask.order} />
      <StepTrack steps={steps} at={giving || settled ? steps.length - 1 : steps.length - 2} />
      {body}
    </div>
  );
}
