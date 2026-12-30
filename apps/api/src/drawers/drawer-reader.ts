import { Inject, Injectable } from '@nestjs/common';
import {
  actorKey,
  COUNTS_DAYS,
  DrawerDetailSchema,
  DrawerSchema,
  DrawersPageSchema,
  drawerGap,
  exactInARow,
  manilaDate,
  MyDrawerSchema,
  needsLook,
  seesOpenDrawer,
  shouldBeInside,
  type Drawer,
  type DrawerDetail,
  type DrawersPage,
  type MyDrawer,
  type StaffRole,
} from '@smartapp/core';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { ActivityReader } from '../activity/activity-reader.js';
import { Actors } from '../activity/actors.js';
import { actorOf, StaffFaces } from '../activity/staff-faces.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { partsOf, SumsRowSchema, sumsOf } from './drawer-sums.js';

const PAGE = 20;
const MY_LINES = 6;
const DAY = 86_400_000;
// How long a drawer that was not exact waits on top of the list, and how far back "Exact drawers" counts.
const LOOK_DAYS = 60;
const LATELY_DAYS = 30;
// Postgres's own time, to the microsecond (as in Activity).
const TIME = `YYYY-MM-DD"T"HH24:MI:SS.US"Z"`;

const RowSchema = SumsRowSchema.extend({
  id: z.string(),
  opened_by: z.string(),
  opened_at: z.string(),
  opened_key: z.string(),
  first_count: z.number().nullable(),
  counted: z.number().nullable(),
  closed_by: z.string().nullable(),
  closed_at: z.string().nullable(),
  looked_by: z.string().nullable(),
  looked_at: z.string().nullable(),
  before_by: z.string().nullable(),
  before_counted: z.number().nullable(),
});
type Row = z.infer<typeof RowSchema>;

const MoveRowSchema = z.object({
  id: z.string(),
  kind: z.string(),
  why: z.string(),
  note: z.string().nullable(),
  amount: z.number(),
  at: z.string(),
  staff_id: z.string(),
  yes_id: z.string().nullable(),
});

const LateRowSchema = z.object({ amount: z.number(), times: z.number() });

const CursorSchema = z.object({
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/),
  id: z.uuid(),
});

/**
 * The drawers as the screens show them (T232). What should be inside is added up here each time, from the rows that hold
 * each peso; it goes to the owner always, to a manager once the drawer is closed, and never to My drawer.
 */
@Injectable()
export class DrawerReader {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
    @Inject(ActivityReader) private readonly activity: ActivityReader,
  ) {}

  /** The person who is logged in, as a row of the team. */
  async me(): Promise<string> {
    return this.db.staff?.id ?? (await this.actors.ownerId());
  }

  role(): StaffRole {
    return this.db.staff?.role ?? 'owner';
  }

  async mine(): Promise<MyDrawer> {
    const me = await this.me();
    const people = await this.faces.byId([me]);
    const start = `${manilaDate(new Date())}T00:00:00+08:00`;
    const open = await this.open();
    const lines = await this.activity.page('all', actorKey(actorOf(false, people.get(me))), null);
    return MyDrawerSchema.parse({
      open: open
        ? {
            id: open.id,
            by: actorOf(false, (await this.faces.byId([open.opened_by])).get(open.opened_by)),
            mine: open.opened_by === me,
            openedAt: iso(open.opened_at),
            again: open.first_count !== null,
          }
        : null,
      counts: await this.counts(),
      streak: await this.streakOf(me),
      today: await this.today(me, start),
      // Never a line about a drawer: those say what should have been inside.
      lines: lines.lines
        .filter((l) => l.kind !== 'drawer_opened' && l.kind !== 'drawer_closed')
        .filter((l) => new Date(l.at) >= new Date(start))
        .slice(0, MY_LINES),
    });
  }

  /** Exact drawers in a row, whoever counted them at the end. */
  async streakOf(staffId: string): Promise<number> {
    const rows = await this.rows(
      sql`s.closed_at is not null and s.opened_by = ${staffId}::uuid`,
      60,
    );
    return exactInARow(rows.map(countedOnce));
  }

  async page(cursorText: string | null): Promise<DrawersPage> {
    const cursor = cursorText === null ? null : readCursor(cursorText);
    const me = await this.me();
    const older = cursor
      ? sql`(s.opened_at, s.id) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`
      : sql`true`;
    const closed = await this.rows(sql`s.closed_at is not null and ${older}`, PAGE + 1);
    const first = cursor === null;
    const open = first ? await this.open() : null;
    const recent = first
      ? await this.rows(
          sql`s.closed_at > now() - make_interval(days => ${LOOK_DAYS})`,
          LOOK_DAYS * 10,
        )
      : [];
    const look = recent.filter((row) => row.opened_by !== me && needsLook(closedOnce(row)));
    const since = Date.now() - LATELY_DAYS * DAY;
    const lately = recent.filter(
      (row) => row.counted !== null && new Date(row.closed_at ?? 0).getTime() > since,
    );
    const best = bestStreak(lately);
    const shown = closed.slice(0, PAGE);
    const last = shown.at(-1);
    const people = await this.faces.byId([
      ...[...(open ? [open] : []), ...look, ...shown].flatMap(peopleOf),
      best?.who ?? null,
    ]);
    const view = (row: Row) => this.view(row, people);
    return DrawersPageSchema.parse({
      open: open ? view(open) : null,
      look: look.map(view),
      drawers: shown.map(view),
      next: closed.length > PAGE && last ? writeCursor({ at: last.opened_key, id: last.id }) : null,
      lately: {
        counted: lately.length,
        exact: lately.filter((row) => drawerGap(countedOnce(row)) === 0).length,
      },
      streak: best ? { by: actorOf(false, people.get(best.who)), times: best.times } : null,
      loose: await this.loose(),
    });
  }

  async detail(id: string): Promise<DrawerDetail> {
    const [row] = await this.rows(sql`s.id = ${id}::uuid`, 1);
    if (!row) throw notFound();
    const result = await this.db.tx.execute(sql`
      select m.id, m.kind, m.why, m.note, m.amount, m.at::text as at, m.staff_id, a.answered_by as yes_id
      from public.cash_moves m left join public.asks a on a.id = m.ask_id
      where m.tenant_id = ${this.db.shopId}::uuid and m.shift_id = ${row.id}::uuid
      order by m.at, m.id`);
    const moves = z.array(MoveRowSchema).parse(result.rows);
    const late = await this.late(row);
    const people = await this.faces.byId([
      ...peopleOf(row),
      ...moves.flatMap((m) => [m.staff_id, m.yes_id]),
    ]);
    const drawer = this.view(row, people);
    return DrawerDetailSchema.parse({
      ...drawer,
      sums:
        drawer.shouldBe === null
          ? null
          : {
              cashIn: row.cash_in,
              cashInTimes: row.cash_in_times,
              cashBack: row.cash_back,
              cashBackTimes: row.cash_back_times,
              movedIn: row.moved_in,
              movedOut: row.moved_out,
            },
      late: drawer.shouldBe === null ? null : late,
      moves: moves.map((m) => ({
        id: m.id,
        kind: m.kind,
        why: m.why,
        note: m.note,
        amount: m.amount,
        at: iso(m.at),
        by: actorOf(false, people.get(m.staff_id)),
        yes: m.yes_id === null ? null : actorOf(false, people.get(m.yes_id)),
      })),
    });
  }

  /** Cash of sales made without internet that came after the count (T236): why a counted drawer adds up to more now. */
  private async late(row: Row): Promise<{ amount: number; times: number } | null> {
    if (row.closed_at === null) return null;
    const result = await this.db.tx.execute(sql`
      select sum(p.amount)::integer as amount, count(distinct p.order_id)::integer as times
      from public.order_payments p join public.orders o on o.id = p.order_id
      where p.shift_id = ${row.id}::uuid and p.kind = 'payment' and o.synced_at > ${row.closed_at}::timestamptz
      having count(*) > 0`);
    const [late] = z.array(LateRowSchema).parse(result.rows);
    return late ?? null;
  }

  /** What should be inside, for the count alone: nothing that answers a request may send it. */
  async shouldBe(id: string): Promise<number> {
    const [row] = await this.rows(sql`s.id = ${id}::uuid`, 1);
    if (!row) throw notFound();
    return shouldBeInside(partsOf(row));
  }

  private async open(): Promise<Row | null> {
    const [row] = await this.rows(sql`s.closed_at is null`, 1);
    return row ?? null;
  }

  /** One open at a time, so the order they were opened in is the order they were closed in, and it has an index. */
  private async rows(where: SQL, limit: number): Promise<Row[]> {
    const shop = sql`${this.db.shopId}::uuid`;
    const result = await this.db.tx.execute(sql`
      select s.id, s.opened_by, s.opened_at, to_char(s.opened_at at time zone 'UTC', ${TIME}) as opened_key, s.opening,
        s.first_count, s.counted, s.closed_by, s.closed_at, s.looked_by, s.looked_at, sums.*,
        prev.opened_by as before_by, prev.counted as before_counted
      from public.cash_shifts s
      cross join lateral ${sumsOf('s')} sums
      left join lateral (
        select b.opened_by, b.counted from public.cash_shifts b
        where b.tenant_id = ${shop} and b.opened_at < s.opened_at
        order by b.opened_at desc limit 1
      ) prev on true
      where s.tenant_id = ${shop} and ${where}
      order by s.opened_at desc, s.id desc limit ${limit}`);
    return z.array(RowSchema).parse(result.rows);
  }

  private view(row: Row, people: Awaited<ReturnType<StaffFaces['byId']>>): Drawer {
    const face = (id: string | null) => (id === null ? null : actorOf(false, people.get(id)));
    const seen = row.closed_at !== null || seesOpenDrawer(this.role());
    return DrawerSchema.parse({
      id: row.id,
      by: face(row.opened_by),
      openedAt: iso(row.opened_at),
      opening: row.opening,
      before:
        row.before_by === null || row.before_counted === null
          ? null
          : { by: face(row.before_by), counted: row.before_counted },
      closedAt: row.closed_at === null ? null : iso(row.closed_at),
      closedBy: face(row.closed_by),
      counted: row.counted,
      firstCount: row.closed_at === null ? null : row.first_count,
      shouldBe: seen ? shouldBeInside(partsOf(row)) : null,
      looked: row.looked_at === null ? null : { by: face(row.looked_by), at: iso(row.looked_at) },
    });
  }

  /** What I did today: orders I took, stamps I gave and members I added. */
  private async today(me: string, start: string) {
    const shop = sql`${this.db.shopId}::uuid`;
    // The owner's own login is on older tables as a login, not as a person of the team.
    const mine = (login: SQL, person: SQL) =>
      this.db.staff === null
        ? sql`(${person} = ${me}::uuid or ${login} = ${this.db.scope.userId}::uuid)`
        : sql`${person} = ${me}::uuid`;
    const result = await this.db.tx.execute(sql`
      select
        (select count(distinct e.order_id) from public.order_events e
          where e.tenant_id = ${shop} and e.staff_id = ${me}::uuid and e.status = 'placed'
            and e.undone_at is null and e.at >= ${start}::timestamptz)::integer as orders,
        (select coalesce(sum(s.delta), 0) from public.stamp_entries s
          where s.tenant_id = ${shop} and s.created_at >= ${start}::timestamptz and s.delta > 0
            and s.kind <> 'undone' and ${mine(sql`s.by_user_id`, sql`s.staff_id`)})::integer as stamps,
        (select count(*) from public.member_changes c
          where c.tenant_id = ${shop} and c.created_at >= ${start}::timestamptz and c.what = 'added'
            and ${mine(sql`c.by_user_id`, sql`c.staff_id`)})::integer as members`);
    return result.rows[0];
  }

  /** Cash of today's orders that went in no drawer. A shop that never opened one is not told about it. */
  /** Whether this shop counts its cash at all, lately. */
  private async counts(): Promise<boolean> {
    const result = await this.db.tx.execute(sql`
      select 1 from public.cash_shifts s
      where s.tenant_id = ${this.db.shopId}::uuid
        and s.opened_at > now() - make_interval(days => ${COUNTS_DAYS}) limit 1`);
    return result.rows.length > 0;
  }

  /** Today's cash that went in no drawer; a shop that doesn't count is not told about it. */
  private async loose() {
    if (!(await this.counts())) return { amount: 0, times: 0 };
    const result = await this.db.tx.execute(sql`
      select coalesce(sum(case p.kind when 'payment' then p.amount else -p.amount end), 0)::integer as amount,
        count(distinct p.order_id)::integer as times
      from public.order_payments p
      where p.tenant_id = ${this.db.shopId}::uuid and p.shift_id is null and p.method in ('cash', 'cod')
        and p.at >= ${`${manilaDate(new Date())}T00:00:00+08:00`}::timestamptz`);
    return result.rows[0];
  }
}

const iso = (at: string) => new Date(at).toISOString();

const countedOnce = (row: Row) => ({
  counted: row.counted,
  shouldBe: shouldBeInside(partsOf(row)),
});

const closedOnce = (row: Row) => ({
  ...countedOnce(row),
  closedAt: row.closed_at,
  looked: row.looked_at,
});

const peopleOf = (row: Row) => [row.opened_by, row.closed_by, row.looked_by, row.before_by];

/** Who is exact the most times in a row now. Twice at least: one good day is no streak yet. */
function bestStreak(newestFirst: readonly Row[]): { who: string; times: number } | null {
  let best: { who: string; times: number } | null = null;
  for (const who of new Set(newestFirst.map((row) => row.opened_by))) {
    const times = exactInARow(newestFirst.filter((row) => row.opened_by === who).map(countedOnce));
    if (times >= 2 && times > (best?.times ?? 0)) best = { who, times };
  }
  return best;
}

function writeCursor(cursor: { at: string; id: string }): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

function readCursor(text: string): z.infer<typeof CursorSchema> {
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
