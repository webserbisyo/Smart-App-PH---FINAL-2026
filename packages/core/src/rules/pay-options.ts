// The ways to pay a customer may pick for one order. Here since T229: checkout and the dashboard's
// Settings › Payments preview read the same rule, so the preview shows exactly what checkout offers.
import type { OrderType, PaymentMethod } from '../schemas/enums.js';
import type { Storefront } from '../schemas/storefront.js';
import { paymentLabel, words } from '../words.js';
import { asksDownpayment } from './downpayment.js';
import { formatPeso } from './money.js';
import { isTransfer } from './order-rules.js';

export interface PaymentOption {
  // The shop account this option pays (T84); a shop can have up to three banks.
  accountId: string;
  method: PaymentMethod;
  label: string;
  disabled: boolean;
  disabledReason: string | null;
  isRecommended: boolean;
  accountName?: string | null | undefined;
  accountNumber?: string | null | undefined;
  qrPhoto?: string | null | undefined;
}

/**
 * Resolves available payment methods based on:
 * - Order type: cash (walk-in, pickup), COD (delivery only), transfers (all).
 * - COD limit: over limit disables COD with alert message.
 * - Recommended badge: on the shop's first configured transfer method.
 * - Downpayment (T195): an order booked for later at a shop that asks for one is paid ahead, so only
 *   the ways to send money show.
 */
export function resolvePaymentOptions(
  sf: Pick<Storefront, 'payments' | 'codMaxTotal' | 'downpayment'>,
  type: OrderType,
  totalCentavos: number,
  scheduledAt: string | null = null,
): PaymentOption[] {
  let firstTransferSeen = false;
  // With two or more banks, each shows by its bank so the customer picks which (T84).
  const banks = sf.payments.filter((p) => p.method === 'bank').length;

  const paidAhead = asksDownpayment(sf, scheduledAt);

  const results: PaymentOption[] = [];

  for (const p of sf.payments) {
    const { method } = p;
    const isCod = method === 'cod';
    const isCash = method === 'cash';
    const transfer = isTransfer(method);

    if (paidAhead && !transfer) {
      continue;
    }

    // Cash is only for walk-in and pickup
    if (isCash && type === 'delivery') {
      continue;
    }

    // COD is only for delivery
    if (isCod && type !== 'delivery') {
      continue;
    }

    // QR Ph is paid by its QR alone: without one, the option is left out (T107).
    if (method === 'qr_ph' && !p.qr) {
      continue;
    }

    let disabled = false;
    let disabledReason: string | null = null;

    if (isCod && sf.codMaxTotal !== null && totalCentavos > sf.codMaxTotal) {
      disabled = true;
      disabledReason = words.checkout.codLimitAlert(formatPeso(sf.codMaxTotal));
    }

    let isRecommended = false;
    if (transfer && !firstTransferSeen) {
      firstTransferSeen = true;
      isRecommended = true;
    }

    const label = banks > 1 ? paymentLabel(p) : words.shop.paymentMethod[method];

    results.push({
      accountId: p.id,
      method,
      label,
      disabled,
      disabledReason,
      isRecommended,
      accountName: p.accountName,
      accountNumber: p.accountNumber,
      qrPhoto: p.qr,
    });
  }

  return results;
}
