import { describe, expect, it } from 'vitest';
import type { DrawerDetail } from '@smartapp/core';
import { drawerDoc, type DrawerSlipFacts, slipName } from '../src/app/print/drawer-doc';
import type { PrintDoc } from '../src/app/print/print-doc';

const jen = {
  kind: 'staff' as const,
  person: {
    id: '7d6f1f0e-5a0c-4a52-9a5e-0d5d3f1c9a11',
    name: 'Jen Cruz',
    role: 'cashier' as const,
    avatar: null,
  },
};
const drawer: DrawerDetail = {
  id: '7d6f1f0e-5a0c-4a52-9a5e-0d5d3f1c9a12',
  by: jen,
  openedAt: '2026-12-29T23:00:00.000Z',
  opening: 100_000,
  before: null,
  // 1 AM: the slip still belongs to the day it was opened on.
  closedAt: '2026-12-30T17:00:00.000Z',
  closedBy: { kind: 'owner' as const },
  counted: 340_000,
  firstCount: 330_000,
  shouldBe: 345_000,
  looked: null,
  sums: {
    cashIn: 300_000,
    cashInTimes: 21,
    cashBack: 5_000,
    cashBackTimes: 1,
    movedIn: 0,
    movedOut: 50_000,
  },
  late: null,
  moves: [
    {
      id: '7d6f1f0e-5a0c-4a52-9a5e-0d5d3f1c9a13',
      kind: 'out' as const,
      why: 'supplies' as const,
      note: null,
      amount: 50_000,
      at: '2026-12-30T06:00:00.000Z',
      by: jen,
      yes: { kind: 'owner' as const },
    },
  ],
};

const split = { orders: 0, toCheck: 0, toCheckOrders: 0, notPaid: 0, notPaidOrders: 0 };
const sales: NonNullable<DrawerSlipFacts['sales']> = {
  asOf: '2026-12-31T01:00:00.000Z',
  from: '2026-12-30',
  to: '2026-12-30',
  money: {
    ...split,
    sales: 500_000,
    paid: 450_000,
    toCheck: 20_000,
    notPaid: 30_000,
    average: null,
    places: [
      {
        ...split,
        key: 'drawer',
        kind: 'drawer',
        bank: null,
        ending: null,
        slot: 0,
        sales: 330_000,
        paid: 300_000,
      },
      {
        ...split,
        key: 'g',
        kind: 'gcash',
        bank: null,
        ending: '4521',
        slot: 1,
        sales: 170_000,
        paid: 150_000,
      },
      { ...split, key: 'm', kind: 'maya', bank: null, ending: null, slot: 2, sales: 0, paid: 0 },
    ],
  },
  numbers: { sales: 500_000, orders: 34, average: null, left: null },
  path: {
    menu: 510_000,
    discounts: 5_000,
    givenBack: 5_000,
    delivery: 0,
    sales: 500_000,
    cost: null,
    left: null,
  },
};
const lines = (doc: PrintDoc) =>
  doc.flatMap((b) =>
    b.kind === 'pair'
      ? [`${b.left} = ${b.right}`]
      : b.kind === 'text' || b.kind === 'box'
        ? [b.text]
        : [],
  );

describe('the end-of-day slip (T247)', () => {
  it('says how the drawer adds up, whose it was and how much it was off', () => {
    const paper = lines(drawerDoc({ drawer, sales: null, shopName: 'Kapé Juan' }));
    expect(paper).toEqual(
      expect.arrayContaining([
        'Drawer of = Jen Cruz',
        'Counted by = Owner',
        'Counted at the start = ₱1,000',
        'Cash from 21 orders = ₱3,000',
        'Given back in cash = −₱50',
        'Taken out = −₱500',
        'Should be inside = ₱3,450',
        'Counted at the end = ₱3,400',
        '₱50 short',
        'Buy supplies = −₱500',
        'Jen Cruz, 2 PM · Owner said yes',
      ]),
    );
    expect(paper).not.toContain('Sales of the day');
  });

  it('adds the day’s sales, and what came in with what did not is the total', () => {
    const paper = lines(drawerDoc({ drawer, sales, shopName: 'Kapé Juan' }));
    const from = paper.indexOf('Sales of the day');
    expect(paper.slice(from, from + 8)).toEqual([
      'Sales of the day',
      'Cash = ₱3,000',
      'GCash ...4521 = ₱1,500',
      'Payments to check = ₱200',
      'Still to collect = ₱300',
      'Total, 34 orders = ₱5,000',
      'Discounts given = ₱50',
      'Given back = ₱50',
    ]);
  });

  it('says until when while the day still goes on, and never shows another day’s sales', () => {
    const now = { ...sales, asOf: '2026-12-30T13:12:00.000Z' };
    expect(lines(drawerDoc({ drawer, sales: now, shopName: 'K' }))).toContain(
      'Sales of the day until 9:12 PM',
    );
    const moved = { ...sales, from: '2026-01-01', to: '2026-01-01' };
    expect(lines(drawerDoc({ drawer, sales: moved, shopName: 'K' })).join()).not.toContain('Sales');
  });

  it('a drawer nobody counted says so, and nobody on paper is "You"', () => {
    const open = { ...drawer, counted: null, firstCount: null };
    const paper = lines(drawerDoc({ drawer: open, sales: null, shopName: 'K' }));
    expect(paper).toContain('Not counted');
    expect(paper).toContain('Closed by = Owner');
    expect(slipName({ kind: 'support' })).toBe('Smart App PH');
  });
});
