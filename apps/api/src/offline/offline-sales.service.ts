import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  OFFLINE_CAPS,
  OFFLINE_FLAGS,
  OFFLINE_MAX_MS,
  canonicalJson,
  dueTimes,
  normalisePhPhone,
  offlineTotals,
  offlineWords,
  optionRef,
  orderChangeWords,
  priceRefsOf,
  quote,
  variantRef,
  type OfflineFlag,
  type OfflineSaleUpload,
  type OfflineUploadAnswer,
  type PublicShop,
  withoutCounts,
} from '@smartapp/core';
import { and, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { Actors } from '../activity/actors.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import {
  items,
  members,
  offlineDevices,
  options,
  orderEvents,
  orderLineOptions,
  orderLines,
  orders,
} from '../db/generated/schema.js';
import { costNow } from '../orders/line-cost.js';
import { OrderBook } from '../orders/order-book.js';
import { OrderDiscounts } from '../orders/order-discounts.js';
import { OrderMoney } from '../orders/order-money.js';
import { OrderSteps } from '../orders/order-steps.service.js';
import { ShopReader } from '../public/shop-reader.js';
import { PushSubscriptions } from '../push/push-subscriptions.service.js';
import { PackSigner } from './pack-signer.js';
import { StockCounts } from '../orders/stock-counts.js';

/** How far a phone's clock may sit outside its pack's window before the server uses its own (10.1 S3). */
const CLOCK_SLACK_MS = 5 * 60 * 1000;
/** A stamp push for a sale older than this would only confuse the member (blueprint 2.4). */
const PUSH_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** The hash the phone sends: SHA-256 of the upload without its hash, keys sorted (U12, T176). */
export function payloadHashOf(sale: OfflineSaleUpload): string {
  const body = {
    v: sale.v,
    clientKey: sale.clientKey,
    shopId: sale.shopId,
    userId: sale.userId,
    deviceId: sale.deviceId,
    seq: sale.seq,
    label: sale.label,
    packId: sale.packId,
    createdAt: sale.createdAt,
    serverOffsetMs: sale.serverOffsetMs,
    payload: sale.payload,
    pay: sale.pay,
    handedOver: sale.handedOver,
    prices: sale.prices,
    totals: sale.totals,
  };
  return createHash('sha256').update(canonicalJson(body)).digest('hex');
}

interface PricedLine {
  itemId: string;
  variantId: string | null;
  name: string;
  variantLabel: string | null;
  note: string;
  qty: number;
  unitPrice: number;
  options: { optionId: string | null; name: string; price: number }[];
}

/** How late a sale reached the server, in buckets for the logs (8.6): never the exact time. */
export function syncLagBucket(ms: number): string {
  const minutes = ms / 60_000;
  if (minutes < 1) return 'under_1m';
  if (minutes < 60) return 'under_1h';
  if (minutes < 24 * 60) return 'under_1d';
  if (minutes < 72 * 60) return 'under_3d';
  return 'over_3d';
}

/**
 * One offline sale from an armed phone (T178, blueprint 6.6 and 6.7). The cash is already taken, so the
 * server keeps the sale and notes what it wants the owner to check instead of refusing it. Everything runs
 * in the request's shop transaction; the same lock as New order keeps one order per key forever.
 */
@Injectable()
export class OfflineSalesService {
  private readonly logger = new Logger('OfflineSales');

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(OrderBook) private readonly book: OrderBook,
    @Inject(OrderSteps) private readonly steps: OrderSteps,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(PushSubscriptions) private readonly subscriptions: PushSubscriptions,
    @Inject(PackSigner) private readonly signer: PackSigner,
    @Inject(OrderMoney) private readonly money: OrderMoney,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(StockCounts) private readonly stock: StockCounts,
    @Inject(OrderDiscounts) private readonly discounts: OrderDiscounts,
  ) {}

  async upload(
    userId: string,
    sale: OfflineSaleUpload,
    receivedAt = new Date(),
  ): Promise<OfflineUploadAnswer> {
    const shopId = this.db.shopId;
    // Another shop's or another person's sale answers as if it never existed (rule 12).
    if (sale.shopId !== shopId || sale.userId !== userId) throw notFound();
    const [device] = await this.db.tx
      .select()
      .from(offlineDevices)
      .where(and(eq(offlineDevices.id, sale.deviceId), eq(offlineDevices.tenantId, shopId)));
    if (!device || device.userId !== userId) throw notFound();
    if (device.revokedAt) throw new ApiFailure('device_revoked', 409);

    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`order:${shopId}:${sale.clientKey}`}, 0))`,
    );
    const hash = payloadHashOf(sale);
    const [again] = await this.db.tx
      .select({
        id: orders.id,
        orderNo: orders.orderNo,
        token: orders.token,
        origin: orders.origin,
        payloadHash: orders.payloadHash,
        flags: orders.offlineFlags,
      })
      .from(orders)
      .where(and(eq(orders.tenantId, shopId), eq(orders.clientKey, sale.clientKey)));
    if (again) return this.replay(again, hash, device.label);

    this.mustBeV1Sale(sale);
    const flags = new Set<OfflineFlag>();

    // Prices: the phone's, kept as sold. A tag we never signed, or totals that don't add up, is noted.
    const given = sale.payload.discount ?? null;
    const priced = offlineTotals(sale.payload.lines, sale.prices, given);
    if (!priced.ok) throw new ApiFailure('invalid_input', 422);
    for (const p of priced.used) {
      if (!this.signer.verify(shopId, sale.packId, p.ref, p.price, p.tag)) {
        flags.add('price_not_recognized');
      }
    }
    if (canonicalJson(priced.totals) !== canonicalJson(sale.totals)) {
      flags.add('price_not_recognized');
    }
    const totals = sale.totals;

    const placedAt = await this.saleTime(sale, device.id, receivedAt, flags);
    if (receivedAt.getTime() - placedAt.getTime() > OFFLINE_MAX_MS) flags.add('late_sync');
    if (await this.shops.planPaused()) flags.add('plan_paused');

    const shop = await this.shops.read();
    const lines = await this.priceLines(shop, sale, receivedAt, flags);

    if (totals.total > OFFLINE_CAPS.saleMax) flags.add('over_cap');
    const [hour] = await this.db.tx
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, shopId),
          eq(orders.deviceId, device.id),
          sql`${orders.placedAt} > ${new Date(placedAt.getTime() - HOUR_MS).toISOString()}::timestamptz`,
          sql`${orders.placedAt} <= ${placedAt.toISOString()}::timestamptz`,
        ),
      );
    if (Number(hour?.n ?? 0) >= OFFLINE_CAPS.hourMax) flags.add('over_cap');

    const who = await this.customer(sale, flags);
    const placed = placedAt.toISOString();
    const { orderNo, businessDate } = await this.book.nextOrderNo(placedAt);
    if (
      await this.book.takeDailyCountsOver(
        lines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
        businessDate,
      )
    ) {
      flags.add('sold_past_limit');
    }
    const due = dueTimes({
      placedAt: placed,
      scheduledAt: null,
      prepMinutes: shop.storefront.prepMinutes,
    });
    const ticket = this.book.newTicket();
    const synced = receivedAt.toISOString();
    const [order] = await this.db.tx
      .insert(orders)
      .values({
        tenantId: shopId,
        businessDate,
        orderNo,
        token: ticket.token,
        pickupCode: ticket.pickupCode,
        clientKey: sale.clientKey,
        type: 'walk_in',
        status: 'placed',
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        paymentAccountId: null,
        memberId: who.memberId,
        customerName: who.name,
        customerPhone: who.phone,
        customerEmail: who.email,
        placedAt: placed,
        scheduledAt: null,
        dueAt: due.dueAt,
        startBy: due.startBy,
        payBy: null,
        subtotal: totals.subtotal,
        discount: totals.discount,
        deliveryFee: 0,
        total: totals.total,
        rewardTitle: null,
        note: sale.payload.note?.trim().slice(0, 240) || null,
        // Seen when it arrives, so it never rings as a new order (blueprint 2.4).
        seenAt: synced,
        lastStepAt: placed,
        source: 'owner',
        paidAmount: totals.total,
        origin: 'offline',
        deviceId: device.id,
        deviceSeq: sale.seq,
        offlineLabel: sale.label,
        clientPlacedAt: new Date(sale.createdAt).toISOString(),
        syncedAt: synced,
        offlineFlags: [...flags],
        payloadHash: hash,
      })
      .returning({ id: orders.id });
    if (!order) throw new ApiFailure('unknown', 500);
    await this.writeLines(order.id, lines);
    await this.db.tx.insert(orderEvents).values({
      tenantId: shopId,
      orderId: order.id,
      status: 'placed',
      at: placed,
      ...(await this.actors.onOrder()),
    });
    // Given at the counter (T248), when the phone's copy said the shop is on Pro. The customer paid the smaller price, so
    // it is never refused now: not when the plan ended since, nor when the card was used elsewhere (Activity says so).
    if (given) await this.discounts.give(order.id, { input: given }, totals.discount, placed);
    await this.money.taken({
      orderId: order.id,
      method: 'cash',
      amount: totals.total,
      at: placed,
      offline: true,
    });
    if (who.memberId) await this.subscriptions.linkMemberPhones(order.id, who.memberId);
    // Handed over at the counter: Completed at the sale time, the stamp counted in the sale's own period.
    await this.steps.completeAtCounter(order.id, placed, {
      soldAt: placedAt,
      push: receivedAt.getTime() - placedAt.getTime() < PUSH_MAX_AGE_MS,
    });
    await this.db.tx
      .update(offlineDevices)
      .set({
        lastSeenAt: synced,
        lastSeq: sql`greatest(${offlineDevices.lastSeq}, ${sale.seq})`,
      })
      .where(eq(offlineDevices.id, device.id));
    if ((await this.stock.settle(order.id, { soldAt: placedAt })).short) {
      flags.add('sold_past_limit');
      await this.db.tx
        .update(orders)
        .set({ offlineFlags: [...flags] })
        .where(and(eq(orders.tenantId, shopId), eq(orders.id, order.id)));
    }
    const noted = [...flags];
    // Counters for the pilot (blueprint 8.6): shop, phone letter, notes and how late, never a customer.
    this.logger.log(
      {
        event: 'offline_sale_received',
        shopId,
        device: device.label,
        lag: syncLagBucket(receivedAt.getTime() - placedAt.getTime()),
        flags: noted,
      },
      noted.length > 0 ? 'offline sale noted' : 'offline sale received',
    );
    return { orderId: order.id, orderNo, token: ticket.token, flags: noted, replayed: false };
  }

  /** The order this key already made. A different body under the same key is noted, never a second order. */
  private async replay(
    again: {
      id: string;
      orderNo: number;
      token: string;
      origin: string;
      payloadHash: string | null;
      flags: string[];
    },
    hash: string,
    label: string,
  ): Promise<OfflineUploadAnswer> {
    const flags = new Set(this.knownFlags(again.flags));
    this.logger.log(
      { event: 'offline_sale_replayed', shopId: this.db.shopId, device: label },
      'offline sale replayed',
    );
    if (again.payloadHash !== hash) {
      flags.add('key_reused');
      this.logger.warn({ shopId: this.db.shopId, device: label }, 'offline key reused');
      // Online orders carry no offline notes (orders_offline_shape); the answer still says so.
      if (again.origin === 'offline' && !again.flags.includes('key_reused')) {
        await this.db.tx
          .update(orders)
          .set({ offlineFlags: [...flags] })
          .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, again.id)));
      }
    }
    return {
      orderId: again.id,
      orderNo: again.orderNo,
      token: again.token,
      flags: [...flags],
      replayed: true,
    };
  }

  private knownFlags(values: readonly string[]): OfflineFlag[] {
    return OFFLINE_FLAGS.filter((f) => values.includes(f));
  }

  /**
   * v1 sells walk-ins paid in full in cash, handed over, with no prize or voucher (decision 1A). A discount may be on it
   * (T248), but none that needed a yes: only the owner's own login sells offline, and nobody can answer there.
   */
  private mustBeV1Sale(sale: OfflineSaleUpload): void {
    const p = sale.payload;
    const ok =
      p.type === 'walk_in' &&
      p.scheduledAt === null &&
      p.delivery === null &&
      p.paymentMethod === 'cash' &&
      p.paymentAccountId === null &&
      !p.useReward &&
      !p.voucherCode &&
      (p.discount?.kind !== 'pesos' || p.discount.askId === null) &&
      sale.pay.kind === 'paid';
    if (!ok) throw new ApiFailure('invalid_input', 422);
  }

  /**
   * When the sale happened (10.1 S3): the phone's time when it lies inside its pack's window (5 minutes of
   * slack) and not before an earlier sale of the same phone; otherwise the nearest edge, noted.
   */
  private async saleTime(
    sale: OfflineSaleUpload,
    deviceId: string,
    receivedAt: Date,
    flags: Set<OfflineFlag>,
  ): Promise<Date> {
    const window = this.signer.parsePackId(sale.packId);
    const from =
      (window?.issuedAt.getTime() ?? receivedAt.getTime() - OFFLINE_MAX_MS) - CLOCK_SLACK_MS;
    const to =
      Math.min(window?.expiresAt.getTime() ?? receivedAt.getTime(), receivedAt.getTime()) +
      CLOCK_SLACK_MS;
    const [before] = await this.db.tx
      .select({ at: sql<string | null>`max(${orders.placedAt})` })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, this.db.shopId),
          eq(orders.deviceId, deviceId),
          lt(orders.deviceSeq, sale.seq),
        ),
      );
    const floor = Math.max(from, before?.at ? new Date(before.at).getTime() : from);
    const ceiling = Math.max(floor, Math.min(to, receivedAt.getTime()));
    const claimed = new Date(sale.createdAt).getTime();
    if (claimed >= floor && claimed <= to) return new Date(Math.min(claimed, receivedAt.getTime()));
    flags.add('time_adjusted');
    return new Date(claimed < floor ? floor : ceiling);
  }

  /**
   * Each line at the phone's prices, named from today's menu (or the item as stored when it left the
   * menu). A changed price, a hidden or removed item, size or add-on, and a sold-out item are noted.
   */
  private async priceLines(
    shop: PublicShop,
    sale: OfflineSaleUpload,
    now: Date,
    flags: Set<OfflineFlag>,
  ): Promise<PricedLine[]> {
    const byRef = new Map(sale.prices.map((p) => [p.ref, p.price]));
    const catalogItems = new Map(shop.catalog.items.map((i) => [i.id, i]));
    const catalogOptions = new Map(
      shop.catalog.optionGroups.flatMap((g) => g.options).map((o) => [o.id, o]),
    );
    const today = quote(
      { shop: { ...shop, catalog: withoutCounts(shop.catalog) }, now, member: null },
      {
        type: 'walk_in',
        scheduledAt: null,
        lines: sale.payload.lines,
        delivery: null,
        paymentMethod: 'cash',
        paymentAccountId: null,
        useReward: false,
      },
    );
    const itemIds = [...new Set(sale.payload.lines.map((l) => l.itemId))];
    const stored = new Map(
      (
        await this.db.tx
          .select({ id: items.id, name: items.name })
          .from(items)
          .where(and(eq(items.tenantId, this.db.shopId), inArray(items.id, itemIds)))
      ).map((i) => [i.id, i.name]),
    );
    const optionIds = [...new Set(sale.payload.lines.flatMap((l) => l.optionIds))];
    const storedOptions = new Map(
      optionIds.length === 0
        ? []
        : (
            await this.db.tx
              .select({ id: options.id, name: options.name })
              .from(options)
              .where(and(eq(options.tenantId, this.db.shopId), inArray(options.id, optionIds)))
          ).map((o) => [o.id, o.name]),
    );
    return sale.payload.lines.map((line, index) => {
      const storedName = stored.get(line.itemId);
      // An item that is gone for good can't be written (order lines keep their item); the phone asks the
      // owner to check it. Delete archives instead while offline sales are on, so this is rare.
      if (storedName === undefined) throw new ApiFailure('item_unavailable', 409);
      const item = catalogItems.get(line.itemId);
      const variant = item?.variants.find((v) => v.id === line.variantId) ?? null;
      const problems = today.lines[index]?.problems ?? [];
      if (problems.some((p) => p.code === 'sold_out' || p.code === 'sold_out_today')) {
        flags.add('sold_past_limit');
      }
      if (!item || !variant || problems.some((p) => !p.code.startsWith('sold_out'))) {
        flags.add('item_changed');
      }
      const variantPrice = byRef.get(variantRef(line.variantId)) ?? 0;
      if (variant && variant.price !== variantPrice) flags.add('price_changed');
      const picked = [...new Set(line.optionIds)].map((id) => {
        const price = byRef.get(optionRef(id)) ?? 0;
        const now = catalogOptions.get(id);
        if (!now) flags.add('item_changed');
        else if (now.priceDelta !== price) flags.add('price_changed');
        const name = now?.name ?? storedOptions.get(id) ?? offlineWords.removedOption;
        return { optionId: storedOptions.has(id) ? id : null, name: name.slice(0, 80), price };
      });
      const unitPrice = priceRefsOf(line).reduce((sum, ref) => sum + (byRef.get(ref) ?? 0), 0);
      return {
        itemId: line.itemId,
        // A size deleted since keeps its line without it (set null, T117 Q11).
        variantId: variant ? variant.id : null,
        name: (item?.name ?? storedName).slice(0, 80),
        variantLabel: today.lines[index]?.variantLabel ?? null,
        note: line.note.trim().slice(0, 120),
        qty: line.qty,
        unitPrice: Math.max(0, unitPrice),
        options: picked,
      };
    });
  }

  private async writeLines(orderId: string, lines: readonly PricedLine[]): Promise<void> {
    const shopId = this.db.shopId;
    for (const [sort, line] of lines.entries()) {
      const [written] = await this.db.tx
        .insert(orderLines)
        .values({
          tenantId: shopId,
          orderId,
          itemId: line.itemId,
          variantId: line.variantId,
          name: line.name,
          variantLabel: line.variantLabel,
          note: line.note,
          qty: line.qty,
          unitPrice: line.unitPrice,
          lineTotal: line.unitPrice * line.qty,
          unitCost: costNow(shopId, line.variantId),
          sort,
        })
        .returning({ id: orderLines.id });
      if (!written) throw new ApiFailure('unknown', 500);
      if (line.options.length > 0) {
        await this.db.tx.insert(orderLineOptions).values(
          line.options.map((o) => ({
            tenantId: shopId,
            lineId: written.id,
            optionId: o.optionId,
            name: o.name,
            price: o.price,
          })),
        );
      }
    }
  }

  /** The member the phone scanned, if still a member (else noted); a walk-in keeps their name and phone. */
  private async customer(
    sale: OfflineSaleUpload,
    flags: Set<OfflineFlag>,
  ): Promise<{
    memberId: string | null;
    name: string;
    phone: string | null;
    email: string | null;
  }> {
    const c = sale.payload.customer;
    if (c.kind === 'member') {
      const [member] = await this.db.tx
        .select({ id: members.id, name: members.name, phone: members.phone, email: members.email })
        .from(members)
        .where(
          and(
            eq(members.tenantId, this.db.shopId),
            sql`${members.id}::text = ${c.memberId}`,
            isNull(members.erasedAt),
          ),
        );
      if (member) {
        return { memberId: member.id, name: member.name, phone: member.phone, email: member.email };
      }
      flags.add('member_removed');
      return { memberId: null, name: orderChangeWords.walkIn, phone: null, email: null };
    }
    // A phone number that doesn't check out is dropped, not refused: the sale is paid.
    const checked = c.phone ? normalisePhPhone(c.phone) : null;
    return {
      memberId: null,
      name: c.name.trim().slice(0, 80) || orderChangeWords.walkIn,
      phone: checked?.ok ? checked.e164 : null,
      email: null,
    };
  }
}
