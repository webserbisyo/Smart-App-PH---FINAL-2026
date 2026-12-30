import * as React from 'react';
import { CheckIcon } from 'lucide-react';
import {
  balanceOf,
  balanceWay,
  downpaymentAmount,
  errorWords,
  formatPeso,
  isPartPaid,
  isPayLater,
  isTransfer,
  ordersWords,
  words,
  type BoardOrder,
  type PaymentMethod,
} from '@smartapp/core';
import { errorCodeOf, useRecordPayment, useStorefront } from '@smartapp/data';
import { Field, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { CustomerAvatar, OrderMeta, customerTitle } from '@/app/orders/customer-avatar';
import { PesoInput } from '@/app/peso-input';
import { useOnlineStatus } from '@/app/use-online-status';

const R = ordersWords.detail.record;
const PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:ring-1 aria-pressed:ring-primary';
const PARTS = ['full', 'part'] as const;
// The amounts people hand over as a first part; the two biggest that fit are offered, with Half.
const NOTES = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000];

function quickAmounts(left: number): { amount: number; label: string }[] {
  const half = downpaymentAmount({ kind: 'percent', value: 50 }, left);
  const round = NOTES.filter((n) => n < left && n !== half).slice(-2);
  return [
    ...round.map((amount) => ({ amount, label: formatPeso(amount) })),
    ...(half < left ? [{ amount: half, label: R.half }] : []),
  ];
}

/** The ways this money can come: cash first, then each way to send money the shop has on. */
function waysFor(order: BoardOrder, shopMethods: readonly PaymentMethod[]): PaymentMethod[] {
  const cash: PaymentMethod = order.type === 'delivery' ? 'cod' : 'cash';
  const transfers = shopMethods.filter(isTransfer);
  // The way this order was made with stays, even when the shop has turned it off since.
  const own = isTransfer(order.paymentMethod) ? [order.paymentMethod] : [];
  return [...new Set([cash, ...transfers, ...own])];
}

export interface RecordPaymentProps {
  order: BoardOrder;
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Record payment (T195): money the owner took, all of what is left or a part of it, any way. The same sheet
 * records a downpayment on an order made by phone and collects the rest at pickup or on delivery.
 */
export function RecordPayment({ order, slug, open, onOpenChange }: RecordPaymentProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={ordersWords.detail.recordCash}
      scroll
    >
      {/* Mounted only while open, so each time starts from what is left now. */}
      {open ? <RecordForm order={order} slug={slug} onDone={() => onOpenChange(false)} /> : null}
    </ResponsiveDialog>
  );
}

function RecordForm({
  order,
  slug,
  onDone,
}: {
  order: BoardOrder;
  slug: string;
  onDone: () => void;
}) {
  const online = useOnlineStatus();
  const shop = useStorefront(slug);
  const record = useRecordPayment(slug);
  const action = useAsyncAction();
  const { due: left } = balanceOf(order);
  const ways = waysFor(
    order,
    (shop.data?.storefront.payments ?? []).map((p) => p.method),
  );
  const [kind, setKind] = React.useState<(typeof PARTS)[number]>('full');
  const [typed, setTyped] = React.useState(0);
  const [method, setMethod] = React.useState<PaymentMethod>(() =>
    isPartPaid(order) || isPayLater(order.paymentMethod) ? balanceWay(order) : order.paymentMethod,
  );
  const amount = kind === 'full' ? left : typed;
  const valid = amount > 0 && amount <= left;
  const tooMuch = kind === 'part' && typed > left;
  const way = (m: PaymentMethod) => (isPayLater(m) ? R.cash : words.shop.paymentMethod[m]);
  const row = 'flex items-center justify-between gap-3 text-sm tabular-nums';

  const save = () =>
    action
      .run(async () => {
        await record.mutateAsync({
          orderId: order.id,
          method,
          amount,
          paidSoFar: order.paidAmount,
        });
        notify({ title: R.saved(formatPeso(amount)), tone: 'success' });
        onDone();
      })
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && online) void save();
      }}
      className="flex flex-col gap-5"
    >
      <div className="flex items-center gap-3">
        <CustomerAvatar order={order} size="lg" withType className="size-11" />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-base font-bold">{customerTitle(order)}</p>
          <OrderMeta order={order} className="text-sm" />
        </div>
        <p className="shrink-0 text-xl font-extrabold tabular-nums">{formatPeso(order.total)}</p>
      </div>

      <ToggleGroup
        value={[kind]}
        onValueChange={(next) => {
          const picked = PARTS.find((k) => k === next[0]);
          if (picked) setKind(picked);
        }}
        aria-label={R.kindAria}
        spacing={2}
        className="grid w-full grid-cols-2"
      >
        {PARTS.map((k) => (
          <ToggleGroupItem
            key={k}
            value={k}
            variant="outline"
            className={cn('h-12 rounded-xl px-2 text-sm font-semibold', PRESSED)}
          >
            {R[k]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {kind === 'part' ? (
        <div className="flex flex-col gap-2.5">
          <Field data-invalid={tooMuch || undefined}>
            <FieldLabel htmlFor="record-amount" className="font-bold">
              {R.howMuch}
            </FieldLabel>
            <PesoInput
              id="record-amount"
              value={typed}
              onChange={setTyped}
              enterKeyHint="done"
              invalid={tooMuch}
              big
            />
            {tooMuch ? (
              <FieldDescription className="text-destructive-text">
                {R.tooMuch(formatPeso(left))}
              </FieldDescription>
            ) : null}
          </Field>
          <ToggleGroup
            value={typed > 0 ? [String(typed)] : []}
            onValueChange={(next) => {
              const picked = Number(next[0]);
              if (Number.isFinite(picked) && picked > 0) setTyped(picked);
            }}
            aria-label={R.quickAria}
            spacing={2}
            className="flex w-full"
          >
            {quickAmounts(left).map((quick) => (
              <ToggleGroupItem
                key={quick.amount}
                value={String(quick.amount)}
                variant="outline"
                className={cn('h-11 flex-1 rounded-xl px-2 font-semibold tabular-nums', PRESSED)}
              >
                {quick.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <span className="text-sm font-bold">{R.paidWith}</span>
        <ToggleGroup
          value={[method]}
          onValueChange={(next) => {
            const picked = ways.find((m) => m === next[0]);
            if (picked) setMethod(picked);
          }}
          aria-label={R.paidWith}
          spacing={2}
          className="grid w-full grid-cols-2 sm:grid-cols-3"
        >
          {ways.map((m) => (
            <ToggleGroupItem
              key={m}
              value={m}
              variant="outline"
              className={cn('h-12 justify-start gap-2 rounded-xl px-3 font-semibold', PRESSED)}
            >
              <PayMethodIcon method={m} className={m === 'maya' ? 'h-2.5 w-8' : 'size-5'} />
              <span className="min-w-0 truncate">{way(m)}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <dl className="flex flex-col gap-2.5 rounded-2xl border bg-muted/50 p-4">
        <div className={row}>
          <dt>{R.total}</dt>
          <dd className="font-semibold">{formatPeso(order.total)}</dd>
        </div>
        {order.paidAmount > 0 ? (
          <div className={row}>
            <dt>{R.before}</dt>
            <dd className="font-semibold">{formatPeso(order.paidAmount)}</dd>
          </div>
        ) : null}
        <div className={cn(row, 'text-success-text')}>
          <dt>{R.now}</dt>
          <dd className="font-semibold">{formatPeso(valid ? amount : 0)}</dd>
        </div>
        <div className={cn(row, 'border-t border-dashed pt-2.5 font-bold')}>
          <dt>{R.left}</dt>
          <dd>{formatPeso(left - (valid ? amount : 0))}</dd>
        </div>
      </dl>

      <ResponsiveDialogFooter>
        <AsyncButton
          type="submit"
          status={action.status}
          busyLabel={ordersWords.detail.recordingCash}
          doneLabel={R.saved(formatPeso(amount))}
          disabled={!valid || !online}
          className="h-12 w-full text-base font-semibold"
        >
          <CheckIcon aria-hidden="true" />
          {R.save(formatPeso(valid ? amount : 0))}
        </AsyncButton>
      </ResponsiveDialogFooter>
    </form>
  );
}
