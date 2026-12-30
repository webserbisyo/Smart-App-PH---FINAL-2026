import { describe, expect, it } from 'vitest';
import {
  customerCounts,
  FEW_LEFT,
  fewLeft,
  itemLeft,
  stockLasts,
  stockLevel,
  stockShare,
  toBuy,
  variantAvailability,
  withoutCounts,
  type Catalog,
} from '../src/index.js';
import { SHOP_PACKS } from '../src/demo/packs/index.js';

const mnl = (local: string) => new Date(`${local.replace(' ', 'T')}:00+08:00`);
const shop = SHOP_PACKS['kanto-smash'];
const hours = shop.storefront;

describe('what the Stock page says (T235)', () => {
  it('low is under a fifth of a full shelf, and a small shelf counts as ten', () => {
    expect(stockLevel({ left: 0, full: 50 })).toBe('out');
    expect(stockLevel({ left: -2, full: 50 })).toBe('out');
    expect(stockLevel({ left: 9, full: 50 })).toBe('low');
    expect(stockLevel({ left: 10, full: 50 })).toBe('ok');
    expect(stockLevel({ left: 1, full: 3 })).toBe('low');
    expect(stockLevel({ left: 2, full: 3 })).toBe('ok');
  });

  it('buys back to a full shelf: a big one in tens, a small one to the piece', () => {
    expect(toBuy({ left: 3, full: 50 })).toBe(50);
    expect(toBuy({ left: 1, full: 6 })).toBe(5);
    expect(toBuy({ left: 0, full: 0 })).toBe(10);
    expect(toBuy({ left: 60, full: 50 })).toBe(10);
  });

  it('the bar stays inside its shelf', () => {
    expect(stockShare({ left: -3, full: 50 })).toBe(0);
    expect(stockShare({ left: 25, full: 50 })).toBe(50);
    expect(stockShare({ left: 80, full: 50 })).toBe(100);
  });

  it('says how long it lasts only when something was sold', () => {
    const noon = mnl('2026-11-10 12:00');
    expect(stockLasts({ left: 10, perDay: 0 }, hours, noon)).toBeNull();
    expect(stockLasts({ left: 0, perDay: 5 }, hours, noon)).toBeNull();
    expect(stockLasts({ left: 30, perDay: 10 }, hours, noon)).toEqual({ kind: 'days', days: 3 });
    const soon = stockLasts({ left: 1, perDay: 10 }, hours, noon);
    expect(soon?.kind).toBe('until');
  });
});

describe('a count while somebody orders (T235)', () => {
  const item = shop.catalog.items[0];
  if (!item?.variants[0]) throw new Error('no item');
  const id = item.variants[0].id;
  const counted = (left: number): Catalog => ({
    ...shop.catalog,
    items: shop.catalog.items.map((i) =>
      i.id === item.id ? { ...i, variants: i.variants.map((v) => ({ ...v, left })) } : i,
    ),
  });
  const first = (catalog: Catalog) => {
    const found = catalog.items.find((i) => i.id === item.id);
    if (!found?.variants[0]) throw new Error('no item');
    return { item: found, size: found.variants[0] };
  };

  it('a customer gets the number only when there are few, and never one below zero', () => {
    expect(first(customerCounts(counted(FEW_LEFT + 1))).size.left).toBeUndefined();
    expect(first(customerCounts(counted(FEW_LEFT))).size.left).toBe(FEW_LEFT);
    expect(first(customerCounts(counted(-4))).size.left).toBe(0);
    expect(itemLeft(first(customerCounts(counted(FEW_LEFT + 1))).item)).toBeNull();
    expect(itemLeft(first(counted(2)).item)).toBe(2 * item.variants.length);
  });

  it('none left is sold out for a customer, and never stops the counter', () => {
    const none = counted(0);
    expect(variantAvailability(first(none).size, new Date())).toBe('sold_out');
    expect(variantAvailability(first(withoutCounts(none)).size, new Date())).toBe('available');
  });

  it('adds all lines of one size together', () => {
    const { items } = counted(3);
    const line = (qty: number) => ({ variantId: id, qty });
    expect(fewLeft(items, [line(3)]).size).toBe(0);
    expect(fewLeft(items, [line(2), line(2)]).get(id)?.[0]?.left).toBe(3);
    // None at all is sold out, which says it better.
    expect(fewLeft(counted(0).items, [line(1)]).size).toBe(0);
  });
});
