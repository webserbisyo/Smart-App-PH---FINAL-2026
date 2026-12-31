import { Inject, Injectable } from '@nestjs/common';
import {
  BookingRulesSchema,
  canReschedule,
  dayLoads,
  dueTimes,
  deliveryInfoChange,
  discountOff,
  editedDueTimes,
  editBlock,
  formatPeso,
  intervalsForDate,
  keptDownpayment,
  keptTicks,
  lineIdentity,
  manilaDate,
  methodsFor,
  normalisePhPhone,
  phoneSearchText,
  openState,
  OpenStateSchema,
  OrderStatusEnum,
  OWNER_NOTE_MAX,
  orderChangeWords,
  ownerScheduleDays,
  paidStatusFor,
  parseFindInput,
  quote,
  OwnerQuoteSchema,
  receiptDate,
  words,
  type BookingRules,
  type BoardOrder,
  type ChatSummary,
  type CreateOwnerOrderInput,
  type DayLoad,
  type EditOrderInput,
  type OpenState,
  type OwnerOrderCreated,
  type OwnerOrderPayload,
  type OwnerQuote,
  type PauseMode,
  type PublicShop,
  type QuoteLine,
  type Schedule,
  type SetDiscountInput,
  type Tick,
  pauseLog,
  withoutCounts,
  freePrice,
  ownerVoucher,
  voucherGift,
  type VoucherOnOrder,
  unitOf,
} from '@smartapp/core';
import {
  and,
  asc,
  between,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { CatalogReader } from '../catalog/catalog-reader.js';
import { Actors } from '../activity/actors.js';
import { ShopLog } from '../activity/shop-log.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import {
  mediaFiles,
  members,
  orderEvents,
  orderLineOptions,
  orderLines,
  orderMessages,
  orders,
  paymentProofs,
  shopSettings,
} from '../db/generated/schema.js';
import { MediaStorage } from '../media/media-storage.js';
import { MemberAccounts } from '../members/member-accounts.js';
import { StampLedger } from '../members/stamp-ledger.js';
import { StorefrontCache } from '../public/pages-cache.service.js';
import { PushSubscriptions } from '../push/push-subscriptions.service.js';
import { ShopReader } from '../public/shop-reader.js';
import { failOnQuote, OrderBook, uuidOrNull } from './order-book.js';
import { OrderMoney } from './order-money.js';
import { OrderDiscounts } from './order-discounts.js';
import { OrderReader, type OrderView } from './order-reader.js';
import { OrderSteps } from './order-steps.service.js';
import { leftForDiscount, OrderVouchers } from './order-vouchers.js';
import { StockCounts } from './stock-counts.js';

const FINAL = ['completed', 'cancelled', 'expired'];
// T95: a list reaches back at most 92 days; the Calendar 60 back and 60 ahead.
const MAX_LIST_DAYS = 92;
const MAX_CALENDAR_DAYS = 122;
const MAX_ROWS = 2000;
// An any-day search (T126) returns the newest matches.
const ANY_DAY_ROWS = 200;
const MAX_CHATS = 50;
const PROOF_LINK_SECONDS = 300;
// orders.landmark, as in DeliveryDetailsSchema.
const LANDMARK_MAX = 120;

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function likeText(value: string): string {
  return `%${value.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function emptyToNull(value: string | null | undefined): string | null {
  const clean = value?.trim() ?? '';
  return clean === '' ? null : clean;
}

/** "added 1 Fries, removed 2 Iced Tea" for the customer's chat line; "updated the details" otherwise. */
export function changeSummary(
  before: readonly { name: string; variantLabel: string | null; qty: number }[],
  after: readonly { name: string; variantLabel: string | null; qty: number }[],
): string {
  const count = (lines: typeof before) => {
    const m = new Map<string, number>();
    for (const l of lines) {
      const key = [l.name, l.variantLabel].filter(Boolean).join(' ');
      m.set(key, (m.get(key) ?? 0) + l.qty);
    }
    return m;
  };
  const was = count(before);
  const now = count(after);
  const parts: string[] = [];
  for (const [name, qty] of now) {
    const diff = qty - (was.get(name) ?? 0);
    if (diff > 0) parts.push(orderChangeWords.added(diff, name));
  }
  for (const [name, qty] of was) {
    const diff = qty - (now.get(name) ?? 0);
    if (diff > 0) parts.push(orderChangeWords.removed(diff, name));
  }
  return parts.length > 0 ? parts.join(', ') : orderChangeWords.details;
}

/** Ways to pay the owner can record: cash at the counter (walk-in and pickup), COD, and the shop's accounts. */
function ownerMethods(shop: PublicShop, type: OwnerOrderPayload['type']) {
  const set = new Set(methodsFor(shop, type));
  if (type !== 'delivery') set.add('cash');
  return [...set];
}

/**
 * The owner's Orders (api.md "Orders (owner)"): the board and lists, the Calendar, find, chats, change time,
 * notes, delivery, booking rules, pause, and New order and Edit order (T111). Status and payment steps go
 * through OrderSteps. The shop is the caller's (rule 12), so every id is checked as its own.
 */
@Injectable()
export class OwnerOrdersService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(OrderReader) private readonly reader: OrderReader,
    @Inject(OrderBook) private readonly book: OrderBook,
    @Inject(OrderSteps) private readonly steps: OrderSteps,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(CatalogReader) private readonly catalog: CatalogReader,
    @Inject(MediaStorage) private readonly storage: MediaStorage,
    @Inject(StorefrontCache) private readonly storefront: StorefrontCache,
    @Inject(MemberAccounts) private readonly accounts: MemberAccounts,
    @Inject(StampLedger) private readonly ledger: StampLedger,
    @Inject(PushSubscriptions) private readonly subscriptions: PushSubscriptions,
    @Inject(OrderMoney) private readonly money: OrderMoney,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(ShopLog) private readonly log: ShopLog,
    @Inject(OrderDiscounts) private readonly discounts: OrderDiscounts,
    @Inject(OrderVouchers) private readonly vouchers: OrderVouchers,
    @Inject(StockCounts) private readonly stock: StockCounts,
  ) {}

  // ---- Lists ----------------------------------------------------------------------------------------

  async listOrders(input: {
    open?: boolean | undefined;
    from?: string | undefined;
    to?: string | undefined;
    // Any day (T126): every order that matches q, finished ones too, newest first.
    anyDay?: boolean | undefined;
    q?: string | undefined;
  }): Promise<BoardOrder[]> {
    const where: (SQL | undefined)[] = [eq(orders.tenantId, this.db.shopId)];
    const raw = input.q?.trim() ?? '';
    const q = raw.toLowerCase();
    // A scanned or pasted receipt link finds its order by token (T151); tokens keep their case.
    const scanned = parseFindInput(raw);
    if (input.anyDay) {
      if (!q) throw new ApiFailure('invalid_input', 422);
    } else if (input.from && input.to) {
      const span = daysBetween(input.from, input.to);
      if (span < 0 || span > MAX_LIST_DAYS) throw new ApiFailure('invalid_input', 422);
      // A done order also counts on the day it was finished (T257): last week's late order, finished today,
      // is in today's Done.
      where.push(
        or(
          between(orders.businessDate, input.from, input.to),
          and(
            eq(orders.status, 'completed'),
            sql`(${orders.lastStepAt} at time zone 'Asia/Manila')::date between ${input.from}::date and ${input.to}::date`,
          ),
        ),
      );
    } else {
      where.push(notInArray(orders.status, FINAL));
    }
    if (scanned?.kind === 'receipt') {
      where.push(eq(orders.token, scanned.token));
    } else if (q) {
      // "#012" and "012" find order 12, the way the owner reads the number.
      const numberQuery = q.replace(/^#?0*/, '');
      // 0917 123 4567, +63 917… or 917… find +639171234567 (T126).
      const phoneQuery = phoneSearchText(q);
      where.push(
        or(
          ilike(orders.customerName, likeText(q)),
          ilike(orders.customerPhone, likeText(q)),
          phoneQuery !== null ? ilike(orders.customerPhone, likeText(phoneQuery)) : undefined,
          ilike(orders.pickupCode, likeText(q)),
          numberQuery !== '' && /^\d+$/.test(numberQuery)
            ? sql`${orders.orderNo}::text like ${likeText(numberQuery)}`
            : undefined,
        ),
      );
    }
    const rows = await this.db.tx
      .select()
      .from(orders)
      .where(and(...where))
      .orderBy(input.anyDay ? desc(orders.placedAt) : asc(orders.placedAt))
      .limit(input.anyDay ? ANY_DAY_ROWS : MAX_ROWS);
    return (await this.reader.views(rows)).map((v) => this.reader.board(v));
  }

  /** The Calendar (T95): every order due in the range; cancelled and expired never show. */
  async listScheduled(
    from: string,
    to: string,
  ): Promise<{ orders: BoardOrder[]; days: DayLoad[] }> {
    const span = daysBetween(from, to);
    if (span < 0 || span > MAX_CALENDAR_DAYS) throw new ApiFailure('invalid_input', 422);
    const rows = await this.db.tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, this.db.shopId),
          notInArray(orders.status, ['cancelled', 'expired']),
          sql`(${orders.dueAt} at time zone 'Asia/Manila')::date between ${from}::date and ${to}::date`,
        ),
      )
      .orderBy(asc(orders.dueAt))
      .limit(MAX_ROWS);
    const views = await this.reader.views(rows);
    const items = await this.catalog.listItems();
    const days = dayLoads(
      views.map((v) => ({
        dueAt: v.receipt.dueAt,
        status: v.receipt.status,
        lines: v.receipt.lines,
      })),
      items,
      from,
      to,
    );
    return { orders: views.map((v) => this.reader.board(v)), days };
  }

  /** "#012" is order 12, "k7 qp" is code K7QP, a scanned receipt link is its token: open orders and today's. */
  async findOrder(code: string): Promise<BoardOrder[]> {
    const parsed = parseFindInput(code);
    const raw = code.trim();
    let match: SQL | undefined;
    if (parsed?.kind === 'typed') {
      match = or(
        parsed.orderNo !== null ? eq(orders.orderNo, parsed.orderNo) : undefined,
        parsed.code !== null ? eq(orders.pickupCode, parsed.code) : undefined,
      );
    } else if (parsed?.kind === 'receipt') {
      match = eq(orders.token, parsed.token);
    } else if (raw.length >= 16 && raw.length <= 64) {
      match = eq(orders.token, raw);
    }
    if (!match) return [];
    const today = manilaDate(new Date());
    const rows = await this.db.tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, this.db.shopId),
          match,
          or(notInArray(orders.status, FINAL), eq(orders.businessDate, today)),
        ),
      )
      .orderBy(desc(orders.placedAt))
      .limit(20);
    return (await this.reader.views(rows)).map((v) => this.reader.board(v));
  }

  async markSeen(orderId: string): Promise<BoardOrder> {
    const view = await this.view(orderId);
    await this.db.tx
      .update(orders)
      .set({ seenAt: sql`coalesce(${orders.seenAt}, now())` })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
    return this.reader.board(await this.steps.fresh(view.id));
  }

  async getOrderDetail(orderId: string): Promise<OrderView> {
    return this.view(orderId);
  }

  /** A 5-minute link to one of the shop's payment photos (private bucket). */
  async getProofUrl(path: string): Promise<{ url: string }> {
    const [file] = await this.db.tx
      .select({ path: mediaFiles.path })
      .from(paymentProofs)
      .innerJoin(
        mediaFiles,
        and(
          eq(mediaFiles.id, paymentProofs.mediaId),
          eq(mediaFiles.tenantId, paymentProofs.tenantId),
        ),
      )
      .where(
        and(
          eq(paymentProofs.tenantId, this.db.shopId),
          eq(mediaFiles.path, path),
          eq(mediaFiles.kind, 'proof'),
          isNull(mediaFiles.deletedAt),
        ),
      )
      .limit(1);
    if (!file) throw notFound();
    const url = await this.storage.signedRead('proofs', file.path, PROOF_LINK_SECONDS);
    if (!url) throw notFound();
    return { url };
  }

  /** Open orders' chats and today's finished ones with a customer or shop line: waiting first (T87). */
  async listChats(): Promise<ChatSummary[]> {
    const today = manilaDate(new Date());
    const rows = await this.db.tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, this.db.shopId),
          or(notInArray(orders.status, FINAL), eq(orders.businessDate, today)),
        ),
      )
      .orderBy(desc(orders.placedAt))
      .limit(MAX_ROWS);
    const views = await this.reader.views(rows);
    return views
      .filter((v) => v.receipt.messages.some((m) => m.from !== 'system'))
      .flatMap((v) => {
        const chat = this.reader.chat(v);
        return chat ? [chat] : [];
      })
      .sort((a, b) => {
        if (a.waitingSince && b.waitingSince) return a.waitingSince.localeCompare(b.waitingSince);
        if (a.waitingSince) return -1;
        if (b.waitingSince) return 1;
        return b.last.at.localeCompare(a.last.at);
      })
      .slice(0, MAX_CHATS);
  }

  async markChatSeen(orderId: string): Promise<ChatSummary> {
    const view = await this.view(orderId);
    await this.steps.markChatSeen(view.id, new Date().toISOString());
    const chat = this.reader.chat(await this.steps.fresh(view.id));
    if (!chat) throw notFound();
    return chat;
  }

  // ---- Change time, note, delivery --------------------------------------------------------------------

  /** The days and times this order can move to: its own spot and items count as free (T85, T86). */
  async getRescheduleSchedule(orderId: string): Promise<Schedule> {
    const view = await this.view(orderId);
    return this.ownerSchedule(view.receipt.lines, view.id);
  }

  async getOwnerSchedule(
    lines: readonly { itemId: string; qty: number }[],
    orderId?: string,
  ): Promise<Schedule> {
    const except = orderId ? (await this.view(orderId)).id : null;
    return this.ownerSchedule(lines, except);
  }

  /**
   * Moves a pickup or delivery order (T85, T86). Closed days and hours always stop it; a full time, a daily
   * limit or an item's notice days need Allow anyway (`override`, Q9). Daily counts follow the order's day.
   */
  async rescheduleOrder(
    orderId: string,
    scheduledAt: string,
    override: boolean,
  ): Promise<OrderView> {
    const view = await this.steps.locked(orderId);
    if (!canReschedule(view.receipt)) throw new ApiFailure('reschedule_not_allowed', 409);
    const at = new Date(scheduledAt).toISOString();
    const shop = await this.shops.read();
    this.checkOpen(shop, at);
    await this.book.lockSlot(at);
    if (!override) {
      const sched = await this.ownerSchedule(view.receipt.lines, view.id);
      const day = sched.days.find((d) => d.date === manilaDate(at));
      const slot = day?.slots.find((s) => s.at === at);
      if (day?.state === 'too_soon') throw new ApiFailure('notice_too_short', 409);
      if (!day || day.state !== 'open' || !slot || slot.state !== 'open') {
        throw new ApiFailure('slot_full', 409);
      }
    }
    await this.moveCounts(view, view.receipt.lines, at, override);
    const times = dueTimes({
      placedAt: view.receipt.placedAt,
      scheduledAt: at,
      prepMinutes: shop.storefront.prepMinutes,
    });
    await this.db.tx
      .update(orders)
      .set({ scheduledAt: at, dueAt: times.dueAt, startBy: times.startBy })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
    await this.message(view.id, 'schedule', words.receipt.thread.scheduleChanged(receiptDate(at)));
    return this.steps.fresh(view.id);
  }

  async saveOwnerNote(orderId: string, note: string | null): Promise<OrderView> {
    const view = await this.view(orderId);
    await this.db.tx
      .update(orders)
      .set({ ownerNote: emptyToNull(note)?.slice(0, OWNER_NOTE_MAX) ?? null })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
    return this.steps.fresh(view.id);
  }

  /**
   * The rider the owner booked and the tracking link: a new one adds a line to the customer's chat. A field
   * left out stays as it is; an empty one is taken off (T199).
   */
  async saveDeliveryInfo(
    orderId: string,
    input: {
      provider?: string | undefined;
      trackingUrl?: string | undefined;
      riderName?: string | undefined;
      riderPhone?: string | undefined;
    },
  ): Promise<OrderView> {
    const view = await this.steps.locked(orderId);
    if (view.receipt.type !== 'delivery') throw new ApiFailure('invalid_transition', 409);
    const was = {
      name: view.row.riderName,
      phone: view.row.riderPhone,
      provider: view.row.riderProvider,
      trackingUrl: view.row.trackingUrl,
    };
    const next = deliveryInfoChange(was, input);
    if (!next) throw new ApiFailure('invalid_input', 422);
    await this.db.tx
      .update(orders)
      .set({
        riderName: next.name,
        riderPhone: next.phone,
        riderProvider: next.provider,
        trackingUrl: next.trackingUrl,
      })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
    // The customer hears of a new rider or link once; saving the same details again says nothing (T199).
    if (next.name && next.name !== was.name) {
      await this.message(view.id, 'rider', words.shop.thread.rider(next.name));
    }
    if (next.trackingUrl && next.trackingUrl !== was.trackingUrl) {
      await this.message(view.id, 'tracking', words.shop.thread.tracking);
    }
    return this.steps.fresh(view.id);
  }

  // ---- Booking rules and pause ----------------------------------------------------------------------

  async getBookingRules(): Promise<BookingRules> {
    const [s] = await this.db.tx
      .select()
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    if (!s) throw notFound();
    return BookingRulesSchema.parse({
      daysAhead: s.daysAhead,
      slotMinutes: s.slotMinutes,
      ordersPerSlot: s.ordersPerSlot,
      prepMinutes: s.prepMinutes,
      takeOrdersWhileClosed: s.takeOrdersWhileClosed,
    });
  }

  async saveBookingRules(rules: BookingRules): Promise<BookingRules> {
    await this.db.tx
      .update(shopSettings)
      .set({
        daysAhead: rules.daysAhead,
        slotMinutes: rules.slotMinutes,
        ordersPerSlot: rules.ordersPerSlot,
        prepMinutes: rules.prepMinutes,
        takeOrdersWhileClosed: rules.takeOrdersWhileClosed,
      })
      .where(eq(shopSettings.tenantId, this.db.shopId));
    await this.storefront.shopChanged();
    return this.getBookingRules();
  }

  /** Busy for 15 or 30 minutes, paused, or open again; customers see it at once. */
  async setPause(mode: PauseMode): Promise<OpenState> {
    const now = new Date();
    const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
    const [before] = await this.db.tx
      .select({ paused: shopSettings.paused, busyUntil: shopSettings.busyUntil })
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId))
      .for('update');
    const change =
      mode === 'busy_15'
        ? { paused: false, busyUntil: later(15) }
        : mode === 'busy_30'
          ? { paused: false, busyUntil: later(30) }
          : mode === 'pause'
            ? { paused: true, busyUntil: null }
            : { paused: false, busyUntil: null };
    await this.db.tx
      .update(shopSettings)
      .set(change)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    const action = before ? pauseLog(mode, before, now) : null;
    if (action) await this.log.add([{ action }]);
    await this.storefront.shopChanged();
    const shop = await this.shops.read();
    return OpenStateSchema.parse(openState(shop.storefront, now));
  }

  // ---- New order and Edit order (T111) ----------------------------------------------------------------

  async quoteOwnerOrder(payload: OwnerOrderPayload, orderId?: string): Promise<OwnerQuote> {
    const editing = orderId ? await this.view(orderId) : null;
    const shop = await this.shops.read();
    return OwnerQuoteSchema.parse(await this.ownerQuote(shop, payload, editing));
  }

  /** A sale on the screen that a cashier asks a discount for (T231): what its items cost, and whose it is. */
  async saleNow(
    payload: OwnerOrderPayload,
  ): Promise<{ left: number; memberId: string | null; lines: QuoteLine[] }> {
    const q = await this.ownerQuote(await this.shops.read(), payload, null);
    return {
      left: q.subtotal - (q.discount - q.given),
      memberId: (await this.ownerCustomer(payload)).memberId,
      lines: q.lines.filter((l) => l.problems.length === 0),
    };
  }

  /**
   * Gives an open order a discount, or takes it off (T231). The same orders as Edit order, and the same version check;
   * the items keep their prices. A paid order then owes change, which has its own limit and its own yes.
   */
  async setDiscount(orderId: string, input: SetDiscountInput): Promise<OrderView> {
    const view = await this.steps.locked(orderId);
    const block = editBlock(view.receipt);
    if (block) throw new ApiFailure(block, 409);
    if (view.row.version !== input.version) throw new ApiFailure('order_changed', 409);
    if (input.discount === null) {
      if (view.voucher) await this.dropVoucher(view, view.voucher);
      else if (view.given) await this.discounts.change(view, null);
      return this.steps.fresh(view.id);
    }
    const shop = await this.shops.read();
    const next = await this.discounts.check(
      input.discount,
      shop.storefront.info.kind,
      leftForDiscount(view),
      view.id,
    );
    // One or the other (T241): the voucher makes place, and its customer can use it another day.
    await this.discounts.change(
      view.voucher ? await this.dropVoucher(view, view.voucher) : view,
      next,
    );
    return this.steps.fresh(view.id);
  }

  /** Takes the voucher off an open order: its items or its delivery cost what they did before. */
  private async dropVoucher(view: OrderView, voucher: VoucherOnOrder): Promise<OrderView> {
    const { subtotal, deliveryFee, paidAmount, version } = view.row;
    const fee = deliveryFee + (voucher.gives.kind === 'delivery' ? voucher.amount : 0);
    const total = subtotal + fee;
    await this.vouchers.giveBack(view.id, true);
    await this.db.tx
      .update(orders)
      .set({
        discount: 0,
        deliveryFee: fee,
        total,
        downpayment: keptDownpayment(view.row.downpayment, total),
        ...(view.receipt.paymentStatus === 'refunded'
          ? {}
          : { paymentStatus: paidStatusFor(total, paidAmount) }),
        version: version + 1,
        editedAt: new Date().toISOString(),
      })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
    await this.message(
      view.id,
      'changed',
      orderChangeWords.changedLine(orderChangeWords.voucherOff(voucher.code), formatPeso(total)),
    );
    return this.steps.fresh(view.id);
  }

  async createOwnerOrder(input: CreateOwnerOrderInput): Promise<OwnerOrderCreated> {
    const shopId = this.db.shopId;
    const { payload: body, pay, handedOver, clientKey } = input;
    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`order:${shopId}:${clientKey}`}, 0))`,
    );
    const [again] = await this.db.tx
      .select({
        id: orders.id,
        orderNo: orders.orderNo,
        token: orders.token,
        status: orders.status,
      })
      .from(orders)
      .where(and(eq(orders.tenantId, shopId), eq(orders.clientKey, clientKey)));
    if (again) {
      return {
        orderId: again.id,
        orderNo: again.orderNo,
        token: again.token,
        status: OrderStatusEnum.parse(again.status),
      };
    }
    if (handedOver && body.type !== 'walk_in') throw new ApiFailure('invalid_input', 422);
    // An unpaid plan pauses New order too (T174, like checkout in T118 Q11). Checked after the replay above,
    // so a phone resending an order it made before the pause still gets that order. Demo shops never pause.
    if (await this.shops.planPaused()) throw new ApiFailure('plan_paused', 409);

    const shop = await this.shops.read();
    const scheduledAt = body.type === 'walk_in' ? null : body.scheduledAt;
    if (scheduledAt) await this.book.lockSlot(scheduledAt);
    const who = await this.ownerCustomer(body);
    // The member's stamps are held until the commit while their prize is used (Q3, like Place order).
    const held = who.memberId && body.useReward ? await this.ledger.lock(who.memberId) : 0;
    const q = await this.ownerQuote(shop, body, null, true);
    failOnQuote(q, 'slot_full');
    const card = shop.storefront.stampCard;
    const prize = q.discount - q.given;
    const used = who.memberId && prize > 0 && !q.voucher ? q.prize : null;
    // Who may give it, and the yes it needs, before anything is written (T231).
    const given = body.discount
      ? await this.discounts.check(
          body.discount,
          shop.storefront.info.kind,
          q.subtotal - prize,
          null,
        )
      : null;
    if (used && !card.points) {
      // A limited prize loses one piece (S26); the last one can't go twice.
      const took = await this.db.tx.execute<{ ok: boolean }>(
        sql`select private.take_prize() as ok`,
      );
      if (took.rows[0]?.ok !== true) throw new ApiFailure('reward_all_claimed', 409);
    }
    const total = q.total;
    let paidAmount = 0;
    if (pay.kind === 'paid') paidAmount = total;
    if (pay.kind === 'part') {
      const amount = pay.amount ?? 0;
      if (amount <= 0 || amount >= total) {
        throw new ApiFailure('invalid_input', 422, {
          amount: [orderChangeWords.partInvalid(formatPeso(total))],
        });
      }
      paidAmount = amount;
    }

    const now = new Date();
    const placedAt = now.toISOString();
    const { orderNo, businessDate } = await this.book.nextOrderNo(now);
    const due = dueTimes({ placedAt, scheduledAt, prepMinutes: shop.storefront.prepMinutes });
    await this.book.takeDailyCounts(body.lines, manilaDate(due.dueAt), body.override);
    const ticket = this.book.newTicket();
    const account = shop.storefront.payments.find(
      (p) => p.id === body.paymentAccountId && p.method === body.paymentMethod,
    );
    const [order] = await this.db.tx
      .insert(orders)
      .values({
        tenantId: shopId,
        businessDate,
        orderNo,
        token: ticket.token,
        pickupCode: ticket.pickupCode,
        clientKey,
        type: body.type,
        status: 'placed',
        paymentMethod: body.paymentMethod,
        paymentStatus: paidStatusFor(total, paidAmount),
        paymentAccountId: uuidOrNull(account?.id),
        memberId: who.memberId,
        customerName: who.name,
        customerPhone: who.phone,
        customerEmail: who.email,
        ...this.deliveryColumns(body),
        placedAt,
        scheduledAt,
        dueAt: due.dueAt,
        startBy: due.startBy,
        payBy: null,
        subtotal: q.subtotal,
        discount: q.discount,
        deliveryFee: q.deliveryFee,
        total,
        rewardTitle: used ? used.title.slice(0, 60) : null,
        prizeId: used?.id ?? null,
        note: emptyToNull(body.note)?.slice(0, 240) ?? null,
        // The owner made it, so it is seen already (no chime, no New dot).
        seenAt: placedAt,
        lastStepAt: placedAt,
        source: 'owner',
        paidAmount,
        // The part taken now is this order's downpayment (T195): the rest is collected later.
        downpayment: pay.kind === 'part' ? paidAmount : null,
      })
      .returning({ id: orders.id });
    if (!order) throw new ApiFailure('unknown', 500);
    await this.book.writeLines(order.id, shop, q, undefined, q.gift);
    await this.vouchers.use(order.id, q.voucher);
    if (given) await this.discounts.give(order.id, given, q.given);
    if (who.memberId && used) {
      await this.ledger.add(
        {
          memberId: who.memberId,
          kind: 'used',
          delta: -used.uses,
          orderId: order.id,
          unit: unitOf(card),
        },
        held,
      );
    }
    await this.db.tx.insert(orderEvents).values({
      tenantId: shopId,
      orderId: order.id,
      status: 'placed',
      at: placedAt,
      ...(await this.actors.onOrder()),
    });
    await this.money.taken({
      orderId: order.id,
      method: body.paymentMethod,
      amount: paidAmount,
      accountId: uuidOrNull(account?.id),
      at: placedAt,
    });
    // The member's phones get its steps and the stamp push, a walk-in handed over at once too (T145).
    if (who.memberId) await this.subscriptions.linkMemberPhones(order.id, who.memberId);
    let status: OwnerOrderCreated['status'] = 'placed';
    if (handedOver) {
      await this.steps.completeAtCounter(order.id, placedAt);
      status = 'completed';
    }
    // Somebody at the counter sees the shelf, so a count never stops them (T235).
    await this.stock.settle(order.id);
    return { orderId: order.id, orderNo, token: ticket.token, status };
  }

  /**
   * Changes a New, Preparing or Ready order (T111): `order_locked` past Ready, `proof_waiting` while a photo
   * waits, `order_changed` when someone else changed it first. Lines are written again with today's prices
   * (kept lines that sold out since stay), daily counts move with the order, and the customer's chat gets
   * one "changed" line.
   */
  async editOrder(orderId: string, input: EditOrderInput): Promise<OrderView> {
    const view = await this.steps.locked(orderId);
    const block = editBlock(view.receipt);
    if (block) throw new ApiFailure(block, 409);
    if (view.row.version !== input.version) throw new ApiFailure('order_changed', 409);
    const body = input.payload;
    // A discount has its own route: an edit only keeps it and works it out again (T231).
    if (body.discount) throw new ApiFailure('invalid_input', 422);
    const shop = await this.shops.read();
    const scheduledAt = body.type === 'walk_in' ? null : body.scheduledAt;
    if (scheduledAt && scheduledAt !== view.receipt.scheduledAt)
      await this.book.lockSlot(scheduledAt);
    const q = await this.ownerQuote(shop, body, view);
    failOnQuote(q, 'slot_full');
    const who = await this.ownerCustomer(body);
    const due = editedDueTimes({
      was: view.receipt,
      scheduledAt,
      prepMinutes: shop.storefront.prepMinutes,
      now: new Date(),
    });
    await this.moveCounts(view, body.lines, due.dueAt, body.override);

    const written = q.lines.filter((l) => l.problems.length === 0);
    const ticks = await this.keptTicks(view, written);
    const [free] = await this.db.tx
      .select({ variantId: orderLines.variantId })
      .from(orderLines)
      .where(and(eq(orderLines.orderId, view.id), eq(orderLines.isReward, true)));
    // The lines again, as they are now.
    await this.db.tx
      .delete(orderLineOptions)
      .where(
        inArray(
          orderLineOptions.lineId,
          this.db.tx
            .select({ id: orderLines.id })
            .from(orderLines)
            .where(eq(orderLines.orderId, view.id)),
        ),
      );
    await this.db.tx.delete(orderLines).where(eq(orderLines.orderId, view.id));
    await this.book.writeLines(view.id, shop, q, ticks, free?.variantId ?? null);
    await this.discounts.resize(view.given, q.given);
    await this.vouchers.resize(view.id, view.voucher, q.voucher?.amount ?? 0);

    const paid = view.row.paidAmount;
    // Money that came in keeps the way it came (T195: a part paid counts too).
    const keepMethod = view.receipt.paymentStatus === 'paid' || paid > 0;
    const method = keepMethod ? view.receipt.paymentMethod : body.paymentMethod;
    const account = shop.storefront.payments.find(
      (p) => p.id === body.paymentAccountId && p.method === method,
    );
    const stillTransfer = view.row.payBy !== null && method === view.row.paymentMethod;
    await this.db.tx
      .update(orders)
      .set({
        type: body.type,
        memberId: who.memberId,
        customerName: who.name,
        customerPhone: who.phone,
        customerEmail: who.email,
        ...this.editedDelivery(view, body),
        scheduledAt,
        dueAt: due.dueAt,
        startBy: due.startBy,
        subtotal: q.subtotal,
        discount: q.discount,
        deliveryFee: q.deliveryFee,
        total: q.total,
        downpayment: keptDownpayment(view.row.downpayment, q.total),
        note: emptyToNull(body.note)?.slice(0, 240) ?? null,
        paymentMethod: method,
        ...(keepMethod ? {} : { paymentAccountId: uuidOrNull(account?.id) }),
        ...(stillTransfer ? {} : { payBy: null }),
        ...(view.receipt.paymentStatus === 'refunded'
          ? {}
          : { paymentStatus: paidStatusFor(q.total, paid) }),
        version: view.row.version + 1,
        editedAt: new Date().toISOString(),
      })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
    if (q.total !== view.row.total) {
      await this.log.add([
        { action: 'order_changed', orderId: view.id, before: view.row.total, after: q.total },
      ]);
    }
    await this.message(
      view.id,
      'changed',
      orderChangeWords.changedLine(changeSummary(view.receipt.lines, written), formatPeso(q.total)),
    );
    await this.stock.settle(view.id);
    return this.steps.fresh(view.id);
  }

  /** The kitchen's ticks on lines the edit leaves as they were (T228); nobody makes those twice. */
  private async keptTicks(
    view: OrderView,
    after: readonly QuoteLine[],
  ): Promise<ReadonlyMap<QuoteLine, Tick>> {
    const rows = await this.db.tx
      .select({ madeAt: orderLines.madeAt, madeBy: orderLines.madeByStaff })
      .from(orderLines)
      .where(and(eq(orderLines.tenantId, this.db.shopId), eq(orderLines.orderId, view.id)))
      .orderBy(asc(orderLines.sort));
    const before = view.receipt.lines.map((line, i) => {
      const row = rows[i];
      return { ...line, made: row?.madeAt ? { at: row.madeAt, by: row.madeBy } : null };
    });
    const readyAt = view.receipt.status === 'ready' ? view.lastStepAt : null;
    const kept = keptTicks(before, after, readyAt);
    return new Map(
      after.flatMap((line, i) => {
        const tick = kept[i];
        return tick ? [[line, tick] as const] : [];
      }),
    );
  }

  // ---- Shared ------------------------------------------------------------------------------------------

  /** The caller's order, or Not found. */
  async view(orderId: string): Promise<OrderView> {
    const id = uuidOrNull(orderId);
    const view = id ? await this.reader.byId(id) : null;
    if (!view) throw notFound();
    return view;
  }

  private async ownerSchedule(
    lines: readonly { itemId: string; qty: number }[],
    exceptId: string | null,
  ): Promise<Schedule> {
    const shop = await this.shops.read();
    return ownerScheduleDays(
      shop.storefront,
      lines,
      shop.catalog.items,
      await this.book.bookings(exceptId),
      new Date(),
    );
  }

  /** A booked time must be in the shop's hours on an open day, and still to come. */
  private checkOpen(shop: PublicShop, at: string): void {
    const date = manilaDate(at);
    const t = new Date(at).getTime();
    const inside = intervalsForDate(shop.storefront, date).some(
      (i) => t >= i.start.getTime() && t < i.end.getTime(),
    );
    if (!inside || t <= Date.now()) throw new ApiFailure('reschedule_not_allowed', 409);
  }

  /** Daily counts move from the order's old day and lines to its new ones (Allow anyway may go over). */
  private async moveCounts(
    view: OrderView,
    lines: readonly { itemId: string; qty: number }[],
    dueAt: string,
    allowOver: boolean,
  ): Promise<void> {
    await this.book.giveBackDailyCounts(
      view.receipt.lines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
      manilaDate(view.receipt.dueAt),
    );
    await this.book.takeDailyCounts(lines, manilaDate(dueAt), allowOver);
  }

  private async message(
    orderId: string,
    kind: 'rider' | 'tracking' | 'schedule' | 'changed',
    text: string,
  ): Promise<void> {
    await this.db.tx.insert(orderMessages).values({
      tenantId: this.db.shopId,
      orderId,
      kind,
      from: 'shop',
      via: 'app',
      text: text.slice(0, 300),
    });
  }

  /**
   * An edited order's delivery columns (T199). The edit shows the whole address as one line, so the same
   * line sent back keeps the pin, house and floor, with a landmark added after the one it had.
   */
  private editedDelivery(view: OrderView, body: OwnerOrderPayload) {
    if (keepsAddress(view, body)) return {};
    const d = body.type === 'delivery' ? body.delivery : null;
    if (d && d.addressLine.trim() === view.receipt.deliveryAddress) {
      const landmark = [view.row.landmark, emptyToNull(d.landmark)].filter(Boolean).join(', ');
      if (landmark.length <= LANDMARK_MAX) return { landmark: landmark || null };
    }
    return this.deliveryColumns(body);
  }

  private deliveryColumns(body: OwnerOrderPayload) {
    const d = body.type === 'delivery' ? body.delivery : null;
    return {
      addressLine: d ? d.addressLine.trim() : null,
      houseNo: emptyToNull(d?.houseNo),
      floor: emptyToNull(d?.floor),
      landmark: emptyToNull(d?.landmark),
      lat: d?.spot?.lat ?? null,
      lng: d?.spot?.lng ?? null,
      zoneId: uuidOrNull(d?.zoneId),
      distanceM: null,
    };
  }

  /** The customer on an owner-made order: the picked member, or a guest ("Walk-in" without a name). */
  /** What the price check needs of the order's member (their balance and stamps on the way), or null. */
  private async memberStamps(
    body: OwnerOrderPayload,
    shop: PublicShop,
  ): Promise<{ balance: number; pendingStamps: number } | null> {
    if (body.customer.kind !== 'member') return null;
    const id = uuidOrNull(body.customer.memberId);
    const member = id ? await this.accounts.byId(id) : null;
    if (!member || member.erasedAt) return null;
    const account = await this.accounts.account(member, shop.storefront.stampCard);
    return { balance: account.balance, pendingStamps: account.pendingStamps };
  }

  private async ownerCustomer(body: OwnerOrderPayload): Promise<{
    memberId: string | null;
    name: string;
    phone: string | null;
    email: string | null;
  }> {
    const c = body.customer;
    if (c.kind === 'member') {
      const id = uuidOrNull(c.memberId);
      const [member] = id
        ? await this.db.tx
            .select({
              id: members.id,
              name: members.name,
              phone: members.phone,
              email: members.email,
            })
            .from(members)
            .where(
              and(
                eq(members.tenantId, this.db.shopId),
                eq(members.id, id),
                isNull(members.erasedAt),
              ),
            )
        : [];
      if (!member) throw notFound();
      return { memberId: member.id, name: member.name, phone: member.phone, email: member.email };
    }
    let phone: string | null = null;
    if (c.phone) {
      const checked = normalisePhPhone(c.phone);
      if (!checked.ok) {
        throw new ApiFailure('invalid_input', 422, { phone: [orderChangeWords.phoneInvalid] });
      }
      phone = checked.e164;
    }
    return { memberId: null, name: c.name.trim() || orderChangeWords.walkIn, phone, email: null };
  }

  /**
   * The owner's quote: the storefront's prices and line checks, without the customer-only limits (open now,
   * busy, paused, COD limit, minimum order). Booked times keep closed days and hours; full times, daily
   * limits and notice need Allow anyway (P6, Q9). An edit keeps lines already on the order even if they sold
   * out since, and keeps its prize. A stock count never stops the counter (T235).
   */
  private async ownerQuote(
    shop: PublicShop,
    body: OwnerOrderPayload,
    editing: OrderView | null,
    // Placing it: the voucher is held until the order is saved.
    hold = false,
  ): Promise<OwnerQuote & { gift?: string | null | undefined }> {
    const sf = shop.storefront;
    const member = await this.memberStamps(body, shop);
    const base = quote(
      // A member's prize can be used on a new order (Q3); an edit keeps the prize it had.
      { shop: { ...shop, catalog: withoutCounts(shop.catalog) }, now: new Date(), member },
      {
        type: body.type,
        scheduledAt: null,
        lines: body.lines,
        delivery: null,
        paymentMethod: body.paymentMethod,
        paymentAccountId: body.paymentAccountId,
        useReward: editing ? false : body.useReward && member !== null,
        prizeId: body.prizeId,
      },
    );
    const had = new Map<string, number>();
    for (const l of editing?.receipt.lines ?? []) {
      const key = lineIdentity(l);
      had.set(key, (had.get(key) ?? 0) + l.qty);
    }
    const lines = base.lines.map((l) =>
      l.qty <= (had.get(l.identity) ?? 0)
        ? {
            ...l,
            problems: l.problems.filter(
              (p) => p.code !== 'sold_out' && p.code !== 'sold_out_today',
            ),
          }
        : l,
    );
    const good = lines.filter((l) => l.problems.length === 0);
    const subtotal = good.reduce((sum, l) => sum + l.lineTotal, 0);
    const problems: OwnerQuote['problems'] = base.problems.filter(
      (p) => p.code === 'empty_basket' || p.code === 'reward_unavailable',
    );
    const problem = (code: OwnerQuote['problems'][number]['code']) =>
      problems.push({ code, amount: null, km: null });

    if (body.type !== 'walk_in' && !sf.orderTypes.includes(body.type))
      problem('fulfillment_unavailable');
    const pickedAccount =
      body.paymentAccountId === null ||
      sf.payments.some((p) => p.id === body.paymentAccountId && p.method === body.paymentMethod);
    if (!ownerMethods(shop, body.type).includes(body.paymentMethod) || !pickedAccount) {
      problem('payment_unavailable');
    }

    const at = body.type === 'walk_in' ? null : body.scheduledAt;
    if (body.type === 'walk_in' && body.scheduledAt) problem('slot_unavailable');
    if (at && at !== editing?.receipt.scheduledAt) {
      const date = manilaDate(at);
      const t = new Date(at).getTime();
      const closed =
        !intervalsForDate(sf, date).some((i) => t >= i.start.getTime() && t < i.end.getTime()) ||
        t <= Date.now();
      if (closed) problem('slot_unavailable');
      else if (!body.override) {
        const sched = ownerScheduleDays(
          sf,
          body.lines,
          shop.catalog.items,
          await this.book.bookings(editing?.id ?? null),
          new Date(),
        );
        const day = sched.days.find((d) => d.date === date);
        const slot = day?.slots.find((s) => s.at === new Date(at).toISOString());
        if (!day || day.state !== 'open' || !slot || slot.state !== 'open')
          problem('slot_unavailable');
      }
    }

    let fee = 0;
    if (body.type === 'delivery') {
      const kept = editing !== null && keepsAddress(editing, body);
      if (!kept && (!body.delivery || body.delivery.addressLine.trim() === ''))
        problem('zone_required');
      const zone = sf.delivery.zones.find((z) => z.id === body.delivery?.zoneId);
      fee = body.deliveryFee ?? zone?.fee ?? 0;
      // An order with free delivery says ₱0, and an edit sends that back: its fee is what the voucher took off.
      const waived = editing?.voucher?.gives.kind === 'delivery' ? editing.voucher.amount : 0;
      if (fee === 0) fee = waived;
    }
    const ask =
      editing || !body.voucherCode
        ? null
        : await this.vouchers.ask(body.voucherCode, await this.ownerCustomer(body), hold);
    const kept = editing?.voucher ?? null;
    const gives = kept?.gives ?? ask?.voucher?.gives;
    const code = ownerVoucher(
      {
        kept,
        code: editing ? null : body.voucherCode,
        ask,
        other: body.useReward || Boolean(body.discount),
      },
      {
        subtotal,
        lines: good,
        // Somebody at the counter sees the shelf (T235): only an item off the menu can't be free.
        freePrice: freePrice(gives, shop.catalog.items, () => true),
        deliveryFee: body.type === 'delivery' ? fee : null,
        now: new Date(),
      },
    );
    if (code.problem) problems.push(code.problem);
    if (code.voucher) {
      const total = subtotal - code.off + fee - code.fee;
      return {
        ...base,
        lines,
        subtotal,
        discount: code.off,
        given: 0,
        voucher: code.voucher,
        gift: voucherGift(gives),
        deliveryFee: fee - code.fee,
        total,
        distanceM: null,
        slots: [],
        readyEstimate: at ?? base.readyEstimate,
        problems,
      };
    }
    // The prize first, then the discount from the counter on what is left (T231). An edit keeps both.
    const prize = Math.min(
      editing ? editing.row.discount - (editing.given?.amount ?? 0) : base.discount,
      subtotal,
    );
    const left = subtotal - prize;
    const given = editing
      ? this.discounts.resized(editing.given, left)
      : body.discount
        ? discountOff(await this.discounts.sum(body.discount), left)
        : 0;
    const discount = prize + given;
    return {
      ...base,
      lines,
      subtotal,
      discount,
      given,
      deliveryFee: fee,
      total: subtotal - discount + fee,
      distanceM: null,
      slots: [],
      readyEstimate: at ?? base.readyEstimate,
      problems,
    };
  }
}

/**
 * An edited delivery that sends no address keeps the one it has (T199): the customer's pin, house, floor
 * and landmark stay for the rider when only the items or the time changed.
 */
function keepsAddress(editing: OrderView, body: OwnerOrderPayload): boolean {
  return body.type === 'delivery' && body.delivery === null && editing.receipt.type === 'delivery';
}
