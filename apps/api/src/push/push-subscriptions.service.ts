import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../db/db.service.js';
import { orderPush, pushSubscriptions } from '../db/generated/schema.js';
import type { PushPlatform, PushSubscriptionInput } from './push-endpoints.js';

const FoundSchema = z.array(
  z.object({
    id: z.string(),
    p256dh: z.string(),
    auth: z.string(),
    user_id: z.string().nullable(),
    platform: z.string(),
  }),
);

/**
 * Keeps the phones and laptops that asked for pushes (section 5 step 2): one row per address per shop
 * (`unique (tenant_id, endpoint)`), a customer's or an owner's (X6). Runs in the request's shop.
 */
@Injectable()
export class PushSubscriptions {
  constructor(@Inject(Db) private readonly db: Db) {}

  /** The subscription's row, made or refreshed; `userId` marks an owner's device. */
  async save(
    input: PushSubscriptionInput,
    platform: PushPlatform,
    userId: string | null,
  ): Promise<string> {
    const shopId = this.db.shopId;
    // Plain SQL: the generated name of the p256dh column does not map back to it.
    const found = FoundSchema.parse(
      (
        await this.db.tx.execute(sql`
          select id, p256dh, auth, user_id, platform from public.push_subscriptions
          where tenant_id = ${shopId}::uuid and endpoint = ${input.endpoint}`)
      ).rows,
    )[0];
    const sameKeys = found?.p256dh === input.keys.p256dh && found.auth === input.keys.auth;
    if (found && sameKeys && (userId === null || found.user_id === userId)) {
      if (found.platform !== platform) {
        await this.db.tx
          .update(pushSubscriptions)
          .set({ platform })
          .where(eq(pushSubscriptions.id, found.id));
      }
      return found.id;
    }
    // New keys for the same address (the browser made it again), or an owner taking this device: start over.
    if (found) await this.db.tx.delete(pushSubscriptions).where(eq(pushSubscriptions.id, found.id));
    const made = z.array(z.object({ id: z.string() })).parse(
      (
        await this.db.tx.execute(sql`
            insert into public.push_subscriptions (tenant_id, endpoint, p256dh, auth, platform, user_id)
            values (${shopId}::uuid, ${input.endpoint}, ${input.keys.p256dh}, ${input.keys.auth},
              ${platform}, ${userId}::uuid)
            returning id`)
      ).rows,
    )[0];
    if (!made) throw new Error('The subscription was not saved.');
    return made.id;
  }

  /** This phone gets the order's steps (Notify me on the receipt). */
  async linkOrder(subscriptionId: string, orderId: string): Promise<void> {
    await this.db.tx
      .insert(orderPush)
      .values({ tenantId: this.db.shopId, orderId, subscriptionId })
      .onConflictDoNothing();
  }

  /**
   * A member's new order (T145): every phone they turned notifications on for gets its steps, without a tap on
   * Notify me; Notify me off on the receipt still stops it for that order. Owner devices are never linked.
   */
  async linkMemberPhones(orderId: string, memberId: string): Promise<void> {
    await this.db.tx.execute(sql`
      insert into public.order_push (tenant_id, order_id, subscription_id)
      select s.tenant_id, ${orderId}::uuid, s.id
      from public.push_subscriptions s
      where s.tenant_id = ${this.db.shopId}::uuid and s.member_id = ${memberId}::uuid and s.user_id is null
      on conflict do nothing`);
  }

  /** Whether this phone gets the order's steps (the receipt's Notify me reads the server, T145). */
  async isOrderLinked(endpoint: string, orderId: string): Promise<boolean> {
    const result = await this.db.tx.execute(sql`
      select 1 from public.order_push p
      join public.push_subscriptions s on s.tenant_id = p.tenant_id and s.id = p.subscription_id
      where p.tenant_id = ${this.db.shopId}::uuid and p.order_id = ${orderId}::uuid
        and s.endpoint = ${endpoint}
      limit 1`);
    return result.rows.length > 0;
  }

  /** Notify me off on the receipt: this phone stops getting the order's steps (its other orders stay). */
  async unlinkOrder(endpoint: string, orderId: string): Promise<void> {
    await this.db.tx.execute(sql`
      delete from public.order_push p
      using public.push_subscriptions s
      where p.tenant_id = ${this.db.shopId}::uuid and p.order_id = ${orderId}::uuid
        and s.tenant_id = p.tenant_id and s.id = p.subscription_id and s.endpoint = ${endpoint}`);
  }

  /** Shop news on or off for this phone (T106); the time it changed is kept for the owner's Stopped count. */
  async setNews(subscriptionId: string, news: boolean): Promise<void> {
    await this.db.tx.execute(sql`
      update public.push_subscriptions
      set news_changed_at = case when news is distinct from ${news} then now() else news_changed_at end,
        news = ${news}
      where tenant_id = ${this.db.shopId} and id = ${subscriptionId}::uuid`);
  }

  /**
   * A customer turned notifications off on this phone (Account, T145): its row goes, and with it the phone's
   * order links and news yes. An owner's device is never removed here.
   */
  async removeCustomerPhone(endpoint: string): Promise<void> {
    await this.db.tx.execute(sql`
      delete from public.push_subscriptions
      where tenant_id = ${this.db.shopId} and endpoint = ${endpoint} and user_id is null`);
  }

  /** The phone belongs to this member (signed in on it). */
  async linkMember(subscriptionId: string, memberId: string): Promise<void> {
    await this.db.tx
      .update(pushSubscriptions)
      .set({ memberId })
      .where(
        and(
          eq(pushSubscriptions.tenantId, this.db.shopId),
          eq(pushSubscriptions.id, subscriptionId),
        ),
      );
  }

  /** The owner turned alerts off on this device (or signed out): its row goes. */
  async removeOwnerDevice(endpoint: string, userId: string): Promise<void> {
    await this.db.tx
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.tenantId, this.db.shopId),
          eq(pushSubscriptions.endpoint, endpoint),
          eq(pushSubscriptions.userId, userId),
        ),
      );
  }

  /** This owner's device row in this shop, for the test alert (T153); null when it is not turned on here. */
  async ownerDevice(
    endpoint: string,
    userId: string,
  ): Promise<{ id: string; endpoint: string; p256dh: string; auth: string } | null> {
    // Plain SQL: the generated name of the p256dh column does not map back to it (see save()).
    const [found] = z
      .array(
        z.object({ id: z.string(), endpoint: z.string(), p256dh: z.string(), auth: z.string() }),
      )
      .parse(
        (
          await this.db.tx.execute(sql`
            select id, endpoint, p256dh, auth from public.push_subscriptions
            where tenant_id = ${this.db.shopId}::uuid and endpoint = ${endpoint}
              and user_id = ${userId}::uuid`)
        ).rows,
      );
    return found ?? null;
  }

  /** Whether this device already gets the owner's alerts. */
  async isOwnerDevice(endpoint: string, userId: string): Promise<boolean> {
    const [found] = await this.db.tx
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.tenantId, this.db.shopId),
          eq(pushSubscriptions.endpoint, endpoint),
          eq(pushSubscriptions.userId, userId),
        ),
      );
    return found !== undefined;
  }
}
