import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LedgerKindEnum,
  ManualReasonEnum,
  MemberAccountSchema,
  memberQrUrl,
  goalOf,
  LoyaltyUnitEnum,
  ordersEarning,
  OwnerAvatarSchema,
  pointsFor,
  RewardClaimSchema,
  unitOf,
  ClaimStatusEnum,
  type MemberAccount,
  type PublicStampCard,
  type RewardClaim,
  CustomerAddressSchema,
  type CustomerAddress,
} from '@smartapp/core';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { MemberCaller } from '../auth/caller.js';
import { MemberSessions } from '../auth/member-sessions.js';
import { Db } from '../db/db.service.js';
import { memberAddresses, members, rewardClaims } from '../db/generated/schema.js';

export type MemberRow = typeof members.$inferSelect;

// Statuses an order is still moving through (its stamp is "on the way").
const OPEN = ['placed', 'preparing', 'ready', 'out_for_delivery'] as const;

function iso(value: string): string {
  return new Date(value).toISOString();
}

/**
 * One member as their own phone sees them (`MemberAccount`): the balance is the sum of the stamp history, the
 * pending stamps are their open orders that will earn one, and the history hides a counter change and its
 * Undo (T58). Read in the request's transaction, so RLS keeps it to the shop.
 */
@Injectable()
export class MemberAccounts {
  // The dashboard the prize QR opens: staging's on staging, the live one on live (T151).
  private readonly dashboardUrl: string | undefined;

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(MemberSessions) private readonly sessions: MemberSessions,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.dashboardUrl = config.get<string>('DASHBOARD_URL')?.replace(/\/+$/, '');
  }

  /** The member on this phone at the transaction's shop: a card opened with a PIN (T216), else the email login's. */
  async current(caller: MemberCaller): Promise<MemberRow | null> {
    const id = await this.sessions.memberId(caller);
    if (id) return this.byId(id);
    return caller.user ? this.byUser(caller.user.id) : null;
  }

  /** The shop's member for a signed-in account, or null (never a removed member). */
  async byUser(userId: string): Promise<MemberRow | null> {
    const [row] = await this.db.tx
      .select()
      .from(members)
      .where(
        and(
          eq(members.tenantId, this.db.shopId),
          eq(members.userId, userId),
          isNull(members.erasedAt),
        ),
      );
    return row ?? null;
  }

  async byId(memberId: string): Promise<MemberRow | null> {
    const [row] = await this.db.tx
      .select()
      .from(members)
      .where(and(eq(members.tenantId, this.db.shopId), eq(members.id, memberId)));
    return row ?? null;
  }

  /** A name tag that is free in this shop: two letters of the shop's link and four digits ("KS-4100"). */
  async newCode(slug: string): Promise<string> {
    const letters = (slug.replace(/[^a-z]/g, '').slice(0, 2) || 'mb').toUpperCase().padEnd(2, 'X');
    for (let attempt = 0; attempt < 20; attempt++) {
      const digits = attempt < 10 ? randomInt(1000, 10000) : randomInt(100000, 1000000);
      const code = `${letters}-${digits}`;
      const taken = await this.db.tx.execute(sql`
        select 1 from public.members
        where tenant_id = ${this.db.shopId}
          and (member_code_norm = ${`${letters}${digits}`} or member_code_digits = ${String(digits)})`);
      if (taken.rows.length === 0) return code;
    }
    throw new Error('No free member code.');
  }

  /** The member's balance (no lock: for reads). */
  async balance(memberId: string): Promise<number> {
    const result = await this.db.tx.execute<{ n: number }>(sql`
      select coalesce(sum(delta), 0)::int as n from public.stamp_entries
      where tenant_id = ${this.db.shopId} and member_id = ${memberId}::uuid`);
    return Number(result.rows[0]?.n ?? 0);
  }

  async account(member: MemberRow, card: PublicStampCard): Promise<MemberAccount> {
    const shopId = this.db.shopId;
    const entries = await this.db.tx.execute<{
      id: string;
      kind: string;
      delta: number;
      unit: string;
      reason_category: string | null;
      undoes_id: string | null;
      order_no: number | null;
      created_at: string;
    }>(sql`
      select e.id, e.kind, e.delta, e.unit, e.reason_category, e.undoes_id, o.order_no, e.created_at
      from public.stamp_entries e
      left join public.orders o on o.tenant_id = e.tenant_id and o.id = e.order_id
      where e.tenant_id = ${shopId} and e.member_id = ${member.id}
      order by e.created_at desc, e.id desc`);
    const undone = new Set(entries.rows.flatMap((e) => (e.undoes_id ? [e.undoes_id] : [])));
    const balance = entries.rows.reduce((sum, e) => sum + Number(e.delta), 0);

    const open =
      card.status === 'on'
        ? (
            await this.db.tx.execute<{
              order_no: number;
              placed_at: string;
              due_at: string;
              paid: number;
            }>(sql`
            select o.order_no, o.placed_at, o.due_at, o.subtotal - o.discount as paid from public.orders o
            where o.tenant_id = ${shopId} and o.member_id = ${member.id}
              and o.status in (${sql.join(
                OPEN.map((s) => sql`${s}`),
                sql`, `,
              )})
              and o.subtotal >= ${card.points ? 0 : card.rule.minOrderTotal}
              and not exists (
                select 1 from public.stamp_entries e
                where e.tenant_id = o.tenant_id and e.order_id = o.id and e.kind = 'earned')
            order by o.placed_at desc`)
          ).rows
        : [];

    // Only the ones the card's limit still lets through ("1 a day"), so the card never promises more (T199).
    // Points have no limit: each order brings its own.
    const pending = ordersEarning(
      card.points ? { maxEarned: null, period: null } : card.rule,
      open
        .map((o) => ({
          orderNo: Number(o.order_no),
          placedAt: iso(o.placed_at),
          dueAt: iso(o.due_at),
          earns: card.points ? pointsFor(card.points, Number(o.paid)) : 1,
        }))
        .filter((o) => o.earns > 0),
      entries.rows.filter((e) => e.kind === 'earned').map((e) => iso(e.created_at)),
      new Date(),
    );

    const history = [
      ...entries.rows
        .filter((e) => e.kind !== 'undone' && !undone.has(e.id))
        .map((e) => ({
          kind: LedgerKindEnum.parse(e.kind),
          delta: Number(e.delta),
          unit: LoyaltyUnitEnum.parse(e.unit),
          reasonCategory: e.reason_category ? ManualReasonEnum.parse(e.reason_category) : null,
          orderNo: e.order_no === null ? null : Number(e.order_no),
          at: iso(e.created_at),
        })),
      ...pending.map((o) => ({
        kind: 'pending' as const,
        delta: o.earns,
        unit: unitOf(card),
        reasonCategory: null,
        orderNo: o.orderNo,
        at: o.placedAt,
      })),
    ].sort((a, b) => b.at.localeCompare(a.at));

    const avatar = OwnerAvatarSchema.safeParse(member.avatar);
    return MemberAccountSchema.parse({
      name: member.name,
      phone: member.phone ?? '',
      email: member.email,
      balance: Math.max(0, balance),
      pendingStamps: pending.reduce((sum, o) => sum + o.earns, 0),
      rewardReady: card.status !== 'off' && balance >= goalOf(card),
      memberCode: member.memberCode,
      joinedAt: iso(member.joinedAt),
      history,
      claims: await this.claims(member.id),
      avatar: avatar.success ? avatar.data : null,
      // The welcome stamp waits for notifications (T141); one per member, ever (unique index).
      welcomeWaiting:
        card.status === 'on' &&
        card.rule.welcomeStamps > 0 &&
        !entries.rows.some((e) => e.kind === 'welcome'),
      addresses: await this.addresses(member.id),
    });
  }

  /** Saved delivery addresses, oldest first. */
  async addresses(memberId: string): Promise<CustomerAddress[]> {
    const rows = await this.db.tx
      .select()
      .from(memberAddresses)
      .where(
        and(eq(memberAddresses.tenantId, this.db.shopId), eq(memberAddresses.memberId, memberId)),
      )
      .orderBy(asc(memberAddresses.createdAt));
    return rows.map((a) =>
      CustomerAddressSchema.parse({
        id: a.id,
        label: a.label,
        addressLine: a.addressLine,
        houseNo: a.houseNo,
        floor: a.floor,
        landmark: a.landmark,
        spot: a.lat !== null && a.lng !== null ? { lat: a.lat, lng: a.lng } : null,
        zoneId: a.zoneId,
        isDefault: a.isDefault,
      }),
    );
  }

  async claims(memberId: string): Promise<RewardClaim[]> {
    const rows = await this.db.tx
      .select({
        code: rewardClaims.code,
        status: rewardClaims.status,
        title: rewardClaims.title,
        createdAt: rewardClaims.createdAt,
      })
      .from(rewardClaims)
      .where(and(eq(rewardClaims.tenantId, this.db.shopId), eq(rewardClaims.memberId, memberId)))
      .orderBy(desc(rewardClaims.createdAt));
    return rows.map((c) =>
      RewardClaimSchema.parse({
        code: c.code,
        status: ClaimStatusEnum.parse(c.status),
        // Member and prize QR both open /m/<code> (M13).
        qrUrl: memberQrUrl(c.code, this.dashboardUrl),
        title: c.title,
        createdAt: iso(c.createdAt),
      }),
    );
  }
}
