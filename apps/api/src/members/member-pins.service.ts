import { Inject, Injectable } from '@nestjs/common';
import {
  countPinTry,
  MemberChangeByEnum,
  MemberChangeEnum,
  normaliseMemberCode,
  normalisePhPhone,
  PinLengthSchema,
  pinProblem,
  STARTER_PIN_DAYS,
  takeBackPinTry,
  words,
  type MemberChange,
  type MemberChangeBy,
  type MemberDetail,
  type PinLength,
  type PinLoginInput,
  type PinLoginResult,
  type PinSetupInput,
  type PinTries,
} from '@smartapp/core';
import { and, asc, desc, eq, isNull, or, sql } from 'drizzle-orm';
import type { MemberCaller } from '../auth/caller.js';
import { MemberSessions, type NewMemberSession } from '../auth/member-sessions.js';
import { ApiFailure, notSignedIn } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import {
  consents,
  memberChanges,
  memberPins,
  members,
  shopSettings,
} from '../db/generated/schema.js';
import { ShopReader } from '../public/shop-reader.js';
import { MemberAccounts, type MemberRow } from './member-accounts.js';
import { Actors } from '../activity/actors.js';
import { PinVault } from '../auth/pin-vault.js';

const DAY_MS = 86_400_000;
// Cards on one shared number that a PIN is checked against; a bigger family uses the member code.
const SHARED_CARDS = 6;

type PinRow = typeof memberPins.$inferSelect;

interface Candidate {
  member: { id: string; name: string; phone: string | null };
  pin: PinRow;
}

function triesOf(pin: PinRow): PinTries {
  return {
    fails: pin.fails,
    lockedUntil: pin.lockedUntil,
    dayFails: pin.dayFails,
    failsOn: pin.failsOn,
    offAt: pin.offAt,
  };
}

/**
 * Members' PINs (T216, plan approved 2026-12-26). A PIN belongs to one card at one shop. The shop hands out a
 * starter PIN that ends after 14 days and only opens "set your own PIN"; the member's own PIN is never shown
 * to anyone. Every failed login answers the same (rule 12): whether the number is unknown, the PIN is wrong,
 * waiting, off or ended.
 */
@Injectable()
export class MemberPins {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(PinVault) private readonly vault: PinVault,
    @Inject(MemberSessions) private readonly sessions: MemberSessions,
    @Inject(MemberAccounts) private readonly accounts: MemberAccounts,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(Actors) private readonly actors: Actors,
  ) {}

  /** Throws when this server has no PIN secret yet: nothing about PINs works without it. */
  needVault(): void {
    if (!this.vault.ready) throw new ApiFailure('pin_unavailable', 503);
  }

  // ---- Logging in ------------------------------------------------------------------------------

  /**
   * Runs its own transactions: the try is counted and committed before the PIN is checked, so a failed login
   * keeps its count, many tries at once never get past the limit, and no connection waits on the slow hash.
   */
  async login(
    slug: string,
    input: PinLoginInput,
  ): Promise<{ result: PinLoginResult; session: NewMemberSession }> {
    this.needVault();
    const scope = { userId: null, shopId: null, role: 'api' } as const;
    const { shopId, open } = await this.db.run(scope, async () => ({
      shopId: await this.shops.enterShop(slug),
      open: await this.takeTries(input.who),
    }));

    const right: Candidate[] = [];
    for (const c of open) {
      if (await this.vault.matches(shopId, c.member.id, input.pin, c.pin.pinHash)) right.push(c);
    }
    if (open.length === 0) await this.vault.pretend();
    const [card] = right;
    if (!card) throw new ApiFailure('pin_login_failed', 401);

    const rightIds = new Set(right.map((c) => c.member.id));
    const done = await this.db.run({ ...scope, shopId }, async () => {
      for (const c of open) await this.takeBack(c.member.id, rightIds.has(c.member.id));
      if (right.length > 1) return null;
      // The PIN changed while it was being checked (a reset at the counter): it no longer opens the card.
      const [now] = await this.db.tx
        .select({ pinHash: memberPins.pinHash })
        .from(memberPins)
        .where(this.pinOf(card.member.id));
      if (now?.pinHash !== card.pin.pinHash) throw new ApiFailure('pin_login_failed', 401);
      const setup = card.pin.kind === 'starter';
      const session = await this.sessions.start(card.member.id, setup ? 'setup' : 'member');
      const result: PinLoginResult = setup
        ? {
            step: 'setup',
            name: card.member.name,
            phone: card.member.phone ?? '',
            pinLength: await this.pinLength(),
          }
        : { step: 'in' };
      return { result, session };
    });
    if (!done) throw new ApiFailure('pin_needs_code', 409);
    return done;
  }

  /** First login with a starter PIN: the member checks their details, agrees and sets their own PIN. */
  async setUp(slug: string, caller: MemberCaller, input: PinSetupInput) {
    this.needVault();
    await this.shops.enterShop(slug);
    const memberId = await this.sessions.memberId(caller, 'setup');
    const member = memberId ? await this.accounts.byId(memberId) : null;
    if (!member) throw notSignedIn();
    const [starter] = await this.db.tx
      .select()
      .from(memberPins)
      .where(this.pinOf(member.id))
      .for('update');
    if (!starter || starter.kind !== 'starter') throw notSignedIn();

    const phone = normalisePhPhone(input.phone);
    if (!phone.ok) throw new ApiFailure('invalid_input', 422, { phone: [words.shop.phoneInvalid] });
    const problem = pinProblem(input.pin, await this.pinLength());
    if (problem === 'length') throw new ApiFailure('invalid_input', 422);
    if (
      problem === 'easy' ||
      (await this.vault.matches(this.db.shopId, member.id, input.pin, starter.pinHash))
    ) {
      throw new ApiFailure('pin_too_easy', 422);
    }

    const name = input.name.trim();
    const saved = await this.saveDetails(member, { name, phone: phone.e164 }, 'member');
    await this.setPin(member.id, 'own', input.pin);
    await this.log(member.id, 'own_pin', 'member');
    await this.db.tx.insert(consents).values([
      {
        tenantId: this.db.shopId,
        memberId: member.id,
        kind: 'terms',
        version: MEMBER_TERMS_VERSION,
      },
      {
        tenantId: this.db.shopId,
        memberId: member.id,
        kind: 'privacy',
        version: MEMBER_TERMS_VERSION,
      },
    ]);
    const session = await this.sessions.start(member.id, 'member');
    return {
      account: await this.accounts.account(saved, await this.shops.stampCard()),
      session,
    };
  }

  // ---- The member's own changes (T217) ----------------------------------------------------------

  /** Whether the member has a PIN of their own that is not off. */
  async hasOwn(memberId: string): Promise<boolean> {
    const [pin] = await this.db.tx
      .select({ kind: memberPins.kind, offAt: memberPins.offAt })
      .from(memberPins)
      .where(this.pinOf(memberId));
    return this.vault.ready && pin?.kind === 'own' && pin.offAt === null;
  }

  /** Checks a logged-in member's own PIN with the same limits as Log in. Runs its own transactions. */
  async proveOwn(shopId: string, memberId: string, typed: string): Promise<boolean> {
    this.needVault();
    const scope = { userId: null, shopId, role: 'api' } as const;
    const pinHash = await this.db.run(scope, async () => {
      const [pin] = await this.db.tx
        .select()
        .from(memberPins)
        .where(this.pinOf(memberId))
        .for('update');
      const next = pin?.kind === 'own' ? countPinTry(triesOf(pin), new Date()) : null;
      if (!pin || !next) return null;
      await this.db.tx.update(memberPins).set(next).where(this.pinOf(memberId));
      return pin.pinHash;
    });
    if (!pinHash || !(await this.vault.matches(shopId, memberId, typed, pinHash))) return false;
    await this.db.run(scope, () => this.takeBack(memberId, true));
    return true;
  }

  /** The member's own new PIN: every phone logged in with the old one is signed out, this one stays. */
  async changeOwn(memberId: string, pin: string): Promise<NewMemberSession> {
    this.needVault();
    const problem = pinProblem(pin, await this.pinLength());
    if (problem === 'length') throw new ApiFailure('invalid_input', 422);
    if (problem === 'easy') throw new ApiFailure('pin_too_easy', 422);
    await this.setPin(memberId, 'own', pin);
    await this.log(memberId, 'own_pin', 'member');
    return this.sessions.start(memberId, 'member');
  }

  // ---- The shop's side -------------------------------------------------------------------------

  async pinLength(): Promise<PinLength> {
    return (await this.settings()).length;
  }

  async settings(): Promise<{ length: PinLength; sharedPin: string | null }> {
    const [row] = await this.db.tx
      .select({ length: shopSettings.memberPinLength, sharedPin: shopSettings.starterPin })
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    return { length: PinLengthSchema.parse(row?.length ?? 4), sharedPin: row?.sharedPin ?? null };
  }

  /** A new starter PIN: the old PIN stops, and phones logged in with it are signed out. */
  async giveStarter(memberId: string): Promise<{ pin: string; until: string }> {
    this.needVault();
    const { length, sharedPin } = await this.settings();
    const pin = sharedPin ?? this.vault.random(length);
    const until = await this.setPin(memberId, 'starter', pin);
    return { pin, until: until ?? '' };
  }

  /** What the member panel shows: the PIN's state and who changed the card. */
  async about(member: MemberRow): Promise<Pick<MemberDetail, 'pin' | 'emailLinked' | 'changes'>> {
    const [pin] = await this.db.tx.select().from(memberPins).where(this.pinOf(member.id));
    const changes = await this.db.tx
      .select({
        what: memberChanges.what,
        by: memberChanges.byKind,
        at: memberChanges.createdAt,
      })
      .from(memberChanges)
      .where(and(eq(memberChanges.tenantId, this.db.shopId), eq(memberChanges.memberId, member.id)))
      .orderBy(desc(memberChanges.createdAt), desc(memberChanges.id))
      .limit(10);
    const ended = Boolean(pin?.expiresAt && new Date(pin.expiresAt) <= new Date());
    return {
      pin: {
        state: !pin
          ? 'none'
          : pin.offAt
            ? 'off'
            : pin.kind === 'own'
              ? 'own'
              : ended
                ? 'expired'
                : 'starter',
        until: pin?.expiresAt ? new Date(pin.expiresAt).toISOString() : null,
      },
      emailLinked: member.userId !== null,
      changes: changes.map((c) => ({
        what: MemberChangeEnum.parse(c.what),
        by: MemberChangeByEnum.parse(c.by),
        at: new Date(c.at).toISOString(),
      })),
    };
  }

  /** Saves what changed and writes who changed it; the values themselves are never logged. */
  async saveDetails(
    member: MemberRow,
    next: { name: string; phone: string; email?: string | null },
    by: MemberChangeBy,
  ): Promise<MemberRow> {
    const changed: MemberChange[] = [];
    if (next.name !== member.name) changed.push('name');
    if (next.phone !== member.phone) changed.push('phone');
    if (next.email !== undefined && next.email !== member.email) changed.push('email');
    if (changed.length === 0) return member;
    const [saved] = await this.db.tx
      .update(members)
      .set({
        name: next.name,
        phone: next.phone,
        ...(next.email !== undefined ? { email: next.email } : {}),
        updatedAt: sql`now()`,
      })
      .where(and(eq(members.tenantId, this.db.shopId), eq(members.id, member.id)))
      .returning();
    if (!saved) throw new ApiFailure('unknown', 500);
    for (const what of changed) await this.log(member.id, what, by);
    return saved;
  }

  async log(memberId: string, what: MemberChange, by: MemberChangeBy): Promise<void> {
    const who = by === 'shop' ? this.actors.login() : null;
    await this.db.tx.insert(memberChanges).values({
      tenantId: this.db.shopId,
      memberId,
      what,
      byKind: by,
      byUserId: who?.userId ?? null,
      staffId: who?.staffId ?? null,
    });
  }

  /** Remove member: no PIN and no logged-in phone stays behind. */
  async forget(memberId: string): Promise<void> {
    await this.sessions.endAllOf(memberId);
    await this.db.tx.delete(memberPins).where(this.pinOf(memberId));
  }

  // ---- Inside ----------------------------------------------------------------------------------

  private pinOf(memberId: string) {
    return and(eq(memberPins.tenantId, this.db.shopId), eq(memberPins.memberId, memberId));
  }

  /** The cards this number or code may open now, each with this try already counted. */
  private async takeTries(who: string): Promise<Candidate[]> {
    const phone = normalisePhPhone(who);
    const code = normaliseMemberCode(who);
    if (!phone.ok && code.length < 4) return [];
    const now = new Date();
    const found = await this.db.tx
      .select({
        member: { id: members.id, name: members.name, phone: members.phone },
        pin: memberPins,
      })
      .from(memberPins)
      .innerJoin(
        members,
        and(eq(members.tenantId, memberPins.tenantId), eq(members.id, memberPins.memberId)),
      )
      .where(
        and(
          eq(memberPins.tenantId, this.db.shopId),
          isNull(members.erasedAt),
          phone.ok
            ? eq(members.phone, phone.e164)
            : or(
                eq(members.memberCodeNorm, code),
                /^\d+$/.test(code) ? eq(members.memberCodeDigits, code) : undefined,
              ),
        ),
      )
      .orderBy(asc(members.id))
      .limit(SHARED_CARDS)
      .for('update', { of: memberPins });
    const open: Candidate[] = [];
    for (const c of found) {
      if (c.pin.expiresAt && new Date(c.pin.expiresAt) <= now) continue;
      const next = countPinTry(triesOf(c.pin), now);
      if (!next) continue;
      await this.db.tx.update(memberPins).set(next).where(this.pinOf(c.member.id));
      open.push(c);
    }
    return open;
  }

  private async takeBack(memberId: string, right: boolean): Promise<void> {
    const [pin] = await this.db.tx
      .select()
      .from(memberPins)
      .where(this.pinOf(memberId))
      .for('update');
    if (!pin) return;
    await this.db.tx
      .update(memberPins)
      .set(takeBackPinTry(triesOf(pin), right))
      .where(this.pinOf(memberId));
  }

  /** Puts a PIN on the card and signs out every phone logged in with the old one. */
  private async setPin(
    memberId: string,
    kind: 'starter' | 'own',
    pin: string,
  ): Promise<string | null> {
    const until =
      kind === 'starter' ? new Date(Date.now() + STARTER_PIN_DAYS * DAY_MS).toISOString() : null;
    const values = {
      kind,
      pinHash: await this.vault.hash(this.db.shopId, memberId, pin),
      setAt: new Date().toISOString(),
      expiresAt: until,
      fails: 0,
      lockedUntil: null,
      dayFails: 0,
      failsOn: null,
      offAt: null,
    };
    await this.db.tx
      .insert(memberPins)
      .values({ memberId, tenantId: this.db.shopId, ...values })
      .onConflictDoUpdate({ target: memberPins.memberId, set: values });
    await this.sessions.endAllOf(memberId);
    return until;
  }
}

// What "By joining you agree…" points at (Data Privacy Act record). Bump when the words change.
export const MEMBER_TERMS_VERSION = '2026-11';
