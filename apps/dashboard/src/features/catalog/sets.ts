import {
  CupSodaIcon,
  FlameIcon,
  GiftIcon,
  HeartIcon,
  LayersIcon,
  ListPlusIcon,
  PaletteIcon,
  RulerIcon,
  SaladIcon,
  ShirtIcon,
  SnowflakeIcon,
  UtensilsIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  ADD_ON_DEFAULTS,
  choiceWords,
  VARIANT_DEFAULTS,
  type ItemDraft,
  type OptionGroupDraft,
  type OwnerItem,
  type OwnerOptionGroup,
  type OwnerVariantTemplate,
  type ShopKind,
} from '@smartapp/core';

export interface ChoiceOption {
  id: string;
  name: string;
  // Added to the item's price; null = the price is set on each item (variants).
  plus: number | null;
  soldOut: boolean;
}

/** An add-on or a variant as the Menu pages show it: one name, its options, and the items that use it. */
export interface ChoiceSet {
  id: string;
  name: string;
  // Fewest and most a customer picks. A variant is always exactly one.
  min: number;
  max: number;
  options: readonly ChoiceOption[];
  items: readonly OwnerItem[];
}

export function addOnSets(
  groups: readonly OwnerOptionGroup[],
  items: readonly OwnerItem[],
): ChoiceSet[] {
  const live = items.filter((i) => i.status !== 'archived');
  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    min: g.min,
    max: Math.min(g.max, g.options.length),
    options: g.options.map((o) => ({
      id: o.id,
      name: o.name,
      plus: o.priceDelta,
      soldOut: o.soldOut,
    })),
    items: live.filter((i) => i.optionGroupIds.includes(g.id)),
  }));
}

export function variantSets(
  templates: readonly OwnerVariantTemplate[],
  items: readonly OwnerItem[],
): ChoiceSet[] {
  const live = items.filter((i) => i.status !== 'archived');
  return templates.map((t) => ({
    id: t.id,
    name: t.name,
    min: 1,
    max: 1,
    options: t.options.map((o) => ({ id: o.id, name: o.name, plus: null, soldOut: false })),
    items: live.filter((i) => i.axes.some((a) => a.templateId === t.id)),
  }));
}

/** What one option costs on an item: its add-on price, or the version's own price. */
export function optionPrice(set: ChoiceSet, option: ChoiceOption, item: OwnerItem | undefined) {
  if (option.plus !== null) return option.plus;
  if (!item) return null;
  const axis = item.axes.findIndex((a) => a.name === set.name);
  const prices = item.variants.filter((v) => v.values[axis] === option.name).map((v) => v.price);
  return prices.length > 0 ? Math.min(...prices) : null;
}

/** "Must pick 1", "Pick 1 or none", "Pick up to 2", "Pick any". */
export function pickText({
  min,
  max,
  options,
}: Pick<ChoiceSet, 'min' | 'max' | 'options'>): string {
  return choiceWords.pick({ min, max, options: options.length });
}

export interface ReadySet {
  key: string;
  icon: LucideIcon;
  tone: string;
  name: string;
  min: number;
  max: number;
  options: readonly { name: string; plus: number | null }[];
}

const TONES = [
  'bg-chart-1/15 text-chart-1',
  'bg-chart-2/15 text-chart-2',
  'bg-chart-3/15 text-chart-3',
  'bg-chart-4/15 text-chart-4',
  'bg-chart-5/15 text-chart-5',
] as const;
const tone = (i: number) => TONES[i % TONES.length] ?? TONES[0];

const VARIANT_ICONS: Readonly<Record<string, LucideIcon>> = {
  size: RulerIcon,
  'size-3': RulerIcon,
  'size-extended': ShirtIcon,
  'cup-size': CupSodaIcon,
  patty: LayersIcon,
  temperature: SnowflakeIcon,
  'shoe-size': RulerIcon,
  colour: PaletteIcon,
};

export function readyVariants(kind: ShopKind): ReadySet[] {
  return VARIANT_DEFAULTS[kind].map((d, i) => ({
    key: d.key,
    icon: VARIANT_ICONS[d.key] ?? LayersIcon,
    tone: tone(i),
    name: d.name,
    min: 1,
    max: 1,
    options: d.options.map((name) => ({ name, plus: null })),
  }));
}

const ADD_ON_ICONS: Readonly<Record<string, LucideIcon>> = {
  sauce: UtensilsIcon,
  spice: FlameIcon,
  drink: CupSodaIcon,
  without: SaladIcon,
  wrap: GiftIcon,
  card: HeartIcon,
  care: ShirtIcon,
};

export function readyAddOns(kind: ShopKind): ReadySet[] {
  return ADD_ON_DEFAULTS[kind].map((d, i) => ({
    ...d,
    icon: ADD_ON_ICONS[d.key] ?? ListPlusIcon,
    tone: tone(i + 1),
  }));
}

/**
 * A ready-made set the shop already has is not offered again. An add-on is known by its name; two variants may
 * share one ("Size" in 2 or 3 steps), so their options count too.
 */
export function isInShop(ready: ReadySet, sets: readonly ChoiceSet[]): boolean {
  if (ready.options.some((o) => o.plus !== null)) return sets.some((s) => s.name === ready.name);
  const same = (a: readonly { name: string }[], b: readonly { name: string }[]) =>
    a.map((o) => o.name).join('|') === b.map((o) => o.name).join('|');
  return sets.some((s) => s.name === ready.name && same(s.options, ready.options));
}

export function readyAsSet(ready: ReadySet): ChoiceSet {
  return {
    id: ready.key,
    name: ready.name,
    min: ready.min,
    max: ready.max,
    options: ready.options.map((o) => ({
      id: `${ready.key}-${o.name}`,
      name: o.name,
      plus: o.plus,
      soldOut: false,
    })),
    items: [],
  };
}

export function readyAsGroup(ready: ReadySet): OptionGroupDraft {
  return {
    name: ready.name,
    min: ready.min,
    max: ready.max,
    options: ready.options.map((o) => ({
      name: o.name,
      priceDelta: o.plus ?? 0,
      isDefault: false,
      soldOut: false,
    })),
  };
}

/** An item as a save sends it, with other add-ons on it. */
export function withAddOns(item: OwnerItem, optionGroupIds: string[]): ItemDraft {
  return {
    categoryId: item.categoryId,
    name: item.name,
    description: item.description,
    photos: item.photos,
    basePrice: item.basePrice,
    axes: item.axes,
    variants: item.variants,
    optionGroupIds,
    pairingIds: item.pairingIds,
    featured: item.featured,
    isNew: item.isNew,
    noticeDays: item.noticeDays,
    dailyLimit: item.dailyLimit,
    status: item.status,
  };
}
