// The demo shop's past days for Home (60 days, decision T71) and the Sales page (as far as it looks, T233). Light past
// orders are made from the shop's rhythm, its seed and the date, so they are never stored and the browser never grows.
// Orders the mock already keeps (the board's past days and members' past orders) count toward each day, so Home, Sales
// and Members agree.
import {
  addDays,
  countsAsSale,
  HOME_HISTORY_DAYS,
  homePayState,
  isTransfer,
  manilaDate,
  manilaToDate,
  openHoursOf,
  shopRhythm,
  weekdayOf,
  type HomeSale,
  type Item,
  type OrderType,
  type PaymentMethod,
  type PublicShop,
  type SalesLine,
  type SalesSale,
  type ShopRhythm,
  methodsFor,
} from '@smartapp/core';
import { int, mulberry32, type Rng } from './rng';
import { lineIdOf, paidOf, type ArchivedOrder, type OrderRecord, type ShopState } from './state';

/** A line with all its pieces: `qty` stayed, `pieces` were made (some may have come back, T230). */
export interface SoldLine extends Omit<SalesLine, 'cost'> {
  pieces: number;
}

/** A sale before the Sales page adds who took it and what it cost. */
export interface Sold extends Omit<SalesSale, 'lines' | 'takenBy'> {
  id: string;
  placedAt: string;
  // Typed by the shop in New order; the rest came in by the app.
  counter: boolean;
  lines: readonly SoldLine[];
}

/** Home counts only the pieces that stayed. */
export const forHome = (s: Sold): HomeSale => ({ ...s, lines: s.lines.filter((l) => l.qty > 0) });

// A past order, paid all at once.
const paidAtOnce = (total: number) => ({
  paidAmount: total,
  downpayment: null,
  balanceMethod: null,
});

/** A stable number for a text, so each shop and day gets its own generator. */
function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Share of past orders that repeat a basket from the board (the rest are one to three random lines).
const BASKET_COPY = 0.7;

function weighted<T>(rng: Rng, list: readonly (readonly [T, number])[]): T | null {
  const total = list.reduce((n, [, w]) => n + w, 0);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const [value, w] of list) {
    r -= w;
    if (r < 0) return value;
  }
  return list[list.length - 1]?.[0] ?? null;
}

function isPayday(date: string): boolean {
  const day = Number(date.slice(8, 10));
  return day === 15 || addDays(date, 1).slice(8, 10) === '01';
}

function sellable(shop: PublicShop): Item[] {
  return shop.catalog.items.filter(
    (i) => i.status === 'active' && i.variants.some((v) => v.availability !== 'sold_out'),
  );
}

/** A real order as Home and Sales read it. */
export function saleOfOrder(o: OrderRecord): Sold {
  const r = o.receipt;
  const back = new Map<string, number>();
  for (const { lineId, qty } of (o.returns ?? []).flatMap((x) => x.picks))
    back.set(lineId, (back.get(lineId) ?? 0) + qty);
  return {
    id: o.id,
    placedAt: r.placedAt,
    counter: o.source === 'owner',
    dueAt: r.dueAt,
    total: r.totals.total - r.returnedAmount,
    subtotal: r.totals.subtotal,
    discount: r.totals.discount,
    delivery: r.totals.deliveryFee,
    givenBack: r.returnedAmount,
    returned: (o.payments ?? [])
      .filter((p) => p.cause === 'returned')
      .map((p) => ({
        method: p.method,
        accountId: isTransfer(p.method) ? (r.payment?.accountId ?? null) : null,
        amount: p.amount,
      })),
    type: r.type,
    method: r.paymentMethod,
    pay: homePayState(r.paymentStatus, r.paymentMethod),
    accountId: r.payment?.accountId ?? null,
    paidAmount: paidOf(o),
    downpayment: r.downpayment,
    balanceMethod: r.balanceMethod,
    member: o.memberEmail !== null,
    lines: r.lines.map((l, i) => {
      const qty = l.qty - (back.get(lineIdOf(o, i)) ?? 0);
      const lineTotal = Math.round((l.lineTotal * qty) / l.qty);
      return {
        itemId: l.itemId,
        variantId: l.variantId,
        name: l.name,
        qty,
        pieces: l.qty,
        lineTotal,
      };
    }),
  };
}

interface Picker {
  type: (rng: Rng) => OrderType;
  method: (rng: Rng, type: OrderType) => PaymentMethod;
  // One of the shop's accounts for the method (banks can have several, T84); null for cash and COD.
  account: (rng: Rng, method: PaymentMethod) => string | null;
}

function pickerFor(shop: PublicShop, rhythm: ShopRhythm): Picker {
  const allowed = new Set(shop.storefront.orderTypes);
  const types = rhythm.types.filter(([t]) => allowed.has(t));
  const fallbackType = shop.storefront.orderTypes[0] ?? 'pickup';
  return {
    type: (rng) => weighted(rng, types) ?? fallbackType,
    method: (rng, type) => {
      const ok = new Set(methodsFor(shop, type));
      const list = rhythm.methods.filter(([m]) => ok.has(m));
      return weighted(rng, list) ?? methodsFor(shop, type)[0] ?? 'cash';
    },
    account: (rng, method) => {
      if (!isTransfer(method)) return null;
      const own = shop.storefront.payments.filter((p) => p.method === method);
      // The first account gets most transfers, like a shop's main bank.
      return (
        weighted(
          rng,
          own.map((p, i) => [p.id, i === 0 ? 3 : 1] as const),
        ) ?? null
      );
    },
  };
}

// Of 100 past orders, how many somebody of the shop typed. The others came in by the app.
const TYPED: Readonly<Record<OrderType, number>> = { walk_in: 100, pickup: 30, delivery: 10 };
// And how many are a member's.
const MEMBER_SHARE = 41;
/** Always the same answer for the same order, and no roll of the day's own generator. */
export const atCounter = (id: string, type: OrderType): boolean => hashOf(id) % 100 < TYPED[type];

/** A member's past order as Home reads it; its type and payment come from the shop's usual mix. */
function saleOfArchive(
  a: ArchivedOrder,
  picker: Picker,
  itemIds: ReadonlyMap<string, Item>,
  members: ReadonlySet<string>,
): Sold {
  const rng = mulberry32(hashOf(a.id));
  const type = picker.type(rng);
  const lines: SoldLine[] = [];
  for (const l of a.lines) {
    const item = itemIds.get(l.name);
    if (!item) continue;
    lines.push({
      itemId: item.id,
      variantId: item.variants[0]?.id ?? null,
      name: item.name,
      qty: l.qty,
      pieces: l.qty,
      lineTotal: (item.variants[0]?.price ?? item.basePrice) * l.qty,
    });
  }
  const method = picker.method(rng, type);
  return {
    id: a.id,
    placedAt: a.placedAt,
    counter: atCounter(a.id, type),
    dueAt: a.placedAt,
    total: a.total,
    subtotal: a.subtotal,
    discount: Math.max(0, a.subtotal - a.total),
    delivery: Math.max(0, a.total - a.subtotal),
    givenBack: 0,
    returned: [],
    type,
    method,
    pay: 'paid',
    accountId: picker.account(rng, method),
    ...paidAtOnce(a.total),
    member: a.customerEmail !== null && members.has(a.customerEmail),
    lines,
  };
}

/** Hours of the day with their weight: open hours weigh 1 plus the rhythm's peaks. */
function hourWeights(shop: PublicShop, rhythm: ShopRhythm, date: string): [number, number][] {
  const peaks = new Map(rhythm.peaks);
  return openHoursOf({ hours: shop.storefront.hours, closures: [] }, date).map((h) => [
    h,
    1 + (peaks.get(h) ?? 0),
  ]);
}

function lightOrder(
  shop: PublicShop,
  rhythm: ShopRhythm,
  picker: Picker,
  items: readonly Item[],
  baskets: readonly (readonly SoldLine[])[],
  id: string,
  date: string,
  hours: readonly [number, number][],
  rng: Rng,
): Sold | null {
  const hour = weighted(rng, hours);
  if (hour === null || items.length === 0) return null;
  const minute = int(rng, 0, 59);
  const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const lines = new Map<string, SoldLine>();
  // Most past orders repeat a basket from the board, so a usual day's orders are the size of today's.
  const copy =
    baskets.length > 0 && rng() < BASKET_COPY
      ? baskets[Math.floor(rng() * baskets.length)]
      : undefined;
  for (const l of copy ?? []) lines.set(l.itemId, { ...l });
  const count = copy ? 0 : int(rng, rhythm.lines[0], rhythm.lines[1]);
  for (let i = 0; i < count; i += 1) {
    // Earlier items in the menu sell more, so best sellers look like a real shop's.
    const index = Math.min(items.length - 1, Math.floor(rng() * rng() * items.length));
    const item = items[index];
    const variant = item?.variants.find((v) => v.availability !== 'sold_out');
    if (!item || !variant) continue;
    const qty = int(rng, 1, rhythm.maxQty);
    const line = lines.get(item.id) ?? {
      itemId: item.id,
      variantId: variant.id,
      name: item.name,
      qty: 0,
      pieces: 0,
      lineTotal: 0,
    };
    line.qty += qty;
    line.pieces += qty;
    line.lineTotal += variant.price * qty;
    lines.set(item.id, line);
  }
  if (lines.size === 0) return null;
  const type = picker.type(rng);
  const fee = type === 'delivery' ? (shop.storefront.delivery.zones[0]?.fee ?? 0) : 0;
  const list = [...lines.values()];
  const method = picker.method(rng, type);
  const subtotal = list.reduce((n, l) => n + l.lineTotal, 0);
  const total = subtotal + fee;
  const at = manilaToDate(date, clock).toISOString();
  return {
    id,
    placedAt: at,
    counter: atCounter(id, type),
    dueAt: at,
    total,
    subtotal,
    discount: 0,
    delivery: fee,
    givenBack: 0,
    returned: [],
    ...paidAtOnce(total),
    type,
    method,
    pay: 'paid',
    accountId: picker.account(rng, method),
    member: hashOf(`${id}|member`) % 100 < MEMBER_SHARE,
    lines: list,
  };
}

/**
 * Counted orders of the last days before today (Home needs 60): the ones the mock keeps, topped up with light orders
 * until each day reaches its usual count. Today is left out; the caller adds today's real orders.
 */
export function pastSales(
  s: ShopState,
  shop: PublicShop,
  seed: number,
  now: Date,
  days: number = HOME_HISTORY_DAYS,
): Sold[] {
  const today = manilaDate(now);
  const first = addDays(today, -days);
  const rhythm = shopRhythm(shop.storefront.slug);
  const picker = pickerFor(shop, rhythm);
  const items = sellable(shop);
  const byName = new Map(shop.catalog.items.map((i) => [i.name, i]));
  const members = new Set(s.members.map((m) => m.email));
  const out: Sold[] = [];
  const perDay = new Map<string, number>();
  const keep = (sale: Sold): void => {
    const date = manilaDate(sale.dueAt);
    if (date >= today || date < first) return;
    out.push(sale);
    perDay.set(date, (perDay.get(date) ?? 0) + 1);
  };
  const baskets: SoldLine[][] = [];
  for (const o of s.orders) {
    if (!countsAsSale(o.receipt, now)) continue;
    const sale = saleOfOrder(o);
    // A new order has all its pieces, whatever came back from the one it copies.
    baskets.push(sale.lines.filter((l) => l.qty > 0).map((l) => ({ ...l, pieces: l.qty })));
    keep(sale);
  }
  for (const a of s.archive ?? []) {
    if (a.status === 'completed') keep(saleOfArchive(a, picker, byName, members));
  }
  for (let d = 1; d <= days; d += 1) {
    const date = addDays(today, -d);
    const rng = mulberry32(hashOf(`${shop.storefront.slug}|${date}|${seed}`));
    const hours = hourWeights(shop, rhythm, date);
    if (hours.length === 0) continue;
    const [lo, hi] = rhythm.perDay;
    const base = lo + rng() * (hi - lo);
    const target = Math.round(
      base * (rhythm.weekdays[weekdayOf(date)] ?? 1) * (isPayday(date) ? rhythm.payday : 1),
    );
    const missing = target - (perDay.get(date) ?? 0);
    for (let i = 0; i < missing; i += 1) {
      const id = `${shop.storefront.slug}-${date}-${i}`;
      const sale = lightOrder(shop, rhythm, picker, items, baskets, id, date, hours, rng);
      if (sale) keep(sale);
    }
  }
  return out;
}
