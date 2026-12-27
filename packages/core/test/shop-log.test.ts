import { describe, expect, it } from 'vitest';
import {
  accountLog,
  activityAmount,
  addOnLog,
  itemLog,
  type OwnerItem,
  type OwnerOptionGroup,
  type PaymentAccount,
  type Variant,
} from '../src/index.js';

const NOW = new Date('2026-12-27T04:00:00Z');
const size = (id: string, name: string | null, price: number, over: Partial<Variant> = {}) => ({
  id,
  values: name ? [name] : [],
  price,
  priceOverride: null,
  availability: 'available' as const,
  soldOutUntil: null,
  ...over,
});
const item = (variants: Variant[]): OwnerItem => ({
  id: 'burger',
  categoryId: 'c',
  name: 'Smash burger',
  description: null,
  photos: [],
  basePrice: variants[0]?.price ?? 0,
  axes: [],
  variants,
  optionGroupIds: [],
  pairingIds: [],
  featured: false,
  isNew: false,
  status: 'active',
  noticeDays: 0,
  dailyLimit: null,
  sample: false,
  hasOrders: true,
});

describe('what a saved item writes down (T226)', () => {
  it('writes a price change with the size it is about', () => {
    const before = item([size('s', 'Single', 15000), size('d', 'Double', 20000)]);
    const after = item([size('s', 'Single', 16500), size('d', 'Double', 20000)]);
    expect(itemLog(before, after, NOW)).toEqual([
      {
        action: 'price_changed',
        itemId: 'burger',
        subject: 'Smash burger, Single',
        before: 15000,
        after: 16500,
      },
    ]);
  });

  it('writes one line for the whole item when every size changed the same way', () => {
    const before = item([size('s', 'Single', 15000), size('d', 'Double', 20000)]);
    const off = { availability: 'sold_out' as const };
    const after = item([size('s', 'Single', 15000, off), size('d', 'Double', 20000, off)]);
    expect(itemLog(before, after, NOW)).toEqual([
      { action: 'item_sold_out', itemId: 'burger', subject: 'Smash burger' },
    ]);
  });

  it('writes nothing when nothing changed, and nothing for a new or a removed size', () => {
    const before = item([size('s', 'Single', 15000), size('d', 'Double', 20000)]);
    expect(itemLog(before, before, NOW)).toEqual([]);
    const after = item([size('s', 'Single', 15000), size('t', 'Triple', 26000)]);
    expect(itemLog(before, after, NOW)).toEqual([]);
  });

  it('counts "sold out today" that ended by itself as available already', () => {
    const over = { soldOutUntil: '2026-12-27T01:00:00.000Z' };
    const before = item([size('s', null, 15000, { availability: 'sold_out_today', ...over })]);
    const after = item([size('s', null, 15000)]);
    expect(itemLog(before, after, NOW)).toEqual([]);
  });

  it('writes a price and a sold out of one save as two lines', () => {
    const before = item([size('s', null, 15000)]);
    const after = item([size('s', null, 16000, { availability: 'sold_out' })]);
    expect(itemLog(before, after, NOW).map((l) => l.action)).toEqual([
      'price_changed',
      'item_sold_out',
    ]);
  });

  it('writes each add-on on its own line', () => {
    const group = (cheese: number, bacon: boolean): OwnerOptionGroup => ({
      id: 'g',
      name: 'Extras',
      min: 0,
      max: 2,
      usedBy: 1,
      options: [
        { id: 'c', name: 'Cheese', priceDelta: cheese, isDefault: false, soldOut: false },
        { id: 'b', name: 'Bacon', priceDelta: 3500, isDefault: false, soldOut: bacon },
      ],
    });
    expect(addOnLog(group(2000, false), group(2500, true))).toEqual([
      {
        action: 'price_changed',
        itemId: null,
        subject: 'Extras, Cheese',
        before: 2000,
        after: 2500,
      },
      { action: 'item_sold_out', itemId: null, subject: 'Extras, Bacon' },
    ]);
  });
});

describe('what a saved way to pay writes down (T226)', () => {
  const gcash: PaymentAccount = {
    id: 'g',
    method: 'gcash',
    bank: null,
    accountName: 'Ana',
    accountNumber: '0917 555 4821',
    qr: null,
    sample: false,
  };
  const cash: PaymentAccount = {
    ...gcash,
    id: 'c',
    method: 'cash',
    accountName: null,
    accountNumber: null,
  };

  it('keeps only the last 4 digits', () => {
    expect(accountLog([cash], [cash, gcash])).toEqual([
      { action: 'account_added', subject: 'GCash ending 4821' },
    ]);
  });

  it('sees another number, another name and another QR; not the order they are in', () => {
    for (const change of [{ accountNumber: '09175550000' }, { accountName: 'Ben' }, { qr: 'x' }])
      expect(accountLog([gcash], [{ ...gcash, ...change }]).map((l) => l.action)).toEqual([
        'account_changed',
      ]);
    expect(accountLog([cash, gcash], [gcash, cash])).toEqual([]);
  });

  it('names a removed way to pay, and one without a number', () => {
    expect(accountLog([cash, gcash], [])).toEqual([
      { action: 'account_removed', subject: 'Cash' },
      { action: 'account_removed', subject: 'GCash ending 4821' },
    ]);
  });
});

describe('the amount beside a line (T226)', () => {
  const line = { id: 'x', at: NOW.toISOString(), by: { kind: 'owner' as const } };
  const order = { id: 'o', orderNo: 4 };
  it('shows money that moved, and nothing for a cancelled order nobody paid', () => {
    expect(activityAmount({ ...line, kind: 'give_back', order, amount: 100, method: 'cash' })).toBe(
      100,
    );
    expect(activityAmount({ ...line, kind: 'cancelled', order, amount: 0, note: null })).toBeNull();
    expect(
      activityAmount({ ...line, kind: 'order_changed', order, before: 1, after: 2 }),
    ).toBeNull();
  });
});
