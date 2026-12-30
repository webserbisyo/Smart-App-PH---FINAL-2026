// Recently deleted in the sample data (T245), as the API keeps it.
import {
  axisToRelink,
  keptUntil,
  type DeletedSet,
  type OptionGroup,
  type VariantTemplate,
} from '@smartapp/core';
import type { ShopState } from './state';

export type DeletedSetRecord =
  | {
      kind: 'add_on';
      set: OptionGroup;
      // Where it stood among the item's other add-ons.
      items: { id: string; sort: number }[];
      place: number;
      deletedAt: string;
    }
  | {
      kind: 'variant';
      set: VariantTemplate;
      items: { id: string }[];
      place: number;
      deletedAt: string;
    };

const waiting = (s: ShopState, now: number) =>
  (s.deletedSets ?? []).filter((d) => Date.parse(keptUntil(d.deletedAt)) > now);

export function listDeleted(s: ShopState, now: number): DeletedSet[] {
  return waiting(s, now)
    .map((d): DeletedSet => ({
      id: d.set.id,
      kind: d.kind,
      name: d.set.name,
      options:
        d.kind === 'add_on'
          ? d.set.options.map((o) => ({ name: o.name, plus: o.priceDelta }))
          : d.set.options.map((o) => ({ name: o.name, plus: null })),
      itemIds: d.items.map((i) => i.id),
      deletedAt: d.deletedAt,
      until: keptUntil(d.deletedAt),
    }))
    .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export function keepDeleted(s: ShopState, record: DeletedSetRecord): void {
  s.deletedSets = [...(s.deletedSets ?? []), record];
}

/** Null when nothing waits under this id. `templates` is the shop's own list, already made. */
export function putBackDeleted(
  s: ShopState,
  templates: VariantTemplate[],
  id: string,
  now: number,
): { missed: number } | null {
  const found = waiting(s, now).find((d) => d.set.id === id);
  if (!found) return null;
  s.deletedSets = (s.deletedSets ?? []).filter((d) => d !== found);
  let done = 0;
  if (found.kind === 'add_on') {
    s.shop.catalog.optionGroups.splice(found.place, 0, found.set);
    for (const was of found.items) {
      const item = s.shop.catalog.items.find((i) => i.id === was.id);
      if (!item) continue;
      const ids = [...item.optionGroupIds];
      ids.splice(was.sort, 0, id);
      item.optionGroupIds = ids;
      done += 1;
    }
  } else {
    templates.splice(found.place, 0, found.set);
    for (const was of found.items) {
      const item = s.shop.catalog.items.find((i) => i.id === was.id);
      const at = item ? axisToRelink(item.axes, found.set) : -1;
      if (!item || at < 0) continue;
      item.axes = item.axes.map((a, i) => (i === at ? { ...a, templateId: id } : a));
      done += 1;
    }
  }
  return { missed: found.items.length - done };
}
