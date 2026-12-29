import { describe, expect, it } from 'vitest';
import type { KitchenTicket } from '@smartapp/core';
import { packColumns } from '../src/features/kitchen/columns.js';

const ticket = (id: string, lines: number, more: Partial<KitchenTicket> = {}): KitchenTicket => ({
  id,
  orderNo: 1,
  type: 'pickup',
  status: 'placed',
  customerName: null,
  customerAvatar: null,
  placedAt: '2026-12-29T04:00:00.000Z',
  scheduledAt: null,
  dueAt: '2026-12-29T04:20:00.000Z',
  startBy: '2026-12-29T04:00:00.000Z',
  lastStepAt: '2026-12-29T04:00:00.000Z',
  changedAt: null,
  note: '',
  lines: Array.from({ length: lines }, (_, i) => ({
    id: `${id}-${i}`,
    itemId: 'burger',
    name: 'Classic Smash',
    variantLabel: null,
    optionLabels: [],
    note: '',
    qty: 1,
    photo: null,
    madeAt: null,
  })),
  ...more,
});
const ids = (columns: KitchenTicket[][]) => columns.map((c) => c.map((t) => t.id));

describe('the kitchen’s columns (T228)', () => {
  it('puts the oldest on top, left to right', () => {
    const list = ['a', 'b', 'c', 'd'].map((id) => ticket(id, 2));
    expect(ids(packColumns(list, 3))).toEqual([['a', 'd'], ['b'], ['c']]);
    expect(ids(packColumns(list, 1))).toEqual([['a', 'b', 'c', 'd']]);
  });

  it('puts the next one under a short order, not under a long one', () => {
    const list = [ticket('long', 8), ticket('short', 1), ticket('next', 2), ticket('last', 1)];
    expect(ids(packColumns(list, 2))).toEqual([['long'], ['short', 'next', 'last']]);
  });

  it('loses nobody, and an empty board has empty columns', () => {
    const list = Array.from({ length: 23 }, (_, i) => ticket(`t${i}`, (i % 5) + 1));
    expect(
      packColumns(list, 4)
        .flat()
        .map((t) => t.id)
        .sort(),
    ).toEqual(list.map((t) => t.id).sort());
    expect(packColumns([], 3)).toEqual([[], [], []]);
  });
});
