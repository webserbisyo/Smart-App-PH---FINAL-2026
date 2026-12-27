import * as React from 'react';
import {
  BanknoteIcon,
  CheckIcon,
  Clock3Icon,
  FrownIcon,
  HandIcon,
  HandCoinsIcon,
  MinusIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShoppingBasketIcon,
  ShuffleIcon,
  StampIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso, type BoardOrder, type OwnerOrder } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { ChoiceChips } from '../choice-chips.js';
import { CustomerAvatar, customerTitle, OrderMeta } from '../orders/customer-avatar.js';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import { AskWait } from './ask-wait.js';
import { GiveLaterForm } from './give-later.js';
import { useMoneyRule } from './limit.js';
import { ItemPic } from './photo.js';
import { usePro } from './store.js';
import { Track, type TrackStep } from './track.js';
import { findPerson, useMe, usePeople } from './use-pro.js';

type Reason = 'wrong' | 'bad' | 'mind' | 'long';
const REASONS: readonly { id: Reason; icon: LucideIcon; label: string }[] = [
  { id: 'wrong', icon: ShuffleIcon, label: 'Wrong item' },
  { id: 'bad', icon: FrownIcon, label: 'Not good' },
  { id: 'mind', icon: HandIcon, label: 'Changed mind' },
  { id: 'long', icon: Clock3Icon, label: 'Took too long' },
];

const ASKING: readonly TrackStep[] = [
  { icon: ShoppingBasketIcon, label: 'Pick' },
  { icon: ShieldCheckIcon, label: 'Get a yes' },
  { icon: HandCoinsIcon, label: 'Give' },
];
const ALONE: readonly TrackStep[] = [
  { icon: ShoppingBasketIcon, label: 'Pick' },
  { icon: HandCoinsIcon, label: 'Give' },
];

interface Line {
  key: string;
  name: string;
  note: string | null;
  photo: string | null;
  qty: number;
  each: number;
}

function linesOf(order: BoardOrder, detail: OwnerOrder | undefined): Line[] {
  return (detail?.lines ?? []).map((l, i) => ({
    key: `${i}`,
    name: l.name,
    note: l.variantLabel,
    photo: order.lines.find((t) => t.name === l.name)?.photo ?? null,
    qty: l.qty,
    each: Math.round(l.lineTotal / l.qty),
  }));
}

/**
 * Give money back. Pick what came back and say why. Small amounts are the cashier's own to give, up to the
 * owner's money limit; above it the question goes to the owner's phone and the cash waits for the yes. When
 * nobody can answer, it is promised for later, so no cash leaves and no customer is left standing.
 */
export function GiveBack({
  order,
  detail,
  open,
  onOpenChange,
}: {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const me = useMe();
  const people = usePeople();
  const ask = usePro((s) => s.ask);
  const addLog = usePro((s) => s.addLog);
  const moveCash = usePro((s) => s.moveCash);
  const addBack = usePro((s) => s.addBack);
  const asks = usePro((s) => s.asks);
  const stopAsk = usePro((s) => s.stopAsk);
  const giveLater = usePro((s) => s.giveLater);
  const gaveAlone = usePro((s) => s.gaveAlone);
  const lines = linesOf(order, detail);
  const only = lines.length === 1 ? lines[0] : undefined;
  const [picked, setPicked] = React.useState<Readonly<Record<string, number>>>({});
  const [reason, setReason] = React.useState<Reason | null>(null);
  const wallet = order.paymentMethod === 'gcash' || order.paymentMethod === 'maya';
  const [how, setHow] = React.useState<'cash' | 'wallet'>(wallet ? 'wallet' : 'cash');
  const [askId, setAskId] = React.useState<string | null>(null);
  const [step, setStep] = React.useState<'pick' | 'wait' | 'later' | 'give'>('pick');
  const mine = asks.find((a) => a.id === askId);
  // The yes moves the cashier's screen on by itself.
  if (step === 'wait' && mine?.state === 'yes') setStep('give');

  const qtyOf = (l: Line) => picked[l.key] ?? (only ? l.qty : 0);
  const amount = lines.reduce((sum, l) => sum + qtyOf(l) * l.each, 0);
  const chosen = lines.filter((l) => qtyOf(l) > 0);
  const what = chosen.map((l) => (qtyOf(l) > 1 ? `${qtyOf(l)} ${l.name}` : l.name)).join(', ');
  const why = REASONS.find((r) => r.id === reason)?.label ?? '';
  // Judged while picking; once asked, the answer decides.
  const rule = useMoneyRule(me.role, me.person.id, amount);
  const mustAsk = askId !== null || (amount > 0 && rule.asks);
  const whole = lines.length > 0 && lines.every((l) => qtyOf(l) === l.qty);
  const howText = how === 'cash' ? 'Cash' : order.paymentMethod === 'maya' ? 'Maya' : 'GCash';

  const reset = () => {
    setPicked({});
    setReason(null);
    setAskId(null);
    setStep('pick');
  };
  const close = () => {
    if (askId) stopAsk(askId);
    onOpenChange(false);
    window.setTimeout(reset, 300);
  };
  const next = () => {
    if (!mustAsk) {
      setStep('give');
      return;
    }
    setAskId(
      ask({
        kind: 'give_back',
        by: me.person.id,
        amount,
        what,
        photo: chosen[0]?.photo ?? null,
        order,
        why,
        how: howText,
      }),
    );
    setStep('wait');
  };
  const done = () => {
    // The owner's own give back has no ask, so it writes its own line.
    if (!mustAsk) {
      if (me.role === 'cashier') gaveAlone(me.person.id, amount);
      addLog({
        who: me.person.id,
        kind: 'give_back',
        text: me.role === 'owner' ? 'gave money back' : 'gave money back alone',
        detail: `Order ${orderNoLabel(order.orderNo)} · ${why}`,
        amount,
        photo: chosen[0]?.photo ?? null,
        look: me.role === 'manager',
      });
    }
    addBack({
      orderNo: orderNoLabel(order.orderNo),
      amount,
      what,
      why,
      by: me.person.id,
      yes: mine?.answeredBy ?? null,
    });
    if (how === 'cash') moveCash(-amount);
    notify({ title: `${formatPeso(amount)} given back`, tone: 'success' });
    close();
  };
  const track = mustAsk ? ASKING : ALONE;
  const at = step === 'pick' ? 0 : step === 'give' ? track.length - 1 : 1;

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title="Give money back"
      scroll
    >
      <div className="flex flex-col gap-5">
        {/* Whose money it is: the same face, order type and number as on the board. */}
        <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
          <CustomerAvatar order={order} size="lg" withType />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-base font-bold">{customerTitle(order)}</span>
            <OrderMeta order={order} />
          </span>
          <span className="flex shrink-0 flex-col items-end">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <PayMethodIcon method={order.paymentMethod} />
              Paid
            </span>
            <span className="text-base font-extrabold tabular-nums">{formatPeso(order.total)}</span>
          </span>
        </div>
        <Track steps={track} at={at} />
        {step === 'pick' ? (
          <>
            <section className="flex flex-col gap-2">
              <h3 className="text-base font-bold">What came back?</h3>
              <ul className="flex flex-col gap-2">
                {lines.map((l) => {
                  const n = qtyOf(l);
                  const on = n > 0;
                  return (
                    <li
                      key={l.key}
                      className={cn(
                        'flex items-center gap-2 rounded-2xl border pr-2 transition-colors',
                        on && 'border-primary bg-primary-soft',
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPicked((p) => ({ ...p, [l.key]: on ? 0 : 1 }))}
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="relative">
                          <ItemPic name={l.name} photo={l.photo} width={128} className="size-14" />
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
                          <span className="line-clamp-2 text-sm font-bold">{l.name}</span>
                          <span className="text-sm text-muted-foreground tabular-nums">
                            {formatPeso(l.each)}
                            {l.note ? ` · ${l.note}` : ''}
                          </span>
                        </span>
                      </button>
                      {on && l.qty > 1 ? (
                        <span className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="icon"
                            className="size-10 rounded-full bg-card"
                            aria-label={`One less ${l.name}`}
                            disabled={n <= 1}
                            onClick={() => setPicked((p) => ({ ...p, [l.key]: n - 1 }))}
                          >
                            <MinusIcon aria-hidden="true" />
                          </Button>
                          <span className="min-w-10 text-center text-sm font-bold tabular-nums">
                            {n} of {l.qty}
                          </span>
                          <Button
                            variant="outline"
                            size="icon"
                            className="size-10 rounded-full bg-card"
                            aria-label={`One more ${l.name}`}
                            disabled={n >= l.qty}
                            onClick={() => setPicked((p) => ({ ...p, [l.key]: n + 1 }))}
                          >
                            <PlusIcon aria-hidden="true" />
                          </Button>
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-base font-bold">Why?</h3>
              <ToggleGroup
                value={reason ? [reason] : []}
                onValueChange={(v) => setReason(REASONS.find((r) => r.id === v[0])?.id ?? null)}
                aria-label="Why"
                spacing={2}
                className="grid w-full grid-cols-4"
              >
                {REASONS.map((r) => (
                  <ToggleGroupItem
                    key={r.id}
                    value={r.id}
                    className="h-18 min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card px-1 text-xs font-semibold whitespace-normal hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
                  >
                    <r.icon aria-hidden="true" className="size-5" />
                    {r.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </section>
            {wallet ? (
              <section className="flex flex-col gap-2">
                <h3 className="text-base font-bold">Give it back by</h3>
                <ChoiceChips
                  label="Give it back by"
                  look="segments"
                  value={how}
                  onChange={setHow}
                  choices={[
                    {
                      value: 'wallet',
                      label: (
                        <>
                          <PayMethodIcon method={order.paymentMethod} />
                          {order.paymentMethod === 'maya' ? 'Maya' : 'GCash'}
                        </>
                      ),
                    },
                    {
                      value: 'cash',
                      label: (
                        <>
                          <BanknoteIcon aria-hidden="true" />
                          Cash
                        </>
                      ),
                    },
                  ]}
                />
              </section>
            ) : null}
            <ResponsiveDialogFooter>
              {rule.line && amount > 0 ? (
                <p className="flex items-center justify-center gap-1.5 pb-2 text-center text-sm text-muted-foreground">
                  {mustAsk ? (
                    <ShieldCheckIcon aria-hidden="true" className="size-4 shrink-0" />
                  ) : (
                    <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-success" />
                  )}
                  {rule.line}
                </p>
              ) : null}
              <Button
                className="h-12 w-full gap-2 text-base font-bold tabular-nums"
                disabled={amount === 0 || reason === null}
                onClick={next}
              >
                {mustAsk ? (
                  <ShieldCheckIcon aria-hidden="true" />
                ) : (
                  <HandCoinsIcon aria-hidden="true" />
                )}
                {amount === 0
                  ? 'Pick what came back'
                  : reason === null
                    ? `${formatPeso(amount)} · tell us why`
                    : mustAsk
                      ? `Ask for a yes · ${formatPeso(amount)}`
                      : `Give back ${formatPeso(amount)}`}
              </Button>
            </ResponsiveDialogFooter>
          </>
        ) : null}
        {step === 'wait' && mine ? (
          <AskWait
            ask={mine}
            onStop={close}
            onAgain={() => {
              setAskId(null);
              setStep('pick');
            }}
            onLater={() => {
              stopAsk(mine.id);
              setStep('later');
            }}
          />
        ) : null}
        {step === 'later' ? (
          <GiveLaterForm
            order={order}
            amount={amount}
            phone={detail?.customerPhone ?? null}
            onSave={(phone) => {
              giveLater({
                order,
                amount,
                what,
                why,
                photo: chosen[0]?.photo ?? null,
                phone,
                by: me.person.id,
              });
              notify({ title: `${formatPeso(amount)} promised for later`, tone: 'success' });
              close();
            }}
          />
        ) : null}
        {step === 'give' ? (
          <div className="flex flex-col items-center gap-4 py-2 text-center">
            {mine?.answeredBy ? (
              <p className="flex items-center gap-2 rounded-full bg-success-soft py-1.5 pr-4 pl-2 text-sm font-bold text-success-text">
                <DrawnCheckIcon className="size-5" />
                {findPerson(people, mine.answeredBy).first} said yes
              </p>
            ) : null}
            <div>
              <p className="text-base font-bold text-muted-foreground">
                {how === 'cash' ? 'Give this cash' : `Send this by ${howText}`} to{' '}
                {order.customerName}
              </p>
              <p className="text-6xl leading-tight font-extrabold tabular-nums">
                {formatPeso(amount)}
              </p>
            </div>
            <ul className="flex justify-center -space-x-3">
              {chosen.map((l) => (
                <li key={l.key}>
                  <ItemPic
                    name={l.name}
                    photo={l.photo}
                    width={128}
                    className="size-16 ring-4 ring-popover"
                  />
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">
              {what} · {why}
            </p>
            {whole && order.memberStamps !== null ? (
              <p className="flex items-center gap-2 rounded-full bg-member-soft px-3.5 py-1.5 text-sm font-semibold text-member-text">
                <StampIcon aria-hidden="true" className="size-4" />
                The stamp from this order goes back too
              </p>
            ) : null}
            <Button className="h-14 w-full gap-2 text-base font-bold" onClick={done}>
              <CheckIcon aria-hidden="true" />
              {how === 'cash' ? 'I gave the cash' : 'I sent it'}
            </Button>
            <p className="text-xs text-muted-foreground">
              Saved under your name, {me.person.first}. Sales and your drawer change with it.
            </p>
          </div>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
