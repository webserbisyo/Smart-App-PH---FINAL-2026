import { describe, expect, it } from 'vitest';
import {
  buildSales,
  buildSalesWeek,
  clampSales,
  goalStep,
  manilaToDate,
  SALES_MAX_DAYS,
  SalesDataSchema,
  salesBefore,
  salesDates,
  salesPeriodOf,
  SalesWeekSchema,
  SaveCostsInputSchema,
  weekView,
  type SalesInput,
  type SalesLine,
  type SalesMenuItem,
  type SalesSale,
  type StaffFaceData,
} from '../src/index.js';

const at = (date: string, clock: string): string => manilaToDate(date, clock).toISOString();
// A Friday.
const TODAY = '2027-01-08';
const NOW = manilaToDate(TODAY, '14:00');

const BURGER: SalesMenuItem = {
  id: 'burger',
  name: 'Classic Smash',
  photo: null,
  status: 'active',
  isNew: false,
  addedAt: null,
  soldOut: false,
  pairIds: ['tea'],
  sizes: [
    { id: 'b1', label: 'Single', price: 15000, cost: 6000 },
    { id: 'b2', label: 'Double', price: 22000, cost: 9000 },
  ],
};
const TEA: SalesMenuItem = {
  ...BURGER,
  id: 'tea',
  name: 'Iced Tea',
  pairIds: [],
  sizes: [{ id: 't1', label: null, price: 5000, cost: 1000 }],
};
const FRIES: SalesMenuItem = {
  ...BURGER,
  id: 'fries',
  name: 'Fries',
  pairIds: [],
  sizes: [{ id: 'f1', label: null, price: 8000, cost: null }],
};
const JEN: StaffFaceData = { id: 'jen', role: 'cashier', name: 'Jen Uy', avatar: null };
const REY: StaffFaceData = { id: 'rey', role: 'cashier', name: 'Rey Sy', avatar: null };
const CARLO: StaffFaceData = { id: 'carlo', role: 'kitchen', name: 'Carlo Go', avatar: null };

const line = (
  itemId: string,
  variantId: string,
  qty: number,
  price: number,
  cost: number | null,
  patch: Partial<SalesLine> = {},
): SalesLine => ({
  itemId,
  variantId,
  name: itemId,
  qty,
  lineTotal: price * qty,
  cost: cost === null ? null : cost * qty,
  ...patch,
});

function order(
  dueAt: string,
  lines: SalesLine[],
  patch: Partial<Pick<SalesSale, 'discount' | 'delivery' | 'givenBack' | 'takenBy' | 'type'>> = {},
): SalesSale {
  const kept = lines.reduce((n, l) => n + l.lineTotal, 0);
  const { discount = 0, delivery = 0, givenBack = 0, takenBy = null, type = 'walk_in' } = patch;
  // What was on the menu price: the pieces that came back were in it.
  const subtotal = kept + givenBack;
  const total = subtotal - discount + delivery - givenBack;
  return {
    dueAt,
    total,
    returned: givenBack > 0 ? [{ method: 'cash', accountId: null, amount: givenBack }] : [],
    type,
    method: 'cash',
    pay: 'paid',
    accountId: null,
    paidAmount: total + givenBack,
    downpayment: null,
    balanceMethod: null,
    member: false,
    lines,
    subtotal,
    discount,
    delivery,
    givenBack,
    takenBy,
  };
}

const input = (patch: Partial<SalesInput> = {}): SalesInput => ({
  now: NOW,
  dates: { from: TODAY, to: TODAY },
  storefront: { hours: [], closures: [] },
  accounts: [],
  sales: [],
  items: [BURGER, TEA, FRIES],
  people: [JEN, REY, CARLO],
  work: [],
  made: [],
  seesCosts: true,
  ...patch,
});

describe('a day counted by hand', () => {
  // 1. Two single burgers and a tea at the counter, a ₱70 senior discount.
  //    350 - 70 = 280. Costs 2 x 60 + 10 = 130.
  // 2. A double, delivered, fee ₱60, from the app. 220 + 60 = 280. Costs 90, and 60 goes to the rider.
  // 3. Two teas, one came back: 100 - 50 = 50. Both cost something: 20.
  const day = [
    order(
      at(TODAY, '09:10'),
      [line('burger', 'b1', 2, 15000, 6000), line('tea', 't1', 1, 5000, 1000)],
      {
        discount: 7000,
        takenBy: 'jen',
      },
    ),
    order(at(TODAY, '11:30'), [line('burger', 'b2', 1, 22000, 9000)], {
      delivery: 6000,
      type: 'delivery',
    }),
    order(at(TODAY, '11:45'), [line('tea', 't1', 1, 5000, 2000)], {
      givenBack: 5000,
      takenBy: 'rey',
    }),
  ];
  const data = SalesDataSchema.parse(buildSales(input({ sales: day })));

  it('goes from the menu price to what is left', () => {
    expect(data.path).toEqual({
      menu: 67000,
      discounts: 7000,
      givenBack: 5000,
      delivery: 6000,
      sales: 61000,
      cost: 24000,
      left: 31000,
    });
    const { menu, discounts, givenBack, delivery, sales, cost, left } = data.path;
    expect(menu - discounts - givenBack + delivery).toBe(sales);
    expect(sales - delivery - (cost ?? 0)).toBe(left);
  });
  it('shows the same total everywhere', () => {
    expect(data.numbers).toEqual({ sales: 61000, orders: 3, average: 20333, left: 31000 });
    expect(data.money.sales).toBe(61000);
    expect(data.slots.reduce((n, s) => n + s.sales, 0)).toBe(61000);
    expect(data.slots.reduce((n, s) => n + (s.left ?? 0), 0)).toBe(31000);
    expect(data.sellers.reduce((n, s) => n + s.sales, 0)).toBe(61000);
    expect(data.slots.map((s) => [s.hour, s.sales])).toEqual([
      [9, 28000],
      [10, 0],
      [11, 33000],
    ]);
  });
  it('counts what stayed sold, with the size that sold most', () => {
    const burger = data.items.find((i) => i.itemId === 'burger');
    expect(burger).toMatchObject({
      qty: 3,
      sales: 52000,
      size: 'Single',
      price: 15000,
      cost: 6000,
    });
    expect(burger?.perSlot).toEqual([2, 0, 1]);
    expect(data.items.find((i) => i.itemId === 'tea')).toMatchObject({ qty: 2, size: null });
    expect(data.items.find((i) => i.itemId === 'fries')).toMatchObject({ qty: 0, trend: 'none' });
    // 520 - (2 x 60 + 90) = 310 and 100 - (10 + 20) = 70. Less the ₱70 discount that is the 310 left of the day.
    expect(data.items.map((i) => i.left)).toEqual([31000, 7000, null]);
  });
  it('says who took it, the app last', () => {
    expect(
      data.sellers.map((s) => [s.who.kind === 'person' ? s.who.face.id : 'app', s.sales, s.orders]),
    ).toEqual([
      ['jen', 28000, 1],
      ['rey', 5000, 1],
      ['app', 28000, 1],
    ]);
    expect(data.sellers[0]?.top).toEqual({ name: 'burger', qty: 2 });
  });
  it('tells which items have no cost yet', () => {
    expect(data.costs).toEqual({ known: 100, missing: 1 });
  });
});

describe('costs nobody typed (S3)', () => {
  const half = [
    order(at(TODAY, '10:00'), [line('burger', 'b1', 1, 15000, 6000)]),
    order(at(TODAY, '10:30'), [line('fries', 'f1', 1, 10000, null)]),
  ];
  it('guesses the rest at the same share once half is known', () => {
    const data = buildSales(input({ sales: half }));
    // 60 of 150 is 40 percent, so ₱100 of fries is guessed at ₱40.
    expect(data.path).toMatchObject({ cost: 10000, left: 15000 });
    expect(data.costs?.known).toBe(60);
  });
  it('gives no number when most is not known', () => {
    const data = buildSales(
      input({ sales: [...half, order(at(TODAY, '11:00'), [line('fries', 'f1', 2, 10000, null)])] }),
    );
    expect(data.path).toMatchObject({ sales: 45000, cost: null, left: null });
    expect(data.numbers.left).toBeNull();
    expect(data.slots.every((s) => s.left === null)).toBe(true);
    expect(data.costs?.known).toBe(33);
  });
  it('is not bent by something given for free', () => {
    const free = order(at(TODAY, '12:00'), [line('tea', 't1', 1, 0, 1000)]);
    expect(buildSales(input({ sales: [...half, free] })).path.cost).toBe(11000);
  });
  it('can be less than nothing', () => {
    const data = buildSales(
      input({ sales: [order(at(TODAY, '10:00'), [line('tea', 't1', 1, 5000, 7000)])] }),
    );
    expect(SalesDataSchema.parse(data).path.left).toBe(-2000);
  });
  it('never sends a cost to a login that may not see it', () => {
    const data = buildSales(input({ sales: half, seesCosts: false }));
    expect(data.costs).toBeNull();
    expect(data.numbers.left).toBeNull();
    expect(data.path).toMatchObject({ sales: 25000, cost: null, left: null });
    expect(data.items.every((i) => i.cost === null && i.left === null)).toBe(true);
    expect([...data.slots, ...data.before.slots].every((s) => s.left === null)).toBe(true);
  });
  it('is zero and not unknown on a day without sales', () => {
    expect(buildSales(input({ items: [BURGER, TEA] })).numbers).toEqual({
      sales: 0,
      orders: 0,
      average: null,
      left: 0,
    });
    expect(buildSales(input({ items: [FRIES] })).numbers.left).toBeNull();
  });
});

describe('the days before (S4)', () => {
  it('puts a week next to the same weekdays', () => {
    expect(salesBefore({ from: TODAY, to: TODAY })).toEqual({
      from: '2027-01-01',
      to: '2027-01-01',
      kind: 'last_week',
    });
    expect(salesBefore({ from: '2027-01-06', to: TODAY })).toMatchObject({ from: '2026-12-30' });
    expect(salesBefore({ from: '2027-01-02', to: TODAY })).toMatchObject({
      from: '2026-12-26',
      to: '2027-01-01',
    });
    expect(salesBefore({ from: '2026-12-10', to: TODAY })).toEqual({
      from: '2026-11-10',
      to: '2026-12-09',
      kind: 'days',
    });
  });
  const lastWeek = [
    order(at('2027-01-01', '10:00'), [line('burger', 'b1', 1, 15000, 6000)]),
    order(at('2027-01-01', '14:00'), [line('burger', 'b1', 1, 15000, 6000)]),
    order(at('2027-01-01', '18:00'), [line('burger', 'b1', 3, 15000, 6000)]),
  ];
  it('stops at the same time while today is not over', () => {
    const data = buildSales(input({ sales: lastWeek }));
    expect(data.before.numbers).toMatchObject({ sales: 30000, orders: 2 });
    // The shapes behind the bars stay whole.
    expect(data.before.slots.reduce((n, s) => n + s.sales, 0)).toBe(75000);
  });
  it('takes the whole day once the days are over', () => {
    const data = buildSales(
      input({
        dates: { from: '2027-01-07', to: '2027-01-07' },
        sales: [order(at('2026-12-31', '23:50'), [line('tea', 't1', 1, 5000, 1000)])],
      }),
    );
    expect(data.before.numbers).toMatchObject({ sales: 5000, orders: 1 });
  });
});

describe('up, down and not selling (S5)', () => {
  const week = { from: '2027-01-02', to: TODAY };
  const sold = (date: string, itemId: string, qty: number) =>
    order(at(date, '10:00'), [line(itemId, 'x', qty, 5000, 1000)]);
  const trend = (now: number, before: number, patch: Partial<SalesMenuItem> = {}) => {
    const sales = [
      ...(now > 0 ? [sold('2027-01-04', 'tea', now)] : []),
      ...(before > 0 ? [sold('2026-12-28', 'tea', before)] : []),
    ];
    const data = buildSales(input({ dates: week, sales, items: [{ ...TEA, ...patch }] }));
    return data.items[0]?.trend;
  };
  it('needs two pieces and ten percent', () => {
    expect(trend(11, 10)).toBe('same');
    expect(trend(12, 10)).toBe('up');
    expect(trend(8, 10)).toBe('down');
    expect(trend(104, 100)).toBe('same');
    expect(trend(0, 10)).toBe('none');
  });
  it('does not judge an item that was just added', () => {
    expect(trend(0, 0, { addedAt: at('2027-01-06', '09:00') })).toBe('new');
    expect(trend(20, 1, { addedAt: at('2026-12-30', '09:00') })).toBe('new');
    expect(trend(20, 1, { addedAt: at('2026-11-30', '09:00') })).toBe('up');
  });
  it('keeps an archived item only while it sold', () => {
    const gone = { ...TEA, status: 'archived' } as const;
    const build = (sales: SalesSale[]) =>
      buildSales(input({ dates: week, sales, items: [gone] })).items;
    expect(build([])).toEqual([]);
    expect(build([sold('2027-01-04', 'tea', 1)])).toMatchObject([{ active: false, qty: 1 }]);
  });
});

describe('people', () => {
  it('adds the stamps, the new members and the kitchen', () => {
    const data = SalesDataSchema.parse(
      buildSales(
        input({
          sales: [
            order(at(TODAY, '10:00'), [line('tea', 't1', 1, 5000, 1000)], { takenBy: 'gone' }),
          ],
          work: [
            { staffId: 'jen', stamps: 4, joined: 2 },
            { staffId: 'rey', stamps: 0, joined: 0 },
          ],
          made: [
            { staffId: 'carlo', minutes: 6 },
            { staffId: 'carlo', minutes: null },
            { staffId: 'carlo', minutes: 9 },
            { staffId: 'carlo', minutes: 40 },
          ],
        }),
      ),
    );
    // Somebody we have no face for is not a person on the page; the money still counts.
    expect(data.sellers.map((s) => s.who.kind)).toEqual(['person', 'app']);
    expect(data.sellers[0]).toMatchObject({ orders: 0, stamps: 4, joined: 2, top: null });
    expect(data.sellers[1]).toMatchObject({ sales: 5000 });
    expect(data.makers).toMatchObject([{ orders: 4, minutes: 9 }]);
  });
});

describe('the days on screen', () => {
  it('keeps the newest quarter and never leaves the year', () => {
    expect(clampSales({ from: '2026-06-01', to: TODAY }, TODAY)).toEqual({
      from: '2026-10-09',
      to: TODAY,
    });
    expect(clampSales({ from: '2020-01-01', to: '2020-02-01' }, TODAY)).toEqual({
      from: '2026-01-08',
      to: '2026-01-08',
    });
    expect(clampSales({ from: '2027-01-09', to: '2027-02-01' }, TODAY)).toEqual({
      from: TODAY,
      to: TODAY,
    });
    expect(SALES_MAX_DAYS).toBe(92);
  });
  it('knows last month', () => {
    expect(salesDates('last_month', '2027-03-31')).toEqual({
      from: '2027-02-01',
      to: '2027-02-28',
    });
    expect(salesPeriodOf({ from: '2026-12-01', to: '2026-12-31' }, TODAY)).toBe('last_month');
    expect(salesPeriodOf({ from: '2026-12-02', to: '2026-12-31' }, TODAY)).toBe('custom');
    expect(salesPeriodOf({ from: '2027-01-02', to: TODAY }, TODAY)).toBe('7d');
  });
});

describe('this week’s goal', () => {
  const on = (date: string, total: number) => ({ dueAt: at(date, '12:00'), total });
  it('suggests a little above last week, in round steps', () => {
    const week = SalesWeekSchema.parse(
      buildSalesWeek({
        now: NOW,
        goal: null,
        sales: [on('2026-12-29', 1_000_000), on('2027-01-03', 200_000), on('2027-01-04', 300_000)],
      }),
    );
    // ₱12,000 x 1.08 = ₱12,960, up to ₱13,000.
    expect(week.suggested).toBe(1_300_000);
    expect(week.days[0]).toEqual({ date: '2027-01-04', sales: 300_000, before: 0 });
    expect(week.days[1]).toEqual({ date: '2027-01-05', sales: 0, before: 1_000_000 });
  });
  it('goes on like this week in a first week, and never under ₱1,000', () => {
    const first = buildSalesWeek({ now: NOW, goal: null, sales: [on('2027-01-05', 500_000)] });
    expect(first.suggested).toBe(700_000);
    expect(buildSalesWeek({ now: NOW, goal: null, sales: [] }).suggested).toBe(100_000);
  });
  it('does not count what is booked for tomorrow', () => {
    const week = buildSalesWeek({ now: NOW, goal: null, sales: [on('2027-01-09', 900_000)] });
    expect(week.days[5]).toEqual({ date: '2027-01-09', sales: 0, before: 0 });
  });
  it('says how far, how much a day, and which days beat last week', () => {
    const week = buildSalesWeek({
      now: NOW,
      goal: 1_000_000,
      sales: [
        on('2026-12-28', 100_000),
        on('2027-01-04', 200_000),
        on('2026-12-29', 300_000),
        on('2027-01-05', 100_000),
        on('2027-01-08', 50_000),
        on('2027-01-01', 70_000),
      ],
    });
    const view = weekView(week, TODAY);
    expect(view).toMatchObject({ goal: 1_000_000, sales: 350_000, toGo: 650_000, percent: 35 });
    // Friday, Saturday and Sunday are left: 6,500 / 3 rounded up to a peso.
    expect(view).toMatchObject({ daysLeft: 3, aDay: 216_700, hits: 1 });
    expect(view.days.map((d) => d.state)).toEqual([
      'hit',
      'missed',
      'none',
      'none',
      'today',
      'later',
      'later',
    ]);
  });
  it('never says 100 percent before it is reached', () => {
    const week = buildSalesWeek({ now: NOW, goal: 1_000_000, sales: [on(TODAY, 999_900)] });
    expect(weekView(week, TODAY).percent).toBe(99);
    const done = buildSalesWeek({ now: NOW, goal: 1_000_000, sales: [on(TODAY, 1_200_000)] });
    expect(weekView(done, TODAY)).toMatchObject({ percent: 100, toGo: 0, aDay: null });
  });
  it('steps by the size of the shop', () => {
    expect([1_900_000, 2_000_000, 9_900_000, 30_000_000].map(goalStep)).toEqual([
      100_000, 500_000, 500_000, 1_000_000,
    ]);
  });
});

describe('typed costs', () => {
  it('takes each size once, empty to clear it, never below nothing', () => {
    const ok = (costs: unknown) => SaveCostsInputSchema.safeParse({ costs }).success;
    expect(
      ok([
        { variantId: 'a', cost: 6000 },
        { variantId: 'b', cost: null },
      ]),
    ).toBe(true);
    expect(
      ok([
        { variantId: 'a', cost: 1 },
        { variantId: 'a', cost: 2 },
      ]),
    ).toBe(false);
    expect(ok([{ variantId: 'a', cost: -1 }])).toBe(false);
    expect(ok([])).toBe(false);
  });
});
