import { Inject, Injectable } from '@nestjs/common';
import {
  manilaDate,
  STOCK_FULL_FROM,
  STOCK_SPEED_DAYS,
  stockLasts,
  StockBookSchema,
  WeekdaySchema,
  type AddStockInput,
  type CountStockInput,
  type StockBook,
  type StopStockInput,
  type Storefront,
} from '@smartapp/core';
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Actors, type ActorColumns } from '../activity/actors.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { closures, itemVariants, openingHours } from '../db/generated/schema.js';
import { uuidOrNull } from '../orders/order-book.js';
import { StorefrontCache } from '../public/pages-cache.service.js';

const RowSchema = z.array(
  z.object({
    item_id: z.string(),
    variant_id: z.string(),
    available: z.number(),
    held: z.number(),
    most: z.number(),
    per_day: z.number(),
  }),
);

/** What people do with the stock count (T235). The numbers change only inside the database's own functions. */
@Injectable()
export class StockService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(StorefrontCache) private readonly storefront: StorefrontCache,
  ) {}

  /** Every size that is counted, with what the shelf holds, how fast it goes and how long it lasts. */
  async book(now = new Date()): Promise<StockBook> {
    const shop = sql`${this.db.shopId}::uuid`;
    const today = manilaDate(now);
    // Speed: what sold on the full days before today, over the days the shop sold anything at all.
    const result = await this.db.tx.execute(sql`
      with counted as (
        select u.variant_id, u.available, v.item_id
        from public.stock_units u
        join public.item_variants v on v.tenant_id = u.tenant_id and v.id = u.variant_id
        join public.items i on i.tenant_id = v.tenant_id and i.id = v.item_id
        where u.tenant_id = ${shop} and u.counting and i.status <> 'archived'
      ), held as (
        select l.variant_id, sum(l.qty)::integer as qty
        from public.orders o
        join public.order_lines l on l.tenant_id = o.tenant_id and l.order_id = o.id
        where o.tenant_id = ${shop} and o.status in ('placed', 'preparing') and l.made_at is null
        group by 1
      ), shelf as (
        select m.variant_id, m.kind = 'received' as came, m.available_after,
          row_number() over (partition by m.variant_id, m.kind = 'received' order by m.at desc, m.id) as n
        from public.stock_moves m
        where m.tenant_id = ${shop} and m.by is not null and m.kind <> 'corrected'
      ), most as (
        select distinct on (variant_id) variant_id, max(available_after) as qty
        from shelf where n <= ${STOCK_FULL_FROM}
        group by variant_id, came order by variant_id, came desc
      ), recent as (
        select o.id, o.business_date from public.orders o
        where o.tenant_id = ${shop} and o.status not in ('cancelled', 'expired')
          and o.business_date >= ${today}::date - ${STOCK_SPEED_DAYS}::integer and o.business_date < ${today}::date
      ), sold as (
        select l.variant_id, sum(l.qty)::integer as qty
        from recent r join public.order_lines l on l.tenant_id = ${shop} and l.order_id = r.id
        group by 1
      )
      select c.item_id, c.variant_id, c.available, coalesce(h.qty, 0)::integer as held,
        greatest(coalesce(m.qty, 0), 0)::integer as most,
        (coalesce(s.qty, 0)::float8 / greatest((select count(distinct business_date) from recent), 1))::float8 as per_day
      from counted c
      left join held h using (variant_id)
      left join most m using (variant_id)
      left join sold s using (variant_id)
      order by c.item_id, c.variant_id`);
    const rows = RowSchema.parse(result.rows);
    const hours = rows.length > 0 ? await this.hours(today) : { hours: [], closures: [] };
    return StockBookSchema.parse({
      sizes: rows.map((r) => ({
        itemId: r.item_id,
        variantId: r.variant_id,
        left: r.available,
        shelf: r.available + r.held,
        full: r.most,
        perDay: r.per_day,
        lasts: stockLasts({ left: r.available, perDay: r.per_day }, hours, now),
      })),
    });
  }

  /** "I counted it": all of these, or none when a sale changed one of them since the person looked. */
  async count(input: CountStockInput): Promise<StockBook> {
    await this.mustBeOurs(input.lines.map((l) => l.variantId));
    const who = await this.actors.current();
    const at = new Date().toISOString();
    for (const line of [...input.lines].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      const result = await this.db.tx.execute<{ n: number | null }>(sql`
        select private.count_stock(${line.variantId}::uuid, ${line.shelf}, ${line.seen}::integer,
          ${who.by}, ${staffOf(who)}::uuid, ${at}::timestamptz) as n`);
      if (result.rows[0]?.n === null) throw new ApiFailure('count_changed', 409);
    }
    return this.changed();
  }

  /** "New stock came". */
  async add(input: AddStockInput): Promise<StockBook> {
    await this.mustBeOurs([input.variantId]);
    const who = await this.actors.current();
    const result = await this.db.tx.execute<{ n: number | null }>(sql`
      select private.add_stock(${input.variantId}::uuid, ${input.qty}, ${who.by}, ${staffOf(who)}::uuid) as n`);
    // Somebody stopped counting it on another device.
    if (result.rows[0]?.n === null) throw new ApiFailure('count_changed', 409);
    return this.changed();
  }

  async stop(input: StopStockInput): Promise<StockBook> {
    await this.mustBeOurs(input.variantIds);
    await this.db.tx.execute(
      sql`select private.stop_stock(array[${sql.join(
        input.variantIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )}])`,
    );
    return this.changed();
  }

  private async changed(): Promise<StockBook> {
    await this.storefront.shopChanged();
    return this.book();
  }

  /** Another shop's size, or one that was taken off the menu, is Not found (rule 12). */
  private async mustBeOurs(ids: readonly string[]): Promise<void> {
    const wanted = new Set(ids);
    if (![...wanted].every((id) => uuidOrNull(id))) throw notFound();
    const found = await this.db.tx
      .select({ id: itemVariants.id })
      .from(itemVariants)
      .where(and(eq(itemVariants.tenantId, this.db.shopId), inArray(itemVariants.id, [...wanted])));
    if (found.length !== wanted.size) throw notFound();
  }

  private async hours(today: string): Promise<Pick<Storefront, 'hours' | 'closures'>> {
    const open = await this.db.tx
      .select()
      .from(openingHours)
      .where(eq(openingHours.tenantId, this.db.shopId));
    const closed = await this.db.tx
      .select({ date: closures.date, reason: closures.reason })
      .from(closures)
      .where(and(eq(closures.tenantId, this.db.shopId), gte(closures.date, today)));
    return {
      hours: open.map((h) => ({
        day: WeekdaySchema.parse(h.weekday),
        open: h.opens.slice(0, 5),
        close: h.closes.slice(0, 5),
      })),
      closures: closed,
    };
  }
}

function staffOf(who: ActorColumns): string | null {
  return who.staffId;
}
