import { describe, expect, it } from 'vitest';
import {
  boardLists,
  boardNews,
  boardStep,
  changedLately,
  jobText,
  keptTicks,
  moreToMake,
  soldOutFirst,
  toMake,
  usualMinutes,
  type KitchenTicket,
  type MakeLine,
} from '../src/index.js';

const NOW = new Date('2026-12-30T04:00:00.000Z');
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString();

const line = (id: string, part: Partial<MakeLine> = {}): MakeLine => ({
  id,
  itemId: 'smash',
  name: 'Classic Smash',
  variantLabel: null,
  optionLabels: [],
  note: '',
  qty: 1,
  photo: null,
  madeAt: null,
  ...part,
});

const ticket = (orderNo: number, part: Partial<KitchenTicket> = {}): KitchenTicket => ({
  id: `order-${orderNo}`,
  orderNo,
  type: 'pickup',
  status: 'placed',
  customerName: 'Ana Cruz',
  customerAvatar: null,
  placedAt: at(-5),
  scheduledAt: null,
  dueAt: at(15),
  startBy: at(-5),
  lastStepAt: at(-5),
  changedAt: null,
  note: '',
  lines: [line(`${orderNo}-a`)],
  ...part,
});

const nos = (tickets: readonly KitchenTicket[]) => tickets.map((t) => t.orderNo);

describe('which list a ticket is in (T228)', () => {
  it('puts the order that is due first on top, not the one placed first', () => {
    const lists = boardLists([ticket(1, { dueAt: at(20) }), ticket(2, { dueAt: at(5) })], NOW);
    expect(nos(lists.todo)).toEqual([2, 1]);
    expect(lists.open).toBe(2);
  });

  it('waits under Later until 45 minutes before it has to be started, to the minute', () => {
    const lists = boardLists(
      [
        ticket(1, { startBy: at(45), dueAt: at(65) }),
        ticket(2, { startBy: at(46), dueAt: at(66) }),
      ],
      NOW,
    );
    expect(nos(lists.todo)).toEqual([1]);
    expect(nos(lists.later)).toEqual([2]);
  });

  it('shows a later order once someone started it', () => {
    const early = ticket(1, { status: 'preparing', startBy: at(300), dueAt: at(320) });
    expect(nos(boardLists([early], NOW).todo)).toEqual([1]);
  });

  it('counts the late ones, and a ready order is never late', () => {
    const lists = boardLists(
      [ticket(1, { dueAt: at(-1) }), ticket(2, { status: 'ready', dueAt: at(-30) })],
      NOW,
    );
    expect(lists.late).toBe(1);
    expect(nos(lists.ready)).toEqual([2]);
  });

  it('keeps a cancelled order in its place for 15 minutes, counts it nowhere, and OK hides it', () => {
    const gone = ticket(1, { status: 'cancelled', dueAt: at(-2), lastStepAt: at(-14) });
    const all = [gone, ticket(2)];
    const lists = boardLists(all, NOW);
    expect(nos(lists.todo)).toEqual([1, 2]);
    expect([lists.open, lists.late]).toEqual([1, 0]);
    expect(nos(boardLists(all, NOW, new Set([gone.id])).todo)).toEqual([2]);
    expect(nos(boardLists([{ ...gone, lastStepAt: at(-15) }], NOW).todo)).toEqual([]);
  });

  it('never shows a cancelled order that was for later: nobody had started it', () => {
    const later = ticket(1, { status: 'cancelled', startBy: at(120), lastStepAt: at(-1) });
    const lists = boardLists([later], NOW);
    expect([lists.todo, lists.later, lists.ready]).toEqual([[], [], []]);
  });
});

describe('an order changed after it was Ready', () => {
  const added = ticket(1, {
    status: 'ready',
    lastStepAt: at(-3),
    changedAt: at(-1),
    lines: [line('a', { madeAt: at(-3) }), line('b', { itemId: 'fries', name: 'Fries' })],
  });

  it('comes back to make only what was added, then goes back to Ready by itself', () => {
    expect(moreToMake(added)).toBe(true);
    expect(nos(boardLists([added], NOW).todo)).toEqual([1]);
    expect(toMake([added]).map((c) => c.name)).toEqual(['Fries']);
    expect(boardStep(added)).toBe('lines');
    const done = { ...added, lines: added.lines.map((l) => ({ ...l, madeAt: at(0) })) };
    expect(nos(boardLists([done], NOW).ready)).toEqual([1]);
    expect(boardStep(done)).toBeNull();
  });

  it('an order called Ready without ticking its lines stays Ready', () => {
    const plain = ticket(2, { status: 'ready', changedAt: at(-20), lastStepAt: at(-3) });
    expect(moreToMake(plain)).toBe(false);
    expect(nos(boardLists([plain], NOW).ready)).toEqual([2]);
  });

  it('says Changed for 10 minutes while it still has to be made', () => {
    expect(changedLately(ticket(1, { changedAt: at(-9) }), NOW)).toBe(true);
    expect(changedLately(ticket(1, { changedAt: at(-10) }), NOW)).toBe(false);
    expect(changedLately(ticket(1, { changedAt: null }), NOW)).toBe(false);
    const ready = { status: 'ready', changedAt: at(-9), lastStepAt: at(-3) } as const;
    expect(changedLately(ticket(1, ready), NOW)).toBe(false);
    expect(changedLately(ticket(1, { status: 'cancelled', changedAt: at(-1) }), NOW)).toBe(false);
  });
});

describe('what rings', () => {
  const todoNews = (tickets: KitchenTicket[], now = NOW) =>
    boardNews(boardLists(tickets, now).todo);
  const rings = (before: KitchenTicket[], after: KitchenTicket[], now = NOW) => {
    const known = new Set(todoNews(before));
    return todoNews(after, now).some((key) => !known.has(key));
  };
  const old = ticket(1);

  it('a new order, a changed one, a cancelled one, and one whose time has come', () => {
    expect(rings([old], [old, ticket(2)])).toBe(true);
    expect(rings([old], [ticket(1, { changedAt: at(0) })])).toBe(true);
    expect(rings([old], [ticket(1, { status: 'cancelled', lastStepAt: at(0) })])).toBe(true);
    const later = ticket(3, { startBy: at(46), dueAt: at(60) });
    expect(rings([later], [later])).toBe(false);
    expect(rings([later], [later], new Date(at(1)))).toBe(true);
  });

  it('stays quiet for a step, a tick, a finished order and an order for later', () => {
    expect(rings([old], [ticket(1, { status: 'preparing', lastStepAt: at(0) })])).toBe(false);
    expect(rings([old], [ticket(1, { lines: [line('1-a', { madeAt: at(0) })] })])).toBe(false);
    expect(rings([old, ticket(2)], [old])).toBe(false);
    expect(rings([old], [old, ticket(4, { startBy: at(120), dueAt: at(140) })])).toBe(false);
  });
});

describe('the big button', () => {
  it('starts, then calls it ready, and skips the start when everything is ticked', () => {
    expect(boardStep(ticket(1))).toBe('preparing');
    expect(boardStep(ticket(1, { status: 'preparing' }))).toBe('ready');
    expect(boardStep(ticket(1, { lines: [line('a', { madeAt: at(-1) })] }))).toBe('ready');
    expect(boardStep(ticket(1, { status: 'cancelled' }))).toBeNull();
  });
});

describe('everything still to make', () => {
  it('adds the same item up across orders, by size, without what is ticked or cancelled', () => {
    const counts = toMake([
      ticket(1, {
        lines: [
          line('a', { variantLabel: 'Large', qty: 2 }),
          line('b', { itemId: 'fries', name: 'Fries', qty: 1 }),
        ],
      }),
      ticket(2, {
        lines: [
          line('c', { variantLabel: 'Regular' }),
          line('d', { variantLabel: 'Large' }),
          line('e', { itemId: 'fries', name: 'Fries', qty: 5, madeAt: at(-1) }),
        ],
      }),
      ticket(3, { status: 'cancelled', lines: [line('f', { qty: 9 })] }),
    ]);
    expect(counts.map((c) => [c.name, c.qty])).toEqual([
      ['Classic Smash', 4],
      ['Fries', 1],
    ]);
    expect(counts[0]?.sizes).toEqual([
      { label: 'Large', qty: 3 },
      { label: 'Regular', qty: 1 },
    ]);
    expect(counts[1]?.sizes).toEqual([]);
  });
});

describe('ticks an edit keeps', () => {
  const tick = { at: at(-2), by: 'nico' };
  const next = (part: object = {}) => ({
    itemId: 'smash',
    variantId: 'regular',
    optionIds: ['cheese', 'bacon'],
    note: '',
    qty: 2,
    ...part,
  });
  const was = (part: object = {}) => ({ ...next(), made: tick, ...part });

  it('stay on a line that did not change, in any order of add-ons, or got smaller', () => {
    expect(keptTicks([was()], [next({ optionIds: ['bacon', 'cheese'] })], null)).toEqual([tick]);
    expect(keptTicks([was()], [next({ qty: 1 })], null)).toEqual([tick]);
  });

  it('go when there is more of it, or another size, add-on or note', () => {
    for (const part of [
      { qty: 3 },
      { variantId: 'large' },
      { optionIds: ['cheese'] },
      { note: 'no onions' },
    ])
      expect(keptTicks([was()], [next(part)], null)).toEqual([null]);
  });

  it('one made line never answers for two', () => {
    expect(keptTicks([was()], [next(), next()], null)).toEqual([tick, null]);
  });

  it('an order that was Ready had all of it made, ticked or not; only the new line is open', () => {
    const ready = at(-1);
    expect(
      keptTicks([was({ made: null })], [next(), next({ itemId: 'fries', optionIds: [] })], ready),
    ).toEqual([{ at: ready, by: null }, null]);
  });
});

describe('small numbers and words', () => {
  it('uses the middle time, never under a minute', () => {
    expect(usualMinutes([])).toBeNull();
    expect(usualMinutes([8, 60, 10])).toBe(10);
    expect(usualMinutes([8, 11])).toBe(10);
    expect(usualMinutes([0.2])).toBe(1);
  });

  it('lists what ran out first, a missing size before the rest', () => {
    const item = (id: string, soldOut: boolean, sizes: boolean[] = []) => ({
      id,
      name: id,
      photo: null,
      soldOut,
      byCount: false,
      sizes: sizes.map((s, i) => ({
        id: `${id}-${i}`,
        label: `S${i}`,
        soldOut: s,
        byCount: false,
      })),
    });
    const list = [item('a', false), item('b', false, [true, false]), item('c', true)];
    expect(soldOutFirst(list).map((i) => i.id)).toEqual(['c', 'b', 'a']);
  });

  it('calls the job Kitchen in a food shop and Packer in a retail shop', () => {
    expect(jobText('kitchen', 'food').name).toBe('Kitchen');
    expect(jobText('kitchen', 'retail').name).toBe('Packer');
    expect(jobText('cashier', 'food')).toEqual(jobText('cashier', 'retail'));
  });
});
