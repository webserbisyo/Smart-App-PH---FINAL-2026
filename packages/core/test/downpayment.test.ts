import { describe, expect, it } from 'vitest';
import {
  DownpaymentSchema,
  SHOP_PACKS,
  amountDueNow,
  asksDownpayment,
  balanceWay,
  downpaymentAmount,
  downpaymentFor,
  isPartPaid,
  keptDownpayment,
  methodsFor,
  moneyOf,
  quote,
  splitOf,
  type HomeSale,
  type PublicShop,
  type Storefront,
} from '../src/index.js';
import { orderSummaryText, paymentStateWord, splitRows } from '../src/rules/order-summary.js';

// T195: part of the money ahead, on orders booked for later. A food shop (Kanto Smash) and a retail shop
// (Aqualinis); both have it off, so each test turns it on.
const BOOKED = '2026-12-24T04:00:00.000Z';
const NOW = new Date('2026-12-22T04:00:00.000Z');
const half = { kind: 'percent', value: 50 } as const;
const withRule = (shop: PublicShop, patch: Partial<Storefront>): PublicShop => ({
  ...shop,
  storefront: { ...shop.storefront, ...patch },
});
const kanto = withRule(SHOP_PACKS['kanto-smash'], { downpayment: half });

describe('the downpayment amount', () => {
  it('rounds a share up to a whole peso and never asks above the total', () => {
    // The approved board: half of ₱2,697 is ₱1,349 now and ₱1,348 at pickup.
    expect(downpaymentAmount(half, 269700)).toBe(134900);
    expect(downpaymentAmount({ kind: 'percent', value: 30 }, 99900)).toBe(30000);
    expect(downpaymentAmount({ kind: 'amount', value: 50000 }, 269700)).toBe(50000);
    expect(downpaymentAmount({ kind: 'amount', value: 50000 }, 30000)).toBe(30000);
  });

  it('is only for booked orders, and only where money can be sent', () => {
    const sf = kanto.storefront;
    expect(downpaymentFor(sf, BOOKED, 269700)).toBe(134900);
    expect(downpaymentFor(sf, null, 269700)).toBeNull();
    expect(downpaymentFor(SHOP_PACKS['kanto-smash'].storefront, BOOKED, 269700)).toBeNull();
    const cashOnly = { ...sf, payments: sf.payments.filter((p) => p.method === 'cash') };
    expect(asksDownpayment(cashOnly, BOOKED)).toBe(false);
    // A fixed amount bigger than the order: the whole order is paid ahead, nothing is left.
    const fixed = { ...sf, downpayment: { kind: 'amount', value: 50000 } as const };
    expect(downpaymentFor(fixed, BOOKED, 30000)).toBeNull();
    expect(asksDownpayment(fixed, BOOKED)).toBe(true);
  });

  it('takes 5 to 95 percent, or a peso amount', () => {
    expect(DownpaymentSchema.safeParse({ kind: 'percent', value: 4 }).success).toBe(false);
    expect(DownpaymentSchema.safeParse({ kind: 'percent', value: 96 }).success).toBe(false);
    expect(DownpaymentSchema.safeParse({ kind: 'percent', value: 95 }).success).toBe(true);
    expect(DownpaymentSchema.safeParse({ kind: 'amount', value: 0 }).success).toBe(false);
  });
});

describe.each(['kanto-smash', 'aqualinis'] as const)('the price check at %s', (slug) => {
  const shop = withRule(SHOP_PACKS[slug], { downpayment: half });
  const item = shop.catalog.items.find(
    (i) => i.optionGroupIds.length === 0 && i.variants.some((v) => v.availability === 'available'),
  );
  const variant = item?.variants.find((v) => v.availability === 'available');
  const gcash = shop.storefront.payments.find((p) => p.method === 'gcash');
  const ask = (scheduledAt: string | null, paymentMethod: 'cash' | 'gcash') =>
    quote(
      { shop, now: NOW, member: null },
      {
        type: 'pickup',
        scheduledAt,
        lines: [
          { itemId: item?.id ?? '', variantId: variant?.id ?? '', optionIds: [], note: '', qty: 3 },
        ],
        delivery: null,
        paymentMethod,
        paymentAccountId: paymentMethod === 'gcash' ? (gcash?.id ?? null) : null,
        useReward: false,
      },
    );

  it('answers what to send now, and refuses cash for a booked order', () => {
    const q = ask(BOOKED, 'gcash');
    expect(q.total).toBeGreaterThan(0);
    expect(q.downpayment).toBe(downpaymentAmount(half, q.total));
    expect(q.problems).toEqual([]);
    expect(ask(BOOKED, 'cash').problems.map((p) => p.code)).toEqual(['payment_unavailable']);
    expect(methodsFor(shop, 'pickup', BOOKED)).not.toContain('cash');
  });

  it('leaves an order for now as it was', () => {
    const q = ask(null, 'cash');
    expect(q.downpayment).toBeNull();
    expect(q.problems.map((p) => p.code)).not.toContain('payment_unavailable');
  });
});

describe('an order paid in two parts', () => {
  const order = { total: 269700, paidAmount: 0, downpayment: 134900 };
  it('asks for the downpayment first, then what is left', () => {
    expect(amountDueNow(order)).toBe(134900);
    expect(amountDueNow({ ...order, paidAmount: 134900 })).toBe(134800);
    expect(amountDueNow({ ...order, downpayment: null })).toBe(269700);
    expect(amountDueNow({ ...order, paidAmount: 269700 })).toBe(0);
  });

  it('splits into what is in and what is left, until all of it is paid', () => {
    expect(splitOf({ ...order, paymentStatus: 'unpaid' })).toEqual({
      first: 134900,
      firstPaid: false,
      rest: 134800,
    });
    expect(splitOf({ ...order, paidAmount: 100000, paymentStatus: 'unpaid' })).toEqual({
      first: 100000,
      firstPaid: true,
      rest: 169700,
    });
    expect(splitOf({ ...order, paidAmount: 269700, paymentStatus: 'paid' })).toBeNull();
    expect(
      splitOf({ total: 5000, paidAmount: 0, downpayment: null, paymentStatus: 'unpaid' }),
    ).toBe(null);
  });

  it('keeps the downpayment after an edit only while it is below the total', () => {
    expect(keptDownpayment(134900, 200000)).toBe(134900);
    expect(keptDownpayment(134900, 134900)).toBeNull();
    expect(keptDownpayment(null, 5000)).toBeNull();
  });

  it('says so in words on the slip and the copied order', () => {
    const paid = {
      type: 'pickup',
      paymentMethod: 'gcash',
      paymentStatus: 'unpaid',
      paidAmount: 134900,
      downpayment: 134900,
      totals: { subtotal: 269700, discount: 0, deliveryFee: 0, total: 269700 },
    } as const;
    expect(isPartPaid(paid)).toBe(true);
    expect(paymentStateWord(paid)).toBe('Part paid');
    expect(splitRows(paid)).toEqual([
      { label: 'Paid', amount: '₱1,349' },
      { label: 'Pay at pickup', amount: '₱1,348' },
    ]);
    const text = orderSummaryText({
      shopName: 'Kanto Smash',
      receiptUrl: 'https://example.com/o/1',
      order: {
        ...paid,
        paidAmount: 0,
        type: 'delivery',
        orderNo: 12,
        placedAt: NOW.toISOString(),
        scheduledAt: BOOKED,
        customerName: 'Cathy',
        lines: [],
        pickupCode: 'AB23',
        rewardTitle: null,
        note: null,
      },
    });
    expect(text).toContain('Downpayment · ₱1,349');
    expect(text).toContain('Pay on delivery · ₱1,348');
  });

  it('collects the rest in cash unless the owner says otherwise', () => {
    expect(balanceWay({ type: 'delivery' })).toBe('cod');
    expect(balanceWay({ type: 'pickup' })).toBe('cash');
    expect(balanceWay({ type: 'pickup', balanceMethod: 'maya' })).toBe('maya');
  });
});

describe('Home counts each part where it was paid', () => {
  const accounts = [
    { id: 'cash', method: 'cash', bank: null, accountNumber: null },
    { id: 'g1', method: 'gcash', bank: null, accountNumber: '0917 000 4821' },
  ] as const;
  const sale: HomeSale = {
    dueAt: BOOKED,
    total: 269700,
    returned: [],
    type: 'pickup',
    method: 'gcash',
    pay: 'not_paid',
    accountId: 'g1',
    member: false,
    lines: [],
    paidAmount: 134900,
    downpayment: 134900,
    balanceMethod: null,
  };

  it('puts a GCash downpayment in GCash and the rest in the drawer, still to collect', () => {
    const money = moneyOf([sale], accounts);
    expect(money).toMatchObject({ orders: 1, paid: 134900, notPaid: 134800, notPaidOrders: 1 });
    const [drawer, gcash] = money.places;
    expect(gcash).toMatchObject({ kind: 'gcash', sales: 134900, paid: 134900, notPaid: 0 });
    expect(drawer).toMatchObject({ kind: 'drawer', sales: 134800, paid: 0, notPaid: 134800 });
  });

  it('counts only the downpayment as waiting while its photo is checked', () => {
    const money = moneyOf([{ ...sale, pay: 'to_check', paidAmount: 0 }], accounts);
    expect(money).toMatchObject({ paid: 0, toCheck: 134900, notPaid: 134800, toCheckOrders: 1 });
  });

  it('is one order when both parts were paid the same way', () => {
    const money = moneyOf(
      [{ ...sale, pay: 'paid', paidAmount: 269700, balanceMethod: 'gcash' }],
      accounts,
    );
    expect(money.places[1]).toMatchObject({ orders: 1, paid: 269700, notPaid: 0 });
  });
});
