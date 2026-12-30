// The Sales page (T233): the same counted orders as Home, looked at longer, item by item and person by person. The API and
// the sample shops hand in what they read; every number is worked out here, so both always agree and nothing is saved.
//
// S1  Sales is the total Home shows: what the orders came to, less discounts and money given back, delivery fee in it.
// S2  Left for you = sales - delivery fees (they go to the rider) - what the items cost the shop. An item that came back
//     still cost something, so its cost stays. Rent, pay, bills and add-ons are not in it.
// S3  A line uses the cost of its moment, else today's. Lines with no cost at all are guessed at the same share as the
//     rest, and only when at least half of the sales have one; below that there is no number, never a wrong one.
// S4  Up to a week is measured against the same days last week, longer stretches against as many days right before.
//     When the days end today, the days before stop at the same time of day.
// S5  An item is up or down from 2 pieces and 10 percent; smaller changes are luck.
import type { HomeMoney } from '../schemas/owner-home.js';
import {
  SALES_HISTORY_DAYS,
  SALES_MAX_DAYS,
  type SalesData,
  type SalesItem,
  type SalesMaker,
  type SalesNumbers,
  type SalesPath,
  type SalesSeller,
  type SalesSlot,
  type SalesTrend,
  type SalesWeek,
} from '../schemas/sales.js';
import type { StaffFaceData } from '../schemas/team.js';
import { usualMinutes } from './board.js';
import {
  bucketDays,
  buyerMix,
  homeMix,
  moneyOf,
  periodDates,
  periodSlots,
  type HomeAccount,
  type HomeHoursInput,
  type HomeItem,
  type HomeSale,
  type HomeSaleLine,
  type PeriodDates,
} from './owner-home.js';
import { addDays, manilaDate, manilaParts, weekdayOf } from './time.js';

/** S3: the part of the sales that needs a typed cost before the page says what is left. */
export const SALES_COST_MIN = 50;
/** S5 */
export const SALES_CHANGE_PIECES = 2;
export const SALES_CHANGE_PART = 0.1;

export interface SalesLine extends HomeSaleLine {
  variantId: string | null;
  // What all the pieces of this line cost the shop, the ones that came back too. Null: no cost typed, then or now.
  cost: number | null;
}

export interface SalesSale extends HomeSale {
  lines: readonly SalesLine[];
  // The parts of the total: subtotal - discount + delivery, less what was given back.
  subtotal: number;
  discount: number;
  delivery: number;
  givenBack: number;
  // Who took it; null when the customer ordered in the app.
  takenBy: string | null;
}

export interface SalesMenuItem extends HomeItem {
  pairIds: readonly string[];
  sizes: readonly { id: string; label: string | null; price: number; cost: number | null }[];
}

export interface SalesInput {
  now: Date;
  dates: PeriodDates;
  storefront: HomeHoursInput;
  accounts: readonly HomeAccount[];
  // Counted orders (H2) of these days and the days before them, in any order.
  sales: readonly SalesSale[];
  items: readonly SalesMenuItem[];
  people: readonly StaffFaceData[];
  // What each person did in these days besides taking orders.
  work: readonly { staffId: string; stamps: number; joined: number }[];
  // The orders the kitchen (or the packers) made ready in these days, with the minutes when it was started first.
  made: readonly { staffId: string; minutes: number | null }[];
  // False: this login may not see costs, so nothing about them leaves the server.
  seesCosts: boolean;
}

// ---- Which days ----

export const SALES_PERIODS = [
  'today',
  'yesterday',
  '7d',
  '30d',
  'month',
  'last_month',
  'custom',
] as const;
export type SalesPeriod = (typeof SALES_PERIODS)[number];

const daysIn = ({ from, to }: PeriodDates): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** The first day the page has. */
export const salesEarliest = (today: string): string => addDays(today, -(SALES_HISTORY_DAYS - 1));

/** Keeps the days inside what the page has: never after today, never over a quarter (the newest days stay). */
export function clampSales(dates: PeriodDates, today: string): PeriodDates {
  const first = salesEarliest(today);
  const fit = (d: string) => (d > today ? today : d < first ? first : d);
  const a = fit(dates.from);
  const b = fit(dates.to);
  const [from, to] = a <= b ? [a, b] : [b, a];
  return daysIn({ from, to }) > SALES_MAX_DAYS
    ? { from: addDays(to, -(SALES_MAX_DAYS - 1)), to }
    : { from, to };
}

export function salesDates(period: SalesPeriod, today: string, custom?: PeriodDates): PeriodDates {
  if (period === 'custom') return clampSales(custom ?? { from: today, to: today }, today);
  if (period !== 'last_month') return periodDates(period, today);
  const to = addDays(`${today.slice(0, 8)}01`, -1);
  return { from: `${to.slice(0, 8)}01`, to };
}

/** Which quick pick a pair of dates is, so the picker says "Last month" and not two dates. */
export function salesPeriodOf(dates: PeriodDates, today: string): SalesPeriod {
  const found = SALES_PERIODS.find((p) => {
    if (p === 'custom') return false;
    const d = salesDates(p, today);
    return d.from === dates.from && d.to === dates.to;
  });
  return found ?? 'custom';
}

/** S4: up to a week looks at the same weekdays a week earlier; longer looks at as many days right before. */
export function salesBefore(dates: PeriodDates): PeriodDates & { kind: 'last_week' | 'days' } {
  const n = daysIn(dates);
  if (n <= 7)
    return { from: addDays(dates.from, -7), to: addDays(dates.to, -7), kind: 'last_week' };
  return { from: addDays(dates.from, -n), to: addDays(dates.from, -1), kind: 'days' };
}

// ---- Costs ----

interface CostBook {
  // 0 to 100: how much of the sales has a cost.
  known: number;
  // What a sale without one is guessed to cost, as a part of its price.
  part: number;
  enough: boolean;
}

function costBook(lines: readonly SalesLine[], items: readonly SalesMenuItem[]): CostBook {
  let all = 0;
  let known = 0;
  let cost = 0;
  for (const l of lines) {
    all += l.lineTotal;
    // An item given for free has a cost and no price: it would bend the share.
    if (l.cost === null || l.lineTotal === 0) continue;
    known += l.lineTotal;
    cost += l.cost;
  }
  const menu = items.filter((i) => i.status === 'active');
  const typed = menu.filter((i) => i.sizes.every((s) => s.cost !== null)).length;
  const share = all > 0 ? (known / all) * 100 : menu.length > 0 ? (typed / menu.length) * 100 : 0;
  return {
    known: Math.round(share),
    part: known > 0 ? cost / known : 0,
    enough: share >= SALES_COST_MIN,
  };
}

function costOf(sales: readonly SalesSale[], book: CostBook): number {
  let known = 0;
  let without = 0;
  for (const s of sales)
    for (const l of s.lines) {
      if (l.cost === null) without += l.lineTotal;
      else known += l.cost;
    }
  return known + Math.round(without * book.part);
}

// ---- The numbers ----

const add = (sales: readonly SalesSale[], pick: (s: SalesSale) => number): number =>
  sales.reduce((n, s) => n + pick(s), 0);

/** S2, or null when it is not known or not theirs to see. */
function leftOf(sales: readonly SalesSale[], book: CostBook | null): number | null {
  if (!book?.enough) return null;
  return add(sales, (s) => s.total) - add(sales, (s) => s.delivery) - costOf(sales, book);
}

function numbersOf(sales: readonly SalesSale[], book: CostBook | null): SalesNumbers {
  const total = add(sales, (s) => s.total);
  return {
    sales: total,
    orders: sales.length,
    average: sales.length === 0 ? null : Math.round(total / sales.length),
    left: leftOf(sales, book),
  };
}

const slotKey = (date: string, hour: number | null): string => `${date} ${hour ?? ''}`;

/** The orders behind each bar, by the same key. */
function bySlot(sales: readonly SalesSale[], oneDay: boolean): Map<string, SalesSale[]> {
  const out = new Map<string, SalesSale[]>();
  for (const s of sales) {
    const key = slotKey(manilaDate(s.dueAt), oneDay ? manilaParts(s.dueAt).hour : null);
    const list = out.get(key);
    if (list) list.push(s);
    else out.set(key, [s]);
  }
  return out;
}

function slotsOf(
  sales: readonly SalesSale[],
  dates: PeriodDates,
  storefront: HomeHoursInput,
  book: CostBook | null,
): SalesSlot[] {
  const groups = bySlot(sales, dates.from === dates.to);
  return periodSlots(bucketDays(sales), dates, storefront).map((slot) => ({
    ...slot,
    left: leftOf(groups.get(slotKey(slot.date, slot.hour)) ?? [], book),
  }));
}

function pathOf(sales: readonly SalesSale[], book: CostBook | null): SalesPath {
  return {
    menu: add(sales, (s) => s.subtotal),
    discounts: add(sales, (s) => s.discount),
    givenBack: add(sales, (s) => s.givenBack),
    delivery: add(sales, (s) => s.delivery),
    sales: add(sales, (s) => s.total),
    cost: book?.enough ? costOf(sales, book) : null,
    left: leftOf(sales, book),
  };
}

// ---- Items ----

function trendOf(
  item: SalesMenuItem | undefined,
  qty: number,
  before: number,
  from: string,
  beforeFrom: string,
): SalesTrend {
  const added = item?.addedAt ? manilaDate(item.addedAt) : null;
  if (qty === 0) return added !== null && added > from ? 'new' : 'none';
  if (added !== null && added > beforeFrom) return 'new';
  const gap = qty - before;
  if (Math.abs(gap) < SALES_CHANGE_PIECES || Math.abs(gap) < before * SALES_CHANGE_PART)
    return 'same';
  return gap > 0 ? 'up' : 'down';
}

interface ItemSum {
  name: string;
  qty: number;
  sales: number;
  // Null as soon as one piece has no cost: half a sum would look like a lot was earned.
  cost: number | null;
  perSlot: number[];
  sizes: Map<string, number>;
}

function sumItems(sales: readonly SalesSale[], slots: readonly SalesSlot[], oneDay: boolean) {
  const at = new Map(slots.map((s, i) => [slotKey(s.date, s.hour), i]));
  const out = new Map<string, ItemSum>();
  for (const s of sales) {
    const slot = at.get(slotKey(manilaDate(s.dueAt), oneDay ? manilaParts(s.dueAt).hour : null));
    for (const l of s.lines) {
      let sum = out.get(l.itemId);
      if (!sum) {
        sum = {
          name: l.name,
          qty: 0,
          sales: 0,
          cost: 0,
          perSlot: slots.map(() => 0),
          sizes: new Map(),
        };
        out.set(l.itemId, sum);
      }
      sum.qty += l.qty;
      sum.sales += l.lineTotal;
      sum.cost = sum.cost === null || l.cost === null ? null : sum.cost + l.cost;
      if (slot !== undefined) sum.perSlot[slot] = (sum.perSlot[slot] ?? 0) + l.qty;
      if (l.variantId) sum.sizes.set(l.variantId, (sum.sizes.get(l.variantId) ?? 0) + l.qty);
    }
  }
  return out;
}

function itemsOf(
  input: SalesInput,
  now: ReadonlyMap<string, ItemSum>,
  was: ReadonlyMap<string, ItemSum>,
  slots: readonly SalesSlot[],
  from: string,
  beforeFrom: string,
): SalesItem[] {
  const menu = new Map(input.items.map((i) => [i.id, i]));
  const ids = new Set([
    ...input.items.filter((i) => i.status === 'active').map((i) => i.id),
    // An archived item whose pieces all came back sold nothing.
    ...[...now].flatMap(([id, sum]) => (sum.qty > 0 ? [id] : [])),
  ]);
  return [...ids]
    .map((itemId): SalesItem => {
      const item = menu.get(itemId);
      const sum = now.get(itemId);
      const qty = sum?.qty ?? 0;
      const before = was.get(itemId)?.qty ?? 0;
      // The size sold most; the menu's order breaks a tie, and is the answer when nothing sold.
      const size = item?.sizes.reduce((best, s) =>
        (sum?.sizes.get(s.id) ?? 0) > (sum?.sizes.get(best.id) ?? 0) ? s : best,
      );
      return {
        itemId,
        name: item?.name ?? sum?.name ?? itemId,
        photo: item?.photo ?? null,
        size: item && item.sizes.length > 1 ? (size?.label ?? null) : null,
        price: size?.price ?? (qty > 0 ? Math.round((sum?.sales ?? 0) / qty) : 0),
        cost: input.seesCosts ? (size?.cost ?? null) : null,
        qty,
        sales: sum?.sales ?? 0,
        left: input.seesCosts && sum && sum.cost !== null && qty > 0 ? sum.sales - sum.cost : null,
        before,
        trend: trendOf(item, qty, before, from, beforeFrom),
        perSlot: sum?.perSlot ?? slots.map(() => 0),
        active: item?.status === 'active',
        soldOut: item?.soldOut ?? false,
        pairIds: [...(item?.pairIds ?? [])],
      };
    })
    .sort((a, b) => b.qty - a.qty || b.sales - a.sales || a.name.localeCompare(b.name));
}

// ---- People ----

function sellersOf(
  input: SalesInput,
  sales: readonly SalesSale[],
  slots: readonly SalesSlot[],
  oneDay: boolean,
): SalesSeller[] {
  const at = new Map(slots.map((s, i) => [slotKey(s.date, s.hour), i]));
  const faces = new Map(input.people.map((p) => [p.id, p]));
  const work = new Map(input.work.map((w) => [w.staffId, w]));
  // One row for each person, and one for the app: the orders nobody of the shop typed.
  const groups = new Map<string | null, SalesSale[]>();
  for (const s of sales) {
    const who = s.takenBy !== null && faces.has(s.takenBy) ? s.takenBy : null;
    const list = groups.get(who);
    if (list) list.push(s);
    else groups.set(who, [s]);
  }
  for (const w of input.work)
    if (w.stamps + w.joined > 0 && faces.has(w.staffId) && !groups.has(w.staffId))
      groups.set(w.staffId, []);
  const row = (id: string | null, list: readonly SalesSale[]): SalesSeller => {
    const face = id === null ? undefined : faces.get(id);
    const perSlot = slots.map(() => 0);
    const pieces = new Map<string, { name: string; qty: number }>();
    for (const s of list) {
      const slot = at.get(slotKey(manilaDate(s.dueAt), oneDay ? manilaParts(s.dueAt).hour : null));
      if (slot !== undefined) perSlot[slot] = (perSlot[slot] ?? 0) + s.total;
      for (const l of s.lines) {
        const p = pieces.get(l.itemId) ?? { name: l.name, qty: 0 };
        p.qty += l.qty;
        pieces.set(l.itemId, p);
      }
    }
    const top = [...pieces.values()].sort((a, b) => b.qty - a.qty)[0];
    const did = id === null ? undefined : work.get(id);
    return {
      who: face ? { kind: 'person', face } : { kind: 'app' },
      sales: add(list, (s) => s.total),
      orders: list.length,
      stamps: did?.stamps ?? 0,
      joined: did?.joined ?? 0,
      top: top && top.qty > 0 ? top : null,
      perSlot,
    };
  };
  const people = [...groups].flatMap(([id, list]) => (id === null ? [] : [row(id, list)]));
  const app = groups.get(null);
  return [
    ...people.sort((a, b) => b.sales - a.sales || b.orders - a.orders),
    ...(app ? [row(null, app)] : []),
  ];
}

function makersOf(input: SalesInput): SalesMaker[] {
  const groups = new Map<string, (number | null)[]>();
  for (const m of input.made) {
    const list = groups.get(m.staffId);
    if (list) list.push(m.minutes);
    else groups.set(m.staffId, [m.minutes]);
  }
  return input.people
    .flatMap((face) => {
      const list = groups.get(face.id);
      if (!list) return [];
      return [
        {
          face,
          orders: list.length,
          minutes: usualMinutes(list.flatMap((m) => (m === null ? [] : [m]))),
        },
      ];
    })
    .sort((a, b) => b.orders - a.orders);
}

// ---- The page ----

/** Everything the Sales page shows for these days. */
export function buildSales(input: SalesInput): SalesData {
  const today = manilaDate(input.now);
  const dates = clampSales(input.dates, today);
  const oneDay = dates.from === dates.to;
  const was = salesBefore(dates);
  const inside = (d: PeriodDates) =>
    input.sales.filter((s) => {
      const day = manilaDate(s.dueAt);
      return day >= d.from && day <= d.to;
    });
  const sales = inside(dates);
  const beforeAll = inside(was);
  // S4: today is not over, so its day before stops at this minute too.
  const { hour, minute } = manilaParts(input.now);
  const upTo = hour * 60 + minute;
  const before =
    dates.to < today
      ? beforeAll
      : beforeAll.filter((s) => {
          if (manilaDate(s.dueAt) < was.to) return true;
          const p = manilaParts(s.dueAt);
          return p.hour * 60 + p.minute <= upTo;
        });
  const linesOf = (list: readonly SalesSale[]) => list.flatMap((s) => s.lines);
  const book = input.seesCosts
    ? costBook(linesOf(sales.length > 0 ? sales : beforeAll), input.items)
    : null;
  const slots = slotsOf(sales, dates, input.storefront, book);
  const money: HomeMoney = moneyOf(sales, input.accounts);
  return {
    asOf: input.now.toISOString(),
    ...dates,
    step: oneDay ? 'hour' : 'day',
    money,
    mix: { types: homeMix(sales).types, buyers: buyerMix(sales) },
    numbers: numbersOf(sales, book),
    slots,
    before: {
      from: was.from,
      to: was.to,
      numbers: numbersOf(before, book),
      slots: slotsOf(beforeAll, was, input.storefront, book),
    },
    path: pathOf(sales, book),
    items: itemsOf(
      input,
      sumItems(sales, slots, oneDay),
      sumItems(before, [], oneDay),
      slots,
      dates.from,
      was.from,
    ),
    costs: book && {
      known: book.known,
      missing: input.items.filter(
        (i) => i.status === 'active' && i.sizes.some((s) => s.cost === null),
      ).length,
    },
    sellers: sellersOf(input, sales, slots, oneDay),
    makers: makersOf(input),
    earliest: salesEarliest(today),
  };
}

// ---- This week's goal ----

/** One step of the goal: ₱1,000 for a small shop, more when that would take a hundred taps. */
export function goalStep(goal: number): number {
  if (goal < 2_000_000) return 100_000;
  return goal < 10_000_000 ? 500_000 : 1_000_000;
}

const GOAL_GROWTH = 1.08;

/** The Monday of a day's week. */
export const mondayOf = (date: string): string => addDays(date, -((weekdayOf(date) + 6) % 7));

/** This week next to last week, and the goal we suggest: a little above last week, in round steps. */
export function buildSalesWeek(input: {
  now: Date;
  goal: number | null;
  // Counted orders of this week and the last one.
  sales: readonly Pick<HomeSale, 'dueAt' | 'total'>[];
}): SalesWeek {
  const today = manilaDate(input.now);
  const monday = mondayOf(today);
  const byDay = new Map<string, number>();
  for (const s of input.sales) {
    const day = manilaDate(s.dueAt);
    byDay.set(day, (byDay.get(day) ?? 0) + s.total);
  }
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return {
      date,
      // What is booked for a later day is not made yet.
      sales: date > today ? 0 : (byDay.get(date) ?? 0),
      before: byDay.get(addDays(date, -7)) ?? 0,
    };
  });
  const last = days.reduce((n, d) => n + d.before, 0);
  // A shop's first week has no last week: go on like this week did so far.
  const passed = daysIn({ from: monday, to: today });
  const pace = (days.reduce((n, d) => n + d.sales, 0) / passed) * 7;
  const aim = last > 0 ? last * GOAL_GROWTH : pace;
  const step = goalStep(aim);
  return { goal: input.goal, suggested: Math.max(100_000, Math.ceil(aim / step) * step), days };
}

export interface WeekView {
  goal: number;
  sales: number;
  toGo: number;
  percent: number;
  daysLeft: number;
  // About this much a day gets there; null when it is reached.
  aDay: number | null;
  hits: number;
  days: { date: string; state: 'hit' | 'missed' | 'none' | 'today' | 'later' }[];
}

/** The goal card: how far, what is left, and the days that beat the same day last week. */
export function weekView(week: SalesWeek, today: string): WeekView {
  const goal = week.goal ?? week.suggested;
  const sales = week.days.reduce((n, d) => n + d.sales, 0);
  const toGo = Math.max(0, goal - sales);
  const daysLeft = week.days.filter((d) => d.date >= today).length;
  const days = week.days.map((d) => {
    // A quiet Monday is judged against last Monday, never against a Saturday. Today can only be a win so far.
    const hit = d.sales > d.before;
    let state: WeekView['days'][number]['state'] = 'missed';
    if (d.date > today) state = 'later';
    else if (hit) state = 'hit';
    else if (d.date === today) state = 'today';
    // Closed on that day, this week and last week: nothing to win or lose.
    else if (d.sales === 0 && d.before === 0) state = 'none';
    return { date: d.date, state };
  });
  return {
    goal,
    sales,
    toGo,
    percent: Math.min(100, Math.floor((sales / goal) * 100)),
    daysLeft,
    aDay: toGo === 0 ? null : Math.ceil(toGo / Math.max(1, daysLeft) / 100) * 100,
    hits: days.filter((d) => d.state === 'hit').length,
    days,
  };
}
