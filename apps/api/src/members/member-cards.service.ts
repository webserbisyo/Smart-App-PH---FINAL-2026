import { Inject, Injectable } from '@nestjs/common';
import {
  addMemberWords,
  formatPhPhone,
  normalisePhPhone,
  type AddMemberInput,
  type AddMemberListInput,
  type AddMemberListResult,
  type CheckMemberListInput,
  type EditMemberInput,
  type ListedMember,
  type MemberDetail,
  type MemberListCheck,
  type PinSettings,
  type StarterPin,
} from '@smartapp/core';
import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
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
    // Stamps from an old paper card are free stamps: only the owner's email login gives them (T227).
    if (input.stamps > 0 && this.db.staff) throw new ApiFailure('email_login_needed', 403);
    const shopId = this.db.shopId;
    const phone = this.phoneOf(input.phone);
    await this.lockAdding();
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
    const member = await this.makeCard({
      name: input.name,
      phone,
      email,
      stamps: input.stamps,
      slug: await this.slug(),
    });
    return this.withStarter(member.id);
  }

  /** Who on a pasted list already has a card here, by number or email (T218). Saves nothing. */
  async checkList(input: CheckMemberListInput): Promise<MemberListCheck> {
    const people = input.people.map((p) => contactOf(p));
    const cards = await this.cardsOf(people);
    return {
      members: people.flatMap((p, index) => {
        const name = cards.phones.get(p.phone) ?? (p.email ? cards.emails.get(p.email) : undefined);
        return name === undefined ? [] : [{ index, name }];
      }),
    };
  }

  /**
   * One batch of a list: a card and a starter PIN each. A number or email that already has a card is skipped,
   * never doubled, so sending a batch again after a lost answer is safe. A family's second card is made with
   * Add member, where the owner sees whose number it is.
   */
  async addList(input: AddMemberListInput): Promise<AddMemberListResult> {
    this.pins.needVault();
    await this.lockAdding();
    const cards = await this.cardsOf(input.people.map((p) => contactOf(p)));
    const slug = await this.slug();
    const added: ListedMember[] = [];
    for (const person of input.people) {
      const phone = this.phoneOf(person.phone);
      const email = contactOf(person).email;
      if (cards.phones.has(phone) || (email && cards.emails.has(email))) continue;
      const member = await this.makeCard({ ...person, phone, email, slug });
      cards.phones.set(phone, member.name);
      if (email) cards.emails.set(email, member.name);
      const { pin, until } = await this.pins.giveStarter(member.id);
      added.push({
        id: member.id,
        name: member.name,
        phone: formatPhPhone(phone),
        memberCode: member.memberCode,
        pin,
        until,
      });
    }
    return { added, skipped: input.people.length - added.length };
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

  // One add at a time per shop, so two taps or two owners never open two cards for one number.
  private async lockAdding(): Promise<void> {
    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`member-add:${this.db.shopId}`}, 0))`,
    );
  }

  private async slug(): Promise<string> {
    const [shop] = await this.db.tx
      .select({ slug: tenants.slug })
      .from(tenants)
      .where(eq(tenants.id, this.db.shopId));
    return shop?.slug ?? '';
  }

  /** The card, the shop's word that the customer agreed, and the stamps from their old card. */
  private async makeCard(person: {
    name: string;
    phone: string;
    email: string | null;
    stamps: number;
    slug: string;
  }): Promise<MemberRow> {
    const shopId = this.db.shopId;
    const [member] = await this.db.tx
      .insert(members)
      .values({
        tenantId: shopId,
        name: person.name.trim(),
        phone: person.phone,
        email: person.email,
        memberCode: await this.accounts.newCode(person.slug),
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
    if (person.stamps > 0) {
      await this.ledger.add({
        memberId: member.id,
        kind: 'given',
        ...(await this.ledger.worth(person.stamps)),
        reasonCategory: 'other',
        privateNote: addMemberWords.stampsNote,
        byHand: true,
      });
    }
    return member;
  }

  /** The names on cards that already use one of these numbers or emails. */
  private async cardsOf(people: readonly { phone: string; email: string | null }[]) {
    const emails = people.flatMap((p) => (p.email ? [p.email] : []));
    const found = await this.db.tx
      .select({ name: members.name, phone: members.phone, email: members.email })
      .from(members)
      .where(
        and(
          eq(members.tenantId, this.db.shopId),
          isNull(members.erasedAt),
          or(
            inArray(
              members.phone,
              people.map((p) => p.phone),
            ),
            emails.length > 0 ? inArray(members.email, emails) : undefined,
          ),
        ),
      );
    return {
      phones: new Map(found.flatMap((m) => (m.phone ? [[m.phone, m.name] as const] : []))),
      emails: new Map(found.flatMap((m) => (m.email ? [[m.email, m.name] as const] : []))),
    };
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

/** A number and email the way cards keep them. A wrong number stays as typed: it matches no card. */
function contactOf(person: { phone: string; email: string | null }) {
  const phone = normalisePhPhone(person.phone);
  return {
    phone: phone.ok ? phone.e164 : person.phone,
    email: person.email?.trim().toLowerCase() || null,
  };
}
