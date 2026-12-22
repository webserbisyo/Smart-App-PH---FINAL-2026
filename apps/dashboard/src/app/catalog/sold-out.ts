import type { OwnerItem } from '@smartapp/core';

/** Every size and kind of the item is marked sold out (Menu list, Find and Your shop). */
export function isItemSoldOut(item: Pick<OwnerItem, 'variants'>): boolean {
  return item.variants.every((v) => v.availability !== 'available');
}
