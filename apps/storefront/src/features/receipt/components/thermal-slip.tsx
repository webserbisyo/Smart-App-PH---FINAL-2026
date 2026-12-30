'use client';

import { useMemo } from 'react';
import {
  freeDeliveryLabel,
  formatPeso,
  words,
  type OrderReceipt,
  type Storefront,
} from '@smartapp/core';
import { paidWays, slipState, slipTotals, splitRows } from '@smartapp/core/rules/order-summary';
import {
  ThermalReceiptCard,
  type ThermalReceiptItem,
} from '@smartapp/ui/vendor/opensource-ui/thermal-receipt';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { formatManilaDateTime, formatOrderNumber } from '../receipt-rules';
import { slipItems } from '../slip-items';
import { paymentChip } from '../receipt-look';

export interface ThermalSlipProps {
  readonly order: OrderReceipt;
  readonly storefront: Storefront;
  readonly receiptUrl: string;
}

export function ThermalSlip({ order, storefront, receiptUrl }: ThermalSlipProps) {
  const items = useMemo<readonly ThermalReceiptItem[]>(() => slipItems(order), [order]);

  const dateStr = useMemo(() => formatManilaDateTime(order.placedAt), [order.placedAt]);
  const orderNumStr = useMemo(() => formatOrderNumber(order.orderNo), [order.orderNo]);

  const storeAddress =
    storefront.info.contact.showAddress && storefront.info.contact.address
      ? storefront.info.contact.address
      : undefined;

  const addressProp = storeAddress ? { storeAddress } : {};
  const money = slipTotals(order.totals);
  const free = freeDeliveryLabel(order.voucher);
  const state = slipState(order);
  const afterProp = money.after
    ? {
        taxLabel:
          money.after.kind === 'deliveryFee'
            ? words.basket.deliveryFee
            : (order.discountLabel ?? words.basket.discount),
        tax: formatPeso(money.after.amount),
      }
    : free
      ? { taxLabel: free, tax: formatPeso(0) }
      : {};

  return (
    <div id="receipt-thermal-slip" className="w-full px-1 py-2">
      <ThermalReceiptCard
        storeName={storefront.info.name}
        orderId={orderNumStr}
        date={dateStr}
        // The order's state under the date (T170): a shown slip always says if the order was cancelled.
        // The shop's logo is in the page's top bar here, and on top of the saved picture.
        state={state.word}
        items={items}
        subtotalLabel={words.basket.subtotal}
        subtotal={formatPeso(money.subtotal)}
        totalLabel={words.basket.total}
        total={formatPeso(order.totals.total)}
        footer={words.shop.orderSlip}
        {...addressProp}
        {...afterProp}
        code={
          <div className="flex flex-col items-center gap-1.5">
            <p className="text-xs font-semibold">
              {words.receipt.paidWith(paidWays(order), paymentChip(order).label)}
            </p>
            {/* Paid in parts (T195): the downpayment and what is left. */}
            {splitRows(order).map((row) => (
              <p key={row.label} className="text-xs tabular">
                {words.receipt.paidWith(row.label, row.amount)}
              </p>
            ))}
            {order.scheduledAt && order.type !== 'walk_in' ? (
              <p className="text-xs font-semibold">
                {words.location.summary(order.type, formatManilaDateTime(order.scheduledAt))}
              </p>
            ) : null}
            {/* One QR on screen (the big one up top, T77 part 7); the printed slip keeps its own. A
                cancelled or expired order shows no code to hand over (T170). */}
            {state.void ? null : (
              <>
                <div className="hidden print:block">
                  <QRCode value={receiptUrl} size={100}>
                    <QRCodeSvg className="rounded-sm" />
                  </QRCode>
                </div>
                <p className="text-sm font-bold tracking-widest">
                  {words.receipt.slipCode(order.pickupCode, order.type)}
                </p>
              </>
            )}
          </div>
        }
      />
    </div>
  );
}
