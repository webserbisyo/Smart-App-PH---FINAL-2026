import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  amountDueNow,
  askStatus,
  AskStateEnum,
  BoardOrderSchema,
  chatKey,
  ChatSummarySchema,
  chatLock,
  defaultMemberPicture,
  discountLabel,
  formatPeso,
  isTransfer,
  lastLine,
  NO_REFERENCE,
  orderProofs,
  OrderPaymentSchema,
  OrderReceiptSchema,
  OrderRowSchema,
  OrderStatusEnum,
  OwnerAvatarSchema,
  OfflineFlagEnum,
  OwnerOrderSchema,
  PaymentMethodEnum,
  PaymentSchema,
  unseenCount,
  usedVoucher,
  voucherLabel,
  waitingSince,
  words,
  type BoardOrder,
  type ChatSummary,
  type OrderDiscount,
  type OrderMessage,
  type OrderReceipt,
  type OrderRow,
  type OwnerAvatar,
  type OrderPayment,
  type OwnerOrder,
  type Payment,
  type Proof,
  type MemberStamps,
  type VoucherOnOrder,
} from '@smartapp/core';
import { and, asc, desc, eq, getTableColumns, inArray, isNull, sql } from 'drizzle-orm';
import { actorOf, StaffFaces } from '../activity/staff-faces.js';
import { Db } from '../db/db.service.js';
import {
  asks,
  itemPhotos,
  mediaFiles,
  members,
  orderEvents,
  orderLineOptions,
  orderLines,
  orderMessages,
  orderPayments,
  orderRatings,
  orders,
  paymentAccounts,
  paymentProofs,
  stampCards,
  stampEntries,
  tenants,
} from '../db/generated/schema.js';
import { MediaService } from '../media/media.service.js';
import { OrderDiscounts, shownCards, type Given } from './order-discounts.js';
import { OrderReturns, type SoldLine } from './order-returns.js';
import { OrderVouchers } from './order-vouchers.js';
import { SaleTakers } from './sale-rows.js';

// A size or add-on removed from the menu after the sale (X1): the line keeps its words, the link is gone.
const GONE_ID = 'removed';
// Stands for the owner where only the person's row is asked: orders from before the team had logins name nobody.
const OWNER = 'owner';

type OrderRowDb = typeof orders.$inferSelect;

/** One order as the API knows it: the receipt plus what only the shop sees. */
export interface OrderView {
  id: string;
  row: OrderRowDb;
  receipt: OrderReceipt;
  proofs: Proof[];
  isFirstOrder: boolean;
  isMember: boolean;
  memberStamps: MemberStamps | null;
  customerAvatar: OwnerAvatar | null;
  lastStepAt: string;
  photos: Map<string, string>;
  // The receipt's lines as the money rules read them, in the same order (T230).
  lines: SoldLine[];
  // The discount given at the counter: a part of the row's `discount`; the rest is the member's prize (T231).
  given: Given | null;
  // The voucher on it, and what it saves (T241).
  voucher: VoucherOnOrder | null;
}

function iso(value: string): string;
function iso(value: string | null): string | null;
function iso(value: string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

function groupBy<T, K>(rows: readonly T[], key: (row: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = out.get(k);
    if (list) list.push(row);
    else out.set(k, [row]);
  }
  return out;
}

function message(
  id: string,
  at: string,
  part: Partial<Omit<OrderMessage, 'id' | 'at'>>,
): OrderMessage {
  return {
    id,
    at,
    kind: part.kind ?? 'status',
    status: part.status ?? null,
    proof: part.proof ?? null,
    text: part.text ?? null,
    from: part.from ?? 'system',
    via: part.via ?? 'app',
    seenAt: part.seenAt ?? null,
  };
}

/**
 * Reads orders for the storefront's receipt and the owner's Orders (api.md "Storefront" and "Orders"). Every
 * list reads each order table once for all the orders it shows (never one query per order). The chat is put
 * together from the facts that cause it: status steps from order_events, photos and the shop's answers from
 * payment_proofs, a cancel or refund from the order, rider, tracking, time and change lines from
 * order_messages. Nothing is stored twice.
 */
/** How far a member is: stamps stop at a full card, points keep adding up (T240). */
function stampsOf(balance: number, goal: number, unit: string): MemberStamps {
  if (unit === 'point') return { have: Math.max(0, balance), goal, unit: 'point' };
  return { have: Math.max(0, Math.min(balance, goal)), goal, unit: 'stamp' };
}

@Injectable()
export class OrderReader {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
    @Inject(OrderReturns) private readonly returns: OrderReturns,
    @Inject(OrderDiscounts) private readonly discounts: OrderDiscounts,
    @Inject(OrderVouchers) private readonly vouchers: OrderVouchers,
    @Inject(SaleTakers) private readonly takers: SaleTakers,
  ) {}

  async byToken(token: string): Promise<OrderView | null> {
    if (token.length < 16 || token.length > 64) return null;
    const [row] = await this.db.tx
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.token, token)));
    if (!row) return null;
    const [view] = await this.views([row]);
    return view ?? null;
  }

  async byId(id: string): Promise<OrderView | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const [row] = await this.db.tx
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, id)));
    if (!row) return null;
    const [view] = await this.views([row]);
    return view ?? null;
  }

  /** Builds the views of these rows, in the same order. */
  async views(rows: readonly OrderRowDb[]): Promise<OrderView[]> {
    if (rows.length === 0) return [];
    const shopId = this.db.shopId;
    const tx = this.db.tx;
    const ids = rows.map((r) => r.id);
    const [shop] = await tx
      .select({ slug: tenants.slug })
      .from(tenants)
      .where(eq(tenants.id, shopId));
    const slug = shop?.slug ?? '';

    const lineRows = await tx
      .select()
      .from(orderLines)
      .where(and(eq(orderLines.tenantId, shopId), inArray(orderLines.orderId, ids)))
      .orderBy(asc(orderLines.orderId), asc(orderLines.sort));
    const lineIds = lineRows.map((l) => l.id);
    const optionRows =
      lineIds.length === 0
        ? []
        : await tx
            .select()
            .from(orderLineOptions)
            .where(
              and(eq(orderLineOptions.tenantId, shopId), inArray(orderLineOptions.lineId, lineIds)),
            );
    const eventRows = await tx
      .select()
      .from(orderEvents)
      .where(
        and(
          eq(orderEvents.tenantId, shopId),
          inArray(orderEvents.orderId, ids),
          isNull(orderEvents.undoneAt),
        ),
      )
      .orderBy(asc(orderEvents.at), asc(orderEvents.id));
    const messageRows = await tx
      .select()
      .from(orderMessages)
      .where(and(eq(orderMessages.tenantId, shopId), inArray(orderMessages.orderId, ids)))
      .orderBy(asc(orderMessages.createdAt));
    const proofRows = await tx
      .select({
        id: paymentProofs.id,
        orderId: paymentProofs.orderId,
        referenceNo: paymentProofs.referenceNo,
        status: paymentProofs.status,
        rejectReason: paymentProofs.rejectReason,
        seenAt: paymentProofs.seenAt,
        decidedAt: paymentProofs.decidedAt,
        createdAt: paymentProofs.createdAt,
        path: mediaFiles.path,
        deletedAt: mediaFiles.deletedAt,
      })
      .from(paymentProofs)
      .leftJoin(mediaFiles, eq(mediaFiles.id, paymentProofs.mediaId))
      .where(and(eq(paymentProofs.tenantId, shopId), inArray(paymentProofs.orderId, ids)))
      .orderBy(asc(paymentProofs.createdAt));
    const ratingRows = await tx
      .select()
      .from(orderRatings)
      .where(and(eq(orderRatings.tenantId, shopId), inArray(orderRatings.orderId, ids)));

    const accountIds = [
      ...new Set(rows.flatMap((r) => (r.paymentAccountId ? [r.paymentAccountId] : []))),
    ];
    const accounts =
      accountIds.length === 0
        ? []
        : await tx
            .select()
            .from(paymentAccounts)
            .where(
              and(eq(paymentAccounts.tenantId, shopId), inArray(paymentAccounts.id, accountIds)),
            );
    const accountOf = new Map(accounts.map((a) => [a.id, a]));
    const qrOf = new Map<string, string | null>();
    for (const a of accounts) qrOf.set(a.id, await this.media.refById(a.qrMediaId));

    // First order: no earlier order from the same mobile number at this shop.
    const phones = [...new Set(rows.flatMap((r) => (r.customerPhone ? [r.customerPhone] : [])))];
    const firsts =
      phones.length === 0
        ? []
        : await tx
            .select({
              phone: orders.customerPhone,
              first: sql<string>`min(${orders.placedAt})`,
            })
            .from(orders)
            .where(and(eq(orders.tenantId, shopId), inArray(orders.customerPhone, phones)))
            .groupBy(orders.customerPhone);
    const firstOf = new Map(firsts.map((f) => [f.phone, new Date(f.first).getTime()]));

    // Members on these orders: their face and their stamps toward the prize.
    const memberIds = [...new Set(rows.flatMap((r) => (r.memberId ? [r.memberId] : [])))];
    const memberRows =
      memberIds.length === 0
        ? []
        : await tx
            .select({
              id: members.id,
              name: members.name,
              avatar: members.avatar,
              erasedAt: members.erasedAt,
            })
            .from(members)
            .where(and(eq(members.tenantId, shopId), inArray(members.id, memberIds)));
    const balances =
      memberIds.length === 0
        ? []
        : await tx
            .select({
              memberId: stampEntries.memberId,
              n: sql<number>`coalesce(sum(${stampEntries.delta}), 0)::int`,
            })
            .from(stampEntries)
            .where(
              and(eq(stampEntries.tenantId, shopId), inArray(stampEntries.memberId, memberIds)),
            )
            .groupBy(stampEntries.memberId);
    const [card] = await tx
      .select({
        status: stampCards.status,
        unit: stampCards.unit,
        // What a first prize needs: the stamps on the card, or the points of the cheapest prize (T240).
        needed: sql<number>`case ${stampCards.unit} when 'point'
          then coalesce((select min(p.points) from public.point_prizes p
            where p.tenant_id = ${shopId} and p.off_at is null), 5000)
          else ${stampCards.stampsNeeded} end`.mapWith(Number),
      })
      .from(stampCards)
      .where(eq(stampCards.tenantId, shopId));
    const memberOf = new Map(memberRows.map((m) => [m.id, m]));
    const balanceOf = new Map(balances.map((b) => [b.memberId, Number(b.n)]));

    // The first photo of each ordered item, for the ticket's photo stack and My orders.
    const photos = await this.photosOf(lineRows.map((l) => l.itemId));

    // Only an order that is over can have money that went back later.
    const told = await this.returns.told(
      rows.filter((r) => r.status === 'completed' || r.status === 'cancelled').map((r) => r.id),
    );

    const givenOf = await this.discounts.on(rows.filter((r) => r.discount > 0).map((r) => r.id));

    const voucherOf = await this.vouchers.on(ids);

    const linesOf = groupBy(lineRows, (l) => l.orderId);
    const optionsOf = groupBy(optionRows, (o) => o.lineId);
    const eventsOf = groupBy(eventRows, (e) => e.orderId);
    const messagesOf = groupBy(messageRows, (m) => m.orderId);
    const proofsOf = groupBy(proofRows, (p) => p.orderId);
    const ratingOf = new Map(ratingRows.map((r) => [r.orderId, r]));

    return rows.map((row) => {
      const placedAt = iso(row.placedAt);
      const lines = (linesOf.get(row.id) ?? []).map((l) => {
        const opts = optionsOf.get(l.id) ?? [];
        return {
          name: l.name,
          variantLabel: l.variantLabel,
          optionLabels: opts.map((o) => o.name),
          note: l.note,
          qty: l.qty,
          unitPrice: l.unitPrice,
          lineTotal: l.lineTotal,
          itemId: l.itemId,
          variantId: l.variantId ?? GONE_ID,
          optionIds: opts.flatMap((o) => (o.optionId ? [o.optionId] : [])),
        };
      });

      const events = (eventsOf.get(row.id) ?? []).map((e) => ({
        status: OrderStatusEnum.parse(e.status),
        at: iso(e.at),
      }));
      if (events.length === 0) events.push({ status: 'placed', at: placedAt });

      const proofs: Proof[] = (proofsOf.get(row.id) ?? []).map((p) => ({
        id: p.id,
        status: p.status === 'approved' || p.status === 'rejected' ? p.status : 'pending',
        referenceNo: p.referenceNo ?? NO_REFERENCE,
        // The photo goes after 30 days; its row and reference stay (T81).
        path: p.path && !p.deletedAt ? p.path : `gone/${p.id}`,
        uploadedAt: iso(p.createdAt),
        rejectReason: p.rejectReason,
      }));

      const thread: OrderMessage[] = [];
      for (const [i, p] of (proofsOf.get(row.id) ?? []).entries()) {
        const proof = proofs[i];
        if (!proof) continue;
        thread.push(
          message(`${p.id}-m`, proof.uploadedAt, {
            kind: 'proof',
            proof,
            from: 'customer',
            seenAt: iso(p.seenAt),
          }),
        );
        if (p.decidedAt && proof.status === 'approved') {
          thread.push(
            message(`${p.id}-a`, iso(p.decidedAt), {
              text: words.shop.thread.paymentApproved,
              from: 'shop',
            }),
          );
        }
        if (p.decidedAt && proof.status === 'rejected') {
          thread.push(
            message(`${p.id}-r`, iso(p.decidedAt), {
              text: words.shop.thread.paymentRejected(p.rejectReason ?? ''),
              from: 'shop',
            }),
          );
        }
      }
      for (const [i, e] of events.entries()) {
        if (i === 0) continue;
        thread.push(
          message(`${row.id}-${e.status}-${i}`, e.at, {
            status: e.status,
            text: e.status === 'expired' ? words.shop.thread.expired : null,
          }),
        );
      }
      if (row.status === 'cancelled') {
        const at = events.at(-1)?.at ?? placedAt;
        thread.push(
          message(`${row.id}-cancel`, at, {
            text:
              row.refundAmount !== null && row.refundReason && !told.sentLater.has(row.id)
                ? words.shop.thread.refunded(formatPeso(row.refundAmount), row.refundReason)
                : words.shop.thread.cancelled(row.cancelReason ?? ''),
            from: 'shop',
          }),
        );
      }
      for (const line of told.lines.get(row.id) ?? []) {
        thread.push(message(line.id, line.at, { text: line.text, from: 'shop' }));
      }
      for (const m of messagesOf.get(row.id) ?? []) {
        thread.push(
          message(m.id, iso(m.createdAt), {
            kind:
              m.kind === 'rider' || m.kind === 'tracking' || m.kind === 'changed'
                ? m.kind
                : 'schedule',
            text: m.text,
            from: m.from === 'customer' || m.from === 'system' ? m.from : 'shop',
            via: m.via === 'messenger' ? 'messenger' : 'app',
            seenAt: iso(m.seenAt),
          }),
        );
      }
      thread.sort((a, b) => a.at.localeCompare(b.at));

      const account = row.paymentAccountId ? accountOf.get(row.paymentAccountId) : undefined;
      const method = PaymentMethodEnum.parse(row.paymentMethod);
      const rating = ratingOf.get(row.id);
      const given = givenOf.get(row.id) ?? null;
      const voucher = voucherOf.get(row.id) ?? null;
      const receipt = OrderReceiptSchema.parse({
        slug,
        orderNo: row.orderNo,
        token: row.token,
        type: row.type,
        status: row.status,
        paymentStatus: row.paymentStatus,
        paymentMethod: method,
        placedAt,
        scheduledAt: iso(row.scheduledAt),
        customerName: row.customerName,
        deliveryAddress:
          row.type === 'delivery'
            ? [row.houseNo, row.floor, row.addressLine, row.landmark].filter(Boolean).join(', ')
            : null,
        events,
        messages: thread,
        lines,
        totals: {
          subtotal: row.subtotal,
          discount: row.discount,
          deliveryFee: row.deliveryFee,
          total: row.total,
        },
        paidAmount: row.paidAmount,
        downpayment: row.downpayment,
        balanceMethod: row.balanceMethod,
        returnedAmount: row.returnedAmount,
        rewardTitle: row.rewardTitle,
        discountLabel:
          given?.kind === 'cards'
            ? discountLabel(
                given.cards.map((c) => c.kind),
                row.discount - given.amount,
              )
            : voucher && voucher.gives.kind !== 'delivery'
              ? voucherLabel(voucher.code)
              : null,
        voucher: voucher && usedVoucher(voucher),
        payment: isTransfer(method)
          ? {
              method,
              accountId: account?.id ?? null,
              bank: account?.bank ?? null,
              accountName: account?.accountName ?? null,
              accountNumber: account?.accountNumber ?? null,
              qr: account ? (qrOf.get(account.id) ?? null) : null,
              // What to send now: the downpayment of an order paid ahead (T195), else the total.
              amount: amountDueNow(row),
            }
          : null,
        rider: row.riderName
          ? { name: row.riderName, phone: row.riderPhone, provider: row.riderProvider }
          : null,
        trackingUrl: row.trackingUrl,
        refund:
          row.refundAmount !== null && row.refundReason && row.refundedAt
            ? { amount: row.refundAmount, reason: row.refundReason, at: iso(row.refundedAt) }
            : null,
        rating: rating
          ? { stars: rating.stars, comment: rating.comment, at: iso(rating.createdAt) }
          : null,
        cancelReason: row.cancelReason,
        expiresAt:
          row.status === 'placed' && row.paymentStatus === 'unpaid' ? iso(row.payBy) : null,
        note: row.note,
        dueAt: iso(row.dueAt),
        startBy: iso(row.startBy),
        pickupCode: row.pickupCode,
      });

      const member = row.memberId ? memberOf.get(row.memberId) : undefined;
      const live = member && !member.erasedAt ? member : undefined;
      const avatar = live ? OwnerAvatarSchema.safeParse(live.avatar) : null;
      const goal = card?.needed ?? 0;
      return {
        id: row.id,
        row,
        receipt,
        proofs,
        isFirstOrder:
          row.customerPhone !== null &&
          firstOf.get(row.customerPhone) === new Date(row.placedAt).getTime(),
        isMember: live !== undefined,
        memberStamps:
          live && card?.status === 'on' && goal > 0
            ? stampsOf(balanceOf.get(live.id) ?? 0, goal, card.unit)
            : null,
        customerAvatar: live
          ? avatar?.success
            ? avatar.data
            : defaultMemberPicture(live.name)
          : null,
        lastStepAt: iso(row.lastStepAt),
        photos,
        lines: (linesOf.get(row.id) ?? []).map((l) => ({
          id: l.id,
          itemId: l.itemId,
          qty: l.qty,
          lineTotal: l.lineTotal,
          isReward: l.isReward,
        })),
        given,
        voucher,
      };
    });
  }

  /** The first photo of each of these items. */
  async photosOf(items: readonly string[]): Promise<Map<string, string>> {
    const photos = new Map<string, string>();
    const ids = [...new Set(items)];
    if (ids.length === 0) return photos;
    const rows = await this.db.tx
      .select({ itemId: itemPhotos.itemId, bucket: mediaFiles.bucket, path: mediaFiles.path })
      .from(itemPhotos)
      .innerJoin(mediaFiles, eq(mediaFiles.id, itemPhotos.mediaId))
      .where(and(eq(itemPhotos.tenantId, this.db.shopId), inArray(itemPhotos.itemId, ids)))
      .orderBy(asc(itemPhotos.itemId), asc(itemPhotos.sort));
    for (const p of rows) {
      if (photos.has(p.itemId)) continue;
      const ref = this.media.refFor(p.bucket, p.path);
      if (ref) photos.set(p.itemId, ref);
    }
    return photos;
  }

  board(view: OrderView): BoardOrder {
    const r = view.receipt;
    const row = view.row;
    return BoardOrderSchema.parse({
      id: view.id,
      token: r.token,
      orderNo: r.orderNo,
      type: r.type,
      status: r.status,
      paymentStatus: r.paymentStatus,
      paymentMethod: r.paymentMethod,
      paymentAccountId: row.paymentAccountId,
      scheduledAt: r.scheduledAt,
      placedAt: r.placedAt,
      customerName: r.customerName,
      isFirstOrder: view.isFirstOrder,
      isMember: view.isMember,
      hasReward: r.rewardTitle !== null,
      itemsSummary: r.lines.map((l) => `${l.qty} × ${l.name}`).join(', '),
      total: r.totals.total,
      dueAt: r.dueAt,
      startBy: r.startBy,
      pickupCode: r.pickupCode,
      seenAt: iso(row.seenAt),
      lines: r.lines.slice(0, 8).map((l) => ({
        qty: l.qty,
        name: l.name,
        variantLabel: l.variantLabel,
        optionLabels: l.optionLabels,
        note: l.note || null,
        photo: view.photos.get(l.itemId) ?? null,
      })),
      moreLines: Math.max(0, r.lines.length - 8),
      note: r.note,
      ownerNote: row.ownerNote,
      deliveryArea: r.type === 'delivery' ? (row.addressLine?.split(',')[0]?.trim() ?? null) : null,
      lastStepAt: view.lastStepAt,
      expiresAt: r.expiresAt,
      memberStamps: view.memberStamps,
      customerAvatar: view.customerAvatar,
      source: row.source === 'owner' ? 'owner' : 'storefront',
      paidAmount: row.paidAmount,
      downpayment: row.downpayment,
      balanceMethod: r.balanceMethod,
      returnedAmount: row.returnedAmount,
    });
  }

  /** Every amount that came in or went back on an order, oldest first (T226). */
  private async payments(view: OrderView): Promise<OrderPayment[]> {
    const rows = await this.db.tx
      .select({ ...getTableColumns(orderPayments), yes: asks.answeredBy })
      .from(orderPayments)
      .leftJoin(asks, eq(asks.id, orderPayments.askId))
      .where(and(eq(orderPayments.tenantId, this.db.shopId), eq(orderPayments.orderId, view.id)))
      .orderBy(asc(orderPayments.at), desc(orderPayments.kind), asc(orderPayments.id));
    const people = await this.faces.byId(rows.flatMap((r) => [r.staffId, r.yes]));
    const came = await this.returns.items(
      rows.map((r) => r.returnId),
      view.photos,
    );
    return rows.map((r) =>
      OrderPaymentSchema.parse({
        id: r.id,
        kind: r.kind,
        cause: r.cause,
        method: r.method,
        amount: r.amount,
        at: iso(r.at),
        by: r.by === 'copied' ? null : actorOf(r.by === 'support', people.get(r.staffId ?? '')),
        photo: r.proofId !== null,
        // Sent by the person who said yes: a promise has one name, not two.
        yes: r.yes === null || r.yes === r.staffId ? null : actorOf(false, people.get(r.yes)),
        back: r.returnId === null ? null : came.get(r.returnId),
      }),
    );
  }

  async owner(view: OrderView): Promise<OwnerOrder> {
    const row = view.row;
    const back = await this.returns.back(view.id);
    return OwnerOrderSchema.parse({
      ...view.receipt,
      id: view.id,
      lines: view.receipt.lines.map((line, i) => {
        const sold = view.lines[i];
        return {
          ...line,
          id: sold?.id,
          isReward: sold?.isReward,
          back: back.get(sold?.id ?? '') ?? 0,
          photo: view.photos.get(line.itemId) ?? null,
        };
      }),
      customerPhone: row.customerPhone || null,
      customerEmail: row.customerEmail,
      customerAvatar: view.customerAvatar,
      isFirstOrder: view.isFirstOrder,
      isMember: view.isMember,
      proofs: view.proofs,
      seenAt: iso(row.seenAt),
      ownerNote: row.ownerNote,
      lastStepAt: view.lastStepAt,
      source: row.source === 'owner' ? 'owner' : 'storefront',
      version: row.version,
      editedAt: iso(row.editedAt),
      memberId: view.isMember ? row.memberId : null,
      payments: await this.payments(view),
      promises: await this.returns.promises(view.id, view.photos),
      askId: await this.openAsk(view.id),
      given: await this.given(view.given),
      takenBy: await this.takenBy(view.id),
      memberStamps: view.memberStamps,
      offline:
        row.origin === 'offline'
          ? {
              label: row.offlineLabel ?? '',
              flags: row.offlineFlags.flatMap((f) => {
                const flag = OfflineFlagEnum.safeParse(f);
                return flag.success ? [flag.data] : [];
              }),
              soldAt: iso(row.clientPlacedAt),
              sentAt: iso(row.syncedAt),
            }
          : null,
    });
  }

  /** Who took it at the counter, for "Served by" on the receipt (T234); null for an order from the app. */
  private async takenBy(orderId: string): Promise<Actor | null> {
    const id = (await this.takers.of([{ id: orderId }], OWNER)).get(orderId);
    if (id === undefined) return null;
    const people = id === OWNER ? null : await this.faces.byId([id]);
    return actorOf(false, people?.get(id));
  }

  /** The discount given at the counter, by whom and with whose yes (T231). Never a whole card number. */
  private async given(given: Given | null): Promise<OrderDiscount | null> {
    if (given === null) return null;
    const boss = given.kind === 'pesos' ? (given.yes?.by ?? null) : null;
    const people = await this.faces.byId([given.staffId, boss]);
    const base = {
      amount: given.amount,
      at: iso(given.at),
      by: actorOf(false, people.get(given.staffId)),
    };
    return given.kind === 'cards'
      ? {
          ...base,
          kind: 'cards',
          percent: given.percent,
          people: given.people,
          cards: shownCards(given.cards),
        }
      : {
          ...base,
          kind: 'pesos',
          why: given.why,
          yes: boss === null ? null : actorOf(false, people.get(boss)),
        };
  }

  /** The question this person is waiting on, or has a yes for, so the screen goes on after a reload (T230). */
  private async openAsk(orderId: string): Promise<string | null> {
    const me = this.db.staff;
    if (!me) return null;
    const [ask] = await this.db.tx
      .select()
      .from(asks)
      .where(
        and(
          eq(asks.tenantId, this.db.shopId),
          eq(asks.orderId, orderId),
          eq(asks.askedBy, me.id),
          isNull(asks.promisedAt),
        ),
      )
      .orderBy(desc(asks.askedAt))
      .limit(1);
    if (!ask) return null;
    const now = askStatus({ ...ask, state: AskStateEnum.parse(ask.state) }, new Date());
    return now === 'waiting' || now === 'yes' ? ask.id : null;
  }

  payment(view: OrderView): Payment {
    return PaymentSchema.parse({
      orderId: view.id,
      method: view.receipt.paymentMethod,
      status: view.receipt.paymentStatus,
      amount: view.receipt.totals.total,
      paidAmount: view.row.paidAmount,
      proofs: view.proofs,
    });
  }

  chat(view: OrderView): ChatSummary | null {
    const messages = view.receipt.messages;
    const last = lastLine(messages);
    if (!last) return null;
    return ChatSummarySchema.parse({
      key: chatKey({
        id: view.id,
        isMember: view.isMember,
        customerPhone: view.row.customerPhone ?? '',
      }),
      orderId: view.id,
      orderNo: view.receipt.orderNo,
      status: view.receipt.status,
      type: view.receipt.type,
      total: view.receipt.totals.total,
      customerName: view.receipt.customerName,
      customerPhone: view.row.customerPhone || null,
      isMember: view.isMember,
      isFirstOrder: view.isFirstOrder,
      memberStamps: view.memberStamps,
      customerAvatar: view.customerAvatar,
      last,
      waitingSince: waitingSince(messages),
      unseen: unseenCount(messages),
      photosUsed: orderProofs(messages).length,
      lock: chatLock(view.receipt.status),
    });
  }

  row(view: OrderView): OrderRow {
    const r = view.receipt;
    return OrderRowSchema.parse({
      slug: r.slug,
      token: r.token,
      orderNo: r.orderNo,
      type: r.type,
      status: r.status,
      paymentStatus: r.paymentStatus,
      total: r.totals.total,
      placedAt: r.placedAt,
      scheduledAt: r.scheduledAt,
      itemCount: r.lines.reduce((n, l) => n + l.qty, 0),
      summary: r.lines.map((l) => `${l.qty} × ${l.name}`).join(', '),
      photos: r.lines
        .flatMap((l) => {
          const photo = view.photos.get(l.itemId);
          return photo ? [photo] : [];
        })
        .slice(0, 3),
      paymentMethod: r.paymentMethod,
      paidAmount: r.paidAmount,
      expiresAt: r.expiresAt,
      ratingStars: r.rating?.stars ?? null,
    });
  }
}
