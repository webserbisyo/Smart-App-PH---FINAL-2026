import { createHash, randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  MEMBER_ADDRESSES_MAX,
  normalisePhPhone,
  OwnerAvatarSchema,
  pushWords,
  words,
  type CustomerAddress,
  type MemberAccount,
  type OwnerAvatar,
  type RewardClaim,
  goalOf,
} from '@smartapp/core';
import { and, eq, sql } from 'drizzle-orm';
import type { MemberCaller } from '../auth/caller.js';
import { ApiFailure, notSignedIn } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import {
  consents,
  memberAddresses,
  members,
  pushSubscriptions,
  rewardClaims,
  stampEntries,
  tenants,
} from '../db/generated/schema.js';
import { MediaService } from '../media/media.service.js';
import { MemberAccounts, type MemberRow } from '../members/member-accounts.js';
import { MEMBER_TERMS_VERSION } from '../members/member-pins.service.js';
import { StampLedger } from '../members/stamp-ledger.js';
import { uuidOrNull } from '../orders/order-book.js';
import { platformOf, type PushSubscriptionInput } from '../push/push-endpoints.js';
import { pushMessage } from '../push/push-messages.js';
import { PushOutbox } from '../push/push-outbox.service.js';
import { PushSender } from '../push/push-sender.js';
import { PushSubscriptions } from '../push/push-subscriptions.service.js';
import { ShopReader } from './shop-reader.js';

const CLAIM_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// The welcome push lives an hour on the push service while the phone is off.
const WELCOME_TTL_SECONDS = 3600;

/**
 * The welcome entry's `client_key` (T141): one welcome stamp per phone per shop. The unique index on
 * (tenant_id, client_key) keeps it once even when two accounts try at the same moment; only a hash of the
 * push address is kept.
 */
export function welcomeKey(endpoint: string): string {
  return `welcome:${createHash('sha256').update(endpoint).digest('base64url')}`;
}

export interface JoinInput {
  name: string;
  phone: string;
  orderToken?: string | undefined;
  avatar?: OwnerAvatar | undefined;
}

/**
 * A member's own side of one shop (api.md "Storefront", launch phase 6): Join, their card and history, their
 * picture, saved addresses and prize claims. One sign-in works at every shop; each shop has its own `members`
 * row, made on Join. The shop comes from the link, the person from the member cookie, never from the body.
 */
@Injectable()
export class MembersService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(MemberAccounts) private readonly accounts: MemberAccounts,
    @Inject(StampLedger) private readonly ledger: StampLedger,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(PushSubscriptions) private readonly subscriptions: PushSubscriptions,
    @Inject(PushSender) private readonly sender: PushSender,
    @Inject(PushOutbox) private readonly outbox: PushOutbox,
  ) {}

  /**
   * Join (M3, P8): the same account joining again gets its card back; a family may share one phone number
   * (database.md, T120 Q2), so only the email finds a card the shop made before; an On card gives the welcome
   * stamp; guest orders join the card only by the receipt the phone has open or the same email, never by
   * phone alone.
   */
  async join(slug: string, caller: MemberCaller, input: JoinInput): Promise<MemberAccount> {
    const shopId = await this.shops.enterShop(slug);
    // This phone opened a card here with a PIN (T216): that is their card.
    const open = await this.accounts.current({ user: null, cards: caller.cards });
    if (open) return this.accounts.account(open, await this.shops.stampCard());
    const user = caller.user;
    if (!user?.email) throw notSignedIn();
    // Two taps at once wait here, so the second finds the first one's card.
    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`member:${shopId}:${user.id}`}, 0))`,
    );
    const card = await this.shops.stampCard();
    const existing = await this.accounts.byUser(user.id);
    if (existing) return this.accounts.account(existing, card);

    const phone = normalisePhPhone(input.phone);
    if (!phone.ok) {
      throw new ApiFailure('invalid_input', 422, { phone: [words.shop.phoneInvalid] });
    }
    const name = input.name.trim().slice(0, 80);
    if (!name) throw new ApiFailure('invalid_input', 422, { name: [words.join.nameRequired] });
    const email = user.email.trim().toLowerCase();
    const [taken] = await this.db.tx
      .select({ id: members.id, email: members.email, userId: members.userId })
      .from(members)
      .where(and(eq(members.tenantId, shopId), eq(members.email, email)));

    const picked = input.avatar ? await this.avatarOf(input.avatar) : null;
    let member: MemberRow | undefined;
    if (taken) {
      // A card the shop made with this email before (counter sign-up): this sign-in takes it.
      [member] = await this.db.tx
        .update(members)
        .set({ userId: user.id, name, phone: phone.e164, updatedAt: sql`now()` })
        .where(and(eq(members.tenantId, shopId), eq(members.id, taken.id)))
        .returning();
    } else {
      [member] = await this.db.tx
        .insert(members)
        .values({
          tenantId: shopId,
          userId: user.id,
          email,
          name,
          phone: phone.e164,
          memberCode: await this.accounts.newCode(slug),
          avatar: picked?.avatar ?? null,
          avatarMediaId: picked?.mediaId ?? null,
        })
        .returning();
    }
    if (!member) throw new ApiFailure('unknown', 500);

    await this.db.tx.insert(consents).values([
      { tenantId: shopId, memberId: member.id, kind: 'terms', version: MEMBER_TERMS_VERSION },
      { tenantId: shopId, memberId: member.id, kind: 'privacy', version: MEMBER_TERMS_VERSION },
    ]);
    // The welcome stamp no longer comes with Join: it waits until notifications are on (T141, `welcome`).
    // A receipt link only adds a guest order when it was placed with the joiner's own phone (S7).
    const token = input.orderToken && input.orderToken.length <= 64 ? input.orderToken : null;
    await this.db.tx.execute(sql`
      update public.orders set member_id = ${member.id}::uuid
      where tenant_id = ${shopId} and member_id is null
        and (lower(customer_email) = ${email}
          or (token = ${token} and customer_phone = ${phone.e164}))`);
    return this.accounts.account(member, card);
  }

  /**
   * The welcome stamp (T141): this phone's notifications are on, proven by a real push the phone's push service
   * accepts ("Your welcome stamp is in"). Once per member and once per phone; the phone is marked as the
   * member's either way, so their stamp and order pushes reach it. The stamp also needs the phone's shop news
   * yes, ticked by the customer (T145); turning notifications or news off later keeps the stamp. A member who
   * already has it gets their card back unchanged.
   */
  async welcome(
    slug: string,
    caller: MemberCaller,
    subscription: PushSubscriptionInput,
    news: boolean,
    userAgent: string | undefined,
  ): Promise<MemberAccount> {
    const shopId = await this.shops.enterShop(slug);
    const member = await this.accounts.current(caller);
    if (!member) {
      if (!caller.user) throw notSignedIn();
      throw new ApiFailure('not_found', 404);
    }
    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`member:${shopId}:${member.id}`}, 0))`,
    );
    const card = await this.shops.stampCard();
    const subscriptionId = await this.subscriptions.save(subscription, platformOf(userAgent), null);
    await this.subscriptions.linkMember(subscriptionId, member.id);
    if (news) await this.subscriptions.setNews(subscriptionId, true);
    const before = await this.accounts.account(member, card);
    if (!before.welcomeWaiting) return before;
    if (!news) throw new ApiFailure('welcome_needs_news', 409);

    const key = welcomeKey(subscription.endpoint);
    const [used] = await this.db.tx
      .select({ id: stampEntries.id })
      .from(stampEntries)
      .where(and(eq(stampEntries.tenantId, shopId), eq(stampEntries.clientKey, key)));
    if (used) throw new ApiFailure('welcome_phone_used', 409);

    const balance = await this.ledger.lock(member.id);
    const goal = goalOf(card);
    const welcome = await this.ledger.worth(card.rule.welcomeStamps);
    const [shop] = await this.db.tx
      .select({ name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, shopId));
    const message = pushMessage(
      {
        title: shop?.name ?? slug,
        body: card.points
          ? pushWords.welcomePoints(welcome.delta)
          : pushWords.welcome(Math.min(balance + welcome.delta, goal), goal),
        navigate: this.outbox.shopUrl(slug, `/${slug}/rewards`),
        tag: 'welcome',
      },
      this.outbox.shopPictures(slug),
    );
    const sent = await this.sender.send(
      {
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      JSON.stringify(message),
      { ttl: WELCOME_TTL_SECONDS, urgency: 'high', topic: null },
    );
    // The phone's push service did not take it: no stamp (a dropped address is cleaned up by the next send).
    if (sent !== 'sent') throw new ApiFailure('push_not_reached', 409);

    await this.ledger.add(
      { memberId: member.id, kind: 'welcome', ...welcome, clientKey: key },
      balance,
    );
    await this.db.tx
      .update(pushSubscriptions)
      .set({ lastOkAt: sql`now()`, failCount: 0 })
      .where(and(eq(pushSubscriptions.tenantId, shopId), eq(pushSubscriptions.id, subscriptionId)));
    return this.accounts.account(member, card);
  }

  /** The signed-in member's card here, or null (not signed in, or not a member of this shop). */
  async me(slug: string, caller: MemberCaller): Promise<MemberAccount | null> {
    await this.shops.enterShop(slug);
    const member = await this.accounts.current(caller);
    return member ? this.accounts.account(member, await this.shops.stampCard()) : null;
  }

  /** The member's picture (T95); null goes back to their first letter. */
  async saveAvatar(
    slug: string,
    caller: MemberCaller,
    avatar: OwnerAvatar | null,
  ): Promise<MemberAccount> {
    const member = await this.member(slug, caller);
    const picked = avatar ? await this.avatarOf(avatar) : null;
    const [saved] = await this.db.tx
      .update(members)
      .set({
        avatar: picked?.avatar ?? null,
        avatarMediaId: picked?.mediaId ?? null,
        updatedAt: sql`now()`,
      })
      .where(and(eq(members.tenantId, this.db.shopId), eq(members.id, member.id)))
      .returning();
    if (!saved) throw new ApiFailure('unknown', 500);
    return this.accounts.account(saved, await this.shops.stampCard());
  }

  async saveAddress(
    slug: string,
    caller: MemberCaller,
    address: CustomerAddress,
  ): Promise<CustomerAddress[]> {
    const member = await this.member(slug, caller);
    const values = {
      label: address.label.trim().slice(0, 30) || address.label.slice(0, 30),
      addressLine: address.addressLine.trim().slice(0, 160),
      houseNo: emptyToNull(address.houseNo),
      floor: emptyToNull(address.floor),
      landmark: emptyToNull(address.landmark),
      lat: address.spot?.lat ?? null,
      lng: address.spot?.lng ?? null,
      zoneId: uuidOrNull(address.zoneId ?? undefined),
      isDefault: address.isDefault,
    };
    // One at a time per member, so two phones never pass the limit or leave two defaults.
    await this.db.tx.execute(sql`
      select 1 from public.members where tenant_id = ${this.db.shopId} and id = ${member.id}::uuid for update`);
    if (address.isDefault) {
      await this.db.tx
        .update(memberAddresses)
        .set({ isDefault: false })
        .where(
          and(
            eq(memberAddresses.tenantId, this.db.shopId),
            eq(memberAddresses.memberId, member.id),
          ),
        );
    }
    const id = uuidOrNull(address.id);
    const updated = id
      ? await this.db.tx
          .update(memberAddresses)
          .set(values)
          .where(
            and(
              eq(memberAddresses.tenantId, this.db.shopId),
              eq(memberAddresses.memberId, member.id),
              eq(memberAddresses.id, id),
            ),
          )
          .returning({ id: memberAddresses.id })
      : [];
    if (updated.length === 0) {
      const list = await this.accounts.addresses(member.id);
      if (list.length >= MEMBER_ADDRESSES_MAX) throw new ApiFailure('invalid_input', 422);
      await this.db.tx
        .insert(memberAddresses)
        .values({ tenantId: this.db.shopId, memberId: member.id, ...values });
    }
    return this.accounts.addresses(member.id);
  }

  async removeAddress(
    slug: string,
    caller: MemberCaller,
    addressId: string,
  ): Promise<CustomerAddress[]> {
    const member = await this.member(slug, caller);
    const id = uuidOrNull(addressId);
    if (id) {
      await this.db.tx
        .delete(memberAddresses)
        .where(
          and(
            eq(memberAddresses.tenantId, this.db.shopId),
            eq(memberAddresses.memberId, member.id),
            eq(memberAddresses.id, id),
          ),
        );
    }
    return this.accounts.addresses(member.id);
  }

  /**
   * Claim a custom prize (M7, S26): the stamps go as one `claimed` entry and a limited prize loses one piece,
   * in one transaction, so two claims for the last piece can't both win. The counter checks the code or QR.
   */
  async claimReward(slug: string, caller: MemberCaller): Promise<RewardClaim> {
    const member = await this.member(slug, caller);
    const card = await this.shops.stampCard();
    // Paused stops new stamps only; a ready prize can still be claimed (M1).
    // Points prizes are used on an order, never handed over with a code (T240).
    if (card.points || card.status === 'off' || card.reward.kind !== 'custom') {
      throw new ApiFailure('reward_unavailable', 409);
    }
    const balance = await this.ledger.lock(member.id);
    if (balance < card.rule.stampsNeeded) throw new ApiFailure('stamps_insufficient', 409);
    if (card.reward.onePerCustomer) {
      const [had] = await this.db.tx
        .select({ id: rewardClaims.id })
        .from(rewardClaims)
        .where(
          and(
            eq(rewardClaims.tenantId, this.db.shopId),
            eq(rewardClaims.memberId, member.id),
            sql`${rewardClaims.status} <> 'cancelled'`,
          ),
        )
        .limit(1);
      if (had) throw new ApiFailure('reward_unavailable', 409);
    }
    const took = await this.db.tx.execute<{ ok: boolean }>(sql`select private.take_prize() as ok`);
    if (took.rows[0]?.ok !== true) throw new ApiFailure('reward_all_claimed', 409);
    const [claim] = await this.db.tx
      .insert(rewardClaims)
      .values({
        tenantId: this.db.shopId,
        memberId: member.id,
        code: await this.claimCode(slug),
        title: card.reward.title,
      })
      .returning({ id: rewardClaims.id, code: rewardClaims.code });
    if (!claim) throw new ApiFailure('unknown', 500);
    await this.ledger.add(
      {
        memberId: member.id,
        kind: 'claimed',
        delta: -card.rule.stampsNeeded,
        claimId: claim.id,
        unit: 'stamp',
      },
      balance,
    );
    const claims = await this.accounts.claims(member.id);
    const made = claims.find((c) => c.code === claim.code);
    if (!made) throw new ApiFailure('unknown', 500);
    return made;
  }

  /** The signed-in member of this shop; anyone else is `not_signed_in`. */
  private async member(slug: string, caller: MemberCaller): Promise<MemberRow> {
    await this.shops.enterShop(slug);
    const member = await this.accounts.current(caller);
    if (!member) throw notSignedIn();
    return member;
  }

  /** A face is kept as it is; a photo is stored as the member's file (or kept, when it already is one). */
  private async avatarOf(
    avatar: OwnerAvatar,
  ): Promise<{ avatar: OwnerAvatar; mediaId: string | null }> {
    const parsed = OwnerAvatarSchema.parse(avatar);
    if (parsed.kind !== 'photo') return { avatar: parsed, mediaId: null };
    const kept = await this.media.fileOf(parsed.ref, ['member_photo']);
    const file = kept ?? (await this.media.storeMemberPhoto(parsed.ref));
    return {
      avatar: { kind: 'photo', ref: this.media.refOf(file.bucket, file.path), bytes: file.bytes },
      mediaId: file.id,
    };
  }

  /** A prize code that is free in this shop ("KS-7QK2PD"). */
  private async claimCode(slug: string): Promise<string> {
    const letters = (slug.replace(/[^a-z]/g, '').slice(0, 2) || 'pr').toUpperCase().padEnd(2, 'X');
    for (let attempt = 0; attempt < 10; attempt++) {
      let tail = '';
      for (let i = 0; i < 6; i++) tail += CLAIM_LETTERS[randomInt(CLAIM_LETTERS.length)];
      const code = `${letters}-${tail}`;
      const [taken] = await this.db.tx
        .select({ id: rewardClaims.id })
        .from(rewardClaims)
        .where(and(eq(rewardClaims.tenantId, this.db.shopId), eq(rewardClaims.code, code)));
      if (!taken) return code;
    }
    throw new Error('No free claim code.');
  }
}

function emptyToNull(value: string | null | undefined): string | null {
  const clean = value?.trim() ?? '';
  return clean === '' ? null : clean;
}
