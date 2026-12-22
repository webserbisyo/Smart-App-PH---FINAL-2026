// Pure functions for the Menu screen: category sections, search, price and sold out labels.
import type { Catalog, Category, Item, OptionGroup } from '../schemas/catalog.js';
import { words } from '../words.js';
import { variantAvailability } from './hours.js';
import { formatPeso } from './money.js';

export interface MenuSection {
  category: Category;
  items: Item[];
}

/** Categories in owner order, each with its active items; empty categories are left out. */
export function menuSections(catalog: Pick<Catalog, 'categories' | 'items'>): MenuSection[] {
  return [...catalog.categories]
    .sort((a, b) => a.sort - b.sort)
    .map((category) => ({
      category,
      items: catalog.items.filter(
        (item) => item.status === 'active' && item.categoryId === category.id,
      ),
    }))
    .filter((section) => section.items.length > 0);
}

/** Active items whose name, description or category matches the search (any case). */
export function searchMenu(catalog: Pick<Catalog, 'categories' | 'items'>, query: string): Item[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const categoryNames = new Map(catalog.categories.map((c) => [c.id, c.name.toLowerCase()]));
  return catalog.items.filter(
    (item) =>
      item.status === 'active' &&
      (item.name.toLowerCase().includes(needle) ||
        (item.description?.toLowerCase().includes(needle) ?? false) ||
        (categoryNames.get(item.categoryId)?.includes(needle) ?? false)),
  );
}

/** "₱149", or "from ₱149" when the item has more than one price. */
export function itemPriceLabel(item: Pick<Item, 'variants'>): string {
  const prices = item.variants.map((v) => v.price);
  const min = Math.min(...prices);
  if (!Number.isFinite(min)) return '';
  const varied = prices.some((price) => price !== min);
  return varied ? words.storefrontShell.home.fromPrice(formatPeso(min)) : formatPeso(min);
}

/** The item's prices for its owner: one price, or the lowest to the highest (T194). */
export function itemPriceRange(item: Pick<Item, 'variants'>): string {
  const prices = item.variants.map((v) => v.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (!Number.isFinite(min)) return '';
  return min === max
    ? formatPeso(min)
    : words.storefrontShell.home.priceRange(formatPeso(min), formatPeso(max));
}

/** True when a required add-on group has fewer choices left than the customer must pick. */
export function addOnsSoldOut(
  item: Pick<Item, 'optionGroupIds'>,
  groups: readonly OptionGroup[],
): boolean {
  return item.optionGroupIds.some((id) => {
    const group = groups.find((g) => g.id === id);
    return group !== undefined && group.options.filter((o) => !o.soldOut).length < group.min;
  });
}

/**
 * The badge word when the item can't be ordered: "Sold out today" or "Sold out". That is when no
 * variant is on sale, or a required add-on group has too few choices left (it has no back time).
 */
export function itemSoldOutLabel(
  item: Pick<Item, 'variants' | 'optionGroupIds'>,
  now: string | Date,
  groups: readonly OptionGroup[],
): string | null {
  if (addOnsSoldOut(item, groups)) return words.storefrontShell.menu.badges.soldOut;
  const states = item.variants.map((v) => variantAvailability(v, now));
  if (states.some((state) => state === 'available')) return null;
  return states.some((state) => state === 'sold_out_today')
    ? words.storefrontShell.menu.badges.soldOutToday
    : words.storefrontShell.menu.badges.soldOut;
}
