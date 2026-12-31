import { describe, expect, it, vi } from 'vitest';
import { SHOP_PACKS, type BoardOrder } from '@smartapp/core';
import { dayFacts, type ScheduleRules } from '../src/features/orders/calendar-facts';
import {
  countTypes,
  finishPlan,
  groupOrders,
  listDay,
  listStatus,
  matchesFilter,
  readDays,
} from '../src/features/orders/list-groups';
import { dayParts, hourWord, opensIn, partOf } from '../src/features/orders/week-parts';

vi.mock('../src/app/env.js', () => ({ env: {} }));

const mnl = (local: string) => new Date(`${local.replace(' ', 'T')}:00+08:00`).toISOString();
const NOW = new Date(mnl('2026-12-23 11:30'));

let n = 0;
function order(dueAt: string, patch: Partial<BoardOrder> = {}): BoardOrder {
  n += 1;
  return {
    id: `o${n}`,
    token: `t${n}`,
    orderNo: n,
    type: 'pickup',
    status: 'placed',
    paymentStatus: 'paid',
    paymentMethod: 'gcash',
    paidAmount: 10000,
    source: 'storefront',
    scheduledAt: null,
    placedAt: dueAt,
    customerName: `Customer ${n}`,
    customerAvatar: null,
    isFirstOrder: false,
    isMember: false,
    hasReward: false,
    itemsSummary: '1 × Burger',
    total: 10000,
    dueAt,
    startBy: dueAt,
    pickupCode: 'ABCD',
    seenAt: null,
    lines: [],
    moreLines: 0,
    note: null,
    ownerNote: null,
    deliveryArea: null,
    lastStepAt: dueAt,
    expiresAt: null,
    memberStamps: null,
    ...patch,
  };
}

const today = {
  now: NOW,
  from: '2026-12-23',
  to: '2026-12-24',
  sort: 'time',
  anyDay: false,
} as const;

describe('List groups (T193)', () => {
  it('puts orders on the day they are due, and the unfinished ones from earlier days apart', () => {
    const old = order(mnl('2026-12-19 12:00'));
    const oldDone = order(mnl('2026-12-19 13:00'), { status: 'completed' });
    const late = order(mnl('2026-12-23 11:00'));
    const soon = order(mnl('2026-12-23 11:45'), { status: 'preparing' });
    const done = order(mnl('2026-12-23 09:00'), { status: 'completed' });
    const booked = order(mnl('2026-12-24 12:00'), { placedAt: mnl('2026-12-20 10:00') });
    const groups = groupOrders([booked, done, soon, oldDone, late, old], today);
    expect(groups.old).toEqual([old]);
    expect(groups.days.map((g) => g.day)).toEqual(['2026-12-23', '2026-12-24']);
    expect(groups.days[0]).toEqual({ day: '2026-12-23', open: [late, soon], over: [done] });
    expect(groups.days[1]?.open).toEqual([booked]);
  });

  it('keeps Today on top when only tomorrow has orders', () => {
    const booked = order(mnl('2026-12-24 12:00'));
    const groups = groupOrders([booked], { ...today, keepDay: '2026-12-23' });
    expect(groups.days.map((g) => g.day)).toEqual(['2026-12-23', '2026-12-24']);
  });

  it('reads newest day first when looking back, and sorts inside a day', () => {
    const a = order(mnl('2026-12-20 12:00'), { status: 'completed', total: 5000 });
    const b = order(mnl('2026-12-21 10:00'), { status: 'completed', total: 5000 });
    const c = order(mnl('2026-12-21 12:00'), { status: 'completed', total: 90000 });
    const groups = groupOrders([a, b, c], {
      now: NOW,
      from: '2026-12-17',
      to: '2026-12-23',
      sort: 'total',
      anyDay: false,
    });
    expect(groups.days.map((g) => g.day)).toEqual(['2026-12-21', '2026-12-20']);
    expect(groups.days[0]?.over).toEqual([c, b]);
  });

  it('lists a done order on the day it was finished, so a late one finished today is in Today (T257)', () => {
    const late = order(mnl('2026-12-18 11:00'), {
      status: 'completed',
      lastStepAt: mnl('2026-12-23 08:09'),
    });
    expect(listDay(late, NOW)).toBe('2026-12-23');
    const groups = groupOrders([late], { ...today, sort: 'time', anyDay: false });
    expect(groups.days.map((g) => g.day)).toEqual(['2026-12-23']);
    expect(groups.days[0]?.over).toEqual([late]);
  });

  it('lists a cancelled order on the day it was made, and an unpaid one past its window as expired', () => {
    const cancelled = order(mnl('2026-12-26 12:00'), {
      status: 'cancelled',
      placedAt: mnl('2026-12-23 08:00'),
    });
    expect(listStatus(cancelled, NOW)).toBe('cancelled');
    expect(listDay(cancelled, NOW)).toBe('2026-12-23');
    const unpaid = order(mnl('2026-12-23 12:00'), {
      paymentStatus: 'unpaid',
      paidAmount: 0,
      expiresAt: mnl('2026-12-23 11:00'),
    });
    expect(listStatus(unpaid, NOW)).toBe('expired');
  });

  it('reads tomorrow too when Today is picked', () => {
    expect(readDays('today', { from: '2026-12-23', to: '2026-12-23' }, '2026-12-23')).toEqual({
      from: '2026-12-23',
      to: '2026-12-24',
    });
    expect(readDays('7d', { from: '2026-12-17', to: '2026-12-23' }, '2026-12-23')).toEqual({
      from: '2026-12-17',
      to: '2026-12-23',
    });
  });

  it('counts and filters by type, with To check across types', () => {
    const photo = order(mnl('2026-12-23 12:00'), {
      type: 'delivery',
      paymentStatus: 'pending',
      paidAmount: 0,
    });
    const walkIn = order(mnl('2026-12-23 12:00'), { type: 'walk_in' });
    expect(countTypes([photo, walkIn])).toEqual({ walk_in: 1, pickup: 0, delivery: 1 });
    expect([photo, walkIn].filter((o) => matchesFilter(o, 'to_check'))).toEqual([photo]);
    expect([photo, walkIn].filter((o) => matchesFilter(o, 'walk_in'))).toEqual([walkIn]);
  });

  it('Mark all done takes the cash still due and leaves a payment to check open', () => {
    const paid = order(mnl('2026-12-19 12:00'), { status: 'ready' });
    const cash = order(mnl('2026-12-19 12:00'), {
      paymentMethod: 'cash',
      paymentStatus: 'unpaid',
      paidAmount: 3000,
    });
    const photo = order(mnl('2026-12-19 12:00'), {
      paymentStatus: 'pending',
      paidAmount: 0,
    });
    const plan = finishPlan([paid, cash, photo]);
    expect(plan.ready).toEqual([paid, cash]);
    expect(plan.skipped).toEqual([photo]);
    expect(plan.due).toBe(7000);
  });
});

describe('Laptop week columns (T193)', () => {
  const kanto: ScheduleRules = SHOP_PACKS['kanto-smash'].storefront;
  const days = ['2026-12-23', '2026-12-24'];

  it('puts a time in its part of the day', () => {
    expect(partOf(9 * 60)).toBe('morning');
    expect(partOf(11 * 60)).toBe('lunch');
    expect(partOf(14 * 60)).toBe('afternoon');
    expect(partOf(23 * 60 + 59)).toBe('evening');
  });

  it('shows only the parts the shop is open in, with its hours', () => {
    const rules: ScheduleRules = {
      ...kanto,
      closures: [],
      // 2026-12-23 is a Wednesday.
      hours: [{ day: 3, open: '11:00', close: '17:30' }],
    };
    expect(opensIn(rules, '2026-12-23', 'lunch')).toBe(true);
    expect(opensIn(rules, '2026-12-23', 'evening')).toBe(false);
    expect(opensIn(rules, '2026-12-24', 'lunch')).toBe(false);
    expect(dayParts(days, rules, dayFacts([], 15))).toEqual([
      { part: 'lunch', from: 660, to: 840 },
      { part: 'afternoon', from: 840, to: 1050 },
    ]);
  });

  it('keeps a part the shop is closed in when an order is due there', () => {
    const none: ScheduleRules = { ...kanto, hours: [], closures: [] };
    const facts = dayFacts([order(mnl('2026-12-23 19:00'))], 15);
    expect(dayParts(days, none, facts)).toEqual([{ part: 'evening', from: null, to: null }]);
  });

  it('writes a column hour short', () => {
    expect(hourWord(11 * 60)).toBe('11');
    expect(hourWord(17 * 60 + 30)).toBe('5:30');
    expect(hourWord(24 * 60)).toBe('midnight');
  });
});
