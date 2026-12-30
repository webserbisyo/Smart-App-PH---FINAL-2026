import type { OwnerItem } from '@smartapp/core';

type Sizes = Pick<OwnerItem, 'variants'>;

/** Nobody can order this size now: marked by hand, or none left in the stock count (T235). */
export function isSizeOut({ availability, left }: OwnerItem['variants'][number]): boolean {
  return availability !== 'available' || (left !== undefined && left <= 0);
}

/** Every size and kind of the item is sold out (Menu list, Find and Your shop). */
export function isItemSoldOut(item: Sizes): boolean {
  return item.variants.every(isSizeOut);
}

/** Sold out by the count alone: the switch can't bring it back, only new stock can. */
export function isOutByCount(item: Sizes): boolean {
  return isItemSoldOut(item) && item.variants.some((v) => v.availability === 'available');
}
