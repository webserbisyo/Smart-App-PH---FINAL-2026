'use client';

import { useMemo } from 'react';
import { formatPeso, words, type OrderReceipt, type Storefront } from '@smartapp/core';
import { slipTotals } from '@smartapp/core/rules/order-summary';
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
  // The copy that prints (T154): no page id, and its QR always shows.
  readonly forPrint?: boolean;
}

export function ThermalSlip({ order, storefront, receiptUrl, forPrint = false }: ThermalSlipProps) {
  const items = useMemo<readonly ThermalReceiptItem[]>(() => slipItems(order), [order]);

  const dateStr = useMemo(() => formatManilaDateTime(order.placedAt), [order.placedAt]);
  const orderNumStr = useMemo(() => formatOrderNumber(order.orderNo), [order.orderNo]);

  const storeAddress =
    storefront.info.contact.showAddress && storefront.info.contact.address
      ? storefront.info.contact.address
      : undefined;

  const addressProp = storeAddress ? { storeAddress } : {};
  const money = slipTotals(order.totals);
  const afterProp = money.after
    ? {
        taxLabel:
          money.after.kind === 'deliveryFee' ? words.basket.deliveryFee : words.basket.discount,
        tax: formatPeso(money.after.amount),
      }
    : {};

  return (
    <div id={forPrint ? undefined : 'receipt-thermal-slip'} className="w-full px-1 py-2">
      <ThermalReceiptCard
        storeName={storefront.info.name}
        orderId={orderNumStr}
        date={dateStr}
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
              {words.receipt.paidWith(
                words.shop.paymentMethod[order.paymentMethod],
                paymentChip(order).label,
              )}
            </p>
            {order.scheduledAt && order.type !== 'walk_in' ? (
              <p className="text-xs font-semibold">
                {words.location.summary(order.type, formatManilaDateTime(order.scheduledAt))}
              </p>
            ) : null}
            {/* One QR on screen (the big one up top, T77 part 7); the printed slip keeps its own. */}
            <div className={forPrint ? 'flex justify-center' : 'hidden print:block'}>
              <QRCode value={receiptUrl} size={100}>
                <QRCodeSvg className="rounded-sm" />
              </QRCode>
            </div>
            <p className="text-sm font-bold tracking-widest">
              {words.receipt.slipCode(order.pickupCode, order.type)}
            </p>
          </div>
        }
      />
    </div>
  );
}
