import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNotNull, isNull, lte } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { cashShifts } from '../db/generated/schema.js';

/**
 * The shop's open cash drawer (T232). Whoever moves cash holds its row (for share) until the commit; closing takes it
 * alone (for update). So cash is either in the count or in the next drawer, never lost between the two.
 */
@Injectable()
export class OpenDrawer {
  constructor(@Inject(Db) private readonly db: Db) {}

  /** Null when none is open: a sale is never refused for it. */
  async hold(): Promise<{ id: string; openedAt: string } | null> {
    const open = and(eq(cashShifts.tenantId, this.db.shopId), isNull(cashShifts.closedAt));
    // Again when the one we saw was closed while we waited for it: the next person's may be open by then.
    for (let tries = 0; tries < 3; tries += 1) {
      const [seen] = await this.db.tx.select({ id: cashShifts.id }).from(cashShifts).where(open);
      if (!seen) return null;
      const [held] = await this.db.tx
        .select({ id: cashShifts.id, openedAt: cashShifts.openedAt })
        .from(cashShifts)
        .where(and(open, eq(cashShifts.id, seen.id)))
        .for('share');
      if (held) return held;
    }
    return null;
  }

  /** The drawer that was open at that moment and is counted by now: for a sale made without internet that comes later. */
  async closedAt(at: string): Promise<string | null> {
    const [row] = await this.db.tx
      .select({ id: cashShifts.id })
      .from(cashShifts)
      .where(
        and(
          eq(cashShifts.tenantId, this.db.shopId),
          isNotNull(cashShifts.closedAt),
          lte(cashShifts.openedAt, at),
          gt(cashShifts.closedAt, at),
        ),
      )
      .orderBy(desc(cashShifts.openedAt))
      .limit(1);
    return row?.id ?? null;
  }
}
