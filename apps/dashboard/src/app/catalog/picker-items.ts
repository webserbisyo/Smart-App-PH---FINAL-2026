import type { Category, OwnerItem } from '@smartapp/core';

export const ALL_CATEGORIES = 'all';

/** The items an owner can pick: on sale or sold out for now, never hidden or archived ones. */
export function pickableItems(items: readonly OwnerItem[]): OwnerItem[] {
  return items.filter((item) => item.status === 'active');
}

/** The categories that have something to pick, in menu order, with how many. */
export function pickerCategories(
  items: readonly OwnerItem[],
  categories: readonly Category[],
): { category: Category; count: number }[] {
  return [...categories]
    .sort((a, b) => a.sort - b.sort)
    .map((category) => ({
      category,
      count: items.filter((item) => item.categoryId === category.id).length,
    }))
    .filter((row) => row.count > 0);
}

/**
 * What the picker shows (T200): a search looks through every category (name, description or category name),
 * and clearing it goes back to the picked one. All items keep the menu's own order, category by category.
 */
export function pickerResults(
  items: readonly OwnerItem[],
  categories: readonly Category[],
  { query, category }: { query: string; category: string },
): OwnerItem[] {
  const order = new Map(
    [...categories].sort((a, b) => a.sort - b.sort).map((c, index) => [c.id, index]),
  );
  const place = (item: OwnerItem) => order.get(item.categoryId) ?? categories.length;
  const sorted = [...items].sort((a, b) => place(a) - place(b));
  const needle = query.trim().toLowerCase();
  if (needle) {
    const names = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]));
    return sorted.filter((item) =>
      [item.name, item.description ?? '', names.get(item.categoryId) ?? ''].some((text) =>
        text.toLowerCase().includes(needle),
      ),
    );
  }
  if (category === ALL_CATEGORIES) return sorted;
  return sorted.filter((item) => item.categoryId === category);
}
