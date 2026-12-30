import { Inject, Injectable } from '@nestjs/common';
import {
  awaitsTransfer,
  BoardStatusEnum,
  CANCELLED_SHOWS_MINUTES,
  defaultMemberPicture,
  KitchenBoardSchema,
  manilaDate,
  manilaToDate,
  OrderTypeEnum,
  OwnerAvatarSchema,
  PaymentMethodEnum,
  PaymentStatusEnum,
  usualMinutes,
  type KitchenBoard,
  type MakeLine,
  type OwnerAvatar,
} from '@smartapp/core';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../db/db.service.js';
import {
  itemPhotos,
  mediaFiles,
  members,
  orderLineOptions,
  orderLines,
  orders,
} from '../db/generated/schema.js';
import { MediaService } from '../media/media.service.js';

const TimedSchema = z.array(z.object({ minutes: z.coerce.number().nullable() }));
const iso = (value: string) => new Date(value).toISOString();

/** A bank or e-wallet order with no money in yet: the kitchen neither sees it nor can move it. */
export function waitsForMoney(row: {
  paymentStatus: string;
  paymentMethod: string;
  paidAmount: number;
}): boolean {
  return awaitsTransfer({
    paymentStatus: PaymentStatusEnum.parse(row.paymentStatus),
    paymentMethod: PaymentMethodEnum.parse(row.paymentMethod),
    paidAmount: row.paidAmount,
  });
}

/**
 * The board, read on its own: a tablet asks every 5 seconds all day, so it takes 6 small queries and never the full
 * order with its money, chat and photos (OrderReader). What it doesn't select can't leak.
 */
@Injectable()
export class BoardReader {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(MediaService) private readonly media: MediaService,
  ) {}

  async board(): Promise<KitchenBoard> {
    const now = new Date();
    const shopId = this.db.shopId;
    const since = new Date(now.getTime() - CANCELLED_SHOWS_MINUTES * 60_000).toISOString();
    const rows = await this.db.tx
      .select({
        id: orders.id,
        orderNo: orders.orderNo,
        type: orders.type,
        status: orders.status,
        customerName: orders.customerName,
        memberId: orders.memberId,
        placedAt: orders.placedAt,
        scheduledAt: orders.scheduledAt,
        dueAt: orders.dueAt,
        startBy: orders.startBy,
        lastStepAt: orders.lastStepAt,
        editedAt: orders.editedAt,
        note: orders.note,
        // Only to leave out an order that still waits for its transfer.
        paymentStatus: orders.paymentStatus,
        paymentMethod: orders.paymentMethod,
        paidAmount: orders.paidAmount,
      })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, shopId),
          or(
            inArray(orders.status, ['placed', 'preparing', 'ready']),
            // Cancelled a moment ago and not Ready yet: someone may be making it.
            and(
              eq(orders.status, 'cancelled'),
              sql`${orders.id} in (
                select c.order_id from public.order_events c
                where c.tenant_id = ${shopId} and c.status = 'cancelled' and c.at > ${since}::timestamptz)`,
              sql`not exists (
                select 1 from public.order_events r
                where r.order_id = ${orders.id} and r.status = 'ready' and r.undone_at is null)`,
            ),
          ),
        ),
      )
      .orderBy(asc(orders.dueAt), asc(orders.orderNo));
    // The shop starts a bank or e-wallet order when its money is in, so nobody makes it before that.
    const shown = rows.filter((o) => !waitsForMoney(o));
    const lines = await this.lines(shown.map((o) => o.id));
    const faces = await this.faces(shown.flatMap((o) => (o.memberId ? [o.memberId] : [])));
    return KitchenBoardSchema.parse({
      at: now.toISOString(),
      tickets: shown.map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        type: OrderTypeEnum.parse(o.type),
        status: BoardStatusEnum.parse(o.status),
        customerName: o.customerName,
        customerAvatar: (o.memberId && faces.get(o.memberId)) || null,
        placedAt: iso(o.placedAt),
        scheduledAt: o.scheduledAt ? iso(o.scheduledAt) : null,
        dueAt: iso(o.dueAt),
        startBy: iso(o.startBy),
        lastStepAt: iso(o.lastStepAt),
        changedAt: o.editedAt ? iso(o.editedAt) : null,
        note: o.note ?? '',
        lines: lines.get(o.id) ?? [],
      })),
      today: await this.today(now),
    });
  }

  private async lines(orderIds: readonly string[]): Promise<ReadonlyMap<string, MakeLine[]>> {
    const byOrder = new Map<string, MakeLine[]>();
    if (orderIds.length === 0) return byOrder;
    const shopId = this.db.shopId;
    const rows = await this.db.tx
      .select({
        id: orderLines.id,
        orderId: orderLines.orderId,
        itemId: orderLines.itemId,
        name: orderLines.name,
        variantLabel: orderLines.variantLabel,
        note: orderLines.note,
        qty: orderLines.qty,
        madeAt: orderLines.madeAt,
      })
      .from(orderLines)
      .where(and(eq(orderLines.tenantId, shopId), inArray(orderLines.orderId, [...orderIds])))
      .orderBy(asc(orderLines.orderId), asc(orderLines.sort));
    if (rows.length === 0) return byOrder;
    const picked = await this.db.tx
      .select({ lineId: orderLineOptions.lineId, name: orderLineOptions.name })
      .from(orderLineOptions)
      .where(
        and(
          eq(orderLineOptions.tenantId, shopId),
          inArray(
            orderLineOptions.lineId,
            rows.map((l) => l.id),
          ),
        ),
      )
      .orderBy(asc(orderLineOptions.name));
    const photos = await this.photos([...new Set(rows.map((l) => l.itemId))]);
    for (const l of rows) {
      const line: MakeLine = {
        id: l.id,
        itemId: l.itemId,
        name: l.name,
        variantLabel: l.variantLabel,
        optionLabels: picked.filter((o) => o.lineId === l.id).map((o) => o.name),
        note: l.note,
        qty: l.qty,
        photo: photos.get(l.itemId) ?? null,
        madeAt: l.madeAt ? iso(l.madeAt) : null,
      };
      const list = byOrder.get(l.orderId);
      if (list) list.push(line);
      else byOrder.set(l.orderId, [line]);
    }
    return byOrder;
  }

  private async photos(itemIds: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const rows = await this.db.tx
      .select({ itemId: itemPhotos.itemId, bucket: mediaFiles.bucket, path: mediaFiles.path })
      .from(itemPhotos)
      .innerJoin(mediaFiles, eq(mediaFiles.id, itemPhotos.mediaId))
      .where(and(eq(itemPhotos.tenantId, this.db.shopId), inArray(itemPhotos.itemId, [...itemIds])))
      .orderBy(asc(itemPhotos.itemId), asc(itemPhotos.sort));
    const first = new Map<string, string>();
    for (const p of rows) {
      const ref = first.has(p.itemId) ? null : this.media.refFor(p.bucket, p.path);
      if (ref) first.set(p.itemId, ref);
    }
    return first;
  }

  /** A member's picture, so the cook and the counter speak about the same face. */
  private async faces(memberIds: readonly string[]): Promise<ReadonlyMap<string, OwnerAvatar>> {
    if (memberIds.length === 0) return new Map();
    const rows = await this.db.tx
      .select({ id: members.id, name: members.name, avatar: members.avatar })
      .from(members)
      .where(
        and(
          eq(members.tenantId, this.db.shopId),
          inArray(members.id, [...new Set(memberIds)]),
          sql`${members.erasedAt} is null`,
        ),
      );
    return new Map(
      rows.map((m) => {
        const saved = OwnerAvatarSchema.safeParse(m.avatar);
        return [m.id, saved.success ? saved.data : defaultMemberPicture(m.name)];
      }),
    );
  }

  /** Orders made ready today and the usual minutes: their own on a kitchen login, the shop's for anyone else. */
  private async today(now: Date): Promise<KitchenBoard['today']> {
    const start = manilaToDate(manilaDate(now), '00:00').toISOString();
    const staff = this.db.staff;
    const mine = staff?.role === 'kitchen' ? sql`and e.staff_id = ${staff.id}::uuid` : sql``;
    const result = await this.db.tx.execute(sql`
      select round(extract(epoch from e.at - (
        select max(p.at) from public.order_events p
        where p.order_id = e.order_id and p.status = 'preparing' and p.undone_at is null and p.at <= e.at
      )) / 60.0, 2) as minutes
      from public.order_events e
      where e.tenant_id = ${this.db.shopId} and e.status = 'ready' and e.undone_at is null
        and e.at >= ${start}::timestamptz ${mine}`);
    const timed = TimedSchema.parse(result.rows);
    return {
      orders: timed.length,
      minutes: usualMinutes(timed.flatMap((t) => (t.minutes === null ? [] : [t.minutes]))),
    };
  }
}
