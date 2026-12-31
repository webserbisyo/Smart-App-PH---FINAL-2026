import type { AiChoice, AiItem, AiReading } from '../schemas/ai-setup.js';
import { AI_LIMITS } from '../schemas/ai-setup.js';
import {
  ItemDraftSchema,
  type Category,
  type ItemDraft,
  type OwnerItem,
  type VariantAxis,
} from '../schemas/catalog.js';
import { guessIconKey } from '../icons.js';
import { VARIANT_LIMITS } from './variant-limits.js';
import { buildVersions } from './variant-pricing.js';

/** "Iced Latte (Large)" and "iced  latte large" are one name when we look for the same item. */
export const sameNameKey = (name: string): string =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function findSameItem(
  name: string,
  items: readonly Pick<OwnerItem, 'id' | 'name' | 'status'>[],
): string | null {
  const key = sameNameKey(name);
  return items.find((i) => i.status !== 'archived' && sameNameKey(i.name) === key)?.id ?? null;
}

export const AI_ITEM_PROBLEMS = [
  'no_name',
  'no_price',
  'no_choice_name',
  'too_many_versions',
  'same_twice',
] as const;
export type AiItemProblem = (typeof AI_ITEM_PROBLEMS)[number];

export const versionCount = (choices: readonly Pick<AiChoice, 'values'>[]): number =>
  choices.reduce((n, c) => n * Math.max(1, c.values.length), 1);

/** What stops this item from being posted; null when it can go. */
export function aiItemProblem(item: AiItem, all: readonly AiItem[]): AiItemProblem | null {
  if (sameNameKey(item.name) === '') return 'no_name';
  if (item.price === null) return 'no_price';
  if (item.choices.some((c) => !c.name.trim() || c.values.some((v) => !v.name.trim())))
    return 'no_choice_name';
  if (versionCount(item.choices) > VARIANT_LIMITS.combos) return 'too_many_versions';
  const key = sameNameKey(item.name);
  const first = all.find((other) => sameNameKey(other.name) === key);
  return first && first.id !== item.id ? 'same_twice' : null;
}

/** The draft item as the menu saves it (the same shape the item editor makes). */
export function aiItemDraft(
  item: AiItem & { price: number },
  at: { categoryId: string; optionGroupIds: string[]; photos: string[]; show: boolean },
): ItemDraft {
  const axes: VariantAxis[] = item.choices.map((c) => ({
    name: c.name,
    templateId: null,
    values: c.values.map((v) => ({ name: v.name, photo: null, priceDelta: v.priceDelta })),
  }));
  return {
    categoryId: at.categoryId,
    name: item.name,
    description: item.description || null,
    photos: at.photos,
    basePrice: item.price,
    axes,
    variants: buildVersions(axes, [], item.price),
    optionGroupIds: at.optionGroupIds,
    pairingIds: [],
    featured: false,
    isNew: false,
    status: at.show ? 'active' : 'hidden',
    noticeDays: 0,
    dailyLimit: null,
  };
}

/** Only the prices change on an item the shop already has: its photos, stock, switches and orders stay. */
export function aiPriceUpdate(item: AiItem & { price: number }, now: OwnerItem): ItemDraft {
  const axes = now.axes.map((axis) => {
    const read = item.choices.find((c) => sameNameKey(c.name) === sameNameKey(axis.name));
    if (!read) return axis;
    return {
      ...axis,
      values: axis.values.map((v) => {
        const value = read.values.find((r) => sameNameKey(r.name) === sameNameKey(v.name));
        return value ? { ...v, priceDelta: value.priceDelta } : v;
      }),
    };
  });
  // The schema drops what only a read carries (hasOrders, sample).
  return ItemDraftSchema.parse({
    ...now,
    basePrice: item.price,
    axes,
    variants: buildVersions(axes, now.variants, item.price),
  });
}

export const findCategory = (
  name: string,
  categories: readonly Pick<Category, 'id' | 'name'>[],
): string | null => categories.find((c) => sameNameKey(c.name) === sameNameKey(name))?.id ?? null;

/** Joins a second reading to the first: names already there are kept once, a part already filled stays. */
export function joinReadings(first: AiReading, more: AiReading): AiReading {
  const has = (list: readonly { name: string }[], name: string) =>
    list.some((x) => sameNameKey(x.name) === sameNameKey(name));
  const ids = new Set(first.items.map((i) => i.id));
  const items = more.items
    .filter((i) => !has(first.items, i.name))
    .map((i, n) => (ids.has(i.id) ? { ...i, id: `${i.id}-${first.items.length + n}` } : i));
  return {
    categories: [
      ...first.categories,
      ...more.categories.filter((c) => !has(first.categories, c.name)),
    ],
    items: [...first.items, ...items].slice(0, AI_LIMITS.items),
    addOns: [...first.addOns, ...more.addOns.filter((g) => !has(first.addOns, g.name))].slice(
      0,
      AI_LIMITS.groups,
    ),
    shop: first.shop ?? more.shop,
    hours: first.hours ?? more.hours,
    delivery: first.delivery ?? more.delivery,
    look: first.look ?? more.look,
    sawPayment: first.sawPayment || more.sawPayment,
  };
}

// ---------- a sheet needs no AI ----------

/** One line of a CSV, quotes and all. */
function cells(line: string, by: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line.charAt(i);
    if (quoted) {
      if (ch === '"' && line.charAt(i + 1) === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === by) {
      out.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  out.push(cell.trim());
  return out;
}

const HEADERS = {
  name: ['item', 'name', 'product', 'menu', 'item name', 'product name'],
  price: ['price', 'presyo', 'srp', 'amount'],
  category: ['category', 'group', 'section', 'type'],
  description: ['description', 'details', 'desc'],
  size: ['size', 'variant', 'option', 'variation'],
} as const;

/** "₱1,250.50" in centavos; null when it is not a price. */
export function pesosFromText(text: string): number | null {
  const found = text.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
  if (!found) return null;
  const centavos = Math.round(Number(found[0]) * 100);
  return centavos > 0 ? centavos : null;
}

/**
 * A menu kept as a sheet (CSV) with a name and a price column: read here, exactly, with no AI and no limit.
 * Rows with the same name and a size become one item with sizes. Null when it has no such columns.
 */
export function readMenuSheet(text: string): AiReading | null {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const top = lines[0];
  if (!top || lines.length < 2) return null;
  const by = [',', ';', '\t'].sort((a, b) => top.split(b).length - top.split(a).length)[0] ?? ',';
  const heads = cells(top.replace(/^\uFEFF/, ''), by).map((h) => h.toLowerCase());
  const at = (key: keyof typeof HEADERS) =>
    heads.findIndex((h) => HEADERS[key].some((w) => w === h));
  const col = {
    name: at('name'),
    price: at('price'),
    category: at('category'),
    description: at('description'),
    size: at('size'),
  };
  if (col.name < 0 || col.price < 0) return null;

  const items = new Map<string, AiItem & { sizes: { name: string; price: number | null }[] }>();
  for (const line of lines.slice(1)) {
    const row = cells(line, by);
    const name = (row[col.name] ?? '').slice(0, 80);
    if (!name) continue;
    const price = pesosFromText(row[col.price] ?? '');
    const size = (row[col.size] ?? '').slice(0, VARIANT_LIMITS.valueLength);
    const key = sameNameKey(name);
    const seen = items.get(key);
    if (seen) {
      if (size) seen.sizes.push({ name: size, price });
      continue;
    }
    if (items.size >= AI_LIMITS.items) break;
    items.set(key, {
      id: `row-${items.size + 1}`,
      name,
      description: (row[col.description] ?? '').slice(0, 300) || null,
      category: (row[col.category] ?? '').slice(0, 40) || 'Menu',
      price,
      choices: [],
      addOns: [],
      icon: guessIconKey(name) ?? 'other',
      photo: null,
      ask: null,
      sizes: size ? [{ name: size, price }] : [],
    });
  }
  if (items.size === 0) return null;

  const done = Array.from(items.values(), ({ sizes, ...item }): AiItem => {
    if (sizes.length < 2) return item;
    const prices = sizes.map((s) => s.price).filter((p) => p !== null);
    if (prices.length < sizes.length) return { ...item, price: null };
    const low = Math.min(...prices);
    return {
      ...item,
      price: low,
      choices: [
        {
          name: 'Size',
          values: sizes
            .slice(0, VARIANT_LIMITS.values)
            .map((s) => ({ name: s.name, priceDelta: (s.price ?? low) - low })),
        },
      ],
    };
  });
  const names = Array.from(new Set(done.map((i) => i.category)));
  return {
    categories: names.map((name) => ({ name, icon: guessIconKey(name) ?? 'other' })),
    items: done,
    addOns: [],
    shop: null,
    hours: null,
    delivery: null,
    look: null,
    sawPayment: false,
  };
}
