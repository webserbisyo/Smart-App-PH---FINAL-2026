import { Inject, Injectable } from '@nestjs/common';
import {
  buildSales,
  buildSalesWeek,
  clampSales,
  countsAsSale,
  manilaDate,
  manilaToDate,
  mondayOf,
  addDays,
  salesBefore,
  SalesDataSchema,
  SalesWeekSchema,
  variantAvailability,
  variantLabel,
  type Item,
  type PeriodDates,
  type SalesData,
  type SalesInput,
  type SalesLine,
  type SalesMenuItem,
  type SalesSale,
  type SalesWeek,
  type StaffFaceData,
} from '@smartapp/core';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Actors } from '../activity/actors.js';
import { StaffFaces } from '../activity/staff-faces.js';
import { Db } from '../db/db.service.js';
import { shopSettings } from '../db/generated/schema.js';
import {
  SALE_COLUMNS,
  saleCheck,
  SaleMoney,
  saleOf,
  SaleRowSchema,
  SaleTakers,
  uuidList,
} from '../orders/sale-rows.js';
import { ShopReader } from '../public/shop-reader.js';

const OrderRowSchema = SaleRowSchema.extend({
  subtotal: z.number(),
  discount: z.number(),
  delivery_fee: z.number(),
});
type OrderRow = z.infer<typeof OrderRowSchema>;

const LineRowSchema = z.object({
  order_id: z.string(),
  itemId: z.string(),
  variantId: z.string().nullable(),
  name: z.string(),
  qty: z.number(),
  lineTotal: z.number(),
  cost: z.number().nullable(),
});

const WorkRowSchema = z.object({
  staff_id: z.string().nullable(),
  stamps: z.number(),
  joined: z.number(),
});
const MadeRowSchema = z.object({
  staff_id: z.string(),
  minutes: z.union([z.number(), z.string()]).nullable(),
});
const ItemRowSchema = z.object({ id: z.string(), created_at: z.string() });
const CostRowSchema = z.object({ id: z.string(), cost: z.number().nullable() });

/** The first moment of a Manila day, and of the day after a period ends. */
const startOf = (date: string): string => manilaToDate(date, '00:00').toISOString();
const endOf = (date: string): string => startOf(addDays(date, 1));

/**
 * The Sales page (api.md "Sales", T233), read from orders and worked out by the same rules in core the sample shops use.
 * Orders first, by the time they are due, then their lines and who took them by id, a whole list at a time: joining them,
 * or looking one order up after the other, lets a stale row estimate pick a plan that reads everything for each order.
 */
@Injectable()
export class SalesReader {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(SaleMoney) private readonly money: SaleMoney,
    @Inject(SaleTakers) private readonly takers: SaleTakers,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
    @Inject(Actors) private readonly actors: Actors,
  ) {}

  /**
   * What items cost and what is left are the owner's own (T233): a manager runs the day without them. The owner's PIN on
   * the counter's tablet works as a manager too (T227).
   */
  get seesCosts(): boolean {
    return this.db.staff === null;
  }

  async page(asked: PeriodDates): Promise<SalesData> {
    return SalesDataSchema.parse(buildSales(await this.input(asked)));
  }

  /** Everything the rules need for these days and the days before them. */
  async input(asked: PeriodDates): Promise<SalesInput> {
    const now = new Date();
    const dates = clampSales(asked, manilaDate(now));
    const shop = await this.shops.read('published');
    const owner = await this.actors.ownerId();
    const sales = await this.sales(salesBefore(dates).from, dates.to, owner, now);
    const { work, made } = await this.team(dates, owner);
    return {
      now,
      dates,
      storefront: shop.storefront,
      accounts: shop.storefront.payments,
      sales,
      items: await this.menu(shop.catalog.items, now),
      people: await this.people(owner, [
        ...sales.map((s) => s.takenBy),
        ...work.map((w) => w.staffId),
        ...made.map((m) => m.staffId),
      ]),
      work,
      made,
      seesCosts: this.seesCosts,
    };
  }

  async week(): Promise<SalesWeek> {
    const now = new Date();
    const today = manilaDate(now);
    const rows = await this.orders(addDays(mondayOf(today), -7), today, now);
    const [settings] = await this.db.tx
      .select({ goal: shopSettings.weekGoal })
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    return SalesWeekSchema.parse(
      buildSalesWeek({
        now,
        goal: settings?.goal ?? null,
        sales: rows.map((o) => ({ dueAt: o.due_at, total: o.total - o.returned_amount })),
      }),
    );
  }

  /** Counted orders (H2) due on these days. */
  private async orders(from: string, to: string, now: Date): Promise<OrderRow[]> {
    const found = await this.db.tx.execute(sql`
      select ${SALE_COLUMNS}, o.subtotal, o.discount, o.delivery_fee
      from public.orders o
      where o.tenant_id = ${this.db.shopId}
        and o.due_at >= ${startOf(from)}::timestamptz and o.due_at < ${endOf(to)}::timestamptz
        and o.status not in ('cancelled', 'expired')`);
    return z
      .array(OrderRowSchema)
      .parse(found.rows)
      .filter((o) => countsAsSale(saleCheck(o), now));
  }

  private async sales(from: string, to: string, owner: string, now: Date): Promise<SalesSale[]> {
    const orders = await this.orders(from, to, now);
    if (orders.length === 0) return [];
    const lines = await this.lines(orders);
    const returned = await this.money.returnedBy(orders.filter((o) => o.returned_amount > 0));
    const takers = await this.takers.of(orders, owner);
    return orders.map((o) => ({
      ...saleOf(o, returned.get(o.id) ?? [], lines.get(o.id) ?? []),
      subtotal: o.subtotal,
      discount: o.discount,
      delivery: o.delivery_fee,
      givenBack: o.returned_amount,
      takenBy: takers.get(o.id) ?? null,
    }));
  }

  /**
   * The lines, less the items that came back and were paid for (T230). The cost stays whole: what came back was made or
   * bought all the same. It is the cost of that moment, else today's (S3).
   */
  private async lines(
    orders: readonly { id: string }[],
  ): Promise<ReadonlyMap<string, SalesLine[]>> {
    const ids = uuidList(orders);
    const found = await this.db.tx.execute(sql`
      with back as (
        select rl.line_id, sum(rl.qty)::integer as qty
        from public.order_returns r
        join public.order_return_lines rl on rl.return_id = r.id
        where r.tenant_id = ${this.db.shopId} and r.order_id = any(${ids}::uuid[])
          and exists (select 1 from public.order_payments p where p.return_id = r.id)
        group by rl.line_id
      )
      select l.order_id, l.item_id as "itemId", l.variant_id as "variantId", l.name,
        l.qty - coalesce(b.qty, 0) as qty,
        (l.line_total::bigint * (l.qty - coalesce(b.qty, 0)) / l.qty)::integer as "lineTotal",
        (coalesce(l.unit_cost, v.cost)::bigint * l.qty)::double precision as cost
      from public.order_lines l
      left join back b on b.line_id = l.id
      left join public.item_variants v on v.id = l.variant_id
      where l.tenant_id = ${this.db.shopId} and l.order_id = any(${ids}::uuid[])
      order by l.order_id, l.sort`);
    const out = new Map<string, SalesLine[]>();
    for (const row of z.array(LineRowSchema).parse(found.rows)) {
      const { order_id: orderId, ...line } = row;
      const list = out.get(orderId);
      if (list) list.push(line);
      else out.set(orderId, [line]);
    }
    return out;
  }

  /** The menu with today's costs, which only this page and its cost list ever read. */
  private async menu(items: readonly Item[], now: Date): Promise<SalesMenuItem[]> {
    const added = z
      .array(ItemRowSchema)
      .parse(
        (
          await this.db.tx.execute(
            sql`select id, created_at from public.items where tenant_id = ${this.db.shopId}`,
          )
        ).rows,
      );
    const costs = await this.costs();
    const addedAt = new Map(added.map((i) => [i.id, i.created_at]));
    return items.map((i) => ({
      id: i.id,
      name: i.name,
      photo: i.photos[0] ?? null,
      status: i.status,
      isNew: i.isNew,
      addedAt: addedAt.get(i.id) ?? null,
      soldOut: i.variants.every((v) => variantAvailability(v, now) !== 'available'),
      pairIds: i.pairingIds,
      sizes: i.variants.map((v) => ({
        id: v.id,
        label: variantLabel(v),
        price: v.price,
        cost: costs.get(v.id) ?? null,
      })),
    }));
  }

  /** What each size costs the shop today, by its id. Nothing for a login that may not see it. */
  async costs(): Promise<ReadonlyMap<string, number | null>> {
    if (!this.seesCosts) return new Map();
    const found = await this.db.tx.execute(
      sql`select id, cost from public.item_variants where tenant_id = ${this.db.shopId}`,
    );
    return new Map(
      z
        .array(CostRowSchema)
        .parse(found.rows)
        .map((r) => [r.id, r.cost]),
    );
  }

  /** Stamps given and members added by each person, and the orders the kitchen made, in these days. */
  private async team({ from, to }: PeriodDates, owner: string) {
    const shop = sql`${this.db.shopId}::uuid`;
    const inside = (at: ReturnType<typeof sql>) =>
      sql`${at} >= ${startOf(from)}::timestamptz and ${at} < ${endOf(to)}::timestamptz`;
    const work = await this.db.tx.execute(sql`
      select who as staff_id, sum(stamps)::integer as stamps, sum(joined)::integer as joined
      from (
        select coalesce(s.staff_id, case when s.by_user_id is not null then ${owner}::uuid end) as who,
          s.delta as stamps, 0 as joined
        from public.stamp_entries s
        where s.tenant_id = ${shop} and ${inside(sql`s.created_at`)} and s.delta > 0 and s.kind <> 'undone'
        union all
        select coalesce(c.staff_id, case when c.by_user_id is not null then ${owner}::uuid end), 0, 1
        from public.member_changes c
        where c.tenant_id = ${shop} and ${inside(sql`c.created_at`)} and c.what = 'added'
      ) done
      where who is not null group by who`);
    const made = await this.db.tx.execute(sql`
      with made as (
        select e.order_id, e.staff_id, e.at
        from public.order_events e
        join public.staff s on s.tenant_id = e.tenant_id and s.id = e.staff_id and s.role = 'kitchen'
        where e.tenant_id = ${shop} and e.status = 'ready' and e.undone_at is null and ${inside(sql`e.at`)}
      ), started as (
        select p.order_id, max(p.at) as at
        from public.order_events p
        where p.tenant_id = ${shop} and p.status = 'preparing' and p.undone_at is null
          and p.order_id in (select order_id from made)
        group by p.order_id
      )
      select m.staff_id, round(extract(epoch from m.at - s.at) / 60.0, 2) as minutes
      from made m left join started s on s.order_id = m.order_id and s.at <= m.at`);
    return {
      work: z
        .array(WorkRowSchema)
        .parse(work.rows)
        .flatMap((w) =>
          w.staff_id === null ? [] : [{ staffId: w.staff_id, stamps: w.stamps, joined: w.joined }],
        ),
      made: z
        .array(MadeRowSchema)
        .parse(made.rows)
        .map((m) => ({
          staffId: m.staff_id,
          minutes: m.minutes === null ? null : Number(m.minutes),
        })),
    };
  }

  /** Everybody on the page with their name and face now; the owner's come from their own login. */
  private async people(owner: string, ids: readonly (string | null)[]): Promise<StaffFaceData[]> {
    const faces = await this.faces.byId(ids);
    if (!faces.has(owner)) return [...faces.values()];
    const own = await this.faces.owner();
    return [...faces.values()].map((f) => (f.id === owner ? { ...f, ...own } : f));
  }
}
