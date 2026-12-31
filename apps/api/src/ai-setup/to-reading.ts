import {
  AI_LIMITS,
  AiAddOnGroupSchema,
  AiCategorySchema,
  AiDeliverySchema,
  AiHoursSchema,
  AiItemSchema,
  AiLookSchema,
  AiReadingSchema,
  AiShopSchema,
  sameNameKey,
  VARIANT_LIMITS,
  type AiReading,
} from '@smartapp/core';
import { z } from 'zod';

// The reader's own answer, read loosely: one odd item is left out, it never costs the whole menu.
const text = (max: number) =>
  z
    .string()
    .transform((s) => s.trim().slice(0, max).trim())
    .nullish()
    .catch(null)
    .transform((s) => s || null);
const pesos = z
  .union([z.number(), z.string().transform((s) => Number(s.replace(/[^\d.]/g, '') || NaN))])
  .nullish()
  .catch(null)
  .transform((n) =>
    typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 999_999
      ? Math.round(n * 100)
      : null,
  );
const list = z.array(z.unknown()).catch([]).default([]);
const part = z.unknown().optional();

const RawSchema = z.object({
  categories: list,
  items: list,
  addOns: list,
  shop: part,
  hours: part,
  delivery: part,
  look: part,
  sawPayment: z.boolean().catch(false).default(false),
});
const RawItemSchema = z.object({
  name: text(80),
  description: text(300),
  category: text(40),
  price: pesos,
  choices: list,
  addOns: list,
  icon: part,
  ask: text(160),
});
const RawChoiceSchema = z.object({ name: text(VARIANT_LIMITS.nameLength), values: list });
const RawValueSchema = z.object({ name: text(VARIANT_LIMITS.valueLength), price: pesos });
const RawGroupSchema = z.object({
  name: text(40),
  min: z.number().catch(0).default(0),
  max: z.number().catch(1).default(1),
  options: list,
});
const RawOptionSchema = z.object({ name: text(60), price: pesos });
const RawDeliverySchema = z.object({ areas: list, freeDeliveryFrom: pesos });
const RawAreaSchema = z.object({ name: text(60), fee: pesos, etaText: text(40) });

const good = <T>(schema: z.ZodType<T>, rows: readonly unknown[]): T[] =>
  rows.flatMap((row) => {
    const read = schema.safeParse(row);
    return read.success ? [read.data] : [];
  });

/** Each name once: the menu refuses two sizes, options or groups with the same name. */
function once<T extends { name: string | null }>(rows: readonly T[]): (T & { name: string })[] {
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const { name } = row;
    if (name === null || seen.has(sameNameKey(name))) return [];
    seen.add(sameNameKey(name));
    return [{ ...row, name }];
  });
}

/** A part with nothing in it is a part the files did not have. */
const orNull = <T extends object>(value: T | null): T | null =>
  value && Object.values(value).some((v) => (Array.isArray(v) ? v.length > 0 : v !== null))
    ? value
    : null;

function itemOf(raw: unknown, at: number): AiReading['items'][number][] {
  const [item] = good(RawItemSchema, [raw]);
  if (!item?.name) return [];
  const choices = once(good(RawChoiceSchema, item.choices))
    .map((c) => ({
      name: c.name,
      values: once(good(RawValueSchema, c.values)).slice(0, VARIANT_LIMITS.values),
    }))
    .filter((c) => c.values.length > 1)
    .slice(0, VARIANT_LIMITS.axes);
  // The cheapest option is the item's price; each option then says how much it adds.
  const priced = choices.find((c) => c.values.some((v) => v.price !== null));
  const prices = priced?.values.map((v) => v.price).filter((p) => p !== null) ?? [];
  const price = prices.length > 0 ? Math.min(...prices) : item.price;
  const missing = priced !== undefined && prices.length < priced.values.length;
  const made = AiItemSchema.safeParse({
    id: `ai-${at + 1}`,
    name: item.name,
    description: item.description,
    category: item.category ?? 'Menu',
    // A size with no price is a price nobody could read: it is asked, never guessed.
    price: missing ? null : price === 0 ? null : price,
    choices: choices.map((c) => ({
      name: c.name,
      values: c.values.map((v) => ({
        name: v.name,
        priceDelta: c === priced && v.price !== null && price !== null ? v.price - price : 0,
      })),
    })),
    addOns: good(z.string().trim().min(1).max(40), item.addOns).slice(0, 10),
    icon: item.icon,
    photo: null,
    ask: item.ask,
  });
  return made.success ? [made.data] : [];
}

/** The model's JSON as our own draft shape, with centavos; null when there is nothing in it to check. */
export function toReading(answer: unknown): AiReading | null {
  const read = RawSchema.safeParse(answer);
  if (!read.success) return null;
  const raw = read.data;
  const addOns = once(good(RawGroupSchema, raw.addOns)).flatMap((g) => {
    const options = once(good(RawOptionSchema, g.options)).slice(0, 20);
    const max = Math.min(10, Math.max(1, Math.round(g.max)), Math.max(1, options.length));
    return good(AiAddOnGroupSchema, [
      {
        name: g.name,
        min: Math.min(max, Math.max(0, Math.round(g.min))),
        max,
        options: options.map((o) => ({ name: o.name, priceDelta: o.price ?? 0 })),
      },
    ]);
  });
  const known = new Set(addOns.map((g) => sameNameKey(g.name)));
  const items = raw.items
    .flatMap(itemOf)
    .slice(0, AI_LIMITS.items)
    .map((i) => ({ ...i, addOns: i.addOns.filter((n) => known.has(sameNameKey(n))) }));
  const [area] = good(RawDeliverySchema, [raw.delivery]);
  const delivery = area
    ? {
        areas: once(good(RawAreaSchema, area.areas))
          .slice(0, 20)
          .map((a) => ({ name: a.name, fee: a.fee ?? 0, etaText: a.etaText ?? '30 to 45 min' })),
        freeDeliveryFrom: area.freeDeliveryFrom,
      }
    : null;
  const [shop] = good(AiShopSchema, [raw.shop]);
  const [look] = good(AiLookSchema, [raw.look]);
  const hours = Array.isArray(raw.hours)
    ? good(AiHoursSchema.element, raw.hours).filter((h) => h.close > h.open)
    : [];
  const made = AiReadingSchema.safeParse({
    categories: once(good(AiCategorySchema, raw.categories)).slice(0, 40),
    items,
    addOns: addOns.slice(0, AI_LIMITS.groups),
    shop: orNull(shop ?? null),
    hours: hours.length > 0 ? hours.slice(0, 28) : null,
    delivery: orNull(delivery && AiDeliverySchema.parse(delivery)),
    look: orNull(look ?? null),
    sawPayment: raw.sawPayment,
  });
  if (!made.success) return null;
  const { items: found, shop: s, hours: h, delivery: d, look: l } = made.data;
  return found.length > 0 || s || h || d || l ? made.data : null;
}
