// Menu › Stock (T235): the counted sizes beside their item, in the order an owner needs them.
import {
  stockLevel,
  toBuy,
  variantLabel,
  type OwnerItem,
  type StockLevel,
  type StockSize,
} from '@smartapp/core';

export interface SizeOf {
  itemId: string;
  variantId: string;
  // "Iced Tea · Large"; only the item's name when it has no sizes.
  name: string;
  photo: string | null;
}

export interface StockRow extends SizeOf {
  size: StockSize;
  level: StockLevel;
  // How many to buy to fill the shelf again.
  buy: number;
}

/** Every size of an item, each with a name of its own. */
export function sizesOf(item: OwnerItem): readonly SizeOf[] {
  return item.variants.map((v) => ({
    itemId: item.id,
    variantId: v.id,
    name: [item.name, variantLabel(v)].filter(Boolean).join(' · '),
    photo: item.photos[0] ?? null,
  }));
}

const ORDER: Readonly<Record<StockLevel, number>> = { out: 0, low: 1, ok: 2 };

/** Sold out first, then low, then the fewest left. Something archived is not on the shelf any more. */
export function stockRows(items: readonly OwnerItem[], sizes: readonly StockSize[]): StockRow[] {
  const named = new Map(items.flatMap(sizesOf).map((s) => [s.variantId, s]));
  return sizes
    .flatMap((size): StockRow[] => {
      const of = named.get(size.variantId);
      return of ? [{ ...of, size, level: stockLevel(size), buy: toBuy(size) }] : [];
    })
    .sort((a, b) => ORDER[a.level] - ORDER[b.level] || a.size.left - b.size.left);
}

/** Sizes with no count yet, of items that are counted: a size added later, or one left empty the first time. */
export function notCountedYet(
  items: readonly OwnerItem[],
  sizes: readonly StockSize[],
): readonly SizeOf[] {
  const counted = new Set(sizes.map((s) => s.variantId));
  const picked = new Set(sizes.map((s) => s.itemId));
  return items
    .filter((i) => picked.has(i.id))
    .flatMap(sizesOf)
    .filter((s) => !counted.has(s.variantId));
}
