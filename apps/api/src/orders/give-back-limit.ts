import { Inject, Injectable } from '@nestjs/common';
import {
  GiveBackLimitSchema,
  manilaDate,
  mayGiveBack,
  type GiveBackLimitNow,
} from '@smartapp/core';
import { eq, sql } from 'drizzle-orm';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { shopSettings } from '../db/generated/schema.js';

/**
 * How much money a cashier may hand back alone (T227): the amounts of the limit the owner picked, each time and in
 * one Manila day. Pesos off an order (T231) and cash from the drawer (T232) count the same; a senior or PWD discount is
 * the law and never does. More than that needs a yes (T230), and money that went with a yes does not use up the day.
 * Checked before the money moves, in the same transaction, with the person's row held: two taps at once never go over.
 */
@Injectable()
export class GiveBackLimit {
  constructor(@Inject(Db) private readonly db: Db) {}

  async check(amount: number, now = new Date()): Promise<void> {
    const person = this.db.staff;
    if (person?.role !== 'cashier' || amount <= 0) return;
    await this.db.tx.execute(
      sql`select 1 from public.staff where tenant_id = ${this.db.shopId}::uuid and id = ${person.id}::uuid for no key update`,
    );
    const { limit, givenAlone } = await this.now(now);
    if (!mayGiveBack(person.role, limit, amount, givenAlone)) {
      throw new ApiFailure('over_limit', 403);
    }
  }

  /** The owner's limit, and what this person already gave back, took off or took out today without a yes. */
  async now(now = new Date()): Promise<GiveBackLimitNow> {
    const [settings] = await this.db.tx
      .select({ limit: shopSettings.cashierLimit })
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    const person = this.db.staff;
    const given = person
      ? await this.db.tx.execute<{ amount: number }>(sql`
          with today as (select ${`${manilaDate(now)}T00:00:00+08:00`}::timestamptz as start)
          select (
            select coalesce(sum(p.amount), 0) from public.order_payments p, today
            where p.tenant_id = ${this.db.shopId}::uuid and p.staff_id = ${person.id}::uuid and p.kind = 'give_back'
              and p.ask_id is null and p.at >= today.start
          )::integer + (
            select coalesce(sum(d.amount), 0) from public.order_discounts d
            join public.orders o on o.tenant_id = d.tenant_id and o.id = d.order_id, today
            where d.tenant_id = ${this.db.shopId}::uuid and d.staff_id = ${person.id}::uuid and d.kind = 'pesos'
              and d.ask_id is null and d.ended_at is null and d.at >= today.start
              and o.status not in ('cancelled', 'expired')
          )::integer + (
            select coalesce(sum(m.amount), 0) from public.cash_moves m, today
            where m.tenant_id = ${this.db.shopId}::uuid and m.staff_id = ${person.id}::uuid and m.kind = 'out'
              and m.ask_id is null and m.at >= today.start
          )::integer as amount`)
      : null;
    return GiveBackLimitSchema.parse({
      limit: settings?.limit ?? 'small',
      givenAlone: Number(given?.rows[0]?.amount ?? 0),
    });
  }
}
