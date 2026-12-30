import {
  manilaDate,
  manilaToDate,
  type OwnerItem,
  orderChangeWords,
  receiptWords,
  type LoyaltyUnit,
} from '@smartapp/core';
import type { ReceiptOrder } from '@/app/print/receipt-doc';

const NOTE = 50_000;

/**
 * A made-up walk-in for the receipt in Settings (T234): the shop's own first items, paid with a round note, by a member with
 * most of their stamps, so every switch has something to show.
 */
export function sampleReceipt(
  items: readonly OwnerItem[],
  goal: number | null,
  unit: LoyaltyUnit = 'stamp',
): { order: ReceiptOrder; received: number } {
  const menu = items.filter((item) => item.status === 'active').slice(0, 3);
  const lines = (
    menu.length > 0 ? menu : [{ name: receiptWords.preview.item, basePrice: 10_000 }]
  ).map((item, i) => {
    const qty = i === 1 ? 2 : 1;
    return {
      name: item.name,
      variantLabel: null,
      optionLabels: [],
      note: '',
      qty,
      lineTotal: qty * item.basePrice,
    };
  });
  const total = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  // Always the same time of day, so the paper does not change shape while they look at it.
  const at = manilaToDate(manilaDate(new Date()), '13:05').toISOString();
  return {
    received: Math.max(NOTE, Math.ceil(total / NOTE) * NOTE),
    order: {
      orderNo: 42,
      type: 'walk_in',
      status: 'completed',
      placedAt: at,
      dueAt: at,
      scheduledAt: null,
      customerName: orderChangeWords.walkIn,
      lines,
      totals: { subtotal: total, discount: 0, deliveryFee: 0, total },
      discountLabel: null,
      voucher: null,
      rewardTitle: null,
      paymentMethod: 'cash',
      balanceMethod: null,
      paymentStatus: 'paid',
      paidAmount: total,
      returnedAmount: 0,
      pickupCode: 'AB12',
      takenBy: {
        kind: 'staff',
        person: { id: 'sample', role: 'cashier', name: receiptWords.preview.served, avatar: null },
      },
      memberStamps: goal === null ? null : { have: Math.max(1, goal - 2), goal, unit },
    },
  };
}
