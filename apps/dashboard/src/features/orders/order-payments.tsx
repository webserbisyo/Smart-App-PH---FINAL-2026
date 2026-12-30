import { CornerUpLeftIcon } from 'lucide-react';
import {
  formatManila,
  formatPeso,
  orderPaymentWords,
  words,
  type OrderPayment,
} from '@smartapp/core';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import { cn } from 'cn';
import { WhoGave } from './given-back.js';

const W = orderPaymentWords;

/** Whether the rows say more than "Paid": two payments, or money that went back. */
export function hasPaymentStory(rows: readonly OrderPayment[]): boolean {
  return rows.length > 1 || rows.some((r) => r.kind === 'give_back');
}

/** Each amount that came in or went back on the order, oldest first (T226). */
export function OrderPayments({ rows }: { rows: readonly OrderPayment[] }) {
  return (
    <ul aria-label={W.title} className="divide-y overflow-hidden rounded-xl border bg-card">
      {rows.map((row) => (
        <PaymentRow key={row.id} row={row} />
      ))}
    </ul>
  );
}

function PaymentRow({ row }: { row: OrderPayment }) {
  const back = row.kind === 'give_back';
  const why = row.cause
    ? W.cause[row.cause]
    : row.photo
      ? W.photo
      : row.by === null
        ? W.copied
        : null;
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <span className="relative shrink-0">
        <PayMethodBadge method={row.method} />
        {back ? (
          <span
            aria-hidden="true"
            className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-warning-soft text-warning-text ring-2 ring-card"
          >
            <CornerUpLeftIcon className="size-3" />
          </span>
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold">
          {back ? W.gaveBack : W.paid} · {words.shop.paymentMethod[row.method]}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {[formatManila(row.at, 'datetime'), why, row.by?.kind === 'support' ? W.bySupport : null]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {row.yes ? <WhoGave by={row.by} yes={row.yes} /> : null}
      </span>
      <span
        className={cn('shrink-0 text-sm font-extrabold tabular-nums', back && 'text-warning-text')}
      >
        {back ? '−' : ''}
        {formatPeso(row.amount)}
      </span>
    </li>
  );
}
