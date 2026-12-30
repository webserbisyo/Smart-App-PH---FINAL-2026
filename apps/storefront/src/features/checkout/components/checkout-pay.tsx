'use client';

import { HandCoinsIcon } from 'lucide-react';
import {
  formatPeso,
  isTransfer,
  paymentLabel,
  words,
  type OrderType,
  type PaymentOption,
  type Storefront,
} from '@smartapp/core';
import { PayChoice } from '@smartapp/ui/compositions/pay-choice';
import { CheckoutStep } from './checkout-step';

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
}

/**
 * Step 3, payment: method cards with icons (c-radio-group-9, recommended badge c-radio-group-15) and, for a
 * transfer, one small card with how much to send now and what is left (T256). The QR, the account number and the
 * screenshot all come on the receipt after the order is placed, so nobody pays for an order that did not go through.
 */
export function CheckoutPay({
  sf,
  options,
  selected,
  onSelect,
  totalCentavos,
  downpaymentCentavos,
  orderType,
}: CheckoutPayProps) {
  const account = sf.payments.find((p) => p.id === selected);
  const D = words.shop.downpayment;

  return (
    <CheckoutStep step={3} id="checkout-pay" title={words.checkout.paySection}>
      <PayChoice options={options} selected={selected} onSelect={onSelect} paidAhead={false} />

      {account && isTransfer(account.method) ? (
        <div className="flex flex-col gap-2 rounded-3xl bg-muted/60 p-4 text-sm">
          <p className="flex items-baseline justify-between gap-3">
            <span className="font-semibold">
              {downpaymentCentavos === null ? words.checkout.amountToPay : D.payNow}
            </span>
            <span className="text-lg font-extrabold tabular">
              {formatPeso(downpaymentCentavos ?? totalCentavos)}
            </span>
          </p>
          {downpaymentCentavos !== null ? (
            <p className="flex items-baseline justify-between gap-3">
              <span className="text-muted-foreground">{D.rest(orderType)}</span>
              <span className="font-semibold tabular">
                {formatPeso(totalCentavos - downpaymentCentavos)}
              </span>
            </p>
          ) : null}
          <p className="flex items-start gap-2 border-t border-border/60 pt-3 text-muted-foreground">
            <HandCoinsIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {words.checkout.payAfter(paymentLabel(account))}
          </p>
        </div>
      ) : null}
    </CheckoutStep>
  );
}
