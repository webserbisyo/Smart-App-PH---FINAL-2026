import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  addDays,
  buildSales,
  clampSales,
  countsAsSale,
  manilaDate,
  manilaToDate,
  salesDaysSheet,
  salesItemsSheet,
  salesSheetWords as W,
  SalesExportSchema,
  shouldBeInside,
  words,
  XLSX_TYPE,
  type PeriodDates,
  type SalesExport,
  type Sheet,
  type SheetCell,
  type StaffFaceData,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { Actors } from '../activity/actors.js';
import { StaffFaces } from '../activity/staff-faces.js';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { partsOf, sumsOf, SumsRowSchema } from '../drawers/drawer-sums.js';
import { DOWNLOADS_FOLDER, EXPORT_LINK_HOURS } from '../media/exports.service.js';
import { MediaStorage } from '../media/media-storage.js';
import { SALE_COLUMNS, saleCheck, SaleRowSchema, SaleTakers } from '../orders/sale-rows.js';
import { SalesReader } from './sales-reader.js';
import { xlsx } from './xlsx.js';

const OrderRowSchema = SaleRowSchema.extend({
  order_no: z.number(),
  subtotal: z.number(),
  discount: z.number(),
  delivery_fee: z.number(),
  // What the discount was: a card, pesos with a reason, or what is left over is the stamp card's reward.
  given: z.number().nullable(),
  given_kind: z.enum(['cards', 'pesos']).nullable(),
  given_by: z.string().nullable(),
});
type OrderRow = z.infer<typeof OrderRowSchema>;

const DrawerRowSchema = SumsRowSchema.extend({
  opened_by: z.string(),
  opened_at: z.string(),
  closed_at: z.string().nullable(),
  counted: z.number().nullable(),
});

const text = (value: string): SheetCell => ({ text: value });
const pesos = (value: number): SheetCell => ({ pesos: value });
const count = (value: number): SheetCell => ({ count: value });

/**
 * The bookkeeper's Excel file (T233): the days on screen as sheets of days, orders, items, discounts and drawers. No name,
 * number or address of a customer is in it: a bookkeeper needs none (RA 10173, only what the job needs).
 */
@Injectable()
export class SalesExportService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(SalesReader) private readonly reader: SalesReader,
    @Inject(MediaStorage) private readonly storage: MediaStorage,
    @Inject(SaleTakers) private readonly takers: SaleTakers,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
    @Inject(Actors) private readonly actors: Actors,
  ) {}

  async make(asked: PeriodDates): Promise<SalesExport> {
    const now = new Date();
    const today = manilaDate(now);
    const dates = clampSales(asked, today);
    const file = xlsx(await this.sheets(dates, now));
    const path = `${DOWNLOADS_FOLDER}/${today}/${this.db.shopId}-${randomUUID()}.xlsx`;
    // The same private folder as the other downloads: the hourly job removes it when the link has run out.
    await this.storage.put('exports', path, Buffer.from(file), XLSX_TYPE, 0);
    const found = await this.db.tx.execute<{ slug: string }>(
      sql`select slug from public.tenants where id = ${this.db.shopId}`,
    );
    const fileName = W.fileName(found.rows[0]?.slug ?? 'shop', dates.from, dates.to);
    const url = await this.storage.signedRead('exports', path, EXPORT_LINK_HOURS * 3600, fileName);
    if (!url) throw new ApiFailure('unknown', 502);
    return SalesExportSchema.parse({ fileName, url });
  }

  async sheets(dates: PeriodDates, now: Date): Promise<Sheet[]> {
    const data = buildSales(await this.reader.input(dates));
    const orders = await this.orders(dates, now);
    const drawers = await this.drawers(dates);
    const takers = await this.takers.of(orders, await this.actors.ownerId());
    const people = await this.faces.byId([
      ...takers.values(),
      ...orders.map((o) => o.given_by),
      ...drawers.map((d) => d.opened_by),
    ]);
    const name = (id: string | null) => nameOf(id === null ? undefined : people.get(id));
    return [
      salesDaysSheet(
        orders.map((o) => ({
          dueAt: o.due_at,
          subtotal: o.subtotal,
          discount: o.discount,
          givenBack: o.returned_amount,
          delivery: o.delivery_fee,
          sales: soldOf(o),
          paid: paidOf(o),
        })),
        dates,
      ),
      ordersSheet(orders, (id) => {
        const taker = takers.get(id);
        return taker === undefined ? W.app : name(taker);
      }),
      salesItemsSheet(data),
      discountsSheet(orders, name),
      {
        name: W.drawers.name,
        columns: W.drawers.columns,
        rows: drawers.map((d) => {
          const should = shouldBeInside(partsOf(d));
          return [
            { moment: d.opened_at },
            d.closed_at === null ? text(W.drawers.open) : { moment: d.closed_at },
            text(name(d.opened_by)),
            pesos(d.opening),
            pesos(d.cash_in),
            pesos(d.cash_back),
            pesos(d.moved_in),
            pesos(d.moved_out),
            pesos(should),
            d.counted === null ? null : pesos(d.counted),
            d.counted === null ? null : pesos(d.counted - should),
          ];
        }),
      },
    ];
  }

  private async orders({ from, to }: PeriodDates, now: Date): Promise<OrderRow[]> {
    const found = await this.db.tx.execute(sql`
      select ${SALE_COLUMNS}, o.order_no, o.subtotal, o.discount, o.delivery_fee,
        d.amount as given, d.kind as given_kind, d.staff_id as given_by
      from public.orders o
      left join public.order_discounts d on d.order_id = o.id and d.ended_at is null
      where o.tenant_id = ${this.db.shopId}
        and o.due_at >= ${manilaToDate(from, '00:00').toISOString()}::timestamptz
        and o.due_at < ${manilaToDate(addDays(to, 1), '00:00').toISOString()}::timestamptz
        and o.status not in ('cancelled', 'expired')
      order by o.due_at, o.order_no`);
    return z
      .array(OrderRowSchema)
      .parse(found.rows)
      .filter((o) => countsAsSale(saleCheck(o), now));
  }

  private async drawers({ from, to }: PeriodDates) {
    const found = await this.db.tx.execute(sql`
      select s.opened_by, s.opened_at, s.closed_at, s.counted, s.opening, sums.*
      from public.cash_shifts s
      cross join lateral ${sumsOf('s')} sums
      where s.tenant_id = ${this.db.shopId}::uuid
        and s.opened_at >= ${manilaToDate(from, '00:00').toISOString()}::timestamptz
        and s.opened_at < ${manilaToDate(addDays(to, 1), '00:00').toISOString()}::timestamptz
      order by s.opened_at`);
    return z.array(DrawerRowSchema).parse(found.rows);
  }
}

const nameOf = (face: StaffFaceData | undefined): string =>
  !face || face.role === 'owner' ? W.owner : face.name;

const soldOf = (o: OrderRow): number => o.total - o.returned_amount;
/** The money that is in and stayed: what was given back for items left again. */
const paidOf = (o: OrderRow): number =>
  Math.max(0, (o.payment_status === 'paid' ? o.total : o.paid_amount) - o.returned_amount);

function ordersSheet(orders: readonly OrderRow[], takenBy: (orderId: string) => string): Sheet {
  const shop = words.shop;
  return {
    name: W.orders.name,
    columns: W.orders.columns,
    rows: orders.map((o) => [
      count(o.order_no),
      { day: manilaDate(o.due_at) },
      { moment: o.due_at },
      text(shop.orderType[o.type]),
      text(shop.orderStatus[o.status]),
      pesos(o.subtotal),
      pesos(o.discount),
      pesos(o.returned_amount),
      pesos(o.delivery_fee),
      pesos(soldOf(o)),
      text(shop.paymentMethod[o.payment_method]),
      pesos(paidOf(o)),
      text(takenBy(o.id)),
    ]),
  };
}

/** A line for a discount somebody gave, and one for a reward of the stamp card on the same order. */
function discountsSheet(orders: readonly OrderRow[], name: (id: string | null) => string): Sheet {
  return {
    name: W.discounts.name,
    columns: W.discounts.columns,
    rows: orders.flatMap((o) => {
      const day: SheetCell = { day: manilaDate(o.due_at) };
      const given = o.given ?? 0;
      const rows: SheetCell[][] = [];
      if (given > 0)
        rows.push([
          count(o.order_no),
          day,
          text(o.given_kind === 'cards' ? W.discounts.cards : W.discounts.pesos),
          pesos(given),
          text(name(o.given_by)),
        ]);
      if (o.discount > given)
        rows.push([
          count(o.order_no),
          day,
          text(W.discounts.reward),
          pesos(o.discount - given),
          null,
        ]);
      return rows;
    }),
  };
}
