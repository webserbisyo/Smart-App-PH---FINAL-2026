import { Inject, Injectable } from '@nestjs/common';
import {
  customerMoneyWords,
  formatPeso,
  isWholeOrder,
  MoneyPromiseSchema,
  PaymentMethodEnum,
  returnAmount,
  ReturnReasonEnum,
  type MoneyPromise,
  type ReturnedItem,
  type ReturnPick,
  type ReturnReason,
} from '@smartapp/core';
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { StaffFaces } from '../activity/staff-faces.js';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { asks, orderLines, orderReturnLines, orderReturns } from '../db/generated/schema.js';

const ToldSchema = z.object({
  order_id: z.string(),
  what: z.enum(['given', 'promised', 'refused']),
  id: z.string(),
  at: z.string(),
  amount: z.number(),
  method: PaymentMethodEnum.nullable(),
  ending: z.string().nullable(),
  cancelled: z.boolean(),
});

/** An order's lines as the money rules need them. */
export interface SoldLine {
  id: string;
  itemId: string;
  qty: number;
  lineTotal: number;
  isReward: boolean;
}

export interface Returned {
  why: ReturnReason;
  items: ReturnedItem[];
}

/**
 * What came back of a finished order (T230). A return is written once, with its lines; it counts when its money went
 * back, or when that money is promised for later. One that was only asked for counts for nothing.
 */
@Injectable()
export class OrderReturns {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
  ) {}

  /** How many of each line came back already, or are promised. */
  async back(orderId: string, exceptReturn: string | null = null): Promise<Map<string, number>> {
    const rows = await this.db.tx.execute<{ line_id: string; qty: number }>(sql`
      select l.line_id, sum(l.qty)::integer as qty
      from public.order_returns r
      join public.order_return_lines l on l.tenant_id = r.tenant_id and l.return_id = r.id
      where r.tenant_id = ${this.db.shopId}::uuid and r.order_id = ${orderId}::uuid
        and r.id is distinct from ${exceptReturn}::uuid
        and (exists (select 1 from public.order_payments p where p.return_id = r.id)
          or exists (select 1 from public.asks a
            where a.return_id = r.id and a.state = 'waiting' and a.promised_at is not null))
      group by l.line_id`);
    return new Map(rows.rows.map((r) => [r.line_id, Number(r.qty)]));
  }

  /**
   * What these items are worth now, with the order locked. The person saw an amount; anything else means the order
   * changed in the meantime, so nothing happens and the screen loads the newest.
   */
  async price(
    order: { id: string; discount: number; given: number; lines: readonly SoldLine[] },
    picks: readonly ReturnPick[],
    seen: number,
    exceptReturn: string | null = null,
  ): Promise<{ whole: boolean }> {
    const back = await this.back(order.id, exceptReturn);
    const amount = returnAmount(order.lines, order.discount, back, picks, order.given);
    if (amount === null || amount <= 0 || amount !== seen) {
      throw new ApiFailure('order_changed', 409);
    }
    return { whole: isWholeOrder(order.lines, back, picks) };
  }

  async write(orderId: string, why: ReturnReason, picks: readonly ReturnPick[]): Promise<string> {
    const [row] = await this.db.tx
      .insert(orderReturns)
      .values({ tenantId: this.db.shopId, orderId, why })
      .returning({ id: orderReturns.id });
    if (!row) throw new ApiFailure('unknown', 500);
    await this.db.tx.insert(orderReturnLines).values(
      picks.map((p) => ({
        tenantId: this.db.shopId,
        returnId: row.id,
        lineId: p.lineId,
        qty: p.qty,
      })),
    );
    return row.id;
  }

  /** The lines of a return that was asked for, to do exactly that. */
  async picks(returnId: string): Promise<ReturnPick[]> {
    return this.db.tx
      .select({ lineId: orderReturnLines.lineId, qty: orderReturnLines.qty })
      .from(orderReturnLines)
      .where(
        and(eq(orderReturnLines.tenantId, this.db.shopId), eq(orderReturnLines.returnId, returnId)),
      );
  }

  /** What came back and why, with the photos the caller already has by item. */
  async items(
    returnIds: readonly (string | null)[],
    photos: ReadonlyMap<string, string>,
  ): Promise<ReadonlyMap<string, Returned>> {
    const ids = [...new Set(returnIds.filter((id) => id !== null))];
    if (ids.length === 0) return new Map();
    const rows = await this.db.tx
      .select({
        returnId: orderReturns.id,
        why: orderReturns.why,
        itemId: orderLines.itemId,
        name: orderLines.name,
        variantLabel: orderLines.variantLabel,
        qty: orderReturnLines.qty,
      })
      .from(orderReturns)
      .innerJoin(orderReturnLines, eq(orderReturnLines.returnId, orderReturns.id))
      .innerJoin(orderLines, eq(orderLines.id, orderReturnLines.lineId))
      .where(and(eq(orderReturns.tenantId, this.db.shopId), inArray(orderReturns.id, ids)))
      .orderBy(asc(orderReturns.id), asc(orderLines.sort));
    const out = new Map<string, Returned>();
    for (const row of rows) {
      const found = out.get(row.returnId) ?? { why: ReturnReasonEnum.parse(row.why), items: [] };
      found.items.push({
        name: row.name,
        variantLabel: row.variantLabel,
        qty: row.qty,
        photo: photos.get(row.itemId) ?? null,
      });
      out.set(row.returnId, found);
    }
    return out;
  }

  /** Money of this order somebody still has to send. */
  async promises(orderId: string, photos: ReadonlyMap<string, string>): Promise<MoneyPromise[]> {
    const rows = await this.db.tx
      .select()
      .from(asks)
      .where(
        and(
          eq(asks.tenantId, this.db.shopId),
          eq(asks.orderId, orderId),
          eq(asks.state, 'waiting'),
          isNotNull(asks.promisedAt),
        ),
      )
      .orderBy(asc(asks.promisedAt));
    if (rows.length === 0) return [];
    const people = await this.faces.byId(rows.map((r) => r.askedBy));
    const came = await this.items(
      rows.map((r) => r.returnId),
      photos,
    );
    return rows.map((r) => {
      const back = r.returnId === null ? undefined : came.get(r.returnId);
      return MoneyPromiseSchema.parse({
        askId: r.id,
        cause: r.cause,
        amount: r.amount,
        at: new Date(r.promisedAt ?? r.askedAt).toISOString(),
        by: people.get(r.askedBy),
        why: back?.why ?? null,
        items: back?.items ?? [],
      });
    });
  }

  /**
   * What the customer reads on their order about money that went back after it was over: given, promised, sent or
   * refused. `sentLater` names the cancelled orders whose refund came another day than the cancel.
   */
  async told(orderIds: readonly string[]): Promise<{
    lines: ReadonlyMap<string, { id: string; at: string; text: string }[]>;
    sentLater: ReadonlySet<string>;
  }> {
    const lines = new Map<string, { id: string; at: string; text: string }[]>();
    const sentLater = new Set<string>();
    if (orderIds.length === 0) return { lines, sentLater };
    const ids = `{${orderIds.join(',')}}`;
    const rows = await this.db.tx.execute(sql`
      select p.order_id, 'given' as what, p.id, p.at, p.amount, p.method, null::text as ending,
        p.cause = 'cancelled' as cancelled
      from public.order_payments p
      left join public.asks a on a.id = p.ask_id
      where p.tenant_id = ${this.db.shopId}::uuid and p.order_id = any(${ids}::uuid[]) and p.kind = 'give_back'
        and (p.cause = 'returned' or a.promised_at is not null)
      union all
      select a.order_id, 'promised', a.id, a.promised_at, a.amount, null, right(a.send_to, 4), false
      from public.asks a
      where a.tenant_id = ${this.db.shopId}::uuid and a.order_id = any(${ids}::uuid[]) and a.promised_at is not null
      union all
      select a.order_id, 'refused', a.id, a.answered_at, a.amount, null, null, false
      from public.asks a
      where a.tenant_id = ${this.db.shopId}::uuid and a.order_id = any(${ids}::uuid[]) and a.promised_at is not null
        and a.state = 'no'`);
    for (const row of z.array(ToldSchema).parse(rows.rows)) {
      const amount = formatPeso(row.amount);
      const text =
        row.what === 'given' && row.method
          ? customerMoneyWords.givenBack(amount, row.method)
          : row.what === 'refused'
            ? customerMoneyWords.refused(amount)
            : customerMoneyWords.promised(amount, row.ending);
      const line = { id: `${row.id}-${row.what}`, at: new Date(row.at).toISOString(), text };
      const list = lines.get(row.order_id);
      if (list) list.push(line);
      else lines.set(row.order_id, [line]);
      if (row.cancelled) sentLater.add(row.order_id);
    }
    return { lines, sentLater };
  }
}
