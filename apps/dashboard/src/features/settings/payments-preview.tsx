import * as React from 'react';
import { QrCodeIcon } from 'lucide-react';
import {
  downpaymentFor,
  formatPeso,
  isTransfer,
  paymentLabel,
  resolvePaymentOptions,
  settingsWords,
  words,
  type Downpayment,
  type PaymentAccount,
  type PaymentMethod,
} from '@smartapp/core';
import { PayChoice } from '@smartapp/ui/compositions/pay-choice';
import { PayQrCard } from '@smartapp/ui/compositions/pay-qr-card';
import { TransferDetails } from '@smartapp/ui/compositions/transfer-details';
import { PhoneScroll, ShopPreviewFrame } from './preview-frame.js';

const W = settingsWords.payments;
// Any time ahead makes the sample order a booked one, which is when a downpayment is asked for (T195).
const BOOKED = '2026-01-01T00:00:00.000Z';
const NOTHING = () => undefined;

/**
 * Checkout's payment step for a pickup order (T229: the storefront's own parts and its own rule for what is
 * offered). Tap a way to see it; it starts on the first transfer and follows the way being edited, so a QR
 * just uploaded shows right away. With a downpayment on (T195) the order is one booked ahead.
 */
export function PaymentsPreview({
  slug,
  payments,
  sampleTotal,
  downpayment,
  editing,
  qrSrc,
}: {
  slug: string;
  payments: PaymentAccount[];
  sampleTotal: number;
  downpayment: Downpayment | null;
  // The way whose details are open on the page.
  editing: PaymentMethod | null;
  // The QR to show for an account: a photo just uploaded on this phone, or the saved one.
  qrSrc: (account: PaymentAccount) => string | null;
}) {
  const [picked, setPicked] = React.useState<string | null>(null);
  // Opening another way's details shows that way, until the owner taps one here.
  const [followed, setFollowed] = React.useState(editing);
  if (followed !== editing) {
    setFollowed(editing);
    if (editing) setPicked(null);
  }
  const scheduledAt = downpayment ? BOOKED : null;
  const options = resolvePaymentOptions(
    { payments, codMaxTotal: null, downpayment },
    'pickup',
    sampleTotal,
    scheduledAt,
  );
  const current =
    options.find((o) => o.accountId === picked) ??
    options.find((o) => o.method === editing) ??
    options.find((o) => isTransfer(o.method)) ??
    options[0];
  const account = payments.find((p) => p.id === current?.accountId);
  const sendNow = downpaymentFor({ payments, downpayment }, scheduledAt, sampleTotal);
  const transfer = account !== undefined && isTransfer(account.method);
  const qr = transfer ? qrSrc(account) : null;

  return (
    <ShopPreviewFrame slug={slug}>
      {(sf) => (
        <PhoneScroll
          follow={
            transfer
              ? { part: 'details', key: `${account.id} ${qr ?? ''} ${sendNow ?? ''}` }
              : { part: 'ways', key: account?.id ?? '' }
          }
        >
          <div className="flex flex-col gap-4 p-4">
            <div data-preview-part="ways" className="flex flex-col gap-0.5">
              <p className="text-base font-semibold">{words.checkout.paySection}</p>
              <p className="text-xs text-muted-foreground">{downpayment ? W.pvBooked : W.pvHint}</p>
              <p className="mt-1.5 flex justify-between gap-3 text-sm">
                <span className="text-muted-foreground">{words.shop.downpayment.orderTotal}</span>
                <span className="font-semibold tabular">{formatPeso(sampleTotal)}</span>
              </p>
            </div>
            <PayChoice
              options={options}
              selected={current?.accountId ?? null}
              onSelect={(option) => setPicked(option.accountId)}
              paidAhead={sendNow !== null}
              idPrefix="preview-pay"
            />
            {transfer ? (
              <div data-preview-part="details" className="flex flex-col gap-3">
                <div inert>
                  <TransferDetails
                    account={account}
                    total={sampleTotal}
                    downpayment={sendNow}
                    orderType="pickup"
                    qr={
                      qr ? (
                        <PayQrCard
                          key={qr}
                          src={qr}
                          method={paymentLabel(account)}
                          accountName={account.accountName}
                          amount={formatPeso(sendNow ?? sampleTotal)}
                          shopName={sf.info.name}
                          sample={account.sample}
                          onZoom={NOTHING}
                          phone
                        />
                      ) : null
                    }
                  />
                </div>
                {qr ? null : (
                  <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
                    <QrCodeIcon aria-hidden="true" className="size-4 shrink-0" />
                    {W.pvNoQr}
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </PhoneScroll>
      )}
    </ShopPreviewFrame>
  );
}
