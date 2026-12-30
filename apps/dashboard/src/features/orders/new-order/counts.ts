// How many are left while somebody sells (T235). The count helps, a person decides: it never stops a sale here.
import * as React from 'react';
import type { BasketLine, Item } from '@smartapp/core';

/** Left by size, for the sizes that have few; empty for a shop that counts nothing. */
export type Counts = ReadonlyMap<string, number>;

/** `had`: what the order being changed took already, which it may keep. */
export function countsOf(items: readonly Item[], had: readonly BasketLine[]): Counts {
  const out = new Map<string, number>();
  for (const { id, left } of items.flatMap((i) => i.variants)) {
    if (left === undefined) continue;
    const kept = had.filter((l) => l.variantId === id).reduce((n, l) => n + l.qty, 0);
    out.set(id, left + kept);
  }
  return out;
}

/** All sizes together, only when every one of them has few: one size that is plenty means nothing to say. */
export function itemLeft(item: Item, counts: Counts): number | null {
  const left = item.variants.map((v) => counts.get(v.id));
  let sum = 0;
  for (const n of left) {
    if (n === undefined) return null;
    sum += n;
  }
  return sum;
}

/** Left of this line's size when the whole order takes more than that; null when there are enough. */
export function overCount(
  line: BasketLine,
  lines: readonly BasketLine[],
  counts: Counts,
): number | null {
  const left = counts.get(line.variantId);
  if (left === undefined) return null;
  const wanted = lines.filter((l) => l.variantId === line.variantId).reduce((n, l) => n + l.qty, 0);
  return wanted > left ? left : null;
}

export const CountsContext = React.createContext<Counts>(new Map());
export const useCounts = (): Counts => React.useContext(CountsContext);
