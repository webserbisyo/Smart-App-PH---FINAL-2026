import { describe, expect, it } from 'vitest';
import {
  orderSummaryText,
  SUMMARY_MAX_LINES,
  telHref,
  type OrderSummaryInput,
} from '../src/rules/order-summary.js';

const line = (over: Partial<OrderSummaryInput['lines'][number]> = {}) => ({
  name: 'Ube Taro Milk Tea',
  variantLabel: 'Large',
  optionLabels: ['Pearls'],
  note: 'less ice',
  qty: 2,
  unitPrice: 13500,
  lineTotal: 27000,
  itemId: 'item-1',
  variantId: 'variant-1',
  optionIds: [],
  ...over,
});

const order: OrderSummaryInput = {
  orderNo: 7,
  type: 'delivery',
  placedAt: '2026-12-05T06:27:00.000Z',
  scheduledAt: '2026-12-05T08:00:00.000Z',
  customerName: 'Ana Reyes',
  lines: [
    line(),
    line({
      name: 'Lychee Tea',
      variantLabel: null,
      optionLabels: [],
      note: '',
      qty: 1,
      lineTotal: 12000,
    }),
  ],
  totals: { subtotal: 39000, deliveryFee: 5000, discount: 2000, total: 42000 },
  paymentMethod: 'gcash',
  paymentStatus: 'paid',
  pickupCode: 'YQXG',
  rewardTitle: null,
  note: 'Gate is blue',
};

describe('orderSummaryText (T154)', () => {
  const text = orderSummaryText({
    shopName: 'Halo Dessert Bar',
    order,
    receiptUrl: 'https://halo.webserbisyo.com/o/tok-123',
  });

  it('carries the whole order', () => {
    expect(text).toBe(
      [
        'Halo Dessert Bar · Order #007',
        'Placed Sat, Dec 5, 2:27 PM',
        'Delivery · Sat, Dec 5, 4 PM',
        'Name: Ana Reyes',
        '',
        '2× Ube Taro Milk Tea (Large) + Pearls · ₱270',
        '   Note: less ice',
        '1× Lychee Tea · ₱120',
        'Note: Gate is blue',
        '',
        'Subtotal · ₱390',
        'Delivery fee · ₱50',
        'Discount · −₱20',
        'Total · ₱420',
        'Payment: GCash · Paid',
        '',
        'Pickup code: YQXG',
        'Receipt: https://halo.webserbisyo.com/o/tok-123',
      ].join('\n'),
    );
  });

  it('never carries the customer address or phone (privacy wall)', () => {
    expect(text).not.toMatch(/09\d{2}|\+63|Street|Brgy/);
  });

  it('folds long orders so the Messenger link stays short', () => {
    const many = orderSummaryText({
      shopName: 'Shop',
      order: {
        ...order,
        lines: Array.from({ length: SUMMARY_MAX_LINES + 3 }, () => line({ note: '' })),
      },
      receiptUrl: 'https://x.test/o/t',
    });
    expect(many).toContain('+ 3 more items');
    expect(many.split('\n').filter((row) => row.startsWith('2×'))).toHaveLength(SUMMARY_MAX_LINES);
  });

  it('says Pay on delivery for unpaid cash on delivery', () => {
    const cod = orderSummaryText({
      shopName: 'Shop',
      order: { ...order, paymentMethod: 'cod', paymentStatus: 'unpaid' },
      receiptUrl: 'https://x.test/o/t',
    });
    expect(cod).toContain('Payment: Cash on delivery · Pay on delivery');
  });
});

describe('telHref', () => {
  it('keeps only digits and a leading plus', () => {
    expect(telHref('0917 801 2201')).toBe('tel:09178012201');
    expect(telHref('+63 917-801-2201')).toBe('tel:+639178012201');
  });
});
