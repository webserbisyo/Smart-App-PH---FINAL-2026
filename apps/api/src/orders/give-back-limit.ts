import { Inject, Injectable } from '@nestjs/common';
import { CashierLimitEnum, manilaDate, mayGiveBack } from '@smartapp/core';
import { eq, sql } from 'drizzle-orm';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { shopSettings } from '../db/generated/schema.js';

/**
 * How much money a cashier may hand back alone (T227): the amounts of the limit the owner picked, each time and in
 * one Manila day. More than that needs a manager or the owner on the same tablet. Checked before the money moves,
 * in the same transaction, with the person's row held: two taps at once never go over the day's amount.
 */
@Injectable()
export class GiveBackLimit {
  constructor(@Inject(Db) private readonly db: Db) {}

  async check(amount: number, now = new Date()): Promise<void> {
    const person = this.db.staff;
    if (person?.role !== 'cashier' || amount <= 0) return;
    await this.db.tx.execute(
      sql`select 1 from public.staff where tenant_id = ${this.db.shopId}::uuid and id = ${person.id}::uuid for update`,
    );
    const [settings] = await this.db.tx
      .select({ limit: shopSettings.cashierLimit })
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    const given = await this.db.tx.execute<{ amount: number }>(sql`
      select coalesce(sum(amount), 0)::integer as amount from public.order_payments
      where tenant_id = ${this.db.shopId}::uuid and staff_id = ${person.id}::uuid and kind = 'give_back'
        and at >= ${`${manilaDate(now)}T00:00:00+08:00`}::timestamptz`);
    const limit = CashierLimitEnum.parse(settings?.limit ?? 'small');
    if (!mayGiveBack(person.role, limit, amount, Number(given.rows[0]?.amount ?? 0))) {
      throw new ApiFailure('over_limit', 403);
    }
  }
}
