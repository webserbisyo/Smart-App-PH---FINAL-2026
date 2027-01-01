import { Inject, Injectable } from '@nestjs/common';
import {
  bookingProblem,
  customerContact,
  dueTimes,
  isTransfer,
  manilaDate,
  normalisePhPhone,
  openState,
  paymentAccountFor,
  quote,
  QuoteSchema,
  scheduleDays,
  words,
  type OrderPayload,
  type OrderType,
  type PublicShop,
  type Quote,
  type Schedule,
  customerCounts,
  unitOf,
  NO_PHONE_YET,
  voucherGift,
  type MemberVoucher,
  type VoucherAsk,
} from '@smartapp/core';
import { and, eq, sql } from 'drizzle-orm';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { orderEvents, orders, tenants } from '../db/generated/schema.js';
import { EditorService } from '../editor/editor.service.js';
import { EmailOutbox } from '../email/email-outbox.service.js';
import type { MemberCaller } from '../auth/caller.js';
import { MemberAccounts, type MemberRow } from '../members/member-accounts.js';
import { StampLedger } from '../members/stamp-ledger.js';
import { PushOutbox } from '../push/push-outbox.service.js';
import { PushSubscriptions } from '../push/push-subscriptions.service.js';
import { failOnQuote, OrderBook, uuidOrNull } from '../orders/order-book.js';
import { ShopReader } from './shop-reader.js';
import { OrderVouchers } from '../orders/order-vouchers.js';
import { VoucherPicks } from '../orders/voucher-picks.js';
import { StockCounts } from '../orders/stock-counts.js';

// A transfer is paid within 30 minutes or the order expires (A-mvp, the expiry job).
const PAY_MINUTES = 30;
// Limits (phases-4-6 section 3, R12): per phone, then per shop.
const UNPAID_PER_PHONE = 3;
const ORDERS_PER_SHOP_MINUTE = 30;

export interface PlacedOrder {
  orderId: string;
  orderNo: number;
  token: string;
}

/**
 * The customer's side of a shop before and while ordering (api.md "Storefront"): the shop itself, its
 * draft for the owner's preview, the days and times it can take, the price check and Place order. The shop
 * comes from the link (`enterShop`), so RLS keeps every read and write inside it.
 */
@Injectable()
export class StorefrontService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(OrderBook) private readonly book: OrderBook,
    @Inject(EditorService) private readonly editor: EditorService,
    @Inject(PushOutbox) private readonly push: PushOutbox,
    @Inject(EmailOutbox) private readonly emails: EmailOutbox,
    @Inject(MemberAccounts) private readonly accounts: MemberAccounts,
    @Inject(StampLedger) private readonly ledger: StampLedger,
    @Inject(PushSubscriptions) private readonly subscriptions: PushSubscriptions,
    @Inject(OrderVouchers) private readonly vouchers: OrderVouchers,
    @Inject(VoucherPicks) private readonly picks: VoucherPicks,
    @Inject(StockCounts) private readonly stock: StockCounts,
  ) {}

  /** A live or demo shop as customers see it; anything else is Not found (rule 12). */
  async getStorefront(slug: string): Promise<PublicShop> {
    await this.shops.enterShop(slug);
    const shop = this.forCustomers(await this.shops.readForCustomers());
    const asked = slug.trim().toLowerCase();
    const now = shop.storefront.slug;
    if (asked === now) return shop;
    // A link the shop had before (T263): a phone that installed the app there keeps working on that address,
    // and a browser is told where the shop is now.
    return { ...shop, storefront: { ...shop.storefront, slug: asked, movedTo: now } };
  }

  /**
   * The Editor's draft behind the owner's preview link. It works before the shop is live (the owner is still
   * setting up), so the shop comes from the signed token and the link's slug must match it.
   */
  async getStorefrontPreview(slug: string, token: string): Promise<PublicShop> {
    const shopId = this.editor.previewShopOf(token);
    if (!shopId || !uuidOrNull(shopId)) throw new ApiFailure('preview_expired', 410);
    await this.db.useShop(shopId);
    const [shop] = await this.db.tx
      .select({ slug: tenants.slug })
      .from(tenants)
      .where(eq(tenants.id, shopId));
    if (!shop || shop.slug !== slug.trim().toLowerCase()) {
      throw new ApiFailure('shop_not_found', 404);
    }
    return this.forCustomers(await this.shops.read('draft'));
  }

  /** The owner's dashboard reads the same shape with a hidden address and every stock count; a customer's phone never does. */
  private forCustomers(shop: PublicShop): PublicShop {
    const { storefront } = shop;
    const contact = customerContact(storefront.info.contact);
    return {
      storefront: { ...storefront, info: { ...storefront.info, contact } },
      catalog: customerCounts(shop.catalog),
    };
  }

  /** The days and times a basket can be booked for, counting what is already booked (T85). */
  async getSchedule(
    slug: string,
    lines: readonly { itemId: string; qty: number }[],
  ): Promise<Schedule> {
    await this.shops.enterShop(slug);
    const shop = await this.shops.readForCustomers();
    return this.schedule(shop, lines, new Date());
  }

  /** The server's price check, always called before Place order. */
  async quoteOrder(slug: string, payload: OrderPayload, caller: MemberCaller): Promise<Quote> {
    await this.shops.enterShop(slug);
    const shop = await this.shops.readForCustomers();
    const now = new Date();
    const member = await this.memberOf(caller);
    const q = quote(
      {
        shop,
        now,
        member: member ? await this.stampsOf(member, shop) : null,
        voucher: await this.voucherAsk(payload, member, false),
      },
      payload,
    );
    // A booked time it can't take is a problem on the quote, never a failed price check (T129): the
    // customer sees "Pick another time", with prices.
    if (payload.scheduledAt) {
      const booked = bookingProblem(
        await this.schedule(shop, payload.lines, now),
        payload.scheduledAt,
      );
      if (booked && !q.problems.some((p) => p.code === booked))
        q.problems.unshift({ code: booked, amount: null, km: null });
    }
    return QuoteSchema.parse(q);
  }

  /**
   * Place order, in one transaction (phases-4-6 section 3): the same `clientKey` gives back the first order;
   * the slot is locked before it is counted; the server quotes again and refuses a flagged line or a
   * problem; the limits, the order number and each item's daily count are taken under their SQL guards.
   */
  async placeOrder(
    slug: string,
    payload: OrderPayload,
    clientKey: string,
    caller: MemberCaller,
  ): Promise<PlacedOrder> {
    const shopId = await this.shops.enterShop(slug);
    // Two taps with the same key wait for each other here, so the second one finds the first order.
    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`order:${shopId}:${clientKey}`}, 0))`,
    );
    const [again] = await this.db.tx
      .select({ id: orders.id, orderNo: orders.orderNo, token: orders.token })
      .from(orders)
      .where(and(eq(orders.tenantId, shopId), eq(orders.clientKey, clientKey)));
    if (again) return { orderId: again.id, orderNo: again.orderNo, token: again.token };

    const phone = normalisePhPhone(payload.customer.phone);
    if (!phone.ok) {
      throw new ApiFailure('invalid_input', 422, { phone: [words.shop.phoneInvalid] });
    }

    const shop = await this.shops.readForCustomers();
    const now = new Date();
    const placedAt = now.toISOString();
    if (payload.scheduledAt) {
      // Held until the commit: a second phone waits here, then sees this order in the count.
      await this.book.lockSlot(payload.scheduledAt);
      await this.checkSlot(shop, payload, payload.scheduledAt, now);
    }
    // A signed-in member's order joins their card; their stamps are held while the reward is used.
    const member = await this.memberOf(caller);
    const stamps = member ? await this.ledger.lock(member.id) : 0;
    // Held until the commit: the last use of a voucher can't go to two phones.
    const ask = await this.voucherAsk(payload, member, true);
    const q = quote(
      { shop, now, member: member ? await this.stampsOf(member, shop) : null, voucher: ask },
      payload,
    );
    failOnQuote(q);
    const card = shop.storefront.stampCard;
    const used = member ? q.prize : null;
    if (used && !card.points) {
      // A limited prize loses one piece (S26); the last one can't go twice.
      const took = await this.db.tx.execute<{ ok: boolean }>(
        sql`select private.take_prize() as ok`,
      );
      if (took.rows[0]?.ok !== true) throw new ApiFailure('reward_all_claimed', 409);
    }
    await this.checkLimits(phone.e164, now);

    const { orderNo, businessDate } = await this.book.nextOrderNo(now);
    const due = dueTimes({
      placedAt,
      scheduledAt: payload.scheduledAt,
      prepMinutes: shop.storefront.prepMinutes,
    });
    await this.book.takeDailyCounts(payload.lines, manilaDate(due.dueAt));

    const account = paymentAccountFor(
      shop.storefront.payments,
      payload.paymentMethod,
      payload.paymentAccountId,
    );
    const delivery = payload.type === 'delivery' ? payload.delivery : null;
    if (payload.type === 'delivery' && !delivery) throw new ApiFailure('zone_required', 409);
    const payBy =
      isTransfer(payload.paymentMethod) && q.total > 0
        ? new Date(now.getTime() + PAY_MINUTES * 60_000).toISOString()
        : null;
    const ticket = this.book.newTicket();
    const note = payload.note?.trim().slice(0, 240) ?? '';

    const [order] = await this.db.tx
      .insert(orders)
      .values({
        tenantId: shopId,
        businessDate,
        orderNo,
        token: ticket.token,
        pickupCode: ticket.pickupCode,
        clientKey,
        type: payload.type,
        status: 'placed',
        paymentMethod: payload.paymentMethod,
        paymentStatus: q.total === 0 ? 'paid' : 'unpaid',
        paymentAccountId: uuidOrNull(account?.id),
        memberId: member?.id ?? null,
        customerName: payload.customer.name.trim(),
        customerPhone: phone.e164,
        customerEmail: payload.customer.email,
        addressLine: delivery?.addressLine.trim() ?? null,
        houseNo: emptyToNull(delivery?.houseNo),
        floor: emptyToNull(delivery?.floor),
        landmark: emptyToNull(delivery?.landmark),
        lat: delivery?.spot?.lat ?? null,
        lng: delivery?.spot?.lng ?? null,
        zoneId: uuidOrNull(delivery?.zoneId),
        distanceM: delivery ? q.distanceM : null,
        placedAt,
        scheduledAt: payload.scheduledAt,
        dueAt: due.dueAt,
        startBy: due.startBy,
        payBy,
        subtotal: q.subtotal,
        discount: q.discount,
        deliveryFee: q.deliveryFee,
        total: q.total,
        // T195: saved now, so a later change in Settings never moves what this customer was asked.
        downpayment: q.downpayment,
        rewardTitle: used ? used.title.slice(0, 60) : null,
        prizeId: used?.id ?? null,
        note: note === '' ? null : note,
        source: 'storefront',
        lastStepAt: placedAt,
      })
      .returning({ id: orders.id });
    if (!order) throw new ApiFailure('unknown', 500);
    await this.book.writeLines(
      order.id,
      shop,
      q,
      undefined,
      q.voucher ? voucherGift(ask?.voucher?.gives) : undefined,
    );
    await this.vouchers.use(order.id, q.voucher);
    if (member && used) {
      await this.ledger.add(
        {
          memberId: member.id,
          kind: 'used',
          delta: -used.uses,
          orderId: order.id,
          unit: unitOf(card),
        },
        stamps,
      );
    }
    await this.db.tx.insert(orderEvents).values({
      tenantId: shopId,
      orderId: order.id,
      status: 'placed',
      by: 'customer',
      at: placedAt,
    });
    // A member's phones with notifications on get this order's steps without a tap (T145).
    if (member) await this.subscriptions.linkMemberPhones(order.id, member.id);
    // The owner hears about it on their own devices (Q2) and, when they want it, by email.
    await this.push.toOwner(
      'owner_new_order',
      {
        id: order.id,
        orderNo,
        type: payload.type,
        token: ticket.token,
        total: q.total,
        customerName: payload.customer.name,
      },
      `new:${order.id}`,
      // Booked while the shop is closed: the owner hears about it when the shop opens (T129).
      ownerHoldUntil(shop.storefront, now),
    );
    this.emails.ownerAlert(
      'new_order',
      { orderId: order.id, orderNo, total: q.total, shop: shop.storefront.info.name },
      `new_order:${order.id}`,
    );
    // Two phones after the last one: the slower one gets nothing, and none of this is kept (T235).
    if ((await this.stock.settle(order.id)).short) throw new ApiFailure('few_left', 409);
    return { orderId: order.id, orderNo, token: ticket.token };
  }

  /**
   * What the rules need to say yes or no to the code on this order. The price check runs before the customer typed their
   * number: then only Place order can say "already used".
   */
  private async voucherAsk(
    payload: OrderPayload,
    member: MemberRow | null,
    placing: boolean,
  ): Promise<VoucherAsk | null> {
    const typed = normalisePhPhone(payload.customer.phone);
    const phone = typed.ok && typed.e164 !== NO_PHONE_YET ? typed.e164 : null;
    const ask = await this.vouchers.ask(
      payload.voucherCode,
      { memberId: member?.id ?? null, phone },
      placing,
    );
    return ask && { ...ask, facts: { ...ask.facts, unknown: false } };
  }

  /** The vouchers this member can use now, best to know before they order. */
  async memberVouchers(slug: string, caller: MemberCaller): Promise<MemberVoucher[]> {
    await this.shops.enterShop(slug);
    const member = await this.memberOf(caller);
    return member ? this.picks.forMember(member) : [];
  }

  private memberOf(caller: MemberCaller): Promise<MemberRow | null> {
    return this.accounts.current(caller);
  }

  /** What the price check needs of a member: their balance and the stamps on the way. */
  private async stampsOf(
    member: MemberRow,
    shop: PublicShop,
  ): Promise<{ balance: number; pendingStamps: number }> {
    const account = await this.accounts.account(member, shop.storefront.stampCard);
    return { balance: account.balance, pendingStamps: account.pendingStamps };
  }

  private async schedule(
    shop: PublicShop,
    lines: readonly { itemId: string; qty: number }[],
    now: Date,
  ): Promise<Schedule> {
    return scheduleDays(
      shop.storefront,
      lines,
      shop.catalog.items,
      await this.book.bookings(),
      now,
    );
  }

  /** A booked time must still be open on the shop's schedule: full is `slot_full`, else `slot_unavailable`. */
  private async checkSlot(
    shop: PublicShop,
    payload: { lines: readonly { itemId: string; qty: number }[]; type: OrderType },
    at: string,
    now: Date,
  ): Promise<void> {
    const booked = bookingProblem(await this.schedule(shop, payload.lines, now), at);
    if (booked) throw new ApiFailure(booked, 409);
  }

  /** 3 unpaid orders per phone per 30 minutes, and 30 orders a minute per shop (`rate_limited`). */
  private async checkLimits(phone: string, now: Date): Promise<void> {
    const shopId = this.db.shopId;
    const since = new Date(now.getTime() - PAY_MINUTES * 60_000).toISOString();
    const minuteAgo = new Date(now.getTime() - 60_000).toISOString();
    const result = await this.db.tx.execute<{ unpaid: number; recent: number }>(sql`
      select
        count(*) filter (
          where o.customer_phone = ${phone} and o.status = 'placed' and o.payment_status = 'unpaid'
            and o.placed_at >= ${since}::timestamptz
        )::int as unpaid,
        count(*) filter (where o.source = 'storefront' and o.placed_at >= ${minuteAgo}::timestamptz)::int as recent
      from public.orders o
      where o.tenant_id = ${shopId} and o.placed_at >= ${since}::timestamptz`);
    const row = result.rows[0];
    if (
      Number(row?.unpaid ?? 0) >= UNPAID_PER_PHONE ||
      Number(row?.recent ?? 0) >= ORDERS_PER_SHOP_MINUTE
    ) {
      throw new ApiFailure('rate_limited', 429);
    }
  }
}

function emptyToNull(value: string | null | undefined): string | null {
  const clean = value?.trim() ?? '';
  return clean === '' ? null : clean;
}

/** An order placed while the shop is closed (not paused) tells the owner at the next opening (T129). */
export function ownerHoldUntil(sf: Parameters<typeof openState>[0], now: Date): string | null {
  const state = openState(sf, now);
  return state.state === 'closed' && !state.paused ? state.nextOpening : null;
}
