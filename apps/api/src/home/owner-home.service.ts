import { Inject, Injectable } from '@nestjs/common';
import {
  addDays,
  buildHomePeriod,
  buildHomeSummary,
  buildHomeTrends,
  countsAsSale,
  HOME_HISTORY_DAYS,
  HomePeriodDataSchema,
  homePayState,
  HomeSummarySchema,
  HomeTrendsSchema,
  isFinal,
  manilaDate,
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  setupSteps,
  sharePercent,
  variantAvailability,
  type HomeBooking,
  type HomeItem,
  type HomeMembers,
  type HomePeriodData,
  type HomeRange,
  type HomeSale,
  type HomeSummary,
  type HomeTrends,
  type PublicShop,
} from '@smartapp/core';
import { and, asc, eq, gt, notInArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../db/db.service.js';
import { members, orders } from '../db/generated/schema.js';
import { OwnerMembersService } from '../members/owner-members.service.js';
import { OrderReader } from '../orders/order-reader.js';
import { ShopReader } from '../public/shop-reader.js';

const UPCOMING_MAX = 5;
const FINAL = ['completed', 'cancelled', 'expired'];

const LineSchema = z.object({
  itemId: z.string(),
  name: z.string(),
  qty: z.number(),
  lineTotal: z.number(),
});

// Money for items that came back (T230), and the account it left.
const ReturnedSchema = z.object({
  method: PaymentMethodEnum,
  accountId: z.string().nullable(),
  amount: z.number(),
});
const OrderSchema = z.object({
  due_at: z.string(),
  pay_by: z.string().nullable(),
  total: z.number(),
  type: OrderTypeEnum,
  status: OrderStatusEnum,
  payment_method: PaymentMethodEnum,
  payment_status: PaymentStatusEnum,
  payment_account_id: z.string().nullable(),
  paid_amount: z.number(),
  downpayment: z.number().nullable(),
  balance_method: PaymentMethodEnum.nullable(),
  member: z.boolean(),
  returned_amount: z.number(),
  returned: z.array(ReturnedSchema),
  lines: z.array(LineSchema),
});
type OrderRead = z.infer<typeof OrderSchema>;

interface Read {
  now: Date;
  shop: PublicShop;
  sales: HomeSale[];
  bookings: HomeBooking[];
  items: HomeItem[];
}

const iso = (value: string) => new Date(value).toISOString();

/**
 * The owner's Home (api.md "Home (owner)", T69 to T71, R16): the shop's last 60 days of orders are read in
 * one query on the business-date and scheduled-time indexes and handed to the same rules in core the sample data uses, so the
 * two always agree. Nothing is stored (H14).
 */
@Injectable()
export class OwnerHomeService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(OrderReader) private readonly reader: OrderReader,
    @Inject(OwnerMembersService) private readonly members: OwnerMembersService,
  ) {}

  async getHome(): Promise<HomeSummary> {
    const r = await this.read();
    const sf = r.shop.storefront;
    const upcoming = await this.upcoming(r.now);
    const alertDevices = await this.alertDevices();
    return HomeSummarySchema.parse({
      ...buildHomeSummary({
        now: r.now,
        storefront: sf,
        sales: r.sales,
        bookings: r.bookings,
        items: r.items,
        members: await this.membersToday(r),
        joinedAt: await this.joinedAt(),
        setup: setupSteps({
          activeItems: r.items.filter((i) => i.status === 'active').length,
          hasLogo: sf.info.logo !== null,
          hasBrandColour: sf.look.brandColor.length > 0,
          hours: sf.hours.length,
          payments: sf.payments.length,
          stampCardOn: sf.stampCard.status !== 'off',
          alertDevices,
          anyOrder: r.sales.length > 0 || (await this.anyOrder()),
        }),
      }),
      upcoming: upcoming.list,
      upcomingCount: upcoming.count,
      alertDevices,
    });
  }

  async getHomeTrends(range: HomeRange): Promise<HomeTrends> {
    const r = await this.read();
    return HomeTrendsSchema.parse(
      buildHomeTrends({ now: r.now, range, sales: r.sales, joinedAt: await this.joinedAt() }),
    );
  }

  async getHomePeriod(from: string, to: string): Promise<HomePeriodData> {
    const r = await this.read();
    return HomePeriodDataSchema.parse(
      buildHomePeriod({
        now: r.now,
        dates: { from, to },
        storefront: r.shop.storefront,
        sales: r.sales,
        items: r.items,
        accounts: r.shop.storefront.payments,
      }),
    );
  }

  private async read(): Promise<Read> {
    const now = new Date();
    const shop = await this.shops.read('published');
    const today = manilaDate(now);
    const since = addDays(today, -HOME_HISTORY_DAYS);
    // Two reads: the kept history by business date with open orders due later (bookings), then their
    // lines by order id through the (order_id, sort) index. Joining lines to the picked orders in one
    // statement let a stale row estimate pick a nested loop over 10,000 x 10,000 rows and time out.
    const picked = await this.db.tx.execute(sql`
      select o.id, o.due_at, o.pay_by, o.total, o.type, o.status, o.payment_method,
        o.payment_status, o.payment_account_id, o.paid_amount, o.downpayment, o.balance_method, o.returned_amount,
        o.member_id is not null as member
      from public.orders o
      where o.tenant_id = ${this.db.shopId}
        and o.status not in ('cancelled', 'expired')
        and (o.business_date >= ${since}::date
          or (o.status not in ('completed') and o.due_at > now())
          or o.scheduled_at >= ${`${since}T00:00:00+08:00`}::timestamptz)`);
    const orders = z
      .array(OrderSchema.omit({ lines: true, returned: true }).extend({ id: z.string() }))
      .parse(picked.rows);
    const byOrder = new Map<string, z.infer<typeof LineSchema>[]>();
    if (orders.length > 0) {
      const ids = `{${orders.map((o) => o.id).join(',')}}`;
      // Less the items that came back and were paid for (T230).
      const found = await this.db.tx.execute(sql`
        with back as (
          select rl.line_id, sum(rl.qty)::integer as qty
          from public.order_returns r
          join public.order_return_lines rl on rl.return_id = r.id
          where r.tenant_id = ${this.db.shopId} and r.order_id = any(${ids}::uuid[])
            and exists (select 1 from public.order_payments p where p.return_id = r.id)
          group by rl.line_id
        )
        select l.order_id, coalesce(l.item_id::text, '') as "itemId", l.name,
          l.qty - coalesce(b.qty, 0) as qty,
          (l.line_total::bigint * (l.qty - coalesce(b.qty, 0)) / l.qty)::integer as "lineTotal"
        from public.order_lines l
        left join back b on b.line_id = l.id
        where l.tenant_id = ${this.db.shopId} and l.order_id = any(${ids}::uuid[])
          and l.qty > coalesce(b.qty, 0)
        order by l.order_id, l.sort`);
      for (const row of z.array(LineSchema.extend({ order_id: z.string() })).parse(found.rows)) {
        const { order_id: orderId, ...line } = row;
        const list = byOrder.get(orderId);
        if (list) list.push(line);
        else byOrder.set(orderId, [line]);
      }
    }
    const returned = await this.returnedBy(orders.filter((o) => o.returned_amount > 0));
    const rows: OrderRead[] = orders.map(({ id, ...o }) => ({
      ...o,
      returned: returned.get(id) ?? [],
      lines: byOrder.get(id) ?? [],
    }));
    const live = rows.filter((o) => countsAsSale(saleCheck(o), now));
    const sales = live
      .filter((o) => {
        const day = manilaDate(o.due_at);
        return day >= since && day <= today;
      })
      .map(saleOf);
    const notice = new Set(shop.catalog.items.filter((i) => i.noticeDays > 0).map((i) => i.id));
    const bookings = live
      .filter((o) => !isFinal(o.status) && manilaDate(o.due_at) > today)
      .map((o) => ({
        dueAt: iso(o.due_at),
        total: o.total,
        needsNotice: o.lines.some((l) => notice.has(l.itemId)),
      }));
    const items: HomeItem[] = shop.catalog.items.map((i) => ({
      id: i.id,
      name: i.name,
      photo: i.photos[0] ?? null,
      status: i.status,
      isNew: i.isNew,
      addedAt: null,
      soldOut: i.variants.every((v) => variantAvailability(v, now) !== 'available'),
    }));
    return { now, shop, sales, bookings, items };
  }

  /** Where the money for items that came back left from, by order. */
  private async returnedBy(orders: readonly { id: string }[]) {
    const out = new Map<string, z.infer<typeof ReturnedSchema>[]>();
    if (orders.length === 0) return out;
    const ids = `{${orders.map((o) => o.id).join(',')}}`;
    const found = await this.db.tx.execute(sql`
      select order_id, method, account_id as "accountId", amount
      from public.order_payments
      where tenant_id = ${this.db.shopId} and order_id = any(${ids}::uuid[]) and cause = 'returned'`);
    for (const row of z.array(ReturnedSchema.extend({ order_id: z.string() })).parse(found.rows)) {
      const { order_id: orderId, ...money } = row;
      out.set(orderId, [...(out.get(orderId) ?? []), money]);
    }
    return out;
  }

  /** Today's member numbers: joined, stamps given, rewards used, and the member share of sales. */
  private async membersToday(r: Read): Promise<HomeMembers> {
    const overview = await this.members.getMembersOverview();
    const today = manilaDate(r.now);
    const counts = await this.db.tx.execute<{
      joined: number;
      stamps: number;
      used: number;
      given: number;
    }>(sql`
      select
        (select count(*) from public.members m where m.tenant_id = ${this.db.shopId}
          and m.erased_at is null
          and (m.joined_at at time zone 'Asia/Manila')::date = ${today}::date)::int as joined,
        (select greatest(coalesce(sum(e.delta), 0), 0) from public.stamp_entries e
          where e.tenant_id = ${this.db.shopId} and e.kind in ('earned', 'given', 'reversed')
            and (e.created_at at time zone 'Asia/Manila')::date = ${today}::date
            and not exists (select 1 from public.stamp_entries u where u.undoes_id = e.id))::int as stamps,
        (select count(*) from public.stamp_entries e
          where e.tenant_id = ${this.db.shopId} and e.kind = 'used'
            and (e.created_at at time zone 'Asia/Manila')::date = ${today}::date
            and not exists (select 1 from public.stamp_entries u where u.undoes_id = e.id))::int as used,
        (select count(*) from public.reward_claims c
          where c.tenant_id = ${this.db.shopId} and c.status = 'given'
            and (c.given_at at time zone 'Asia/Manila')::date = ${today}::date)::int as given`);
    const c = counts.rows[0];
    const todaySales = r.sales.filter((s) => manilaDate(s.dueAt) === today);
    const total = todaySales.reduce((n, s) => n + s.total, 0);
    const memberSales = todaySales.reduce((n, s) => (s.member ? n + s.total : n), 0);
    return {
      cardOn: r.shop.storefront.stampCard.status !== 'off',
      joined: Number(c?.joined ?? 0),
      stamps: Number(c?.stamps ?? 0),
      rewardsUsed: Number(c?.used ?? 0) + Number(c?.given ?? 0),
      ready: overview.counts.ready ?? 0,
      prizesToGive: overview.prizesToGive,
      memberShare: sharePercent(memberSales, total),
    };
  }

  private async joinedAt(): Promise<string[]> {
    const rows = await this.db.tx
      .select({ joinedAt: members.joinedAt })
      .from(members)
      .where(and(eq(members.tenantId, this.db.shopId), sql`${members.erasedAt} is null`));
    return rows.map((r) => iso(r.joinedAt));
  }

  /** The owners' devices with order alerts on (T139): push subscriptions that belong to an owner login. */
  private async alertDevices(): Promise<number> {
    const result = await this.db.tx.execute(sql`
      select count(*)::int as n from public.push_subscriptions
      where tenant_id = ${this.db.shopId}::uuid and user_id is not null`);
    return z.array(z.object({ n: z.number() })).parse(result.rows)[0]?.n ?? 0;
  }

  private async anyOrder(): Promise<boolean> {
    const [row] = await this.db.tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.tenantId, this.db.shopId))
      .limit(1);
    return row !== undefined;
  }

  /** Upcoming (T113): open orders due after today, soonest first. */
  private async upcoming(now: Date) {
    const tomorrow = addDays(manilaDate(now), 1);
    const start = new Date(`${tomorrow}T00:00:00+08:00`).toISOString();
    const where = and(
      eq(orders.tenantId, this.db.shopId),
      notInArray(orders.status, FINAL),
      gt(orders.dueAt, start),
    );
    const rows = await this.db.tx
      .select()
      .from(orders)
      .where(where)
      .orderBy(asc(orders.dueAt))
      .limit(UPCOMING_MAX * 4);
    const views = (await this.reader.views(rows)).filter((v) =>
      countsAsSale(
        {
          status: v.receipt.status,
          paymentStatus: v.receipt.paymentStatus,
          paymentMethod: v.receipt.paymentMethod,
          expiresAt: v.receipt.expiresAt,
        },
        now,
      ),
    );
    const [count] = await this.db.tx
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(where);
    return {
      list: views.slice(0, UPCOMING_MAX).map((v) => this.reader.board(v)),
      count: Number(count?.n ?? 0),
    };
  }
}

function saleCheck(o: OrderRead) {
  return {
    status: o.status,
    paymentStatus: o.payment_status,
    paymentMethod: o.payment_method,
    expiresAt: o.status === 'placed' && o.payment_status === 'unpaid' && o.pay_by ? o.pay_by : null,
  };
}

function saleOf(o: OrderRead): HomeSale {
  return {
    dueAt: iso(o.due_at),
    total: o.total - o.returned_amount,
    returned: o.returned,
    type: o.type,
    method: o.payment_method,
    pay: homePayState(o.payment_status, o.payment_method),
    accountId: o.payment_account_id,
    paidAmount: o.paid_amount,
    downpayment: o.downpayment,
    balanceMethod: o.balance_method,
    member: o.member,
    lines: o.lines,
  };
}
