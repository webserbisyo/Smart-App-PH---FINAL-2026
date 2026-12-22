'use client';

import dynamic from 'next/dynamic';
import {
  formatPeso,
  isTransfer,
  paymentLabel,
  pesoAmountText,
  words,
  type OrderType,
  type Storefront,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Field, FieldLabel, FieldTitle } from '@smartapp/ui/components/field';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { AlertTriangleIcon, HandCoinsIcon } from 'lucide-react';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import type { PaymentOption } from '../checkout-rules';
import { CheckoutStep } from './checkout-step';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';

// The QR shows only once a transfer is picked, so its code comes after checkout's first JavaScript (T195:
// room for the downpayment rows).
const PayQr = dynamic(() => import('../../receipt/components/pay-qr').then((m) => m.PayQr), {
  loading: () => <Skeleton className="h-80 w-full rounded-2xl" />,
});

interface CheckoutPayProps {
  sf: Storefront;
  options: PaymentOption[];
  // The picked account's id (T84): each way to pay, and each bank, is its own option.
  selected: string | null;
  onSelect: (option: PaymentOption) => void;
  totalCentavos: number;
  /** The part to send now on an order booked ahead (T195), or null when all of it is. */
  downpaymentCentavos: number | null;
  orderType: OrderType;
  error?: string | undefined;
}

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
        label={words.checkout.copyField(label)}
        iconOnly
        className="size-11 shrink-0 rounded-full"
      />
    </div>
  );
}

/**
 * Step 3, payment: method cards with icons (c-radio-group-9, recommended badge c-radio-group-15),
 * the COD limit note (c-alert-7) and, for transfers, the account and exact amount with Copy.
 */
export function CheckoutPay({
  sf,
  options,
  selected,
  onSelect,
  totalCentavos,
  downpaymentCentavos,
  orderType,
  error,
}: CheckoutPayProps) {
  const selectedConfig = sf.payments.find((p) => p.id === selected);
  const sendNow = downpaymentCentavos ?? totalCentavos;
  const isSelectedTransfer = selectedConfig ? isTransfer(selectedConfig.method) : false;

  return (
    <CheckoutStep step={3} id="checkout-pay" title={words.checkout.paySection}>
      {downpaymentCentavos !== null ? (
        <Alert variant="info">
          <HandCoinsIcon aria-hidden="true" />
          <AlertDescription>{words.shop.downpayment.note}</AlertDescription>
        </Alert>
      ) : null}
      <RadioGroup
        value={selected ?? ''}
        onValueChange={(val) => {
          const option = options.find((o) => o.accountId === val);
          if (option) onSelect(option);
        }}
        className="gap-2"
      >
        {options.map((opt) => {
          return (
            <FieldLabel
              key={opt.accountId}
              htmlFor={`pay-${opt.accountId}`}
              className={`rounded-2xl ${opt.disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <Field
                orientation="horizontal"
                data-disabled={opt.disabled ? 'true' : undefined}
                className="min-h-14 items-center gap-3 px-3.5"
              >
                <PayMethodBadge method={opt.method} />
                <FieldTitle className="min-w-0 flex-1 flex-wrap gap-x-2 gap-y-1 text-base">
                  <span>{opt.label}</span>
                  {opt.isRecommended ? (
                    <Badge variant="secondary" size="lg" radius="full">
                      {words.checkout.recommended}
                    </Badge>
                  ) : null}
                </FieldTitle>
                <RadioGroupItem
                  value={opt.accountId}
                  id={`pay-${opt.accountId}`}
                  disabled={opt.disabled}
                />
              </Field>
              {opt.disabled && opt.disabledReason ? (
                <div className="px-3.5 pb-3">
                  <Alert variant="warning" className="py-2">
                    <AlertTriangleIcon aria-hidden="true" />
                    <AlertDescription>{opt.disabledReason}</AlertDescription>
                  </Alert>
                </div>
              ) : null}
            </FieldLabel>
          );
        })}
      </RadioGroup>

      {error ? <p className="text-sm text-destructive-text">{error}</p> : null}

      {isSelectedTransfer && selectedConfig ? (
        <div className="flex flex-col gap-2 rounded-3xl bg-muted/60 p-3">
          <div className="flex items-center justify-between px-1 pt-1">
            <span className="text-sm font-semibold">{words.checkout.transferDetails}</span>
            {selectedConfig.sample ? (
              <Badge variant="outline" size="lg" radius="full">
                {words.checkout.sampleLabel}
              </Badge>
            ) : null}
          </div>

          {selectedConfig.method === 'bank' && selectedConfig.bank ? (
            <DetailRow
              label={words.checkout.bank}
              value={paymentLabel(selectedConfig)}
              copy={paymentLabel(selectedConfig)}
            />
          ) : null}
          {selectedConfig.accountName ? (
            <DetailRow
              label={words.checkout.accountName}
              value={selectedConfig.accountName}
              copy={selectedConfig.accountName}
            />
          ) : null}
          {selectedConfig.accountNumber ? (
            <DetailRow
              label={words.checkout.accountNumber}
              value={selectedConfig.accountNumber}
              copy={selectedConfig.accountNumber}
            />
          ) : null}
          <DetailRow
            label={words.checkout.amountToPay}
            value={words.checkout.sendExactly(formatPeso(sendNow))}
            copy={pesoAmountText(sendNow)}
            strong
          />
          {downpaymentCentavos !== null ? (
            <p className="flex justify-between gap-3 px-3.5 py-1 text-sm">
              <span className="text-muted-foreground">
                {words.shop.downpayment.rest(orderType)}
              </span>
              <span className="font-semibold tabular">
                {formatPeso(totalCentavos - downpaymentCentavos)}
              </span>
            </p>
          ) : null}

          {selectedConfig.qr ? (
            <PayQr
              qr={selectedConfig.qr}
              method={paymentLabel(selectedConfig)}
              accountName={selectedConfig.accountName}
              amount={formatPeso(sendNow)}
              shopName={sf.info.name}
              sample={selectedConfig.sample}
            />
          ) : null}

          <p className="px-1 pb-1 text-sm text-muted-foreground">
            {words.checkout.uploadProofNotice}
          </p>
        </div>
      ) : null}
    </CheckoutStep>
  );
}
