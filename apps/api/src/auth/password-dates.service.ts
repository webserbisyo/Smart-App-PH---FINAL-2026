import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { profiles } from '../db/generated/schema.js';

/**
 * When a person chose a password (T215). Supabase gives an account made by email code a random password nobody
 * knows, so only we can say. The date is written after proof: they set one, or just logged in with one. A
 * login by email code is never proof.
 */
@Injectable()
export class PasswordDates {
  private readonly logger = new Logger('PasswordDates');

  constructor(@Inject(Db) private readonly db: Db) {}

  /** Keeps the first date. Never fails a login or a saved password: the next password login writes it. */
  async mark(userId: string): Promise<void> {
    try {
      await this.as(userId, async () => {
        await this.db.tx
          .update(profiles)
          .set({ passwordSetAt: sql`now()` })
          .where(and(eq(profiles.id, userId), isNull(profiles.passwordSetAt)));
      });
    } catch (error) {
      // The name only: the details could carry the person's data (rule 12).
      this.logger.warn(`Password date not saved: ${error instanceof Error ? error.name : 'error'}`);
    }
  }

  async isSet(userId: string): Promise<boolean> {
    return this.as(userId, async () => {
      const [row] = await this.db.tx
        .select({ at: profiles.passwordSetAt })
        .from(profiles)
        .where(eq(profiles.id, userId));
      return Boolean(row?.at);
    });
  }

  // The login routes open no transaction of their own.
  private as<T>(userId: string, work: () => Promise<T>): Promise<T> {
    return this.db.run({ userId, shopId: null, role: 'api' }, work);
  }
}
