'use client';

import { useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import {
  formatPeso,
  pesoAmountText,
  paymentLabel,
  parseDemoRef,
  words,
  type OrderReceipt,
  type PaymentInstructions,
} from '@smartapp/core';
import {
  CircularProgress,
  CircularProgressIndicator,
  CircularProgressRange,
  CircularProgressTrack,
  CircularProgressValueText,
} from '@smartapp/ui/components/circular-progress';
import { cn } from '@smartapp/ui/lib/utils';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { formatCountdown } from '../receipt-rules';

// Only an order that still waits for a transfer shows the QR: the server draws it at once, and the code for
// Save and the bigger view comes right after the page's first JavaScript (T195, like the rider card).
const PayQr = dynamic(() => import('./pay-qr').then((m) => m.PayQr));

export interface PayCountdownProps {
  readonly order: OrderReceipt;
  readonly shopName: string;
}

// One shared one-second clock for every countdown on the page.
let currentEpochSeconds = 0;
const timerListeners = new Set<() => void>();
let timerInterval: ReturnType<typeof setInterval> | null = null;

function subscribeTimer(listener: () => void): () => void {
  timerListeners.add(listener);
  timerInterval ??= setInterval(() => {
    currentEpochSeconds = Math.floor(Date.now() / 1000);
    for (const l of timerListeners) {
      l();
    }
  }, 1000);

  return () => {
    timerListeners.delete(listener);
    if (timerListeners.size === 0 && timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  };
}

function getTimerSnapshot(): number {
  currentEpochSeconds ||= Math.floor(Date.now() / 1000);
  return currentEpochSeconds;
}

// The server and the first paint show no time, so the markup always matches (no hydration error).
function getServerTimerSnapshot(): number | null {
  return null;
}

function DetailRow({
  label,
  value,
  copy,
  copyLabel,
  strong = false,
}: {
  label: string;
  value: string;
  copy?: string;
  copyLabel?: string;
  strong?: boolean;
}) {
  // A list row, not dt/dd: the Copy button can't live inside a definition list (decision R44).
  return (
    <li
      className={cn(
        'flex min-h-14 items-center justify-between gap-3 rounded-2xl px-3.5 py-2',
        strong ? 'bg-shop-10-soft text-shop-10-soft-foreground' : 'bg-muted/60',
      )}
    >
      <div className="flex min-w-0 flex-col">
        <span className={cn('text-xs', strong ? 'font-medium' : 'text-muted-foreground')}>
          {label}
        </span>
        <span
          className={cn(
            'font-semibold break-words tabular',
            strong ? 'text-lg font-extrabold' : 'text-base',
          )}
        >
          {value}
        </span>
      </div>
      {copy && copyLabel ? (
        <CopyButton
          value={copy}
          label={copyLabel}
          iconOnly
          className="size-11 shrink-0 rounded-full"
        />
      ) : null}
    </li>
  );
}

function PaymentDetails({
  payment,
  order,
  shopName,
}: {
  payment: PaymentInstructions;
  order: OrderReceipt;
  shopName: string;
}) {
  // The whole total, or the downpayment of an order booked ahead (T195) with the rest named under it.
  const { amount } = payment;
  const rest = order.totals.total - amount;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">{words.receipt.pay.method(paymentLabel(payment))}</h3>
      <ul className="flex flex-col gap-2">
        {payment.accountName ? (
          <DetailRow label={words.checkout.accountName} value={payment.accountName} />
        ) : null}
        {payment.accountNumber ? (
          <DetailRow
            label={words.checkout.accountNumber}
            value={payment.accountNumber}
            copy={payment.accountNumber}
            copyLabel={words.receipt.pay.copyAccount}
          />
        ) : null}
        <DetailRow
          label={words.receipt.pay.amount}
          value={words.shop.sendExactly(formatPeso(amount))}
          copy={pesoAmountText(amount)}
          copyLabel={words.receipt.pay.copyAmount}
          strong
        />
        {rest > 0 ? (
          <li className="flex justify-between gap-3 px-3.5 py-1 text-sm">
            <span className="text-muted-foreground">{words.shop.downpayment.rest(order.type)}</span>
            <span className="font-semibold tabular">{formatPeso(rest)}</span>
          </li>
        ) : null}
      </ul>
      {payment.qr ? (
        <PayQr
          qr={payment.qr}
          method={paymentLabel(payment)}
          accountName={payment.accountName}
          amount={formatPeso(amount)}
          shopName={shopName}
          sample={parseDemoRef(payment.qr) !== null}
        />
      ) : null}
    </div>
  );
}

/** Pay within 25:00 as a ring that empties, and the shop's details to pay, shown once. */
export function PayCountdown({ order, shopName }: PayCountdownProps) {
  const seconds = useSyncExternalStore(subscribeTimer, getTimerSnapshot, getServerTimerSnapshot);

  if (order.paymentStatus !== 'unpaid' || !order.expiresAt) {
    return null;
  }

  const countdown =
    seconds === null ? null : formatCountdown(order.expiresAt, new Date(seconds * 1000));
  const expired = countdown?.isExpired ?? false;
  const W = words.receipt.pay;

  return (
    <div id="receipt-pay-countdown" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-base font-semibold">{expired ? W.timeOver : W.title}</h2>
          <p className="text-sm text-pretty text-muted-foreground">
            {expired ? W.timeOverText : W.keepOrder}
          </p>
        </div>
        {/* The time left as a ring that empties (DiceUI Circular Progress, decision R38). */}
        <CircularProgress
          value={countdown?.progressPercent ?? 100}
          max={100}
          size={76}
          thickness={6}
          getValueText={() => (countdown ? W.within(countdown.formatted) : W.title)}
          aria-label={W.title}
          className="shrink-0"
        >
          <CircularProgressIndicator>
            <CircularProgressTrack
              className={expired ? 'text-destructive-soft' : 'text-warning-soft'}
            />
            <CircularProgressRange
              className={cn(
                'duration-slow ease-linear',
                expired ? 'text-destructive' : 'text-warning',
              )}
            />
          </CircularProgressIndicator>
          <CircularProgressValueText
            aria-hidden="true"
            className={cn(
              'text-base font-bold tabular',
              expired ? 'text-destructive-text' : 'text-foreground',
            )}
          >
            {countdown?.formatted ?? '--:--'}
          </CircularProgressValueText>
        </CircularProgress>
      </div>
      {/* Read out at 10, 5 and 1 minute only. */}
      <p aria-live="assertive" className="sr-only">
        {countdown?.shouldAnnounce ? W.within(countdown.formatted) : ''}
      </p>
      {!expired && order.payment ? (
        <PaymentDetails payment={order.payment} order={order} shopName={shopName} />
      ) : null}
    </div>
  );
}
