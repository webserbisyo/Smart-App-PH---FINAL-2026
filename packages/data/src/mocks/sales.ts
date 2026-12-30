// The Sales page on sample data (T233): the same rules from core as NestJS, on the sample shop's past and today's orders.
// What items cost and the goal are kept while the page is open.
import {
  addDays,
  buildSales,
  buildSalesWeek,
  clampSales,
  countsAsSale,
  ItemCostSchema,
  manilaDate,
  mondayOf,
  salesBefore,
  SalesDataSchema,
  salesDaysSheet,
  SalesExportInputSchema,
  SalesExportSchema,
  salesItemsSheet,
  salesSheetWords,
  SalesWeekSchema,
  SaveCostsInputSchema,
  SaveGoalInputSchema,
  usualMinutes,
  variantLabel,
  XLSX_TYPE,
  xlsxFiles,
  type ActivityLine,
  type Actor,
  type ErrorCode,
  type ItemCost,
  type PeriodDates,
  type PlanTier,
  type PublicShop,
  type SalesData,
  type SalesInput,
  type SalesSale,
  type StaffFaceData,
} from '@smartapp/core';
import { z } from 'zod';
import type { OwnerSalesAdapter } from '../adapters/types';
import { atCounter, pastSales, saleOfOrder, type Sold } from './history';
import { homeItems } from './home';
import type { OrderRecord, ShopState } from './state';
import { mockActorAt, mockTeamBrowser } from './team-browser';
import { hasSampleTeam, SAMPLE_PEOPLE, sampleWho } from './team-sample';
import { makeZip } from './zip';

export interface SalesMockDeps {
  run: <T>(area: 'home', fn: () => T) => Promise<T>;
  ownerShop: () => Promise<string>;
  // The shop with the scenario applied (empty clears past orders).
  shop: (slug: string) => ShopState;
  publicShop: (s: ShopState) => PublicShop;
  tier: (slug: string) => Promise<PlanTier>;
  owner: (slug: string) => Promise<Pick<StaffFaceData, 'name' | 'avatar'>>;
  ownerId: string;
  people: (slug: string) => readonly StaffFaceData[];
  // Everything Activity has, for the stamps and new members of each person.
  lines: (s: ShopState) => readonly ActivityLine[];
  // When this visit began: from then on it is whoever was logged in.
  opened: string;
  noOrders: () => boolean;
  empty: () => boolean;
  now: () => Date;
  seed: number;
  fail: (code: ErrorCode, status: number) => never;
}

interface Typed {
  // Newest last: a sale keeps the cost of its moment (S3).
  costs: Map<string, { from: string; cost: number | null }[]>;
  goal: number | null;
}

/** 36 to 54 percent of the price in round pesos, always the same for the same size. */
function sampleCost(variantId: string, price: number): number {
  let sum = 0;
  for (const char of variantId) sum = (sum * 31 + char.charCodeAt(0)) % 9973;
  return Math.round((price * (36 + (sum % 19))) / 10_000) * 100;
}

const eventAt = (o: OrderRecord, step: 'preparing' | 'ready'): string | null =>
  o.receipt.events.filter((e) => e.status === step).at(-1)?.at ?? null;

export function createSalesMock(deps: SalesMockDeps): OwnerSalesAdapter & { reset: () => void } {
  const typed = new Map<string, Typed>();
  // The past does not change during a day: made once for as many days as somebody looked back.
  const past = new Map<string, { days: number; sales: Sold[] }>();

  function typedOf(slug: string): Typed {
    let t = typed.get(slug);
    if (!t) {
      t = { costs: new Map(), goal: null };
      typed.set(slug, t);
    }
    return t;
  }

  /** What each size costs, at a moment. A shop that has been on Pro for a while typed all but its newest item. */
  function costsOf(slug: string, shop: PublicShop) {
    const book = typedOf(slug).costs;
    const active = shop.catalog.items.filter((i) => i.status !== 'archived');
    const newest = active.length > 4 ? active.at(-1)?.id : undefined;
    const sample = new Map(
      hasSampleTeam()
        ? active
            .filter((i) => i.id !== newest)
            .flatMap((i) => i.variants.map((v) => [v.id, sampleCost(v.id, v.price)] as const))
        : [],
    );
    const now = (id: string): number | null => {
      const last = book.get(id)?.at(-1);
      return last ? last.cost : (sample.get(id) ?? null);
    };
    const at = (id: string, moment: string): number | null => {
      const then = book
        .get(id)
        ?.filter((c) => c.from <= moment)
        .at(-1);
      return (then ? then.cost : (sample.get(id) ?? null)) ?? now(id);
    };
    return { now, at };
  }

  function history(s: ShopState, shop: PublicShop, now: Date, from: string): Sold[] {
    if (deps.empty()) return [];
    const today = manilaDate(now);
    const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000));
    if (days === 0) return [];
    const returned = s.orders.reduce((n, o) => n + o.receipt.returnedAmount, 0);
    const key = `${shop.storefront.slug}|${today}|${returned}`;
    const kept = past.get(key);
    if (kept && kept.days >= days) return kept.sales;
    const sales = pastSales(s, shop, deps.seed, now, days);
    past.set(key, { days, sales });
    return sales;
  }

  /** Every counted order from this day on. */
  function soldSince(s: ShopState, shop: PublicShop, now: Date, from: string): Sold[] {
    const today = manilaDate(now);
    const live = deps.noOrders()
      ? []
      : s.orders
          .filter(
            (o) =>
              countsAsSale(o.receipt, now) &&
              manilaDate(o.receipt.dueAt) === today &&
              o.receipt.placedAt <= now.toISOString(),
          )
          .map(saleOfOrder)
          // The sample's own orders of today were taken like the ones of the days before.
          .map((x) =>
            x.placedAt < deps.opened ? { ...x, counter: x.counter || atCounter(x.id, x.type) } : x,
          );
    return [...history(s, shop, now, from), ...live].filter((x) => manilaDate(x.dueAt) >= from);
  }

  // Costs are the owner's alone: a login on the shop's shared device, the owner's PIN too, does not see them.
  const seesCosts = () => mockTeamBrowser()?.login?.kind !== 'in';
  const idOf = (actor: Actor): string => (actor.kind === 'staff' ? actor.person.id : deps.ownerId);

  function input(
    slug: string,
    owner: Pick<StaffFaceData, 'name' | 'avatar'>,
    asked: PeriodDates,
  ): SalesInput {
    const now = deps.now();
    const s = deps.shop(slug);
    const shop = deps.publicShop(s);
    const dates = clampSales(asked, manilaDate(now));
    const inside = (at: string) => {
      const day = manilaDate(at);
      return day >= dates.from && day <= dates.to;
    };
    const costs = costsOf(slug, shop);
    const items = new Map(shop.catalog.items.map((i) => [i.id, i]));
    const sales = soldSince(s, shop, now, salesBefore(dates).from);
    const kitchen = hasSampleTeam()
      ? SAMPLE_PEOPLE[shop.storefront.info.kind].find((p) => p.role === 'kitchen')
      : undefined;
    const work = new Map<string, { stamps: number; joined: number }>();
    for (const line of deps.lines(s)) {
      if (!inside(line.at)) continue;
      const stamps = line.kind === 'stamps' ? Math.max(0, line.count) : 0;
      const joined = line.kind === 'member_changed' && line.what === 'added' ? line.count : 0;
      if (stamps + joined === 0) continue;
      const id = idOf(line.by);
      const sum = work.get(id) ?? { stamps: 0, joined: 0 };
      work.set(id, { stamps: sum.stamps + stamps, joined: sum.joined + joined });
    }
    // The sample's older orders: a member who bought at the counter got a stamp from whoever served them.
    for (const x of sales) {
      if (!x.id.startsWith(`${slug}-`) || !x.member || !x.counter || !inside(x.dueAt)) continue;
      const id = idOf(sampleWho(slug, x.id, 'anyone'));
      const sum = work.get(id) ?? { stamps: 0, joined: 0 };
      work.set(id, { ...sum, stamps: sum.stamps + 1 });
    }
    const faces = new Map(
      [...SAMPLE_PEOPLE[shop.storefront.info.kind], ...deps.people(slug)].map((p) => [
        p.id,
        { id: p.id, name: p.name, role: p.role, avatar: p.avatar },
      ]),
    );
    return {
      now,
      dates,
      storefront: shop.storefront,
      accounts: shop.storefront.payments,
      sales: sales.map((x): SalesSale => ({
        ...x,
        takenBy: !x.counter
          ? null
          : idOf(
              x.placedAt >= deps.opened ? mockActorAt(x.placedAt) : sampleWho(slug, x.id, 'anyone'),
            ),
        lines: x.lines.map((l) => {
          const each = l.variantId === null ? null : costs.at(l.variantId, x.placedAt);
          return { ...l, cost: each === null ? null : each * l.pieces };
        }),
      })),
      items: homeItems(shop, now).map((i) => {
        const item = items.get(i.id);
        return {
          ...i,
          pairIds: item?.pairingIds ?? [],
          sizes: (item?.variants ?? []).map((v) => ({
            id: v.id,
            label: variantLabel(v),
            price: v.price,
            cost: costs.now(v.id),
          })),
        };
      }),
      people: [{ id: deps.ownerId, role: 'owner', ...owner }, ...faces.values()],
      work: [...work].map(([staffId, w]) => ({ staffId, ...w })),
      made: kitchen
        ? sales
            .filter((x) => inside(x.dueAt) && x.type !== 'walk_in')
            .flatMap((x) => {
              const order = s.orders.find((o) => o.id === x.id);
              // An older order has no steps of its own: the usual 6 to 17 minutes.
              if (!order) return [{ staffId: kitchen.id, minutes: 6 + (x.total % 12) }];
              const [started, ready] = [eventAt(order, 'preparing'), eventAt(order, 'ready')];
              if (!ready) return [];
              return [
                {
                  staffId: kitchen.id,
                  minutes: started
                    ? usualMinutes([(Date.parse(ready) - Date.parse(started)) / 60_000])
                    : null,
                },
              ];
            })
        : [],
      seesCosts: seesCosts(),
    };
  }

  function week(slug: string) {
    const now = deps.now();
    const s = deps.shop(slug);
    const from = addDays(mondayOf(manilaDate(now)), -7);
    return SalesWeekSchema.parse(
      buildSalesWeek({
        now,
        goal: typedOf(slug).goal,
        sales: soldSince(s, deps.publicShop(s), now, from),
      }),
    );
  }

  function costList(slug: string): ItemCost[] {
    const shop = deps.publicShop(deps.shop(slug));
    const costs = costsOf(slug, shop);
    return z.array(ItemCostSchema).parse(
      shop.catalog.items
        .filter((i) => i.status !== 'archived')
        .map((i) => ({
          itemId: i.id,
          name: i.name,
          photo: i.photos[0] ?? null,
          active: i.status === 'active',
          sizes: i.variants.map((v) => ({
            variantId: v.id,
            label: variantLabel(v),
            price: v.price,
            cost: costs.now(v.id),
          })),
        })),
    );
  }

  /** One request: the caller's own shop, on Pro. */
  async function withShop<T>(
    fn: (slug: string, owner: Pick<StaffFaceData, 'name' | 'avatar'>) => T,
  ): Promise<T> {
    const slug = await deps.ownerShop();
    const [tier, owner] = [await deps.tier(slug), await deps.owner(slug)];
    return deps.run('home', () => {
      if (tier === 'starter') deps.fail('plan_needed', 403);
      return fn(slug, owner);
    });
  }

  const read = (
    slug: string,
    owner: Pick<StaffFaceData, 'name' | 'avatar'>,
    dates: PeriodDates,
  ): SalesData => SalesDataSchema.parse(buildSales(input(slug, owner, dates)));

  return {
    getSales: (dates) => withShop((slug, owner) => read(slug, owner, dates)),
    getSalesWeek: () => withShop((slug) => week(slug)),
    saveGoal: (given) =>
      withShop((slug) => {
        const parsed = SaveGoalInputSchema.safeParse(given);
        if (!parsed.success) return deps.fail('invalid_input', 400);
        typedOf(slug).goal = parsed.data.goal;
        return week(slug);
      }),
    getCosts: () => withShop((slug) => costList(slug)),
    saveCosts: (given) =>
      withShop((slug) => {
        const parsed = SaveCostsInputSchema.safeParse(given);
        if (!parsed.success) return deps.fail('invalid_input', 400);
        const known = new Set(costList(slug).flatMap((i) => i.sizes.map((x) => x.variantId)));
        if (parsed.data.costs.some((c) => !known.has(c.variantId)))
          return deps.fail('not_found', 404);
        const from = deps.now().toISOString();
        const book = typedOf(slug).costs;
        for (const { variantId, cost } of parsed.data.costs)
          book.set(variantId, [...(book.get(variantId) ?? []), { from, cost }]);
        return costList(slug);
      }),
    makeSalesFile: (given) =>
      withShop((slug, owner) => {
        const parsed = SalesExportInputSchema.safeParse(given);
        if (!parsed.success) return deps.fail('invalid_input', 400);
        const data = input(slug, owner, parsed.data);
        const page = buildSales(data);
        const zip = makeZip(
          xlsxFiles([
            salesDaysSheet(
              data.sales
                .filter((x) => {
                  const day = manilaDate(x.dueAt);
                  return day >= page.from && day <= page.to;
                })
                .map((x) => ({
                  ...x,
                  sales: x.total,
                  paid: Math.max(0, x.paidAmount - x.givenBack),
                })),
              page,
            ),
            salesItemsSheet(page),
          ]),
          deps.now(),
        );
        return SalesExportSchema.parse({
          fileName: salesSheetWords.fileName(slug, page.from, page.to),
          url:
            typeof URL.createObjectURL === 'function'
              ? URL.createObjectURL(new Blob([zip], { type: XLSX_TYPE }))
              : `data:${XLSX_TYPE};base64,`,
        });
      }),
    reset: () => {
      typed.clear();
      past.clear();
    },
  };
}
