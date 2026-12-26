import { Inject, Injectable } from '@nestjs/common';
import {
  addMemberWords,
  normalisePhPhone,
  type AddMemberInput,
  type EditMemberInput,
  type MemberDetail,
  type PinSettings,
  type StarterPin,
} from '@smartapp/core';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { consents, members, shopSettings, tenants } from '../db/generated/schema.js';
import { uuidOrNull } from '../orders/order-book.js';
import { MemberAccounts, type MemberRow } from './member-accounts.js';
import { MemberPins } from './member-pins.service.js';
import { OwnerMembersService } from './owner-members.service.js';
import { StampLedger } from './stamp-ledger.js';

// The customer told the shop yes at the counter; the member agrees to the terms themselves on first login.
const SHOP_ADDED_VERSION = 'shop-added-2026-12';

/** Members the shop adds by hand (T216): the card, its starter PIN, later fixes, and the shop's PIN settings. */
@Injectable()
export class MemberCardsService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(MemberAccounts) private readonly accounts: MemberAccounts,
    @Inject(MemberPins) private readonly pins: MemberPins,
    @Inject(StampLedger) private readonly ledger: StampLedger,
    @Inject(OwnerMembersService) private readonly owner: OwnerMembersService,
  ) {}

  /**
   * Makes the card and its starter PIN. A number already on a card asks first (`member_phone_shared`: a family
   * may share one), an email never opens two cards. A double tap waits on the lock, then asks too.
   */
  async add(input: AddMemberInput): Promise<StarterPin> {
    this.pins.needVault();
    const shopId = this.db.shopId;
    const phone = this.phoneOf(input.phone);
    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`member-add:${shopId}`}, 0))`,
    );
    if (!input.sharedPhoneOk) {
      const [same] = await this.db.tx
        .select({ id: members.id })
        .from(members)
        .where(
          and(eq(members.tenantId, shopId), eq(members.phone, phone), isNull(members.erasedAt)),
        )
        .limit(1);
      if (same) throw new ApiFailure('member_phone_shared', 409);
    }
    const email = await this.freeEmail(input.email, null);
    const [shop] = await this.db.tx
      .select({ slug: tenants.slug })
      .from(tenants)
      .where(eq(tenants.id, shopId));
    const [member] = await this.db.tx
      .insert(members)
      .values({
        tenantId: shopId,
        name: input.name.trim(),
        phone,
        email,
        memberCode: await this.accounts.newCode(shop?.slug ?? ''),
      })
      .returning();
    if (!member) throw new ApiFailure('unknown', 500);
    await this.db.tx.insert(consents).values({
      tenantId: shopId,
      memberId: member.id,
      kind: 'privacy',
      version: SHOP_ADDED_VERSION,
    });
    await this.pins.log(member.id, 'added', 'shop');
    if (input.stamps > 0) {
      await this.ledger.add({
        memberId: member.id,
        kind: 'given',
        delta: input.stamps,
        reasonCategory: 'other',
        privateNote: addMemberWords.stampsNote,
        byUserId: this.db.scope.userId,
      });
    }
    return this.withStarter(member.id);
  }

  /** The shop fixes a name, number or email. An email the member logs in with is theirs to change. */
  async edit(memberId: string, input: EditMemberInput): Promise<MemberDetail> {
    const member = await this.memberOf(memberId);
    const phone = this.phoneOf(input.phone);
    const email = input.email?.trim().toLowerCase() ?? null;
    if (member.userId && email !== member.email) throw new ApiFailure('member_email_linked', 409);
    await this.pins.saveDetails(
      member,
      { name: input.name.trim(), phone, email: await this.freeEmail(email, member.id) },
      'shop',
    );
    return this.owner.getMember(member.id);
  }

  async newStarterPin(memberId: string): Promise<StarterPin> {
    const member = await this.memberOf(memberId);
    const made = await this.withStarter(member.id, true);
    return made;
  }

  getSettings(): Promise<PinSettings> {
    return this.pins.settings();
  }

  /** For members added from now on; PINs already set keep working. */
  async saveSettings(next: PinSettings): Promise<PinSettings> {
    await this.db.tx
      .update(shopSettings)
      .set({ memberPinLength: next.length, starterPin: next.sharedPin })
      .where(eq(shopSettings.tenantId, this.db.shopId));
    return this.pins.settings();
  }

  private async withStarter(memberId: string, log = false): Promise<StarterPin> {
    const { pin, until } = await this.pins.giveStarter(memberId);
    if (log) await this.pins.log(memberId, 'starter_pin', 'shop');
    return { member: await this.owner.getMember(memberId), pin, until };
  }

  private phoneOf(typed: string): string {
    const phone = normalisePhPhone(typed);
    if (!phone.ok) {
      throw new ApiFailure('invalid_input', 422, { phone: [addMemberWords.phoneInvalid] });
    }
    return phone.e164;
  }

  private async freeEmail(typed: string | null, exceptId: string | null): Promise<string | null> {
    const email = typed?.trim().toLowerCase() ?? '';
    if (!email) return null;
    const [taken] = await this.db.tx
      .select({ id: members.id })
      .from(members)
      .where(
        and(
          eq(members.tenantId, this.db.shopId),
          eq(members.email, email),
          exceptId ? ne(members.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    if (taken) throw new ApiFailure('member_email_taken', 409);
    return email;
  }

  private async memberOf(memberId: string): Promise<MemberRow> {
    const id = uuidOrNull(memberId);
    const member = id ? await this.accounts.byId(id) : null;
    if (!member || member.erasedAt) throw notFound();
    return member;
  }
}
