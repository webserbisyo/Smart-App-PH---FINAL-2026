import { Inject, Injectable } from '@nestjs/common';
import {
  earnsStamp,
  pointsBack,
  pointsFor,
  periodEnd,
  periodStart,
  type LoyaltyUnit,
  type ManualReason,
  type PublicStampCard,
} from '@smartapp/core';
import { and, eq, sql } from 'drizzle-orm';
import { ApiFailure } from '../common/api-failure.js';
import { Actors } from '../activity/actors.js';
import { Db } from '../db/db.service.js';
import { stampEntries } from '../db/generated/schema.js';

/** The kinds a stored entry may have (LEDGER_KINDS without `pending`, which is counted from open orders). */
export type StoredKind =
  | 'welcome'
  | 'earned'
  | 'used'
  | 'claimed'
  | 'returned'
  | 'reversed'
  | 'given'
  | 'removed'
  | 'undone';

export interface NewEntry {
  memberId: string;
  kind: StoredKind;
  delta: number;
  orderId?: string | null;
  claimId?: string | null;
  undoesId?: string | null;
  reasonCategory?: ManualReason | null;
  privateNote?: string | null;
  clientKey?: string | null;
  // Done by hand at the counter: the entry says who. Stamps an order earns by itself have nobody.
  byHand?: boolean;
  // What `delta` was worked out in. When the shop changed over in the meantime, nothing is written.
  unit?: LoyaltyUnit;
}

/** What earning a stamp for an order did: the member's balance after it, or why it did not earn. */
export type EarnResult =
  | { earned: true; memberId: string; balance: number; added: number }
  | { earned: false; memberId: string | null };

/** What the shop counts right now, and what one stamp is worth in points (T240). */
export interface LoyaltyRate {
  unit: LoyaltyUnit;
  pesosPerPoint: number;
  perStamp: number;
}

/**
 * The stamp history (database step 6): append-only, the balance is the sum of the deltas. Every change locks
 * the member first (`lock_stamp_balance`), so two changes at once queue up and the balance never goes below
 * zero. Each order earns once and uses a reward once (unique indexes); mistakes get a new entry.
 *
 * A shop counts stamps or points (T240). Changing over locks every member first, so the unit read after a member's
 * lock stays true until the commit.
 */
@Injectable()
export class StampLedger {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Actors) private readonly actors: Actors,
  ) {}

  /** The member's balance, with the member row held until the commit. */
  async lock(memberId: string): Promise<number> {
    const result = await this.db.tx.execute<{ balance: number }>(
      sql`select private.lock_stamp_balance(${memberId}::uuid) as balance`,
    );
    return Number(result.rows[0]?.balance ?? 0);
  }

  /**
   * What the shop counts now. Read it after `lock`. The card is held against changing over until the commit, which
   * also covers a member who joined a moment ago; a limited prize can still go out meanwhile.
   */
  async rate(): Promise<LoyaltyRate> {
    const result = await this.db.tx.execute<{
      unit: string;
      pesos: number | null;
      rate: number;
    }>(sql`
      select unit, pesos_per_point as pesos, points_per_stamp as rate from public.stamp_cards
      where tenant_id = ${this.db.shopId} for key share`);
    const card = result.rows[0];
    return {
      unit: card?.unit === 'point' ? 'point' : 'stamp',
      pesosPerPoint: Number(card?.pesos ?? 1),
      perStamp: Number(card?.rate ?? 1),
    };
  }

  /** Stamps in what the shop counts now: a welcome stamp or a tap at the counter is worth `perStamp` points. */
  async worth(stamps: number): Promise<{ delta: number; unit: LoyaltyUnit }> {
    const { unit, perStamp } = await this.rate();
    return { delta: unit === 'point' ? stamps * perStamp : stamps, unit };
  }

  /** Adds one entry after the lock; a change that would go below zero is `stamps_insufficient`. */
  async add(entry: NewEntry, balance?: number): Promise<{ id: string; balance: number }> {
    const before = balance ?? (await this.lock(entry.memberId));
    const after = before + entry.delta;
    if (after < 0) throw new ApiFailure('stamps_insufficient', 409);
    const { unit } = await this.rate();
    if (entry.unit && entry.unit !== unit) throw new ApiFailure('reward_unavailable', 409);
    const who = entry.byHand ? this.actors.login() : null;
    const [row] = await this.db.tx
      .insert(stampEntries)
      .values({
        tenantId: this.db.shopId,
        memberId: entry.memberId,
        kind: entry.kind,
        delta: entry.delta,
        unit,
        orderId: entry.orderId ?? null,
        claimId: entry.claimId ?? null,
        undoesId: entry.undoesId ?? null,
        reasonCategory: entry.reasonCategory ?? null,
        privateNote: entry.privateNote ?? null,
        clientKey: entry.clientKey ?? null,
        byUserId: who?.userId ?? null,
        staffId: who?.staffId ?? null,
      })
      .returning({ id: stampEntries.id });
    if (!row) throw new ApiFailure('unknown', 500);
    return { id: row.id, balance: after };
  }

  /**
   * A finished order's stamp (S20): the member on the order, an On card, the subtotal at the card's minimum
   * and under the period's cap. Points (T240) have no minimum and no cap: they count what was really paid for the
   * items. Once per order: a second call (Undo, then Complete again) adds nothing.
   */
  async earnForOrder(
    order: { id: string; memberId: string | null; subtotal: number; discount: number },
    card: PublicStampCard,
    now: Date,
  ): Promise<EarnResult> {
    const memberId = order.memberId;
    if (!memberId || card.status !== 'on') return { earned: false, memberId };
    const balance = await this.lock(memberId);
    const [already] = await this.db.tx
      .select({ id: stampEntries.id })
      .from(stampEntries)
      .where(
        and(
          eq(stampEntries.tenantId, this.db.shopId),
          eq(stampEntries.orderId, order.id),
          eq(stampEntries.kind, 'earned'),
        ),
      );
    if (already) return { earned: false, memberId };
    const rate = await this.rate();
    if (rate.unit === 'point') {
      const delta = pointsFor(rate, order.subtotal - order.discount);
      if (delta === 0) return { earned: false, memberId };
      const added = await this.add(
        { memberId, kind: 'earned', delta, orderId: order.id, unit: 'point' },
        balance,
      );
      return { earned: true, memberId, balance: added.balance, added: delta };
    }
    // The period the sale belongs to (decision 7A): `now` is the sale time. An offline sale sent late counts
    // by when it was sold; every other stamp by when it was given, as before.
    const period = card.rule.period;
    const from = period ? periodStart(period, now) : new Date(0).toISOString();
    const until = period ? periodEnd(period, now) : '9999-12-31T00:00:00.000Z';
    const counted = await this.db.tx.execute<{ n: number }>(sql`
      select count(*)::int as n
      from public.stamp_entries e
      left join public.orders o on o.tenant_id = e.tenant_id and o.id = e.order_id
      where e.tenant_id = ${this.db.shopId} and e.member_id = ${memberId}::uuid and e.kind = 'earned'
        and (case when o.origin = 'offline' then o.placed_at else e.created_at end) >= ${from}::timestamptz
        and (case when o.origin = 'offline' then o.placed_at else e.created_at end) < ${until}::timestamptz
        and not exists (select 1 from public.stamp_entries r
          where r.order_id = e.order_id and r.kind = 'reversed')`);
    const count = counted.rows[0];
    if (!earnsStamp(card.rule, order.subtotal, Number(count?.n ?? 0)).earns) {
      return { earned: false, memberId };
    }
    const added = await this.add(
      { memberId, kind: 'earned', delta: 1, orderId: order.id, unit: 'stamp' },
      balance,
    );
    return { earned: true, memberId, balance: added.balance, added: 1 };
  }

  /**
   * The reward an order used comes back when the order is cancelled or expires (once). True when a stamp card's prize
   * came back, so its limited piece does too.
   */
  async giveBackUsed(orderId: string): Promise<boolean> {
    const open = async () => {
      const rows = await this.db.tx.execute<{ member_id: string; unit: string; owed: number }>(sql`
        select e.member_id, min(e.unit) filter (where e.kind = 'used') as unit,
          case when count(*) filter (where e.kind = 'returned') > 0 then 0
            else coalesce(sum(-e.delta) filter (where e.kind = 'used'), 0) end::int as owed
        from public.stamp_entries e
        where e.tenant_id = ${this.db.shopId} and e.order_id = ${orderId}::uuid
          and e.kind in ('used', 'returned')
        group by e.member_id`);
      return rows.rows.find((r) => Number(r.owed) > 0);
    };
    const first = await open();
    if (!first) return false;
    const balance = await this.lock(first.member_id);
    // Read again behind the lock: somebody else may have given it back while this one waited.
    const used = await open();
    if (!used) return false;
    const { unit, perStamp } = await this.rate();
    const owed = Number(used.owed);
    // Used in stamps, back in points (or the other way): the shop changed over while the order was open.
    const delta =
      used.unit === unit ? owed : unit === 'point' ? owed * perStamp : Math.ceil(owed / perStamp);
    await this.add({ memberId: used.member_id, kind: 'returned', delta, orderId }, balance);
    return used.unit === 'stamp';
  }

  /**
   * Items of a finished order came back, so what it earned goes too (T230). A stamp goes once, when the whole order
   * came back, and only if it is still there. Points go in the same share as the money, as many as are left: a card
   * never goes below zero.
   */
  async takeBackEarned(orderId: string, whole: boolean): Promise<void> {
    const [earned] = await this.db.tx
      .select({
        memberId: stampEntries.memberId,
        delta: stampEntries.delta,
        unit: stampEntries.unit,
      })
      .from(stampEntries)
      .where(
        and(
          eq(stampEntries.tenantId, this.db.shopId),
          eq(stampEntries.orderId, orderId),
          eq(stampEntries.kind, 'earned'),
        ),
      );
    if (!earned) return;
    const { memberId } = earned;
    const balance = await this.lock(memberId);
    const { unit, perStamp } = await this.rate();
    if (unit === 'stamp') {
      // Points of an order from before the shop went back to stamps stay: they are part of a rounded stamp now.
      if (!whole || earned.unit !== 'stamp' || balance < earned.delta) return;
      const back = { memberId, kind: 'reversed', delta: -earned.delta, orderId } as const;
      await this.add(back, balance);
      return;
    }
    const total = earned.unit === 'point' ? earned.delta : earned.delta * perStamp;
    const money = await this.db.tx.execute<{ paid: number; back: number; taken: number }>(sql`
      select o.subtotal - o.discount as paid,
        (select coalesce(sum(p.amount), 0) from public.order_payments p
          where p.tenant_id = o.tenant_id and p.order_id = o.id and p.kind = 'give_back' and p.return_id is not null)::int as back,
        (select coalesce(sum(case e.unit when 'point' then -e.delta else -e.delta * ${perStamp}::int end), 0)
          from public.stamp_entries e
          where e.tenant_id = o.tenant_id and e.order_id = o.id and e.kind = 'reversed')::int as taken
      from public.orders o where o.tenant_id = ${this.db.shopId} and o.id = ${orderId}::uuid`);
    const row = money.rows[0];
    if (!row) return;
    const due = whole ? total : pointsBack(total, Number(row.paid), Number(row.back));
    const delta = Math.min(due - Number(row.taken), balance);
    if (delta > 0) await this.add({ memberId, kind: 'reversed', delta: -delta, orderId }, balance);
  }
}
