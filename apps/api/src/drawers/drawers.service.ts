import { Inject, Injectable } from '@nestjs/common';
import {
  AskStateEnum,
  askStatus,
  closesForOthers,
  mayLook,
  needsLook,
  type CountDrawerInput,
  type CountedDrawer,
  type DrawerDetail,
  type DrawerMoveInput,
  type MyDrawer,
} from '@smartapp/core';
import { and, eq, sql } from 'drizzle-orm';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { asks, cashMoves, cashShifts } from '../db/generated/schema.js';
import { GiveBackLimit } from '../orders/give-back-limit.js';
import { OpenDrawer } from '../orders/open-drawer.js';
import { uuidOrNull } from '../orders/order-book.js';
import { DrawerReader } from './drawer-reader.js';

type ShiftRow = typeof cashShifts.$inferSelect;

/**
 * The cash drawer (T232): one open for each shop, from a count to a count. Whoever counts never hears how much should
 * be inside or which way it was off, not even through a refused cash-out: that would tell them what to type.
 */
@Injectable()
export class DrawersService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(DrawerReader) private readonly reader: DrawerReader,
    @Inject(OpenDrawer) private readonly drawer: OpenDrawer,
    @Inject(GiveBackLimit) private readonly limit: GiveBackLimit,
  ) {}

  /** The count at the start. Two people at once: the second one gets `drawer_open`. */
  async open(opening: number): Promise<MyDrawer> {
    await this.start(await this.reader.me(), opening);
    return this.reader.mine();
  }

  /**
   * The count at the end. The first one that is not the same is kept and asked again, once for each drawer; the next one
   * closes it. Taking over closes it and opens the next one with the same cash, so no peso is between two people.
   */
  async count(id: string, input: CountDrawerInput): Promise<CountedDrawer> {
    const row = await this.lock(id);
    const me = await this.reader.me();
    const mine = row.openedBy === me;
    if (!mine && !input.takeOver && !closesForOthers(this.reader.role())) {
      throw new ApiFailure('not_allowed', 403);
    }
    const exact = input.counted === (await this.reader.shouldBe(row.id));
    if (!exact && row.firstCount === null) {
      await this.save(row.id, { firstCount: input.counted });
      return { result: 'again', streak: 0 };
    }
    await this.close(row.id, me, input.counted);
    if (input.takeOver && !mine) await this.start(me, input.counted);
    return {
      result: exact ? 'exact' : 'off',
      streak: await this.reader.streakOf(row.openedBy),
    };
  }

  /** Cash out for something else than an order, or cash in. More than a cashier may take alone needs a yes (T230). */
  async move(id: string, input: DrawerMoveInput): Promise<MyDrawer> {
    const row = await this.find(id);
    if (input.kind === 'out') {
      if (input.askId === null) await this.limit.check(input.amount);
      else await this.useYes(input.askId, input);
    }
    const open = await this.drawer.hold();
    if (open?.id !== row.id) throw new ApiFailure('drawer_closed', 409);
    await this.db.tx.insert(cashMoves).values({
      tenantId: this.db.shopId,
      shiftId: row.id,
      kind: input.kind,
      why: input.why,
      note: input.note,
      amount: input.amount,
      staffId: await this.reader.me(),
      askId: input.kind === 'out' ? input.askId : null,
    });
    return this.reader.mine();
  }

  /** "I talked to them". Saying it twice changes nothing. */
  async looked(id: string): Promise<DrawerDetail> {
    const row = await this.lock(id, false);
    const me = await this.reader.me();
    const detail = await this.reader.detail(row.id);
    if (!needsLook(detail)) return detail;
    if (!mayLook(this.reader.role(), me, { by: row.openedBy, closedBy: row.closedBy })) {
      throw new ApiFailure('not_allowed', 403);
    }
    await this.save(row.id, { lookedBy: me, lookedAt: new Date().toISOString() });
    return this.reader.detail(row.id);
  }

  /** Somebody forgot to close it and the cash is not there to count any more. The owner sees that nobody counted. */
  async skip(id: string): Promise<DrawerDetail> {
    const row = await this.lock(id);
    await this.close(row.id, await this.reader.me(), null);
    return this.reader.detail(row.id);
  }

  // ---- Inside ----------------------------------------------------------------------------------

  private async start(me: string, opening: number): Promise<void> {
    const rows = await this.db.tx
      .insert(cashShifts)
      .values({ tenantId: this.db.shopId, openedBy: me, opening })
      .onConflictDoNothing()
      .returning({ id: cashShifts.id });
    if (rows.length === 0) throw new ApiFailure('drawer_open', 409);
  }

  private async close(id: string, me: string, counted: number | null): Promise<void> {
    await this.db.tx
      .update(cashShifts)
      // The database's own clock, like the row's opened_at.
      .set({ counted, closedBy: me, closedAt: sql`now()` })
      .where(this.is(id));
  }

  private async save(id: string, set: Partial<ShiftRow>): Promise<void> {
    await this.db.tx.update(cashShifts).set(set).where(this.is(id));
  }

  private is(id: string) {
    return and(eq(cashShifts.tenantId, this.db.shopId), eq(cashShifts.id, id));
  }

  private async find(id: string): Promise<ShiftRow> {
    const uuid = uuidOrNull(id);
    const [row] = uuid ? await this.db.tx.select().from(cashShifts).where(this.is(uuid)) : [];
    if (!row) throw notFound();
    return row;
  }

  /** The drawer, taken alone: nobody else counts it, and no cash goes in it, until the commit. */
  private async lock(id: string, open = true): Promise<ShiftRow> {
    const uuid = uuidOrNull(id);
    const [row] = uuid
      ? await this.db.tx.select().from(cashShifts).where(this.is(uuid)).for('update')
      : [];
    if (!row) throw notFound();
    if (open && row.closedAt !== null) throw new ApiFailure('drawer_closed', 409);
    return row;
  }

  /** The yes to exactly this: the same person, amount and reason, not too old and never used before. */
  private async useYes(
    askId: string,
    { amount, why, note }: { amount: number; why: string; note: string | null },
  ): Promise<void> {
    const mine = and(eq(asks.tenantId, this.db.shopId), eq(asks.id, askId));
    const [ask] = await this.db.tx.select().from(asks).where(mine).for('update');
    if (
      ask === undefined ||
      ask.cause !== 'cash_out' ||
      ask.askedBy !== this.db.staff?.id ||
      ask.amount !== amount ||
      ask.why !== why ||
      ask.reason !== note ||
      askStatus({ ...ask, state: AskStateEnum.parse(ask.state) }, new Date()) !== 'yes'
    ) {
      throw new ApiFailure('ask_ended', 409);
    }
    await this.db.tx.update(asks).set({ usedAt: new Date().toISOString() }).where(mine);
  }
}
