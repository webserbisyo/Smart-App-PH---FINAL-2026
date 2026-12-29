'use client';

import dynamic from 'next/dynamic';
import {
  formatPeso,
  isTransfer,
  paymentLabel,
  words,
  type OrderType,
  type PaymentOption,
  type Storefront,
} from '@smartapp/core';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { PayChoice } from '@smartapp/ui/compositions/pay-choice';
import { TransferDetails } from '@smartapp/ui/compositions/transfer-details';
import { CheckoutStep } from './checkout-step';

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
}

/**
 * Step 3, payment: method cards with icons (c-radio-group-9, recommended badge c-radio-group-15),
 * the COD limit note (c-alert-7) and, for transfers, the account and exact amount with Copy. The parts are
 * shared with the dashboard's Settings › Payments preview (T229).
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

  return (
    <CheckoutStep step={3} id="checkout-pay" title={words.checkout.paySection}>
      <PayChoice
        options={options}
        selected={selected}
        onSelect={onSelect}
        paidAhead={downpaymentCentavos !== null}
      />

      {account && isTransfer(account.method) ? (
        <TransferDetails
          account={account}
          total={totalCentavos}
          downpayment={downpaymentCentavos}
          orderType={orderType}
          qr={
            account.qr ? (
              <PayQr
                qr={account.qr}
                method={paymentLabel(account)}
                accountName={account.accountName}
                amount={formatPeso(downpaymentCentavos ?? totalCentavos)}
                shopName={sf.info.name}
                sample={account.sample}
              />
            ) : null
          }
        />
      ) : null}
    </CheckoutStep>
  );
}
