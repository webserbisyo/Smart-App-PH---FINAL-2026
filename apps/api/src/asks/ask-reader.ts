import { Inject, Injectable } from '@nestjs/common';
import {
  ASK_ENDS_MINUTES,
  AskHelperSchema,
  AskSchema,
  AskStateEnum,
  askStatus,
  defaultMemberPicture,
  manilaDate,
  normalisePhPhone,
  OwnerAvatarSchema,
  roleAllows,
  STAFF_ROLES,
  type Ask,
  type AskHelper,
  type OwnerAvatar,
  type ReturnedItem,
} from '@smartapp/core';
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { StaffFaces } from '../activity/staff-faces.js';
import { Db } from '../db/db.service.js';
import { askLines, asks, members, orders, staff, staffPins } from '../db/generated/schema.js';
import { OrderReader } from '../orders/order-reader.js';
import { OrderReturns } from '../orders/order-returns.js';
import { pinStateOf } from '../team/staff-pins.js';

export type AskRow = typeof asks.$inferSelect;
interface AskMember {
  name: string;
  avatar: OwnerAvatar;
}

/** Who may say yes: the owner and the managers. */
export const ANSWERS = STAFF_ROLES.filter((role) => roleAllows(role, 'asks:answer'));

export const statusOf = (row: AskRow, now = new Date()) =>
  askStatus({ ...row, state: AskStateEnum.parse(row.state) }, now);

const iso = (at: string) => new Date(at).toISOString();

/** Questions as the screens show them (T230): the order, what it is about, who asks and what was answered. */
@Injectable()
export class AskReader {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(OrderReader) private readonly orders: OrderReader,
    @Inject(OrderReturns) private readonly returns: OrderReturns,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
  ) {}

  async row(id: string, lock = false): Promise<AskRow | null> {
    const query = this.db.tx
      .select()
      .from(asks)
      .where(and(eq(asks.tenantId, this.db.shopId), eq(asks.id, id)));
    const [row] = lock ? await query.for('update') : await query;
    return row ?? null;
  }

  /** What waits for the owner or a manager: questions of the last minutes, then money promised for later. */
  async waiting(): Promise<Ask[]> {
    const rows = await this.db.tx
      .select()
      .from(asks)
      .where(
        and(
          eq(asks.tenantId, this.db.shopId),
          eq(asks.state, 'waiting'),
          or(
            sql`${asks.promisedAt} is not null`,
            sql`${asks.askedAt} > now() - make_interval(mins => ${ASK_ENDS_MINUTES})`,
          ),
        ),
      )
      .orderBy(sql`${asks.promisedAt} is not null`, asc(asks.askedAt), asc(asks.id));
    return this.shown(rows);
  }

  async shown(rows: readonly AskRow[]): Promise<Ask[]> {
    if (rows.length === 0) return [];
    const found = await this.db.tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, this.db.shopId),
          inArray(orders.id, [...new Set(rows.flatMap((r) => r.orderId ?? []))]),
        ),
      );
    const views = new Map((await this.orders.views(found)).map((v) => [v.id, v]));
    const photos = new Map([...views.values()].flatMap((v) => [...v.photos]));
    const came = await this.returns.items(
      rows.map((r) => r.returnId),
      photos,
    );
    const sales = await this.sales(rows.filter((r) => r.cause === 'discount'));
    const people = await this.faces.byId(rows.flatMap((r) => [r.askedBy, r.answeredBy]));
    const owner = [...people.values()].some((p) => p.role === 'owner')
      ? await this.faces.owner()
      : null;
    const face = (id: string) => {
      const person = people.get(id);
      return person?.role === 'owner' && owner ? { ...person, ...owner } : person;
    };
    const earlier = await this.earlier(rows);
    return rows.flatMap((row) => {
      const view = row.orderId === null ? null : views.get(row.orderId);
      if (view === undefined) return [];
      const sale = sales.get(row.id);
      const back = row.returnId === null ? undefined : came.get(row.returnId);
      return [
        AskSchema.parse({
          id: row.id,
          order: view === null ? null : this.orders.board(view),
          cause: row.cause,
          amount: row.amount,
          off:
            row.basketTotal === null
              ? null
              : { from: row.basketTotal, why: row.why, member: sale?.member ?? null },
          take: row.cause === 'cash_out' ? { why: row.why, note: row.reason } : null,
          items: back?.items ?? sale?.items ?? [],
          why: back?.why ?? null,
          method: row.method,
          reason: row.cause === 'cash_out' ? null : row.reason,
          by: face(row.askedBy),
          askedAt: iso(row.askedAt),
          status: statusOf(row),
          answer:
            row.answeredBy && row.answeredAt
              ? {
                  by: face(row.answeredBy),
                  at: iso(row.answeredAt),
                  way: row.way,
                  reply: row.reply,
                }
              : null,
          earlier: earlier.get(row.id) ?? { gave: 0, asked: 0 },
          promisedAt: row.promisedAt ? iso(row.promisedAt) : null,
          sendTo: row.sendTo,
          sendToIs: row.sendTo ? sameNumber(row.sendTo, view?.row.customerPhone ?? null) : null,
        }),
      ];
    });
  }

  /** What is in a sale that was asked about before it was an order, and the member it is for (T231). */
  private async sales(rows: readonly AskRow[]) {
    const out = new Map<string, { items: ReturnedItem[]; member: AskMember | null }>();
    if (rows.length === 0) return out;
    const lines = await this.db.tx
      .select()
      .from(askLines)
      .where(
        and(
          eq(askLines.tenantId, this.db.shopId),
          inArray(
            askLines.askId,
            rows.map((r) => r.id),
          ),
        ),
      )
      .orderBy(asc(askLines.askId), asc(askLines.sort));
    const photos = await this.orders.photosOf(lines.flatMap((l) => l.itemId ?? []));
    const ids = [...new Set(rows.flatMap((r) => r.memberId ?? []))];
    const found =
      ids.length === 0
        ? []
        : await this.db.tx
            .select({ id: members.id, name: members.name, avatar: members.avatar })
            .from(members)
            .where(
              and(
                eq(members.tenantId, this.db.shopId),
                inArray(members.id, ids),
                isNull(members.erasedAt),
              ),
            );
    for (const row of rows) {
      const member = found.find((m) => m.id === row.memberId);
      const avatar = OwnerAvatarSchema.safeParse(member?.avatar);
      out.set(row.id, {
        items: lines
          .filter((l) => l.askId === row.id)
          .map((l) => ({
            name: l.name,
            variantLabel: null,
            qty: l.qty,
            photo: photos.get(l.itemId ?? '') ?? null,
          })),
        member: member
          ? {
              name: member.name,
              avatar: avatar.success ? avatar.data : defaultMemberPicture(member.name),
            }
          : null,
      });
    }
    return out;
  }

  /** The owner and the managers, whose phone rings, and whose PIN can be typed on this device. */
  async helpers(): Promise<AskHelper[]> {
    const rows = await this.db.tx
      .select({
        id: staff.id,
        role: staff.role,
        kind: staffPins.kind,
        expiresAt: staffPins.expiresAt,
        lockedUntil: staffPins.lockedUntil,
        offAt: staffPins.offAt,
      })
      .from(staff)
      .leftJoin(staffPins, eq(staffPins.staffId, staff.id))
      .where(
        and(eq(staff.tenantId, this.db.shopId), isNull(staff.offAt), inArray(staff.role, ANSWERS)),
      )
      .orderBy(sql`${staff.role} <> 'owner'`, asc(staff.createdAt), asc(staff.id));
    const people = await this.faces.byId(rows.map((r) => r.id));
    const owner = await this.faces.owner();
    const rings = await this.rings();
    const now = new Date();
    return rows.map((r) => {
      const { kind } = r;
      const state = kind === null ? 'none' : pinStateOf({ ...r, kind }, now).state;
      return AskHelperSchema.parse({
        ...people.get(r.id),
        ...(r.role === 'owner' ? owner : {}),
        rings: rings.has(r.id),
        pin: state === 'own' ? 'ready' : state === 'waiting' ? 'waiting' : 'none',
      });
    });
  }

  /** Whose phone rings: the owner's devices with order alerts on, and a manager's own phone (T246). */
  private async rings(): Promise<ReadonlySet<string>> {
    const result = await this.db.tx.execute<{ id: string }>(sql`
      select p.id from public.staff p
      where p.tenant_id = ${this.db.shopId}::uuid and (
        exists (
          select 1 from public.shop_devices d
          join public.push_subscriptions s on s.tenant_id = d.tenant_id and s.device_id = d.id
          where d.tenant_id = p.tenant_id and d.staff_id = p.id and d.kind = 'own' and d.revoked_at is null
        ) or (p.role = 'owner' and exists (
          select 1 from public.push_subscriptions s
          join public.tenant_members m on m.tenant_id = s.tenant_id and m.user_id = s.user_id
          where s.tenant_id = p.tenant_id and m.role = 'owner'
        )))`);
    return new Set(result.rows.map((r) => r.id));
  }

  /**
   * How often the same person gave money back (or took pesos off, or cash out, when that is what they ask), and how
   * often they asked, earlier on the question's Manila day.
   */
  private async earlier(rows: readonly AskRow[]) {
    const ids = `{${rows.map((r) => r.id).join(',')}}`;
    const start = `${manilaDate(new Date())}T00:00:00+08:00`;
    const result = await this.db.tx.execute<{ id: string; gave: number; asked: number }>(sql`
      select a.id,
        (case when a.cause = 'discount' then (
          select count(*) from public.order_discounts d
          where d.tenant_id = a.tenant_id and d.staff_id = a.asked_by and d.kind = 'pesos'
            and d.at >= ${start}::timestamptz and d.ask_id is distinct from a.id
        ) when a.cause = 'cash_out' then (
          select count(*) from public.cash_moves m
          where m.tenant_id = a.tenant_id and m.staff_id = a.asked_by and m.kind = 'out'
            and m.at >= ${start}::timestamptz and m.ask_id is distinct from a.id
        ) else (
          select count(distinct (p.order_id, p.at)) from public.order_payments p
          where p.tenant_id = a.tenant_id and p.staff_id = a.asked_by and p.kind = 'give_back'
            and p.at >= ${start}::timestamptz and p.ask_id is distinct from a.id
        ) end)::integer as gave,
        (select count(*) from public.asks b
          where b.tenant_id = a.tenant_id and b.asked_by = a.asked_by and b.asked_at >= ${start}::timestamptz
            and b.asked_at < a.asked_at)::integer as asked
      from public.asks a
      where a.tenant_id = ${this.db.shopId}::uuid and a.id = any(${ids}::uuid[])`);
    return new Map(
      result.rows.map((r) => [r.id, { gave: Number(r.gave), asked: Number(r.asked) }]),
    );
  }
}

function sameNumber(sendTo: string, onOrder: string | null): 'same' | 'other' | 'none' {
  if (!onOrder) return 'none';
  const [a, b] = [normalisePhPhone(sendTo), normalisePhPhone(onOrder)];
  return a.ok && b.ok && a.e164 === b.e164 ? 'same' : 'other';
}
