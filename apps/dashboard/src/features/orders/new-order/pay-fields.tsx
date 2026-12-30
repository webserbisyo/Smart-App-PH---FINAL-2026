import {
  formatPeso,
  newOrderWords,
  paymentLabel,
  type OrderType,
  type PaymentMethod,
  type OwnerQuote,
  type Storefront,
  freeDeliveryLabel,
  voucherLabel,
} from '@smartapp/core';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import { cn } from 'cn';
import type { Draft } from './draft.js';

const W = newOrderWords;
const PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:ring-1 aria-pressed:ring-primary';
const TRANSFER: readonly PaymentMethod[] = ['gcash', 'maya', 'bank', 'qr_ph'];

export interface PayChoice {
  key: string;
  method: PaymentMethod;
  accountId: string | null;
  label: string;
}

/**
 * The ways the owner can record payment (T111): cash for walk-in and pickup (even when the storefront
 * has no cash), cash on delivery for delivery, and each of the shop's transfer accounts.
 */
export function payChoices(storefront: Storefront, type: OrderType): PayChoice[] {
  const list: PayChoice[] = [];
  if (type === 'delivery') {
    if (storefront.payments.some((p) => p.method === 'cod'))
      list.push({
        key: 'cod',
        method: 'cod',
        accountId: null,
        label: paymentLabel({ method: 'cod', bank: null }),
      });
  } else {
    list.push({
      key: 'cash',
      method: 'cash',
      accountId: null,
      label: paymentLabel({ method: 'cash', bank: null }),
    });
  }
  for (const account of storefront.payments) {
    if (!TRANSFER.includes(account.method)) continue;
    list.push({
      key: account.id,
      method: account.method,
      accountId: account.id,
      label: paymentLabel(account),
    });
  }
  return list;
}

export function choiceKey(draft: Pick<Draft, 'paymentMethod' | 'paymentAccountId'>): string {
  return draft.paymentAccountId ?? draft.paymentMethod;
}

/**
 * Paid with (T185): one tile per way to pay, with its icon, on the Charge and Schedule steps and when an
 * order is changed.
 */
export function MethodTiles({
  draft,
  onChange,
  storefront,
  label = W.pay.method,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  storefront: Storefront;
  label?: string | undefined;
}) {
  const choices = payChoices(storefront, draft.type);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{label}</span>
      <ToggleGroup
        value={[choiceKey(draft)]}
        onValueChange={(next) => {
          const picked = choices.find((c) => c.key === next[0]);
          if (picked)
            onChange({ paymentMethod: picked.method, paymentAccountId: picked.accountId });
        }}
        aria-label={label}
        spacing={2}
        className="grid w-full grid-cols-2 sm:max-lg:grid-cols-3 xl:grid-cols-3"
      >
        {choices.map((c) => (
          <ToggleGroupItem
            key={c.key}
            value={c.key}
            variant="outline"
            className={`h-auto min-h-12 justify-start gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold ${PRESSED}`}
          >
            <PayMethodIcon
              method={c.method}
              className={c.method === 'maya' ? 'h-2.5 w-8' : 'size-5'}
            />
            <span className="min-w-0 flex-1 truncate">{c.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** Whether the way picked is a transfer the owner checks on their phone (GCash, Maya, bank, QR Ph). */
export function isTransfer(method: PaymentMethod): boolean {
  return TRANSFER.includes(method);
}

/** Subtotal, prize, discount, delivery fee, total, and what is paid now or still to collect. */
export function Totals({
  quote,
  givenLabel,
  draft,
  editing,
  className,
}: {
  quote: OwnerQuote | undefined;
  // The discount from the counter (T231): "Senior discount", or the plain word.
  givenLabel: string;
  draft: Draft;
  editing: boolean;
  className?: string | undefined;
}) {
  if (!quote) return null;
  const paid = editing
    ? null
    : draft.paidKind === 'paid'
      ? quote.total
      : draft.paidKind === 'part'
        ? draft.partAmount
        : 0;
  const { voucher } = quote;
  const prize = voucher ? 0 : quote.discount - quote.given;
  const row = 'flex items-center justify-between gap-3 text-sm tabular-nums';
  return (
    <dl className={cn('flex flex-col gap-1.5', className)}>
      <div className={row}>
        <dt className="text-muted-foreground">{W.totals.subtotal}</dt>
        <dd>{formatPeso(quote.subtotal)}</dd>
      </div>
      {prize > 0 ? (
        <div className={row}>
          <dt className="text-muted-foreground">{W.totals.prize}</dt>
          <dd className="text-member-text">−{formatPeso(prize)}</dd>
        </div>
      ) : null}
      {voucher && quote.discount > 0 ? (
        <div className={row}>
          <dt className="text-muted-foreground">{voucherLabel(voucher.code)}</dt>
          <dd>−{formatPeso(quote.discount)}</dd>
        </div>
      ) : null}
      {quote.given > 0 ? (
        <div className={row}>
          <dt className="text-muted-foreground">{givenLabel}</dt>
          <dd>−{formatPeso(quote.given)}</dd>
        </div>
      ) : null}
      {draft.type === 'delivery' ? (
        <div className={row}>
          <dt className="text-muted-foreground">
            {freeDeliveryLabel(voucher) ?? W.totals.deliveryFee}
          </dt>
          <dd>{formatPeso(quote.deliveryFee)}</dd>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3 border-t pt-2 text-base font-bold tabular-nums">
        <dt>{W.totals.total}</dt>
        <dd>{formatPeso(quote.total)}</dd>
      </div>
      {paid !== null && draft.paidKind === 'part' ? (
        <>
          <div className={row}>
            <dt className="text-muted-foreground">{W.totals.paidNow}</dt>
            <dd>{formatPeso(paid)}</dd>
          </div>
          <div className={cn(row, 'font-semibold')}>
            <dt>{W.totals.toCollect}</dt>
            <dd>{formatPeso(Math.max(0, quote.total - paid))}</dd>
          </div>
        </>
      ) : null}
    </dl>
  );
}
