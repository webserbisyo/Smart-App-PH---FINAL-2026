import { describe, expect, it, vi } from 'vitest';
import type { Category, OwnerItem, Reward } from '@smartapp/core';
import {
  ALL_CATEGORIES,
  pickableItems,
  pickerCategories,
  pickerResults,
} from '../src/app/catalog/picker-items';
import { cardCost, freeItemReward, prizeWorth } from '../src/features/members/card-cost';

vi.mock('../src/app/env.js', () => ({ env: {} }));

const category = (id: string, name: string, sort: number): Category => ({
  id,
  name,
  sort,
  icon: { kind: 'fluent', key: 'other', style: 'flat' },
});
const CATEGORIES = [category('drinks', 'Drinks', 2), category('burgers', 'Smash Burgers', 1)];

function item(id: string, name: string, patch: Partial<OwnerItem> = {}): OwnerItem {
  return {
    id,
    categoryId: 'burgers',
    name,
    slug: id,
    description: null,
    photos: [],
    basePrice: 14900,
    axes: [],
    variants: [{ id: `${id}-v`, values: [], price: 14900, availability: 'available' }],
    optionGroupIds: [],
    pairingIds: [],
    featured: false,
    isNew: false,
    status: 'active',
    noticeDays: 0,
    dailyLimit: null,
    sort: 0,
    sampleKey: null,
    hasOrders: false,
    ...patch,
  };
}

describe('Item picker (T200)', () => {
  const tea = item('tea', 'Iced Tea', { categoryId: 'drinks' });
  const classic = item('classic', 'Classic Smash', { description: 'With pickles' });
  const lost = item('lost', 'No category', { categoryId: 'gone' });
  const items = [lost, tea, classic];
  const names = (query: string, picked = ALL_CATEGORIES) =>
    pickerResults(items, CATEGORIES, { query, category: picked }).map((i) => i.id);

  it('never offers a hidden or archived item, and keeps a sold out one', () => {
    const soldOut = item('sold', 'Sold out', {
      variants: [{ id: 'v', values: [], price: 1, availability: 'sold_out_today' }],
    });
    const list = [
      classic,
      soldOut,
      item('hid', 'H', { status: 'hidden' }),
      item('arc', 'A', { status: 'archived' }),
    ];
    expect(pickableItems(list).map((i) => i.id)).toEqual(['classic', 'sold']);
  });

  it('lists categories that have items, in menu order, with counts', () => {
    const rows = pickerCategories(items, [...CATEGORIES, category('empty', 'Empty', 0)]);
    expect(rows.map((r) => [r.category.id, r.count])).toEqual([
      ['burgers', 1],
      ['drinks', 1],
    ]);
  });

  it('keeps menu order for all items and puts ones without a category last', () => {
    expect(names('')).toEqual(['classic', 'tea', 'lost']);
    expect(names('', 'drinks')).toEqual(['tea']);
  });

  it('searches names, descriptions and category names through every category', () => {
    expect(names(' SMASH ', 'drinks')).toEqual(['classic']);
    expect(names('pickles')).toEqual(['classic']);
    expect(names('drinks')).toEqual(['tea']);
    expect(names('halo')).toEqual([]);
  });
});

describe('What the stamp card costs (T200)', () => {
  const sizes = item('sizes', 'Classic Smash', {
    axes: [{ name: 'Patty', values: [{ name: 'Single' }, { name: 'Double' }] }],
    variants: [
      { id: 's', values: ['Single'], price: 14900, availability: 'available' },
      { id: 'd', values: ['Double'], price: 20900, availability: 'available' },
    ],
  });
  const base: Reward = {
    kind: 'custom',
    amount: null,
    itemId: null,
    variantId: null,
    title: 'Tumbler',
    description: null,
    image: null,
    quantityTotal: 50,
    quantityLeft: 50,
    onePerCustomer: true,
  };
  const titleOf = (name: string, variant: string | null) =>
    variant ? `Free ${name} (${variant})` : `Free ${name}`;

  it('counts the orders after the welcome stamp and what they give back', () => {
    const cost = cardCost({ minOrderTotal: 25000, stampsNeeded: 8, welcomeStamps: 1 }, 14900);
    expect(cost.orders).toBe(7);
    expect(cost.spend).toBe(175000);
    expect(Math.round(cost.backPerHundred ?? 0)).toBe(851);
  });

  it('says nothing about spend when any order earns a stamp', () => {
    const cost = cardCost({ minOrderTotal: 0, stampsNeeded: 8, welcomeStamps: 0 }, 14900);
    expect([cost.spend, cost.backPerHundred, cost.tenBackWorth]).toEqual([null, null, null]);
  });

  it('prices the size picked, and leaves a custom prize to the owner', () => {
    const double = freeItemReward(sizes, 'd', base, titleOf);
    expect(double.title).toBe('Free Classic Smash (Double)');
    expect(prizeWorth(double, sizes)).toBe(20900);
    expect(prizeWorth(base, sizes)).toBeNull();
  });

  it('turns a limited custom prize into a plain free item, with a title the database keeps', () => {
    const long = freeItemReward(item('long', 'x'.repeat(80)), null, base, titleOf);
    expect(long.title.length).toBeLessThanOrEqual(60);
    expect([long.quantityTotal, long.quantityLeft, long.onePerCustomer]).toEqual([
      null,
      null,
      false,
    ]);
  });
});
