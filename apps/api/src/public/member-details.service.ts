import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  memberEmailChangedWords,
  normalisePhPhone,
  words,
  type MemberAccount,
  type MemberProof,
  type MyDetailsInput,
  type MyEmailInput,
  type MyLogin,
  type MyPinInput,
} from '@smartapp/core';
import { and, eq, ne, or, sql } from 'drizzle-orm';
import { AUTH_PROVIDER, type AuthProvider, type ClientInfo } from '../auth/auth-provider.js';
import type { MemberCaller } from '../auth/caller.js';
import { MemberSessions, type NewMemberSession } from '../auth/member-sessions.js';
import { ApiFailure, notSignedIn } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { members, tenants } from '../db/generated/schema.js';
import { EmailSender } from '../email/email-sender.js';
import { escapeHtml } from '../email/escape-html.js';
import { MemberAccounts, type MemberRow } from '../members/member-accounts.js';
import { MemberPins } from '../members/member-pins.service.js';
import { ShopReader } from './shop-reader.js';

// An email code typed to log in this long ago still counts, so "Forgot PIN" asks for one code, not two.
const FRESH_CODE_MS = 15 * 60_000;

interface Mine {
  shopId: string;
  member: MemberRow;
}

/**
 * Account › Edit details (T217): a member changes their own card at one shop. The name saves as it is; a new
 * mobile or PIN needs the member's PIN or a code from the email on the card; a new email needs the code sent
 * to it, and the old one gets a notice. The change stays at this shop: the same person's cards elsewhere
 * belong to those shops.
 */
@Injectable()
export class MemberDetails {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(MemberAccounts) private readonly accounts: MemberAccounts,
    @Inject(MemberPins) private readonly pins: MemberPins,
    @Inject(MemberSessions) private readonly sessions: MemberSessions,
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(EmailSender) private readonly email: EmailSender,
  ) {}

  /** What the page asks for before it saves a mobile or PIN. */
  async login(slug: string, caller: MemberCaller): Promise<MyLogin> {
    await this.shops.enterShop(slug);
    const member = await this.accounts.current(caller);
    if (!member) throw notSignedIn();
    return {
      hasPin: await this.pins.hasOwn(member.id),
      pinLength: await this.pins.pinLength(),
      confirmed: freshCode(caller, member),
    };
  }

  async save(
    slug: string,
    caller: MemberCaller,
    input: MyDetailsInput,
    client: ClientInfo,
  ): Promise<MemberAccount> {
    const mine = await this.mine(slug, caller);
    const phone = normalisePhPhone(input.phone);
    if (!phone.ok) throw new ApiFailure('invalid_input', 422, { phone: [words.shop.phoneInvalid] });
    if (phone.e164 !== mine.member.phone) await this.prove(mine, caller, input.proof, client);
    return this.asMine(mine, async (member) => {
      const saved = await this.pins.saveDetails(
        member,
        { name: input.name, phone: phone.e164 },
        'member',
      );
      return this.accounts.account(saved, await this.shops.stampCard());
    });
  }

  async savePin(
    slug: string,
    caller: MemberCaller,
    input: MyPinInput,
    client: ClientInfo,
  ): Promise<NewMemberSession> {
    this.pins.needVault();
    const mine = await this.mine(slug, caller);
    await this.prove(mine, caller, input.proof, client);
    return this.asMine(mine, (member) => this.pins.changeOwn(member.id, input.pin));
  }

  /**
   * The code proves the new email is theirs, so the card is now that email's login. This phone gets the
   * card's own session: an email login on it, which may still open cards at other shops, is left alone.
   */
  async saveEmail(
    slug: string,
    caller: MemberCaller,
    input: MyEmailInput,
    client: ClientInfo,
  ): Promise<{ account: MemberAccount; session: NewMemberSession }> {
    const mine = await this.mine(slug, caller);
    const email = input.email.trim().toLowerCase();
    const userId = await this.checkCode(email, input.code, client);
    return this.asMine(mine, async (member) => {
      const [taken] = await this.db.tx
        .select({ id: members.id })
        .from(members)
        .where(
          and(
            eq(members.tenantId, this.db.shopId),
            ne(members.id, member.id),
            or(eq(members.email, email), eq(members.userId, userId)),
          ),
        );
      if (taken) throw new ApiFailure('member_email_taken', 409);
      await this.pins.saveDetails(
        member,
        { name: member.name, phone: member.phone ?? '', email },
        'member',
      );
      const [saved] = await this.db.tx
        .update(members)
        .set({ userId, updatedAt: sql`now()` })
        .where(and(eq(members.tenantId, this.db.shopId), eq(members.id, member.id)))
        .returning();
      if (!saved) throw new ApiFailure('unknown', 500);
      if (member.email && member.email !== email) await this.tellOldEmail(member.email);
      return {
        account: await this.accounts.account(saved, await this.shops.stampCard()),
        session: await this.sessions.start(member.id, 'member'),
      };
    });
  }

  // ---- Inside ----------------------------------------------------------------------------------

  private mine(slug: string, caller: MemberCaller): Promise<Mine> {
    return this.db.run({ userId: null, shopId: null, role: 'api' }, async () => {
      const shopId = await this.shops.enterShop(slug);
      const member = await this.accounts.current(caller);
      if (!member) throw notSignedIn();
      return { shopId, member };
    });
  }

  /** The change itself, on the card as it is now: a card removed meanwhile is signed out. */
  private asMine<T>({ shopId, member }: Mine, work: (now: MemberRow) => Promise<T>): Promise<T> {
    return this.db.run({ userId: null, shopId, role: 'api' }, async () => {
      const [now] = await this.db.tx
        .select()
        .from(members)
        .where(and(eq(members.tenantId, shopId), eq(members.id, member.id)))
        .for('update');
      if (!now || now.erasedAt) throw notSignedIn();
      return work(now);
    });
  }

  private async prove(
    { shopId, member }: Mine,
    caller: MemberCaller,
    proof: MemberProof | null,
    client: ClientInfo,
  ): Promise<void> {
    if (!proof) {
      if (freshCode(caller, member)) return;
      throw new ApiFailure('confirm_needed', 409);
    }
    if ('pin' in proof) {
      if (await this.pins.proveOwn(shopId, member.id, proof.pin)) return;
      throw new ApiFailure('pin_wrong', 422);
    }
    if (!member.email) throw new ApiFailure('invalid_code', 422);
    await this.checkCode(member.email, proof.code, client);
  }

  /** Whose code it is. The login it opens is closed at once: only the proof is needed. */
  private async checkCode(email: string, code: string, client: ClientInfo): Promise<string> {
    const session = await this.auth.verifySignupCode(email, code, client);
    await this.auth.signOut(session.accessToken, 'local').catch(() => undefined);
    return session.user.id;
  }

  /** Sent once the change is saved. It never holds up or undoes the change. */
  private async tellOldEmail(to: string): Promise<void> {
    const [shop] = await this.db.tx
      .select({ name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, this.db.shopId));
    const w = memberEmailChangedWords(shop?.name ?? 'the shop');
    this.db.afterCommit(async () => {
      await this.email.send(
        {
          to,
          subject: w.subject,
          text: w.lines.join('\n\n'),
          html: w.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join(''),
        },
        `member-email:${randomUUID()}`,
      );
    });
  }
}

/** Logged in here with a code from the card's own email a few minutes ago. */
function freshCode(caller: MemberCaller, member: MemberRow): boolean {
  const user = caller.user;
  if (!user?.codeAt || user.id !== member.userId) return false;
  return Date.now() - user.codeAt < FRESH_CODE_MS;
}
