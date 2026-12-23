import type { ItemDraft, OwnerItem } from '@smartapp/core';

/** A saved item as the draft the save route takes, to change one thing on it and keep the rest. */
export function draftOf(item: OwnerItem): ItemDraft {
  return {
    categoryId: item.categoryId,
    name: item.name,
    description: item.description,
    photos: item.photos,
    basePrice: item.basePrice,
    axes: item.axes,
    variants: item.variants,
    optionGroupIds: item.optionGroupIds,
    pairingIds: item.pairingIds,
    featured: item.featured,
    isNew: item.isNew,
    noticeDays: item.noticeDays,
    dailyLimit: item.dailyLimit,
    status: item.status,
  };
}
