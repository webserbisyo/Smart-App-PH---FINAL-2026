import * as React from 'react';
import { BadgePercentIcon, HandCoinsIcon, ShieldCheckIcon } from 'lucide-react';
import {
  askWords,
  discountOff,
  discountWords,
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
import { DiscountYes } from './discount-yes.js';
import { GiveLaterForm } from './give-later-form.js';
import { GiveStep, type GiveStepProps } from './give-step.js';
import { countOf, isMoneyAsk, partsOfAsk, takesStamp } from './money-look.js';
import { OrderHead } from './order-head.js';

const YES_AND_GIVE: readonly TrackStep[] = [
  { icon: ShieldCheckIcon, label: askWords.steps.yes },
  { icon: HandCoinsIcon, label: askWords.steps.give },
];

// Pesos off (T231): the last step takes them off instead of giving cash.
const YES_AND_TAKE: readonly TrackStep[] = [
  { icon: ShieldCheckIcon, label: askWords.steps.yes },
  { icon: BadgePercentIcon, label: discountWords.takeOff },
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
  // The question is over, or was taken back; left out, the window just closes.
  onOver?: (() => void) | undefined;
  // The money went out, or was promised for later. For a sale that is not an order yet (T231): the yes is theirs to use.
  onDone: (ask: Ask, how: 'given' | 'promised') => void;
  // Pesos off a sale: what its items and its delivery cost now, which may be less than when it was asked.
  sale?: SaleCost | undefined;
  // Pesos off: what this person may take off alone, when nobody answers.
  alone?: { amount: number; onTake: () => void } | undefined;
}

/**
 * From the question to the money (T230), the same for items, a cancel and change: wait, a no, "Give it back
 * later", and the yes that lets the cash go. The answer moves the screen on by itself.
 */
export function AskFlow({
  askId,
  since,
  detail,
  first,
  onAgain,
  onClose,
  onOver = onClose,
  onDone,
  sale,
  alone,
}: AskFlowProps) {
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
  const { order } = ask;
  const discount = ask.cause === 'discount';
  // Money that goes back is always about an order; pesos off may be for a sale that is not one yet (T231).
  const money = isMoneyAsk(ask) ? ask : null;
  const last = discount ? YES_AND_TAKE : YES_AND_GIVE;
  const steps = first ? [first, ...last] : last;
  // The button's own check shows before the window closes, so the step stays while it is pressed.
  const giving = ask.status === 'yes' || give.busy;
  const settled = !giving && ['used', 'promised', 'sent'].includes(ask.status);
  const canPromise =
    money !== null &&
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
  const going =
    given ??
    (money && {
      parts: partsOfAsk(money, detail),
      stamp: ask.cause === 'returned' && takesStamp(money.order, detail, countOf(ask.items)),
    });
  const giveIt = () => {
    if (order === null) {
      onDone(ask, 'given');
      return;
    }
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
  const takeBack = (then: () => void) => {
    then();
    stop.mutateAsync({ id: ask.id }).catch(failed);
  };

  let body: React.ReactNode;
  if (later && money && (canPromise || ask.status === 'promised')) {
    body = (
      <GiveLaterForm
        ask={money}
        phone={detail?.customerPhone ?? null}
        onBack={() => setLater(false)}
        onPromised={() => onDone(ask, 'promised')}
      />
    );
  } else if (settled) {
    body = (
      <div className="flex flex-col gap-4 py-2 text-center">
        <p role="status" className="text-xl font-extrabold tabular-nums">
          {ask.status === 'promised'
            ? giveLaterWords.promised(amount)
            : discount
              ? discountWords.saved(amount)
              : giveBackWords.done(amount)}
        </p>
        <Button className="h-12 text-base font-bold" onClick={onOver}>
          {askWords.ok}
        </Button>
      </div>
    );
  } else if (giving && discount) {
    const from = ask.off?.from ?? null;
    const { items, fee } =
      sale ?? (detail ? saleCostOf(detail) : { items: from ?? ask.amount, fee: 0 });
    const off = discountOff({ kind: 'pesos', amount: ask.amount, from }, items);
    const cost = formatPeso(items - off + fee);
    body = (
      <DiscountYes
        amount={off}
        less={off < ask.amount}
        yes={ask.answer?.by ?? null}
        button={order === null ? discountWords.yesPay(cost) : discountWords.costsNow(cost)}
        status={give.status}
        disabled={!online}
        onTake={giveIt}
      />
    );
  } else if (giving && money && going) {
    body = (
      <GiveStep
        order={money.order}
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
        onStop={() => takeBack(onOver)}
        onClose={onOver}
        onAgain={onAgain}
        onLater={canPromise ? () => setLater(true) : undefined}
        alone={
          discount && alone
            ? { amount: alone.amount, onTake: () => takeBack(alone.onTake) }
            : undefined
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {order ? <OrderHead order={order} show={discount ? 'total' : 'paid'} /> : null}
      <StepTrack steps={steps} at={giving || settled ? steps.length - 1 : steps.length - 2} />
      {body}
    </div>
  );
}

/** What a discount comes off: the items after the member's prize, never the delivery fee (T231). */
export interface SaleCost {
  items: number;
  fee: number;
}

/** The same for an order; a discount it already has does not count, because another one takes its place. */
export function saleCostOf({ totals, given, voucher }: OwnerOrder): SaleCost {
  return {
    // A voucher makes place for a discount (T241); a prize stays.
    items: voucher ? totals.subtotal : totals.subtotal - (totals.discount - (given?.amount ?? 0)),
    fee: totals.deliveryFee,
  };
}
