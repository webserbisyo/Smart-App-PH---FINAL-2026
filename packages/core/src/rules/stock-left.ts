// How many of a size are left, for whoever sells or orders it (T235). Kept small: the storefront loads it.
import type { BasketLine } from '../schemas/basket.js';
import type { Catalog, Item } from '../schemas/catalog.js';
import type { LineProblem } from '../schemas/order.js';

/** Customers read "Only 3 left" from this many down; above it the shop's number stays its own. */
export const FEW_LEFT = 5;

/**
 * Sizes this basket takes more of than there are, all its lines together (one with cheese, one without). A size with none
 * left is sold out instead (`variantAvailability`).
 */
export function fewLeft(
  items: readonly Pick<Item, 'variants'>[],
  lines: readonly Pick<BasketLine, 'variantId' | 'qty'>[],
): ReadonlyMap<string, readonly LineProblem[]> {
  const wanted = new Map<string, number>();
  for (const l of lines) wanted.set(l.variantId, (wanted.get(l.variantId) ?? 0) + l.qty);
  const out = new Map<string, readonly LineProblem[]>();
  for (const { id, left } of items.flatMap((i) => i.variants)) {
    if (left !== undefined && left > 0 && (wanted.get(id) ?? 0) > left) {
      out.set(id, [{ code: 'few_left', groupId: null, groupName: null, left }]);
    }
  }
  return out;
}

/** All sizes together, when every one of them has few (a customer's phone gets a number only then); null when there is plenty. */
export function itemLeft(item: Pick<Item, 'variants'>): number | null {
  let sum = 0;
  for (const { left } of item.variants) {
    if (left === undefined) return null;
    sum += Math.max(0, left);
  }
  return sum;
}

function mapLeft(catalog: Catalog, change: (left: number) => number | undefined): Catalog {
  return {
    ...catalog,
    items: catalog.items.map((item) =>
      item.variants.every((v) => v.left === undefined)
        ? item
        : {
            ...item,
            variants: item.variants.map(({ left, ...v }) => {
              const shown = left === undefined ? undefined : change(left);
              return shown === undefined ? v : { ...v, left: shown };
            }),
          },
    ),
  };
}

/** The menu a customer's phone gets: a number only when there are few, and never below zero. */
export function customerCounts(catalog: Catalog): Catalog {
  return mapLeft(catalog, (left) => (left > FEW_LEFT ? undefined : Math.max(0, left)));
}

/** The menu for the counter: a count never stops a sale there, only "Sold out" by hand does. */
export function withoutCounts(catalog: Catalog): Catalog {
  return mapLeft(catalog, () => undefined);
}
