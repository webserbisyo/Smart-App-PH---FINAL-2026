import { Inject, Injectable, Logger } from '@nestjs/common';
import { emailDay } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db, type TxScope } from '../db/db.service.js';

const ADMIN: TxScope = { userId: null, shopId: null, role: 'admin' };

/**
 * The daily email count (T139), against Resend's free 100 a UTC day. Every email the API sends through Resend
 * and every login code it asks Supabase Auth to send adds 1. Inside a request's transaction the count is
 * written once that commits; a failed count is only logged, it never stops an email.
 */
@Injectable()
export class EmailCounter {
  private readonly logger = new Logger('EmailCount');

  constructor(@Inject(Db) private readonly db: Db) {}

  async add(now: Date = new Date()): Promise<void> {
    if (this.db.inTransaction()) {
      this.db.afterCommit(() => this.write(now));
      return;
    }
    await this.write(now);
  }

  /** Emails sent on the UTC day of `now`. Inside a transaction the caller must be the admin role. */
  async sentOn(now: Date = new Date()): Promise<number> {
    const read = async () => {
      const result = await this.db.tx.execute(
        sql`select sent from public.email_sends where day = ${emailDay(now)}::date`,
      );
      return z.array(z.object({ sent: z.number() })).parse(result.rows)[0]?.sent ?? 0;
    };
    return this.db.inTransaction() ? read() : this.db.run(ADMIN, read);
  }

  private async write(now: Date): Promise<void> {
    try {
      await this.db.run(ADMIN, async () => {
        await this.db.tx.execute(sql`
          insert into public.email_sends (day, sent) values (${emailDay(now)}::date, 1)
          on conflict (day) do update set sent = public.email_sends.sent + 1, updated_at = now()`);
      });
    } catch (error) {
      this.logger.warn(`Email not counted: ${error instanceof Error ? error.name : 'error'}`);
    }
  }
}
