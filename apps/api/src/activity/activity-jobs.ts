import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { planEmailWords, SEND_TO_KEEP_DAYS } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../db/db.service.js';
import { FounderAlert } from '../email/founder-alert.js';
import { JobsService } from '../jobs/jobs.service.js';

// How far back each night looks. Every order is looked at 35 times before it falls out.
const CHECK_DAYS = 35;
export const LOG_KEEP_MONTHS = 12;
const CountSchema = z.array(z.object({ n: z.coerce.number() }));

/**
 * The nightly look at every shop's money (T226), at a quiet hour, as app_admin:
 * - 3:50 AM Manila: an order's paid and refunded amounts must equal its payment rows. Money taken by an older
 *   copy of the API while a new one went live has no row yet; it is copied. Anything still different is a bug,
 *   so the founder gets an email. Only a count is logged, never an order or a customer.
 * - 3:55 AM Manila: activity lines older than a year are deleted, and the number a customer left for money we owed
 *   them (T230) 30 days after it was sent or refused.
 */
@Injectable()
export class ActivityJobs {
  private readonly logger = new Logger('ActivityJobs');

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(JobsService) private readonly jobs: JobsService,
    @Inject(FounderAlert) private readonly alert: FounderAlert,
  ) {}

  @Cron('50 3 * * *', { name: 'order-payments', timeZone: 'Asia/Manila' })
  async checkPayments(now: Date = new Date()): Promise<{ copied: number; different: number }> {
    let copied = 0;
    let different = 0;
    await this.jobs.runLocked('order-payments', async () => {
      const since = sql`now() - make_interval(days => ${CHECK_DAYS})`;
      const copy = await this.db.tx.execute(sql`select private.copy_order_payments(${since}) as n`);
      copied = CountSchema.parse(copy.rows)[0]?.n ?? 0;
      const left = await this.db.tx.execute(
        sql`select count(*) as n from private.order_payment_differences(${since})`,
      );
      different = CountSchema.parse(left.rows)[0]?.n ?? 0;
    });
    if (copied > 0) this.logger.warn(`Copied ${copied} payments that had no row`);
    if (different > 0) {
      this.logger.error(`${different} orders do not match their payments`);
      await this.alert.send('Payments check', planEmailWords.paymentsCheck, different, now);
    }
    return { copied, different };
  }

  /** Every stock count must be the sum of its moves (T235). 3:52 AM Manila; a difference is a bug, never the shop's. */
  @Cron('52 3 * * *', { name: 'stock-counts', timeZone: 'Asia/Manila' })
  async checkStock(now: Date = new Date()): Promise<{ different: number }> {
    let different = 0;
    await this.jobs.runLocked('stock-counts', async () => {
      const off = await this.db.tx.execute(
        sql`select count(*) as n from private.stock_differences()`,
      );
      different = CountSchema.parse(off.rows)[0]?.n ?? 0;
    });
    if (different > 0) {
      this.logger.error(`${different} stock counts do not match their moves`);
      await this.alert.send('Stock check', planEmailWords.stockCheck, different, now);
    }
    return { different };
  }

  @Cron('55 3 * * *', { name: 'shop-log-old', timeZone: 'Asia/Manila' })
  async removeOldLines(): Promise<void> {
    await this.jobs.runLocked('shop-log-old', async () => {
      await this.db.tx.execute(
        sql`delete from public.shop_log where at < now() - make_interval(months => ${LOG_KEEP_MONTHS})`,
      );
      await this.db.tx.execute(sql`
        update public.asks set send_to = null
        where send_to is not null and state <> 'waiting'
          and answered_at < now() - make_interval(days => ${SEND_TO_KEEP_DAYS})`);
    });
  }
}
