import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { members, memberSessions } from '../db/generated/schema.js';
import type { MemberCaller } from './caller.js';

export type MemberSessionKind = 'setup' | 'member';

// A card stays open on the phone for half a year; the first-login step only for a few minutes.
const LASTS_MS: Record<MemberSessionKind, number> = {
  member: 180 * 24 * 60 * 60 * 1000,
  setup: 15 * 60 * 1000,
};

export interface NewMemberSession {
  shopId: string;
  token: string;
  maxAgeMs: number;
}

function hashOf(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

/**
 * Phones logged in with a PIN (T216). Each login opens one card at one shop: the cookie holds a random
 * token, the table only its SHA-256, and RLS keeps the lookup inside the shop of the request.
 */
@Injectable()
export class MemberSessions {
  constructor(@Inject(Db) private readonly db: Db) {}

  /** The member this phone is logged in as at the transaction's shop, or null. */
  async memberId(caller: MemberCaller, kind: MemberSessionKind = 'member'): Promise<string | null> {
    const token = caller.cards.get(this.db.shopId);
    if (!token) return null;
    const [row] = await this.db.tx
      .select({ memberId: memberSessions.memberId })
      .from(memberSessions)
      .innerJoin(
        members,
        and(
          eq(members.tenantId, memberSessions.tenantId),
          eq(members.id, memberSessions.memberId),
          isNull(members.erasedAt),
        ),
      )
      .where(
        and(
          eq(memberSessions.tenantId, this.db.shopId),
          eq(memberSessions.tokenHash, hashOf(token)),
          eq(memberSessions.kind, kind),
          gt(memberSessions.expiresAt, new Date().toISOString()),
        ),
      );
    return row?.memberId ?? null;
  }

  async start(memberId: string, kind: MemberSessionKind): Promise<NewMemberSession> {
    const token = randomBytes(32).toString('base64url');
    const maxAgeMs = LASTS_MS[kind];
    await this.db.tx.insert(memberSessions).values({
      tenantId: this.db.shopId,
      memberId,
      kind,
      tokenHash: hashOf(token),
      expiresAt: new Date(Date.now() + maxAgeMs).toISOString(),
    });
    return { shopId: this.db.shopId, token, maxAgeMs };
  }

  /** Every phone logged in to this card with a PIN: a new PIN or Remove member signs them out. */
  async endAllOf(memberId: string): Promise<void> {
    await this.db.tx
      .delete(memberSessions)
      .where(
        and(eq(memberSessions.tenantId, this.db.shopId), eq(memberSessions.memberId, memberId)),
      );
  }

  /** Sign out on this phone: its logins at every shop end. Runs its own transactions. */
  async endOnPhone(caller: MemberCaller): Promise<void> {
    for (const [shopId, token] of caller.cards) {
      await this.db.run({ userId: null, shopId, role: 'api' }, () =>
        this.db.tx
          .delete(memberSessions)
          .where(
            and(eq(memberSessions.tenantId, shopId), eq(memberSessions.tokenHash, hashOf(token))),
          ),
      );
    }
  }
}
