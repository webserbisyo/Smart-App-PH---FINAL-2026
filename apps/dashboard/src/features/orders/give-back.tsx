import * as React from 'react';
import {
  CheckIcon,
  Clock3Icon,
  FrownIcon,
  HandCoinsIcon,
  HandIcon,
  MinusIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShoppingBasketIcon,
  ShuffleIcon,
  TruckIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  askWords,
  errorWords,
  formatPeso,
  giveBackWords,
  RETURN_REASONS,
  RETURN_WHY,
  returnAmount,
  sharedOff,
  returnWays,
  type BoardOrder,
  type OwnerLine,
  type OwnerOrder,
  type PaymentMethod,
  type ReturnedItem,
  type ReturnItemsInput,
  type ReturnReason,
} from '@smartapp/core';
import { errorCodeOf, useAskForYes, useReturnItems } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { firstName } from '@/app/asks/ask-card';
import { AskFlow } from '@/app/asks/ask-flow';
import { GiveStep } from '@/app/asks/give-step';
import { countOf, takesStamp } from '@/app/asks/money-look';
import { OrderHead } from '@/app/asks/order-head';
import { useMoneyRule } from '@/app/asks/use-money-rule';
import { ChoiceChips } from '@/app/choice-chips';
import { ItemPic } from '@/app/item-pic';
import { useStaff } from '@/app/me';
import { StepTrack, type TrackStep } from '@/app/step-track';
import { useOnlineStatus } from '@/app/use-online-status';
import { useOwnerFirstName } from '@/app/use-owner-name';

const W = giveBackWords;

const REASON_ICONS: Readonly<Record<ReturnReason, LucideIcon>> = {
  wrong: ShuffleIcon,
  bad: FrownIcon,
  mind: HandIcon,
  long: Clock3Icon,
};

const PICK: TrackStep = { icon: ShoppingBasketIcon, label: askWords.steps.pick };
const GIVE: TrackStep = { icon: HandCoinsIcon, label: askWords.steps.give };
const ASKING: readonly TrackStep[] = [
  PICK,
  { icon: ShieldCheckIcon, label: askWords.steps.yes },
  GIVE,
];
const ALONE: readonly TrackStep[] = [PICK, GIVE];

/** What was picked, kept as it was asked: the order changes under the screen once the money is out. */
interface Act {
  input: ReturnItemsInput & { orderId: string; alreadyBack: number };
  items: ReturnedItem[];
  stamp: boolean;
}

type Step = { at: 'pick' } | { at: 'give'; act: Act } | { at: 'ask'; askId: string; since: number };

/**
 * Give money back for items of a finished order (T230). Pick what came back and say why. Small amounts are the
 * cashier's own to give, up to the owner's limit; above it the question goes to the owner's phone and the cash
 * waits for the yes. The amount is what the customer really paid, so a discount goes back with its item.
 */
export function GiveBack({
  order,
  detail,
  open,
  onOpenChange,
}: {
  order: BoardOrder;
  detail: OwnerOrder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const online = useOnlineStatus();
  const staff = useStaff();
  const owner = useOwnerFirstName();
  const askForYes = useAskForYes();
  const returnItems = useReturnItems();
  const give = useAsyncAction();
  const [step, setStep] = React.useState<Step>({ at: 'pick' });
  const [picked, setPicked] = React.useState<ReadonlyMap<string, number>>(() => new Map());
  const [why, setWhy] = React.useState<ReturnReason | null>(null);
  const ways = returnWays(detail.payments, order);
  const [way, setWay] = React.useState<PaymentMethod | null>(null);
  const method = way && ways.includes(way) ? way : (ways[0] ?? 'cash');

  // Each time it opens it starts from the order as it is now; one item left is picked already.
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const left = detail.lines.filter((l) => l.back < l.qty);
      const only = left.length === 1 ? left[0] : undefined;
      setStep({ at: 'pick' });
      setPicked(only ? new Map([[only.id, only.qty - only.back]]) : new Map());
      setWhy(null);
      setWay(null);
    }
  }

  const back = new Map(detail.lines.map((l) => [l.id, l.back]));
  const worth = (picks: ReadonlyMap<string, number>) =>
    returnAmount(
      detail.lines,
      detail.totals.discount,
      back,
      [...picks].map(([lineId, qty]) => ({ lineId, qty })),
      sharedOff(detail.given, detail.voucher),
    ) ?? 0;
  const chosen = detail.lines.flatMap((l) => {
    const qty = picked.get(l.id) ?? 0;
    return qty > 0 ? [{ ...l, qty }] : [];
  });
  const amount = worth(picked);
  const rule = useMoneyRule(amount, open);
  const pick = (id: string, qty: number) =>
    setPicked((old) => {
      const next = new Map(old);
      if (qty > 0) next.set(id, qty);
      else next.delete(id);
      return next;
    });

  const failed = (err: unknown) => {
    // The order or the limit is not what this screen showed: back to picking, on the newest numbers.
    setStep({ at: 'pick' });
    notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
  };
  const next = () => {
    if (!why || amount === 0) return;
    const what = {
      orderId: order.id,
      amount,
      why,
      method,
      picks: chosen.map((l) => ({ lineId: l.id, qty: l.qty })),
    };
    if (!rule.asks) {
      setStep({
        at: 'give',
        act: {
          input: { ...what, alreadyBack: detail.lines.reduce((n, l) => n + l.back, 0) },
          items: chosen,
          stamp: takesStamp(order, detail, countOf(chosen)),
        },
      });
      return;
    }
    const since = Date.now();
    askForYes
      .mutateAsync({ cause: 'returned', ...what })
      .then((ask) => setStep({ at: 'ask', askId: ask.id, since }))
      .catch(failed);
  };
  const done = (gone: number) => {
    onOpenChange(false);
    notify({ title: W.done(formatPeso(gone)), tone: 'success' });
  };
  const giveIt = ({ input }: Act) => {
    give
      .run(() => returnItems.mutateAsync(input))
      .then(() => done(input.amount))
      .catch(failed);
  };

  let body: React.ReactNode;
  if (step.at === 'ask') {
    body = (
      <AskFlow
        askId={step.askId}
        since={step.since}
        detail={detail}
        first={PICK}
        onAgain={() => setStep({ at: 'pick' })}
        onClose={() => onOpenChange(false)}
        onDone={(ask, how) => (how === 'given' ? done(ask.amount) : onOpenChange(false))}
      />
    );
  } else if (step.at === 'give') {
    const { act } = step;
    body = (
      <div className="flex flex-col gap-5">
        <OrderHead order={order} />
        <StepTrack steps={ALONE} at={1} />
        <GiveStep
          order={order}
          amount={act.input.amount}
          parts={[act.input]}
          phone={detail.customerPhone}
          items={act.items}
          why={RETURN_WHY[act.input.why]}
          yes={null}
          stamp={act.stamp}
          me={staff ? firstName(staff.person) : owner}
          status={give.status}
          disabled={!online}
          onGive={() => giveIt(act)}
        />
      </div>
    );
  } else {
    const label =
      chosen.length === 0
        ? W.pick
        : amount === 0
          ? W.nothing
          : why === null
            ? W.tellWhy(formatPeso(amount))
            : rule.asks
              ? askWords.askFor(formatPeso(amount))
              : W.give(formatPeso(amount));
    body = (
      <div className="flex flex-col gap-5">
        <OrderHead order={order} />
        <StepTrack steps={rule.asks ? ASKING : ALONE} at={0} />
        <section aria-labelledby="back-what" className="flex flex-col gap-2">
          <h3 id="back-what" className="text-base font-bold">
            {W.what}
          </h3>
          <ul className="flex flex-col gap-2">
            {detail.lines.map((line) => (
              <PickRow
                key={line.id}
                line={line}
                picked={picked.get(line.id) ?? 0}
                each={worth(new Map([[line.id, 1]]))}
                onPick={(qty) => pick(line.id, qty)}
              />
            ))}
          </ul>
          {detail.totals.deliveryFee > 0 ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <TruckIcon aria-hidden="true" className="size-3.5 shrink-0" />
              {W.feeStays}
            </p>
          ) : null}
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-base font-bold">{W.why}</h3>
          <ToggleGroup
            value={why ? [why] : []}
            onValueChange={(v) => setWhy(RETURN_REASONS.find((r) => r === v[0]) ?? null)}
            aria-label={W.why}
            spacing={2}
            className="grid w-full grid-cols-4"
          >
            {RETURN_REASONS.map((r) => {
              const Icon = REASON_ICONS[r];
              return (
                <ToggleGroupItem
                  key={r}
                  value={r}
                  className="h-18 min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card px-1 text-xs font-semibold whitespace-normal hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
                >
                  <Icon aria-hidden="true" className="size-5" />
                  {RETURN_WHY[r]}
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </section>
        <ResponsiveDialogFooter>
          {/* Beside the button, not under the reasons: on a phone nobody would scroll down to it. */}
          {ways.length > 1 ? (
            <ChoiceChips
              label={W.how}
              look="segments"
              value={method}
              onChange={setWay}
              className="mb-3"
              choices={ways.map((m) => ({
                value: m,
                label: (
                  <>
                    <PayMethodIcon method={m} />
                    {askWords.by(m)}
                  </>
                ),
              }))}
            />
          ) : null}
          {rule.line ? (
            <p className="flex items-center justify-center gap-1.5 pb-2 text-center text-sm text-muted-foreground">
              {rule.asks ? (
                <ShieldCheckIcon aria-hidden="true" className="size-4 shrink-0" />
              ) : (
                <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-success-text" />
              )}
              {rule.line}
            </p>
          ) : null}
          <Button
            className="h-12 w-full gap-2 text-base font-bold tabular-nums"
            disabled={amount === 0 || why === null || !online || askForYes.isPending}
            onClick={next}
          >
            {rule.asks ? (
              <ShieldCheckIcon aria-hidden="true" />
            ) : (
              <HandCoinsIcon aria-hidden="true" />
            )}
            {label}
          </Button>
        </ResponsiveDialogFooter>
      </div>
    );
  }
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={W.title} scroll>
      {body}
    </ResponsiveDialog>
  );
}

/** One item of the order: a tap says it came back; more than one of it gets − and +. */
function PickRow({
  line,
  picked,
  each,
  onPick,
}: {
  line: OwnerLine;
  picked: number;
  // What the customer gets back for one of them now.
  each: number;
  onPick: (qty: number) => void;
}) {
  const left = line.qty - line.back;
  const on = picked > 0;
  const note = [
    left === 0 ? W.allBack : line.isReward && each === 0 ? W.free : formatPeso(each),
    line.variantLabel,
    left > 0 && line.back > 0 ? W.someBack(line.back) : null,
  ].filter(Boolean);
  return (
    <li
      className={cn(
        'flex items-center gap-2 rounded-2xl border pr-2 transition-colors',
        on && 'border-primary bg-primary-soft',
        left === 0 && 'border-dashed opacity-60',
      )}
    >
      <button
        type="button"
        aria-pressed={on}
        disabled={left === 0}
        onClick={() => onPick(on ? 0 : 1)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="relative">
          <ItemPic name={line.name} photo={line.photo} width={128} className="size-14" />
          {on ? (
            <span
              aria-hidden="true"
              className="motion-safe:animate-in motion-safe:zoom-in-50 absolute -right-1.5 -bottom-1.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-popover"
            >
              <CheckIcon className="size-3.5" strokeWidth={3} />
            </span>
          ) : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 text-sm font-bold">{line.name}</span>
          <span className="text-sm wrap-anywhere text-muted-foreground tabular-nums">
            {note.join(' · ')}
          </span>
        </span>
      </button>
      {on && left > 1 ? (
        <span className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-11 rounded-full bg-card md:size-10"
            aria-label={W.lessOf(line.name)}
            disabled={picked <= 1}
            onClick={() => onPick(picked - 1)}
          >
            <MinusIcon aria-hidden="true" />
          </Button>
          <span className="min-w-10 text-center text-sm font-bold tabular-nums">
            {W.ofQty(picked, left)}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-11 rounded-full bg-card md:size-10"
            aria-label={W.moreOf(line.name)}
            disabled={picked >= left}
            onClick={() => onPick(picked + 1)}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </span>
      ) : null}
    </li>
  );
}
