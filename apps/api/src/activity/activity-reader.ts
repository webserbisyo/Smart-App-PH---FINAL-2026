import { Inject, Injectable } from '@nestjs/common';
import {
  ActivityLineSchema,
  ActivityTodaySchema,
  ASK_ENDS_MINUTES,
  manilaDate,
  SPENT_WHYS,
  type ActivityGroup,
  type ActivityLine,
  type ActivityPage,
  type ActivityPerson,
  type ActivityToday,
  type ActivityWho,
  type StaffFaceData,
} from '@smartapp/core';
import { and, eq, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { staff } from '../db/generated/schema.js';
import { sumsOf } from '../drawers/drawer-sums.js';
import { actorOf, StaffFaces } from './staff-faces.js';

const PAGE = 40;

// Every table a line can come from, in the order lines of the very same moment are listed.
const SOURCES = [
  'give_back',
  'cancelled',
  'asked',
  'discount',
  'discount_off',
  'cash',
  'drawer_opened',
  'drawer_closed',
  'photo',
  'stamps',
  'prize',
  'member',
  'log_order',
  'stock',
  'log_menu',
  'log_account',
  'log_team',
  'log_shop',
] as const;
type Source = (typeof SOURCES)[number];

const GROUPS: Readonly<Record<ActivityGroup, readonly Source[]>> = {
  all: SOURCES,
  money: [
    'give_back',
    'cancelled',
    'asked',
    'discount',
    'discount_off',
    'cash',
    'drawer_opened',
    'drawer_closed',
    'log_account',
  ],
  orders: ['cancelled', 'photo', 'log_order', 'log_shop'],
  members: ['stamps', 'prize', 'member'],
  menu: ['stock', 'log_menu'],
  team: ['log_team'],
};

// Postgres's own time, to the microsecond: a JS Date would cut it and skip lines of one bulk change.
const TIME = `YYYY-MM-DD"T"HH24:MI:SS.US"Z"`;
const CursorSchema = z.object({
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/),
  source: z.enum(SOURCES),
  id: z.uuid(),
});
type Cursor = z.infer<typeof CursorSchema>;

const RowSchema = z.object({
  source: z.enum(SOURCES),
  id: z.string(),
  at: z.string(),
  who: z.enum(['shop', 'support']),
  staff_id: z.string().nullable(),
  what: z.string(),
  ref_id: z.string().nullable(),
  ref_no: z.number().nullable(),
  subject: z.string().nullable(),
  method: z.string().nullable(),
  amount: z.number().nullable(),
  before: z.number().nullable(),
  after: z.number().nullable(),
  reason: z.string().nullable(),
  note: z.string().nullable(),
  // The second person: who said yes, or no (T230), or whose drawer it was (T232).
  yes_id: z.string().nullable(),
});
type Row = z.infer<typeof RowSchema>;

// `who` is actorKey: owner, support or a person's id.
const PartSchema = z.object({
  who: z.string(),
  out: z.number(),
  outTimes: z.number(),
  stamps: z.number(),
});

/**
 * The Activity page (T226): one list out of the tables that already keep each fact, so nothing is written twice
 * and a line can never disagree with its order. Each table gives its newest rows older than the last one shown
 * (keyset paging on time, table and id), so page 50 is as quick as page 1.
 */
@Injectable()
export class ActivityReader {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
  ) {}

  async page(
    group: ActivityGroup,
    who: ActivityWho | null,
    cursorText: string | null,
  ): Promise<ActivityPage> {
    const cursor = cursorText === null ? null : readCursor(cursorText);
    const parts = GROUPS[group].map((source) => {
      const part = this.part(source, group === 'money');
      return sql`(select ${sql.raw(`'${source}'`)}::text as source, ${sql.raw(String(SOURCES.indexOf(source)))} as rank,
        x.* from (${part.rows}) x where ${this.older(source, cursor)} and ${this.only(who)}
        order by x.at desc, x.id desc limit ${PAGE + 1})`;
    });
    const result = await this.db.tx.execute(sql`
      with owners as (
        select user_id from public.tenant_members where tenant_id = ${this.db.shopId}::uuid and role = 'owner'
      ), owner_rows as (
        select id from public.staff where tenant_id = ${this.db.shopId}::uuid and role = 'owner'
      )
      select source, id, to_char(at at time zone 'UTC', ${TIME}) as at, who, staff_id, what, ref_id, ref_no, subject, method,
        amount, before, after, reason, note, yes_id
      from (${sql.join(parts, sql` union all `)}) lines
      order by lines.at desc, lines.rank, lines.id desc
      limit ${PAGE + 1}`);
    const rows = z.array(RowSchema).parse(result.rows);
    const shown = rows.slice(0, PAGE);
    const last = shown.at(-1);
    const people = await this.faces.byId(shown.flatMap((row) => [row.staff_id, row.yes_id]));
    return {
      lines: shown.map((row) => lineOf(row, people)),
      next:
        rows.length > PAGE && last
          ? writeCursor({ at: last.at, source: last.source, id: last.id })
          : null,
    };
  }

  /** One person's lines, or all. Someone else's id, or another shop's, simply has none. */
  private only(who: ActivityWho | null): SQL {
    if (who === null) return sql`true`;
    if (who === 'support') return sql`x.who = 'support'`;
    if (who === 'owner')
      return sql`x.who = 'shop' and (x.staff_id is null or x.staff_id in (select id from owner_rows))`;
    return sql`x.who = 'shop' and x.staff_id = ${who}::uuid`;
  }

  /** What went out today (the Manila day), and the stamps nobody bought, for the shop and for each person. */
  async today(now = new Date()): Promise<ActivityToday> {
    const start = `${manilaDate(now)}T00:00:00+08:00`;
    const shop = this.db.shopId;
    const result = await this.db.tx.execute(sql`
      with money as (
        select cause = 'cancelled' as cancelled, sum(amount)::integer as amount, count(distinct order_id)::integer as times
        from public.order_payments
        where tenant_id = ${shop}::uuid and at >= ${start}::timestamptz and kind = 'give_back'
        group by 1
      ), stamps as (
        select e.delta from public.stamp_entries e
        where e.tenant_id = ${shop}::uuid and e.created_at >= ${start}::timestamptz and e.kind = 'given'
          and not exists (select 1 from public.stamp_entries u where u.undoes_id = e.id)
      ), off as (
        select d.amount from public.order_discounts d
        join public.orders o on o.tenant_id = d.tenant_id and o.id = d.order_id
        where d.tenant_id = ${shop}::uuid and d.at >= ${start}::timestamptz and ${STILL_ON}
      ), cash as (
        select m.amount from public.cash_moves m
        where m.tenant_id = ${shop}::uuid and m.at >= ${start}::timestamptz and ${SPENT}
      )
      select
        coalesce((select sum(amount) from cash), 0)::integer as "cashOut",
        (select count(*) from cash)::integer as "cashOutTimes",
        coalesce((select sum(amount) from off), 0)::integer as discounts,
        (select count(*) from off)::integer as "discountsTimes",
        coalesce((select amount from money where not cancelled), 0) as "gaveBack",
        coalesce((select times from money where not cancelled), 0) as "gaveBackTimes",
        coalesce((select amount from money where cancelled), 0) as cancelled,
        coalesce((select times from money where cancelled), 0) as "cancelledTimes",
        coalesce((select sum(delta) from stamps), 0)::integer as "stampsByHand"`);
    return ActivityTodaySchema.parse({ ...result.rows[0], people: await this.partsToday(start) });
  }

  /** The owner, everyone who can log in, and anyone else who let money or stamps out today. */
  private async partsToday(start: string): Promise<ActivityPerson[]> {
    const shop = sql`${this.db.shopId}::uuid`;
    const who = (login: SQL, staffId: SQL) => sql`case when ${login} then 'support'
      when ${staffId} is null or ${staffId} in (select id from owner_rows) then 'owner'
      else ${staffId}::text end`;
    const result = await this.db.tx.execute(sql`
      with owners as (
        select user_id from public.tenant_members where tenant_id = ${shop} and role = 'owner'
      ), owner_rows as (
        select id from public.staff where tenant_id = ${shop} and role = 'owner'
      ), outs as (
        select ${who(sql`p.by = 'support'`, sql`p.staff_id`)} as who, p.amount, 'back ' || p.order_id as about
        from public.order_payments p
        where p.tenant_id = ${shop} and p.at >= ${start}::timestamptz and p.kind = 'give_back'
        union all
        -- What they gave off counts as theirs too (T231).
        select ${who(sql`false`, sql`d.staff_id`)}, d.amount, 'off ' || d.order_id
        from public.order_discounts d
        join public.orders o on o.tenant_id = d.tenant_id and o.id = d.order_id
        where d.tenant_id = ${shop} and d.at >= ${start}::timestamptz and ${STILL_ON}
        union all
        -- And the cash they took from the drawer to spend (T232).
        select ${who(sql`false`, sql`m.staff_id`)}, m.amount, 'cash ' || m.id
        from public.cash_moves m
        where m.tenant_id = ${shop} and m.at >= ${start}::timestamptz and ${SPENT}
      ), money as (
        select who, sum(amount)::integer as amount, count(distinct about)::integer as times from outs group by 1
      ), stamps as (
        select ${who(sql`e.by_user_id not in (select user_id from owners)`, sql`e.staff_id`)} as who,
          sum(e.delta)::integer as delta
        from public.stamp_entries e
        where e.tenant_id = ${shop} and e.created_at >= ${start}::timestamptz and e.kind = 'given'
          and not exists (select 1 from public.stamp_entries u where u.undoes_id = e.id)
        group by 1
      )
      select who, coalesce(m.amount, 0) as "out", coalesce(m.times, 0) as "outTimes",
        coalesce(s.delta, 0) as stamps
      from money m full join stamps s using (who)`);
    const parts = new Map(
      z
        .array(PartSchema)
        .parse(result.rows)
        .map((row) => [row.who, row]),
    );
    const team = await this.db.tx
      .select({ id: staff.id })
      .from(staff)
      .where(and(eq(staff.tenantId, this.db.shopId), ne(staff.role, 'owner'), isNull(staff.offAt)))
      .orderBy(staff.createdAt, staff.id);
    const ids = [
      ...new Set([
        'owner',
        ...team.map((p) => p.id),
        ...[...parts.keys()].sort((a, b) => Number(a === 'support') - Number(b === 'support')),
      ]),
    ];
    const people = await this.faces.byId(ids.filter((id) => id !== 'owner' && id !== 'support'));
    return ids.map((id) => {
      const part = parts.get(id);
      return {
        by: actorOf(id === 'support', people.get(id)),
        out: part?.out ?? 0,
        outTimes: part?.outTimes ?? 0,
        stamps: part?.stamps ?? 0,
      };
    });
  }

  /** Only rows after the cursor in the page's order: older, or of the same moment and further down. */
  private older(source: Source, cursor: Cursor | null): SQL {
    if (!cursor) return sql`true`;
    const at = sql`${cursor.at}::timestamptz`;
    const rank = SOURCES.indexOf(source) - SOURCES.indexOf(cursor.source);
    if (rank > 0) return sql`x.at <= ${at}`;
    if (rank < 0) return sql`x.at < ${at}`;
    return sql`(x.at, x.id) < (${at}, ${cursor.id}::uuid)`;
  }

  /**
   * One table's rows in the columns every line shares. Who: a person of the shop (`staff_id`; without one the
   * owner's own login), or any other login = our support.
   */
  private part(source: Source, moneyOnly: boolean): { rows: SQL } {
    const shop = sql`${this.db.shopId}::uuid`;
    const byLogin = (login: string, staff: string) =>
      sql.raw(
        `case when ${login} is null or ${login} in (select user_id from owners) then 'shop' else 'support' end as who,
          ${staff} as staff_id`,
      );
    const byStaff = (table: string) =>
      sql.raw(
        `case when ${table}.by = 'support' then 'support' else 'shop' end as who, ${table}.staff_id`,
      );
    const none = (...columns: string[]) =>
      sql.raw(columns.map((c) => `null::${NULLS[c] ?? 'text'} as ${c}`).join(', '));
    switch (source) {
      case 'give_back':
        // Change after an order got smaller, items that came back, and a cancelled order's money that was sent later.
        return {
          rows: sql`select p.id, p.at, ${byStaff('p')}, 'give_back' as what, o.id as ref_id,
              o.order_no as ref_no,
              (select string_agg(case when l.qty > 1 then l.qty || ' × ' else '' end || i.name, ', ' order by i.sort, i.id)
                from public.order_return_lines l join public.order_lines i on i.id = l.line_id
                where l.return_id = p.return_id) as subject,
              p.method, p.amount, ${none('before', 'after')}, r.why as reason, null::text as note, a.answered_by as yes_id
            from public.order_payments p
            join public.orders o on o.tenant_id = p.tenant_id and o.id = p.order_id
            left join public.order_returns r on r.id = p.return_id
            left join public.asks a on a.id = p.ask_id
            where p.tenant_id = ${shop} and p.kind = 'give_back'
              and (p.cause <> 'cancelled' or a.promised_at is not null)`,
        };
      case 'cancelled':
        return {
          rows: sql`select e.id, e.at, ${byStaff('e')}, 'cancelled' as what, o.id as ref_id,
              o.order_no as ref_no, null::text as subject, null::text as method,
              coalesce(back.amount, 0)::integer as amount, ${none('before', 'after', 'reason')}, o.cancel_reason as note,
              back.yes_id
            from public.order_events e
            join public.orders o on o.tenant_id = e.tenant_id and o.id = e.order_id
            -- The money that went back with it; what is sent another day is a line of its own.
            cross join lateral (
              select sum(p.amount) as amount, (array_agg(a.answered_by))[1] as yes_id
              from public.order_payments p
              left join public.asks a on a.id = p.ask_id
              where p.order_id = o.id and p.cause = 'cancelled' and a.promised_at is null
            ) back
            where e.tenant_id = ${shop} and e.status = 'cancelled' and e.undone_at is null
              and e.by in ('shop', 'support') ${moneyOnly ? sql`and back.amount > 0` : sql``}`,
        };
      case 'asked':
        // Questions no money followed. The same times as askStatus in core.
        return {
          rows: sql`select a.id, a.asked_at as at, 'shop' as who, a.asked_by as staff_id, 'asked' as what, o.id as ref_id,
              o.order_no as ref_no, null::text as subject, a.cause as method, a.amount, ${none('before', 'after')},
              case
                when a.promised_at is not null then case a.state when 'waiting' then 'promised' else 'refused' end
                when a.state in ('waiting', 'yes')
                  and coalesce(a.answered_at, a.asked_at) <= now() - make_interval(mins => ${ASK_ENDS_MINUTES}) then 'ended'
                else a.state
              end as reason,
              a.reply as note, a.answered_by as yes_id
            from public.asks a
            -- A discount on a sale that never became an order has none (T231).
            left join public.orders o on o.tenant_id = a.tenant_id and o.id = a.order_id
            where a.tenant_id = ${shop} and a.used_at is null`,
        };
      case 'discount':
        // `subject`: the cards, their last numbers only. `before`: other orders of that day with one of these cards.
        return {
          rows: sql`select d.id, d.at, 'shop' as who, d.staff_id, 'discount' as what, o.id as ref_id, o.order_no as ref_no,
              (select jsonb_agg(jsonb_build_object('kind', c.kind, 'name', c.name,
                  'ending', right(replace(c.id_no, '-', ''), 4)) order by c.name, c.id_no)
                from public.order_discount_cards c where c.discount_id = d.id)::text as subject,
              null::text as method, d.amount,
              (select count(distinct e.order_id) from public.order_discount_cards c
                join public.order_discount_cards other on other.tenant_id = c.tenant_id and other.kind = c.kind
                  and replace(other.id_no, '-', '') = replace(c.id_no, '-', '')
                join public.order_discounts e on e.id = other.discount_id
                where c.discount_id = d.id and e.order_id <> d.order_id and e.ended_at is null
                  and (e.at at time zone 'Asia/Manila')::date = (d.at at time zone 'Asia/Manila')::date)::integer as before,
              null::integer as after, d.why as reason, null::text as note, a.answered_by as yes_id
            from public.order_discounts d
            join public.orders o on o.tenant_id = d.tenant_id and o.id = d.order_id
            left join public.asks a on a.id = d.ask_id
            where d.tenant_id = ${shop}`,
        };
      case 'discount_off':
        // One that came in its place in the same moment says enough.
        return {
          rows: sql`select d.id, d.ended_at as at, 'shop' as who, d.ended_by as staff_id, 'discount_off' as what,
              o.id as ref_id, o.order_no as ref_no, ${none('subject', 'method')}, d.amount,
              ${none('before', 'after', 'reason', 'note')}, ${NOBODY}
            from public.order_discounts d
            join public.orders o on o.tenant_id = d.tenant_id and o.id = d.order_id
            where d.tenant_id = ${shop} and d.ended_at is not null
              and not exists (select 1 from public.order_discounts n where n.order_id = d.order_id and n.at = d.ended_at)`,
        };
      case 'cash':
        return {
          rows: sql`select m.id, m.at, 'shop' as who, m.staff_id, 'cash_' || m.kind as what, null::uuid as ref_id,
              null::integer as ref_no, ${none('subject', 'method')}, m.amount, ${none('before', 'after')}, m.why as reason,
              m.note, a.answered_by as yes_id
            from public.cash_moves m
            left join public.asks a on a.id = m.ask_id
            where m.tenant_id = ${shop}`,
        };
      case 'drawer_opened':
        return {
          rows: sql`select s.id, s.opened_at as at, 'shop' as who, s.opened_by as staff_id, 'drawer_opened' as what,
              null::uuid as ref_id, null::integer as ref_no, ${none('subject', 'method')}, s.opening as amount,
              ${none('before', 'after', 'reason', 'note')}, ${NOBODY}
            from public.cash_shifts s where s.tenant_id = ${shop}`,
        };
      case 'drawer_closed':
        // `before`: what should have been inside, the same sum as shouldBeInside in core. `after`: what was.
        return {
          rows: sql`select s.id, s.closed_at as at, 'shop' as who, s.closed_by as staff_id, 'drawer_closed' as what,
              null::uuid as ref_id, null::integer as ref_no, ${none('subject', 'method', 'amount')},
              (select s.opening + m.cash_in - m.cash_back + m.moved_in - m.moved_out from ${sumsOf('s')} m) as before,
              s.counted as after, ${none('reason', 'note')}, s.opened_by as yes_id
            from public.cash_shifts s where s.tenant_id = ${shop} and s.closed_at is not null`,
        };
      case 'photo':
        return {
          rows: sql`select p.id, p.decided_at as at, ${byLogin('p.decided_by', 'p.decided_by_staff')},
              case p.status when 'approved' then 'photo_approved' else 'photo_refused' end as what,
              o.id as ref_id, o.order_no as ref_no, null::text as subject, null::text as method,
              (select m.amount from public.order_payments m where m.proof_id = p.id) as amount,
              ${none('before', 'after', 'reason')}, p.reject_reason as note, ${NOBODY}
            from public.payment_proofs p
            join public.orders o on o.tenant_id = p.tenant_id and o.id = p.order_id
            where p.tenant_id = ${shop} and p.decided_at is not null and p.status in ('approved', 'rejected')`,
        };
      case 'stamps':
        return {
          rows: sql`select s.id, s.created_at as at, ${byLogin('s.by_user_id', 's.staff_id')},
              case s.kind when 'undone' then 'stamps_undone' when 'used' then 'prize_given' else 'stamps' end as what,
              m.id as ref_id, null::integer as ref_no, m.name as subject, s.unit as method, s.delta as amount,
              ${none('before', 'after')}, s.reason_category as reason, s.private_note as note, ${NOBODY}
            from public.stamp_entries s
            join public.members m on m.tenant_id = s.tenant_id and m.id = s.member_id
            where s.tenant_id = ${shop}
              and (s.kind in ('given', 'removed', 'undone') or (s.kind = 'used' and s.order_id is null))`,
        };
      case 'prize':
        return {
          rows: sql`select c.id, c.given_at as at, ${byLogin('c.given_by', 'c.given_by_staff')}, 'prize_given' as what,
              m.id as ref_id, null::integer as ref_no, m.name as subject, ${none('method', 'amount', 'before', 'after', 'reason')},
              c.title as note, ${NOBODY}
            from public.reward_claims c
            join public.members m on m.tenant_id = c.tenant_id and m.id = c.member_id
            where c.tenant_id = ${shop} and c.given_at is not null`,
        };
      case 'member':
        // Members pasted as one list share one moment: one line that says how many.
        return {
          rows: sql`select (array_agg(c.id order by c.id desc))[1] as id, c.created_at as at,
              ${byLogin('c.by_user_id', 'c.staff_id')}, 'member_changed' as what,
              case when count(*) = 1 then (array_agg(m.id))[1] end as ref_id, null::integer as ref_no,
              case when count(*) = 1 then min(m.name) end as subject, null::text as method,
              count(*)::integer as amount, ${none('before', 'after')}, c.what as reason, null::text as note, ${NOBODY}
            from public.member_changes c
            join public.members m on m.tenant_id = c.tenant_id and m.id = c.member_id
            where c.tenant_id = ${shop} and c.by_kind = 'shop' and c.what <> 'own_pin'
            group by c.created_at, c.what, c.by_user_id, c.staff_id`,
        };
      case 'log_order':
        return {
          rows: sql`select l.id, l.at, ${byStaff('l')}, l.action as what, o.id as ref_id,
              o.order_no as ref_no, ${none('subject', 'method', 'amount')}, l.amount_before as before,
              l.amount_after as after, ${none('reason', 'note')}, ${NOBODY}
            from public.shop_log l
            join public.orders o on o.tenant_id = l.tenant_id and o.id = l.order_id
            where l.tenant_id = ${shop} and l.action = 'order_changed'`,
        };
      case 'stock':
        // What was counted together shares one moment: one line. `before`: missing, `after`: extra, unless it was the first count.
        return {
          rows: sql`select (array_agg(m.id order by m.id desc))[1] as id, m.at, ${byStaff('m')},
              case m.kind when 'received' then 'stock_added' when 'started' then 'stock_started' else 'stock_counted' end as what,
              null::uuid as ref_id, null::integer as ref_no,
              case when count(*) = 1 then min(i.name || coalesce(', ' || (
                select string_agg(x.label, ', ' order by a.position)
                from public.item_variant_values l
                join public.item_axis_values x on x.id = l.axis_value_id
                join public.item_axes a on a.id = x.axis_id
                where l.variant_id = v.id), '')) end as subject,
              null::text as method,
              case when m.kind = 'received' then sum(m.delta) else count(*) end::integer as amount,
              coalesce(-sum(m.delta) filter (where m.kind = 'counted' and m.delta < 0), 0)::integer as before,
              coalesce(sum(m.delta) filter (where m.kind = 'counted' and m.delta > 0), 0)::integer as after,
              ${none('reason', 'note')}, ${NOBODY}
            from public.stock_moves m
            join public.item_variants v on v.tenant_id = m.tenant_id and v.id = m.variant_id
            join public.items i on i.tenant_id = v.tenant_id and i.id = v.item_id
            where m.tenant_id = ${shop} and m.by is not null and m.kind <> 'corrected'
            group by m.at, m.kind, m.by, m.staff_id`,
        };
      case 'log_menu':
      case 'log_account':
      case 'log_team':
      case 'log_shop':
        return {
          rows: sql`select l.id, l.at, ${byStaff('l')}, l.action as what, l.item_id as ref_id,
              null::integer as ref_no, l.subject, ${none('method', 'amount')}, l.amount_before as before,
              l.amount_after as after, ${none('reason', 'note')}, ${NOBODY}
            from public.shop_log l
            where l.tenant_id = ${shop} and l.action in ${LOG_ACTIONS[source]}`,
        };
    }
  }
}

// A discount that still takes money off a sale; `o` is its order.
const STILL_ON = sql`d.ended_at is null and o.status not in ('cancelled', 'expired')`;

// Cash that left the drawer for good; `m` is the move. The safe and change stay the shop's money.
const SPENT = sql`m.kind = 'out' and m.why in (${sql.join(
  SPENT_WHYS.map((why) => sql`${why}`),
  sql`, `,
)})`;

// Nobody had to say yes to it.
const NOBODY = sql`null::uuid as yes_id`;

const LOG_ACTIONS = {
  log_menu: sql`('price_changed', 'item_sold_out', 'item_back')`,
  log_account: sql`('account_added', 'account_changed', 'account_removed', 'voucher_added', 'voucher_changed',
    'voucher_off', 'voucher_on', 'voucher_removed')`,
  log_team: sql`('person_added', 'job_changed', 'person_off', 'person_on', 'pin_new', 'device_added',
    'device_off', 'limit_changed')`,
  log_shop: sql`('shop_busy', 'shop_paused', 'shop_opened', 'link_changed')`,
} as const;

const NULLS: Readonly<Record<string, string>> = {
  amount: 'integer',
  before: 'integer',
  after: 'integer',
};

/** The row in the words of the contract; the schema checks every part. */
function lineOf(row: Row, people: ReadonlyMap<string, StaffFaceData>): ActivityLine {
  const yes = row.yes_id === null ? null : actorOf(false, people.get(row.yes_id));
  const order = row.ref_no === null ? null : { id: row.ref_id, orderNo: row.ref_no };
  const member = row.ref_id === null ? null : { id: row.ref_id, name: row.subject };
  return ActivityLineSchema.parse({
    id: `${row.source}-${row.id}`,
    at: row.at,
    by: actorOf(row.who === 'support', people.get(row.staff_id ?? '')),
    kind: row.what,
    order,
    member,
    itemId: row.ref_id,
    subject: row.source === 'prize' ? row.note : row.subject,
    method: row.method,
    cause: row.method,
    unit: row.method ?? undefined,
    amount: row.amount,
    count: row.amount,
    qty: row.amount,
    missing: row.before,
    extra: row.after,
    cards: row.source === 'discount' && row.subject !== null ? cardsOf(row.subject) : [],
    again: row.before ?? 0,
    before: row.before,
    after: row.after,
    reason: row.reason,
    what: row.reason,
    why: row.reason,
    status: row.reason,
    note: row.note,
    reply: row.note,
    yes,
    answer: yes,
    whose: yes,
    shouldBe: row.before,
    counted: row.after,
    limit: row.subject,
  });
}

function cardsOf(text: string): unknown {
  return JSON.parse(text);
}

function writeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

function readCursor(text: string): Cursor {
  try {
    const cursor = CursorSchema.safeParse(
      JSON.parse(Buffer.from(text, 'base64url').toString('utf8')),
    );
    if (cursor.success) return cursor.data;
  } catch {
    // Not JSON: the same answer as below.
  }
  throw new ApiFailure('invalid_input', 400);
}
