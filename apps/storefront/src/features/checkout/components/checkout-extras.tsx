'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  formatPeso,
  words,
  type Item,
  type OrderType,
  type PointsCard,
  type Storefront,
} from '@smartapp/core';
import { Field, FieldLabel } from '@smartapp/ui/components/field';
import { Separator } from '@smartapp/ui/components/separator';
import { Textarea } from '@smartapp/ui/components/textarea';
import type { CheckoutPrizesProps } from './checkout-prizes';
import type { CheckoutVouchersProps } from './checkout-vouchers';
import type { ReadyReward } from './checkout-reward';
import { CheckoutStep } from './checkout-step';

// Only a member with a reward ready sees this card, so it loads only then (T215, JS budget).
const CheckoutReward = dynamic(() => import('./checkout-reward').then((m) => m.CheckoutReward), {
  ssr: false,
});

// Only a member of a shop with points sees these (T240).
const CheckoutPrizes = dynamic(() => import('./checkout-prizes').then((m) => m.CheckoutPrizes), {
  ssr: false,
});
const CheckoutEarns = dynamic(() => import('./checkout-prizes').then((m) => m.CheckoutEarns), {
  ssr: false,
});

// Only while the shop has a voucher on (T241).
const CheckoutVouchers = dynamic(
  () => import('./checkout-vouchers').then((m) => m.CheckoutVouchers),
  { ssr: false },
);

const NOTE_MAX_CHARS = 300;

interface CheckoutExtrasProps {
  sf: Storefront;
  items: Item[];
  readyReward: ReadyReward | null;
  useReward: boolean;
  onUseRewardChange: (val: boolean) => void;
  onAddRewardItem: () => void;
  /** A member's prizes in a shop with points (T240), else null. */
  prizes: CheckoutPrizesProps | null;
  /** A code or a ticket (T241), or null in a shop with no voucher. */
  vouchers: Omit<CheckoutVouchersProps, 'prizes'> | null;
  /** The points this order gives, or null when it gives none. */
  earns: PointsCard | null;
  /** What the discount line is called, when it is a prize. */
  discountName: string | null;
  note: string;
  onNoteChange: (val: string) => void;
  subtotalCentavos: number;
  discountCentavos: number;
  deliveryFeeCentavos: number | null;
  totalCentavos: number;
  /** The part to send now on an order booked ahead (T195), or null when all of it is. */
  downpaymentCentavos: number | null;
  orderType: OrderType;
}

/**
 * After the steps: the reward switch in a member-coloured card (c-switch-2), then the order note
 * (c-textarea-6, grows with the text) and the totals (c-separator-6) with the consent line.
 */
export function CheckoutExtras({
  sf,
  readyReward,
  useReward,
  onUseRewardChange,
  onAddRewardItem,
  prizes,
  vouchers,
  earns,
  discountName,
  note,
  onNoteChange,
  subtotalCentavos,
  discountCentavos,
  deliveryFeeCentavos,
  totalCentavos,
  downpaymentCentavos,
  orderType,
}: CheckoutExtrasProps) {
  const remainingChars = NOTE_MAX_CHARS - note.length;

  return (
    <>
      {vouchers ? (
        <CheckoutVouchers {...vouchers} prizes={prizes} />
      ) : prizes ? (
        <CheckoutPrizes {...prizes} />
      ) : null}
      {readyReward ? (
        <CheckoutReward
          readyReward={readyReward}
          useReward={useReward}
          onUseRewardChange={onUseRewardChange}
          onAddRewardItem={onAddRewardItem}
        />
      ) : null}

      <CheckoutStep id="checkout-total" title={words.checkout.noteAndTotal}>
        <Field className="w-full">
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="checkout-order-note">{words.checkout.orderNote}</FieldLabel>
            <span
              className={`text-xs tabular ${
                remainingChars === 0
                  ? 'font-semibold text-destructive-text'
                  : remainingChars <= 20
                    ? 'text-warning-text'
                    : 'text-muted-foreground'
              }`}
            >
              {words.checkout.noteCount(note.length, NOTE_MAX_CHARS)}
            </span>
          </div>
          <Textarea
            id="checkout-order-note"
            value={note}
            maxLength={NOTE_MAX_CHARS}
            onChange={(e) => onNoteChange(e.target.value.slice(0, NOTE_MAX_CHARS))}
            placeholder={words.checkout.notePlaceholder}
            rows={2}
            className="min-h-20 resize-none rounded-xl"
          />
        </Field>

        <dl className="flex flex-col gap-2 rounded-2xl bg-muted/50 p-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{words.checkout.totals.subtotal}</dt>
            <dd className="font-medium tabular">{formatPeso(subtotalCentavos)}</dd>
          </div>

          {discountCentavos > 0 ? (
            <div className="flex justify-between gap-3 text-success-text">
              <dt>{discountName ?? words.checkout.totals.discount}</dt>
              <dd className="font-medium tabular">{formatPeso(-discountCentavos)}</dd>
            </div>
          ) : null}

          {orderType === 'delivery' ? (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{words.checkout.totals.deliveryFee}</dt>
              <dd className="font-medium tabular">
                {deliveryFeeCentavos === null
                  ? words.checkout.deliveryFeeNoAddress
                  : deliveryFeeCentavos === 0
                    ? words.shop.free
                    : formatPeso(deliveryFeeCentavos)}
              </dd>
            </div>
          ) : null}

          <Separator className="my-1" />

          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-base font-bold">{words.checkout.totals.total}</dt>
            <dd className="text-xl font-extrabold tabular">{formatPeso(totalCentavos)}</dd>
          </div>

          {earns ? (
            <CheckoutEarns points={earns} paid={subtotalCentavos - discountCentavos} />
          ) : null}
          {downpaymentCentavos !== null ? (
            <>
              <div className="flex justify-between gap-3 font-semibold">
                <dt>{words.shop.downpayment.payNow}</dt>
                <dd className="tabular">{formatPeso(downpaymentCentavos)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{words.shop.downpayment.rest(orderType)}</dt>
                <dd className="font-medium tabular">
                  {formatPeso(totalCentavos - downpaymentCentavos)}
                </dd>
              </div>
            </>
          ) : null}
        </dl>

        <p className="text-center text-xs text-muted-foreground">
          {words.checkout.privacyConsent}{' '}
          <Link
            href={`/${sf.slug}/privacy`}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {words.checkout.privacyLink}
          </Link>
        </p>
      </CheckoutStep>
    </>
  );
}
