import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Db } from '../db/db.service.js';

/** The columns that say who did something in the shop. */
export type ActorColumns = { by: 'staff'; staffId: string } | { by: 'support'; staffId: null };

/** Who is acting in this request (T226): the shop's owner, or Smart App PH in help mode. */
@Injectable()
export class Actors {
  constructor(@Inject(Db) private readonly db: Db) {}

  async current(): Promise<ActorColumns> {
    if (this.db.helping) return { by: 'support', staffId: null };
    const result = await this.db.tx.execute<{ id: string | null }>(
      sql`select private.owner_staff_id() as id`,
    );
    const id = result.rows[0]?.id;
    if (!id) throw new Error('This shop has no owner row.');
    return { by: 'staff', staffId: id };
  }

  /** The same for a step of an order, where the shop's own people are 'shop'. */
  async onOrder(): Promise<{ by: 'shop' | 'support'; staffId: string | null }> {
    const who = await this.current();
    return who.by === 'staff' ? { by: 'shop', staffId: who.staffId } : who;
  }
}
