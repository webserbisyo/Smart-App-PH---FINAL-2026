import { describe, expect, it, vi } from 'vitest';
import type { SalesData, SalesItem, SalesSeller, SalesSlot, StaffFaceData } from '@smartapp/core';
import {
  aboutPeso,
  inGroup,
  metricOf,
  slotKey,
  slowestDay,
  thanText,
} from '../src/features/sales/numbers.js';
import { SalesSearchSchema } from '../src/features/sales/search.js';
import { sellerRows } from '../src/features/sales/team-look.js';
import { priceStep } from '../src/features/sales/what-if.js';

vi.mock('../src/app/env.js', () => ({
  env: {
    VITE_API_URL: 'http://localhost:4000',
    VITE_STOREFRONT_URL: 'http://localhost:3000',
    VITE_SHOW_KIT: 'false',
  },
}));

const TODAY = '2026-12-30';
const slot = (patch: Partial<SalesSlot>): SalesSlot => ({
  date: TODAY,
  hour: null,
  sales: 0,
  orders: 0,
  left: null,
  ...patch,
});
const item = (itemId: string, qty: number, before: number, patch: Partial<SalesItem> = {}) =>
  ({
    itemId,
    name: itemId,
    photo: null,
    size: null,
    price: 10_000,
    cost: null,
    qty,
    sales: qty * 10_000,
    left: null,
    before,
    trend: qty > before ? 'up' : qty < before ? 'down' : 'same',
    perSlot: [],
    active: true,
    soldOut: false,
    pairIds: [],
    ...patch,
  }) satisfies SalesItem;
const base: SalesData = {
  asOf: `${TODAY}T02:00:00.000Z`,
  from: '2026-12-24',
  to: TODAY,
  step: 'day',
  money: {
    received: 0,
    toCheck: { amount: 0, count: 0 },
    toCollect: { amount: 0, count: 0 },
    places: [],
  },
  mix: { types: [], buyers: [] },
  numbers: { sales: 0, orders: 0, average: null, left: null },
  slots: [],
  before: {
    from: '2026-12-17',
    to: '2026-12-23',
    numbers: { sales: 0, orders: 0, average: null, left: null },
    slots: [],
  },
  path: { menu: 0, discounts: 0, givenBack: 0, delivery: 0, sales: 0, cost: null, left: null },
  items: [],
  costs: null,
  sellers: [],
  makers: [],
  earliest: '2026-07-01',
};

describe('the numbers on the Sales page (T233)', () => {
  it('an average and what is left are in whole pesos', () => {
    expect(aboutPeso(9_724_750)).toBe('₱97,248');
    expect(metricOf('average', slot({ sales: 100_000, orders: 3 }))).toBe(33_300);
  });

  it('a day without an order has no average and draws no bar', () => {
    expect(metricOf('average', slot({}))).toBe(0);
    expect(metricOf('left', slot({ sales: 5_000, orders: 1 }))).toBe(0);
  });

  it('an hour and its day have different names', () => {
    expect(slotKey(slot({ hour: 9 }))).not.toBe(slotKey(slot({})));
  });

  it('says what the days are measured against', () => {
    expect(thanText({ from: TODAY, to: TODAY }, TODAY, 13)).toBe(
      'than last Wednesday by this time',
    );
    expect(thanText({ from: '2026-12-29', to: '2026-12-29' }, TODAY, 13)).toBe(
      'than the Tuesday before',
    );
    expect(thanText({ from: '2026-12-24', to: TODAY }, TODAY, 7)).toBe(
      'than the same days last week',
    );
  });
});

describe('the four groups of items', () => {
  const items = [
    item('fries', 30, 10),
    item('burger', 20, 5),
    item('shake', 5, 25),
    item('juice', 4, 4),
    item('pie', 0, 0, { trend: 'none' }),
    item('old pie', 0, 0, { trend: 'none', active: false }),
  ];
  const ids = (group: Parameters<typeof inGroup>[1]) => inGroup(items, group).map((i) => i.itemId);

  it('sold, rising and slowing, the biggest change first', () => {
    expect(ids('best')).toEqual(['fries', 'burger', 'shake', 'juice']);
    expect(ids('rising')).toEqual(['fries', 'burger']);
    expect(ids('slowing')).toEqual(['shake']);
  });

  it('quiet: on the menu and not sold, never an item that was taken off', () => {
    expect(ids('still')).toEqual(['pie']);
  });
});

describe('the slowest day', () => {
  const week = [40, 50, 60, 10, 30, 45, 5].map((pesos, i) =>
    slot({ date: `2026-12-${24 + i}`, sales: pesos * 100_00, orders: 3 }),
  );

  it('is a whole day: today is not over yet', () => {
    expect(slowestDay({ ...base, slots: week }, TODAY)).toEqual({ weekday: 0, sales: 100_000 });
  });

  it('is not a day off, and needs at least five weekdays to say anything', () => {
    const closed = week.map((s, i) => (i === 3 ? { ...s, sales: 0, orders: 0 } : s));
    expect(slowestDay({ ...base, slots: closed }, TODAY)?.weekday).toBe(1);
    expect(slowestDay({ ...base, slots: week.slice(0, 4) }, TODAY)).toBeNull();
  });
});

describe('who sold what', () => {
  const face = (id: string, name: string): StaffFaceData => ({
    id,
    name,
    role: 'cashier',
    avatar: { kind: 'initials' },
  });
  const seller = (who: SalesSeller['who'], sales: number): SalesSeller => ({
    who,
    sales,
    orders: 1,
    stamps: 0,
    joined: 0,
    top: null,
    perSlot: [],
  });

  it('the app stands last however much came in by it, and two Jens keep a letter', () => {
    const rows = sellerRows({
      ...base,
      sellers: [
        seller({ kind: 'app' }, 900),
        seller({ kind: 'person', face: face('a', 'Jen Flores') }, 500),
        seller({ kind: 'person', face: face('b', 'Jen Santos') }, 300),
      ],
    });
    expect(rows.map((r) => r.name)).toEqual(['Jen F.', 'Jen S.', 'Your app']);
    expect(new Set(rows.map((r) => r.bar)).size).toBe(3);
  });
});

describe('small rules', () => {
  it('the price slider moves by a peso on a drink and by ₱50 on a cake', () => {
    expect([1_500, 14_900, 50_000, 200_000, 900_000].map(priceStep)).toEqual([
      100, 500, 1_000, 5_000, 10_000,
    ]);
  });

  it('a broken address opens the page as usual', () => {
    expect(
      SalesSearchSchema.parse({ period: 'forever', from: 'x', group: 'none', item: 5 }),
    ).toEqual({});
    expect(SalesSearchSchema.parse({ period: 'today', group: 'rising' })).toEqual({
      period: 'today',
      group: 'rising',
    });
  });
});
