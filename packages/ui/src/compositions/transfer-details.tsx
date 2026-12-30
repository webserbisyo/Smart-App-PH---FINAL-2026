import type { ReactNode } from 'react';
import {
  formatPeso,
  paymentLabel,
  pesoAmountText,
  words,
  type OrderType,
  type PaymentAccount,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { CopyButton } from './copy-button';

const C = words.checkout;

function DetailRow({
  label,
  value,
  copy,
  strong = false,
}: {
  label: string;
  value: string;
  copy: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex min-h-14 items-center justify-between gap-3 rounded-2xl px-3.5 py-2 ${strong ? 'bg-shop-10-soft text-shop-10-soft-foreground' : 'bg-card'}`}
    >
      <div className="flex min-w-0 flex-col">
        <span className={`text-xs ${strong ? 'font-medium' : 'text-muted-foreground'}`}>
          {label}
        </span>
        <span
          className={`break-words tabular ${strong ? 'text-lg font-extrabold' : 'font-semibold'}`}
        >
          {value}
        </span>
      </div>
      <CopyButton
        value={copy}
        label={C.copyField(label)}
        iconOnly
        className="size-11 shrink-0 rounded-full"
      />
    </div>
  );
}

/**
 * Where to send the money and exactly how much, each with Copy, then the QR and what happens next: on
 * checkout once a transfer is picked, and in the Settings › Payments preview (T229).
 */
export function TransferDetails({
  account,
  total,
  downpayment,
  orderType,
  qr,
}: {
  account: Pick<PaymentAccount, 'method' | 'bank' | 'accountName' | 'accountNumber' | 'sample'>;
  total: number;
  /** The part to send now on an order booked ahead (T195), or null when all of it is. */
  downpayment: number | null;
  orderType: OrderType;
  // The QR to pay with, when the shop added one.
  qr?: ReactNode;
}) {
  const sendNow = downpayment ?? total;
  const rows = [
    [C.bank, account.method === 'bank' && account.bank ? paymentLabel(account) : null],
    [C.accountName, account.accountName],
    [C.accountNumber, account.accountNumber],
  ] as const;
  return (
    <div className="flex flex-col gap-2 rounded-3xl bg-muted/60 p-3">
      <div className="flex items-center justify-between px-1 pt-1">
        <span className="text-sm font-semibold">{C.transferDetails}</span>
        {account.sample ? (
          <Badge variant="outline" size="lg" radius="full">
            {C.sampleLabel}
          </Badge>
        ) : null}
      </div>

      {rows.map(([label, value]) =>
        value ? <DetailRow key={label} label={label} value={value} copy={value} /> : null,
      )}
      <DetailRow
        label={C.amountToPay}
        value={C.sendExactly(formatPeso(sendNow))}
        copy={pesoAmountText(sendNow)}
        strong
      />
      {downpayment !== null ? (
        <p className="flex justify-between gap-3 px-3.5 py-1 text-sm">
          <span className="text-muted-foreground">{words.shop.downpayment.rest(orderType)}</span>
          <span className="font-semibold tabular">{formatPeso(total - downpayment)}</span>
        </p>
      ) : null}

      {qr}

      <p className="px-1 pb-1 text-sm text-muted-foreground">{C.uploadProofNotice}</p>
    </div>
  );
}
