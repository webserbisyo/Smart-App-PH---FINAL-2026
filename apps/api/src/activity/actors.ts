import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Db } from '../db/db.service.js';

/** The columns that say who did something in the shop. */
export type ActorColumns = { by: 'staff'; staffId: string } | { by: 'support'; staffId: null };

/** The same on tables that know a login or a person of the team (T227), never both. */
export interface LoginColumns {
  userId: string | null;
  staffId: string | null;
}

/** Who is acting in this request (T226): the shop's owner, one of the team (T227), or Smart App PH in help mode. */
@Injectable()
export class Actors {
  constructor(@Inject(Db) private readonly db: Db) {}

  async current(): Promise<ActorColumns> {
    if (this.db.helping) return { by: 'support', staffId: null };
    const staff = this.db.staff;
    if (staff) return { by: 'staff', staffId: staff.id };
    return { by: 'staff', staffId: await this.ownerId() };
  }

  /** The owner's own row in the team; the database makes it the first time it is needed. */
  async ownerId(): Promise<string> {
    const result = await this.db.tx.execute<{ id: string | null }>(
      sql`select private.owner_staff_id() as id`,
    );
    const id = result.rows[0]?.id;
    if (!id) throw new Error('This shop has no owner row.');
    return id;
  }

  login(): LoginColumns {
    const staff = this.db.staff;
    return staff
      ? { userId: null, staffId: staff.id }
      : { userId: this.db.scope.userId, staffId: null };
  }

  /** The same for a step of an order, where the shop's own people are 'shop'. */
  async onOrder(): Promise<{ by: 'shop' | 'support'; staffId: string | null }> {
    const who = await this.current();
    return who.by === 'staff' ? { by: 'shop', staffId: who.staffId } : who;
  }
}
