import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  addDays,
  manilaDate,
  manilaToDate,
  planCoversFrom,
  planCoversUntil,
  type AdminShopDetail,
  type TestPlanInput,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import type { ApiEnv } from '../env.js';
import { StorefrontCache } from '../public/pages-cache.service.js';
import { AdminReader } from './admin-reader.js';
import { AdminService } from './admin.service.js';
import { PlanJobs } from './plan-jobs.js';
import { PlanReader, type PlanBookRow } from './plan-reader.js';
import { testToolsAllowed } from './test-tools-env.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Billing Test tools (T140): move a test shop's plan dates to a state, add a waiting payment, or run today's
 * reminder for it now. Super Admin only, live test shops only, every step in the audit log. Approve, reject,
 * undo and void stay the real buttons.
 */
@Injectable()
export class TestToolsService {
  private readonly env: ApiEnv;

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(PlanReader) private readonly plans: PlanReader,
    @Inject(AdminReader) private readonly reader: AdminReader,
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(PlanJobs) private readonly jobs: PlanJobs,
    @Inject(StorefrontCache) private readonly cache: StorefrontCache,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.env = config.get<ApiEnv>('APP_ENV') ?? 'production';
  }

  async run(input: TestPlanInput): Promise<AdminShopDetail> {
    if (!testToolsAllowed(this.env)) throw notFound();
    const shopId = input.shopId;
    const book = await this.plans.book(shopId, true);
    if (!book.isTest || book.isDemo || book.stage !== 'live')
      throw new ApiFailure('invalid_transition', 409);
    const now = new Date();
    const today = manilaDate(now);

    switch (input.action) {
      case 'payment':
        await this.addPayment(shopId, now, book);
        break;
      case 'reminders':
        await this.jobs.remindOne(
          {
            id: shopId,
            trial_ends_at: book.trialEndsAt,
            paid_until: book.paidUntil,
            pending: await this.hasPending(shopId),
          },
          now,
        );
        break;
      case 'trial_ending':
        await this.setPlan(shopId, new Date(now.getTime() + 2 * DAY_MS).toISOString(), null);
        break;
      case 'due':
        await this.setPlan(shopId, null, addDays(today, 3));
        break;
      case 'overdue':
        await this.setPlan(shopId, null, addDays(today, -2));
        break;
      case 'grace_last':
        await this.setPlan(shopId, null, addDays(today, -7));
        break;
      case 'paused':
        await this.setPlan(shopId, null, addDays(today, -10));
        break;
      case 'held': {
        // Grace ended 2 days ago and the payment went in on its last day: open while it waits (T140).
        await this.setPlan(shopId, null, addDays(today, -9));
        const sent = manilaToDate(addDays(today, -2), '12:00');
        if (await this.hasPending(shopId))
          await this.db.tx.execute(sql`
            update public.plan_payments set created_at = ${sent.toISOString()}::timestamptz
            where tenant_id = ${shopId}::uuid and status = 'pending'`);
        else await this.addPayment(shopId, sent, { ...book, paidUntil: addDays(today, -9) });
        break;
      }
      case 'paid':
        await this.setPlan(shopId, null, addDays(today, 30));
        break;
    }
    await this.admin.audit(shopId, 'test.plan', input.action);
    await this.db.useShop(shopId);
    this.cache.slugsChanged([book.slug]);
    return this.reader.detail(shopId, false);
  }

  private async setPlan(
    shopId: string,
    trialEndsAt: string | null,
    paidUntil: string | null,
  ): Promise<void> {
    await this.db.tx.execute(sql`
      update public.tenants set trial_ends_at = ${trialEndsAt}::timestamptz, paid_until = ${paidUntil}::date,
        updated_at = now()
      where id = ${shopId}::uuid`);
  }

  private async hasPending(shopId: string): Promise<boolean> {
    const result = await this.db.tx.execute(sql`
      select 1 from public.plan_payments where tenant_id = ${shopId}::uuid and status = 'pending' limit 1`);
    return result.rows.length > 0;
  }

  /** A month's payment as if the owner sent it (no photo, a TEST reference), with its Billing line. */
  private async addPayment(
    shopId: string,
    at: Date,
    book: Pick<PlanBookRow, 'paidUntil' | 'trialEndsAt' | 'priceMonthly' | 'payFor'>,
  ): Promise<void> {
    if (await this.hasPending(shopId)) throw new ApiFailure('payment_not_pending', 409);
    const id = randomUUID();
    await this.db.tx.execute(sql`
      insert into public.plan_payments (id, tenant_id, months, amount, method, reference, tier, covers_from,
        covers_until, created_at)
      values (${id}::uuid, ${shopId}::uuid, 1, ${book.priceMonthly}, 'gcash',
        ${`TEST${id.slice(0, 8).toUpperCase()}`}, ${book.payFor},
        ${planCoversFrom(book, at)}::date, ${planCoversUntil(book.paidUntil, 1, at, book.trialEndsAt)}::date, ${at.toISOString()}::timestamptz)`);
    await this.db.tx.execute(sql`
      insert into public.billing_messages (tenant_id, "from", kind, payment_id, created_at)
      values (${shopId}::uuid, 'owner', 'payment', ${id}::uuid, ${at.toISOString()}::timestamptz)`);
  }
}
