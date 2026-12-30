// The cash drawer on sample data (T232): the same rules from core as NestJS. The database writes the drawer on each
// payment; here the time says it, because only one is open at a time.
import {
  actorKey,
  addDays,
  CountDrawerInputSchema,
  CountedDrawerSchema,
  DrawerDetailSchema,
  DrawerMoveInputSchema,
  DrawerSchema,
  DrawersPageSchema,
  closesForOthers,
  COUNTS_DAYS,
  drawerGap,
  exactInARow,
  isSpent,
  isTransfer,
  manilaDate,
  manilaToDate,
  mayLook,
  MyDrawerSchema,
  needsLook,
  OpenDrawerInputSchema,
  seesOpenDrawer,
  shouldBeInside,
  type ActivityLine,
  type Actor,
  type CashOutWhy,
  type Drawer,
  type DrawerDetail,
  type DrawerMove,
  type DrawerSums,
  type ErrorCode,
  type PlanTier,
  type StaffRole,
} from '@smartapp/core';
import type { OwnerDrawersAdapter } from '../adapters/types';
import { withoutKey } from './asks';
import { paymentsOf } from './order-payments';
import { addMinutes, type ShopState } from './state';
import { mockActor } from './team-browser';
import { hasSampleTeam, SAMPLE_PEOPLE } from './team-sample';

type CashSums = Omit<DrawerDetail['sums'] & object, 'movedIn' | 'movedOut'>;

export interface DrawerRecord {
  id: string;
  by: Actor;
  openedAt: string;
  opening: number;
  firstCount: number | null;
  counted: number | null;
  closedAt: string | null;
  closedBy: Actor | null;
  looked: { by: Actor; at: string } | null;
  moves: DrawerMove[];
  // A day from before this visit brings its own sums; the others are added up from the orders.
  sample?: CashSums | undefined;
}

const PAGE = 20;
const LATELY_DAYS = 30;
const MY_LINES = 6;

const isMe = (a: Actor | null, b: Actor): boolean => a !== null && actorKey(a) === actorKey(b);

/** The cash of the orders while this drawer was open. */
function cashOf(s: ShopState, d: DrawerRecord): CashSums {
  if (d.sample) return d.sample;
  const rows = s.orders.flatMap((o) =>
    paymentsOf(o)
      .filter((p) => !isTransfer(p.method))
      .filter((p) => p.at >= d.openedAt && (d.closedAt === null || p.at < d.closedAt))
      .map((p) => ({ order: o.id, kind: p.kind, amount: p.amount })),
  );
  const [paid, back] = [
    rows.filter((r) => r.kind === 'payment'),
    rows.filter((r) => r.kind === 'give_back'),
  ];
  const sum = (list: typeof rows) => list.reduce((n, r) => n + r.amount, 0);
  const times = (list: typeof rows) => new Set(list.map((r) => r.order)).size;
  return {
    cashIn: sum(paid),
    cashInTimes: times(paid),
    cashBack: sum(back),
    cashBackTimes: times(back),
  };
}

const movedOf = (d: DrawerRecord, kind: DrawerMove['kind']) =>
  d.moves.filter((m) => m.kind === kind).reduce((n, m) => n + m.amount, 0);

const partsOf = (s: ShopState, d: DrawerRecord): DrawerSums & CashSums => ({
  opening: d.opening,
  ...cashOf(s, d),
  movedIn: movedOf(d, 'in'),
  movedOut: movedOf(d, 'out'),
});

const once = (s: ShopState, d: DrawerRecord) => ({
  counted: d.counted,
  shouldBe: shouldBeInside(partsOf(s, d)),
});

const newestFirst = (s: ShopState): DrawerRecord[] =>
  [...(s.drawers ?? [])].sort((a, b) => b.openedAt.localeCompare(a.openedAt));

/** Cash this person took out today without anybody's yes: it counts with what they gave back (T230). */
export function cashTakenAlone(s: ShopState, staffId: string, now: Date): number {
  const today = manilaDate(now);
  return (s.drawers ?? [])
    .flatMap((d) => d.moves)
    .filter(
      (m) =>
        m.kind === 'out' &&
        m.yes === null &&
        m.by.kind === 'staff' &&
        m.by.person.id === staffId &&
        manilaDate(m.at) === today,
    )
    .reduce((n, m) => n + m.amount, 0);
}

/** How often this person took cash out that day already, before this question. */
export const cashTakenTimes = (s: ShopState, staffId: string, day: string): number =>
  (s.drawers ?? [])
    .flatMap((d) => d.moves)
    .filter(
      (m) =>
        m.kind === 'out' &&
        m.by.kind === 'staff' &&
        m.by.person.id === staffId &&
        manilaDate(m.at) === day,
    ).length;

/** What Activity says about the drawers. */
export function drawerLines(s: ShopState): ActivityLine[] {
  return (s.drawers ?? []).flatMap((d): ActivityLine[] => [
    {
      id: `drawer_opened-${d.id}`,
      at: d.openedAt,
      by: d.by,
      kind: 'drawer_opened',
      amount: d.opening,
    },
    ...d.moves.map((m): ActivityLine =>
      m.kind === 'out'
        ? {
            id: `cash-${m.id}`,
            at: m.at,
            by: m.by,
            kind: 'cash_out',
            amount: m.amount,
            why: m.why,
            note: m.note,
            yes: m.yes,
          }
        : {
            id: `cash-${m.id}`,
            at: m.at,
            by: m.by,
            kind: 'cash_in',
            amount: m.amount,
            why: m.why,
            note: m.note,
          },
    ),
    ...(d.closedAt !== null && d.closedBy
      ? [
          {
            id: `drawer_closed-${d.id}`,
            at: d.closedAt,
            by: d.closedBy,
            kind: 'drawer_closed' as const,
            whose: d.by,
            shouldBe: once(s, d).shouldBe,
            counted: d.counted,
          },
        ]
      : []),
  ]);
}

export const spentLine = (
  line: ActivityLine,
): line is Extract<ActivityLine, { kind: 'cash_out' }> =>
  line.kind === 'cash_out' && isSpent(line.why);

export interface DrawersMockDeps {
  run: <T>(area: 'team', fn: () => T) => Promise<T>;
  ownerShop: () => Promise<string>;
  requireShop: (slug: string) => ShopState;
  tier: (slug: string) => Promise<PlanTier>;
  lines: (s: ShopState) => ActivityLine[];
  // Refuses what a cashier may not take out alone, as the API does.
  mayGo: (s: ShopState, slug: string, amount: number) => void;
  // Uses up the yes to exactly this, or refuses it.
  takeYes: (
    s: ShopState,
    move: { askId: string; amount: number; why: CashOutWhy; note: string | null },
  ) => Actor;
  // The Empty switch shows a new shop: only the drawers of this visit.
  empty: () => boolean;
  now: () => Date;
  fail: (code: ErrorCode, status: number) => never;
}

let nextId = 0;

export function createDrawersMock(deps: DrawersMockDeps): OwnerDrawersAdapter {
  const opened = deps.now().toISOString();
  const iso = () => deps.now().toISOString();
  const role = (): StaffRole => {
    const me = mockActor();
    return me.kind === 'staff' ? me.person.role : 'owner';
  };
  const boss = () => closesForOthers(role()) || deps.fail('not_allowed', 403);

  async function at<T>(fn: (s: ShopState, slug: string) => T): Promise<T> {
    const slug = await deps.ownerShop();
    const tier = await deps.tier(slug);
    return deps.run('team', () => {
      if (tier !== 'pro') deps.fail('plan_needed', 403);
      const s = deps.requireShop(slug);
      if (deps.empty()) s.drawers = (s.drawers ?? []).filter((d) => d.openedAt >= opened);
      return fn(s, slug);
    });
  }

  const open = (s: ShopState) => s.drawers?.find((d) => d.closedAt === null) ?? null;
  const find = (s: ShopState, id: string): DrawerRecord =>
    s.drawers?.find((d) => d.id === id) ?? deps.fail('not_found', 404);
  const findOpen = (s: ShopState, id: string): DrawerRecord => {
    const drawer = find(s, id);
    return drawer.closedAt === null ? drawer : deps.fail('drawer_closed', 409);
  };

  const streakOf = (s: ShopState, who: Actor): number =>
    exactInARow(
      newestFirst(s)
        .filter((d) => d.closedAt !== null && isMe(d.by, who))
        .map((d) => once(s, d)),
    );

  function start(s: ShopState, by: Actor, opening: number): void {
    if (open(s)) deps.fail('drawer_open', 409);
    s.drawers = [
      ...(s.drawers ?? []),
      {
        id: `drawer-${Date.now().toString(36)}-${++nextId}`,
        by,
        openedAt: iso(),
        opening,
        firstCount: null,
        counted: null,
        closedAt: null,
        closedBy: null,
        looked: null,
        moves: [],
      },
    ];
  }

  function mine(s: ShopState) {
    const me = mockActor();
    const today = manilaDate(deps.now());
    const drawer = open(s);
    const lines = deps
      .lines(s)
      .filter((l) => isMe(l.by, me) && manilaDate(l.at) === today)
      .sort((a, b) => b.at.localeCompare(a.at));
    const sum = (amounts: number[]) => amounts.reduce((n, a) => n + a, 0);
    return MyDrawerSchema.parse({
      open: drawer
        ? {
            id: drawer.id,
            by: drawer.by,
            mine: isMe(drawer.by, me),
            openedAt: drawer.openedAt,
            again: drawer.firstCount !== null,
          }
        : null,
      counts: countsCash(s, deps.now()),
      streak: streakOf(s, me),
      today: {
        orders: s.orders.filter((o) =>
          paymentsOf(o).some(
            (p) => p.kind === 'payment' && isMe(p.by, me) && manilaDate(p.at) === today,
          ),
        ).length,
        stamps: sum(lines.flatMap((l) => (l.kind === 'stamps' && l.count > 0 ? [l.count] : []))),
        members: sum(
          lines.flatMap((l) =>
            l.kind === 'member_changed' && l.what === 'added' ? [l.count] : [],
          ),
        ),
      },
      lines: lines
        .filter((l) => l.kind !== 'drawer_opened' && l.kind !== 'drawer_closed')
        .slice(0, MY_LINES),
    });
  }

  function shown(s: ShopState, d: DrawerRecord): Drawer {
    const before = newestFirst(s).find((x) => x.openedAt < d.openedAt);
    const seen = d.closedAt !== null || seesOpenDrawer(role());
    return DrawerSchema.parse({
      id: d.id,
      by: d.by,
      openedAt: d.openedAt,
      opening: d.opening,
      before: before && before.counted !== null ? { by: before.by, counted: before.counted } : null,
      closedAt: d.closedAt,
      closedBy: d.closedBy,
      counted: d.counted,
      firstCount: d.closedAt === null ? null : d.firstCount,
      shouldBe: seen ? once(s, d).shouldBe : null,
      looked: d.looked,
    });
  }

  function detail(s: ShopState, d: DrawerRecord): DrawerDetail {
    const drawer = shown(s, d);
    return DrawerDetailSchema.parse({
      ...drawer,
      sums: drawer.shouldBe === null ? null : partsOf(s, d),
      late: null,
      moves: d.moves,
    });
  }

  return {
    getMyDrawer: () => at((s) => mine(s)),
    openDrawer: ({ opening }) =>
      at((s) => {
        const input = OpenDrawerInputSchema.safeParse({ opening });
        if (!input.success) return deps.fail('invalid_input', 422);
        start(s, mockActor(), input.data.opening);
        return mine(s);
      }),
    countDrawer: ({ id, counted, takeOver }) =>
      at((s) => {
        const input = CountDrawerInputSchema.safeParse({ counted, takeOver });
        if (!input.success) return deps.fail('invalid_input', 422);
        const me = mockActor();
        const drawer = findOpen(s, id);
        const own = isMe(drawer.by, me);
        if (!own && !takeOver) boss();
        const exact = counted === once(s, drawer).shouldBe;
        if (!exact && drawer.firstCount === null) {
          drawer.firstCount = counted;
          return CountedDrawerSchema.parse({ result: 'again', streak: 0 });
        }
        Object.assign(drawer, { counted, closedAt: iso(), closedBy: me });
        if (takeOver && !own) start(s, me, counted);
        return CountedDrawerSchema.parse({
          result: exact ? 'exact' : 'off',
          streak: streakOf(s, drawer.by),
        });
      }),
    moveCash: ({ id, ...body }) =>
      at((s, slug) => {
        const parsed = DrawerMoveInputSchema.safeParse(withoutKey(body));
        if (!parsed.success) return deps.fail('invalid_input', 422);
        const input = parsed.data;
        const drawer = findOpen(s, id);
        const base = {
          id: `move-${Date.now().toString(36)}-${++nextId}`,
          amount: input.amount,
          note: input.note,
          at: iso(),
          by: mockActor(),
        };
        if (input.kind === 'in') {
          drawer.moves = [...drawer.moves, { ...base, kind: 'in', why: input.why }];
          return mine(s);
        }
        const { askId, amount, why, note } = input;
        if (askId === null) deps.mayGo(s, slug, amount);
        const yes = askId === null ? null : deps.takeYes(s, { askId, amount, why, note });
        drawer.moves = [...drawer.moves, { ...base, kind: 'out', why, yes }];
        return mine(s);
      }),
    listDrawers: ({ cursor }) =>
      at((s) => {
        boss();
        const me = mockActor();
        const closed = newestFirst(s).filter((d) => d.closedAt !== null);
        const from = cursor === null ? 0 : closed.findIndex((d) => d.id === cursor) + 1;
        if (cursor !== null && from === 0) deps.fail('invalid_input', 400);
        const page = closed.slice(from, from + PAGE);
        const first = cursor === null;
        const drawer = first ? open(s) : null;
        const since = addMinutes(deps.now(), -LATELY_DAYS * 24 * 60);
        const lately = closed.filter((d) => d.counted !== null && (d.closedAt ?? '') > since);
        const best = lately
          .map((d) => ({ by: d.by, times: streakOf(s, d.by) }))
          .sort((a, b) => b.times - a.times)[0];
        return DrawersPageSchema.parse({
          open: drawer && shown(s, drawer),
          look: first
            ? closed
                .filter((d) => !isMe(d.by, me) && needsLook({ ...once(s, d), ...d }))
                .map((d) => shown(s, d))
            : [],
          drawers: page.map((d) => shown(s, d)),
          next: closed.length > from + PAGE ? (page.at(-1)?.id ?? null) : null,
          lately: {
            counted: lately.length,
            exact: lately.filter((d) => drawerGap(once(s, d)) === 0).length,
          },
          streak: best && best.times >= 2 ? best : null,
          loose: looseOf(s, deps.now()),
        });
      }),
    getDrawer: ({ id }) =>
      at((s) => {
        boss();
        return detail(s, find(s, id));
      }),
    lookAtDrawer: ({ id }) =>
      at((s) => {
        boss();
        const drawer = find(s, id);
        const me = mockActor();
        if (!needsLook({ ...once(s, drawer), ...drawer })) return detail(s, drawer);
        const closedBy = drawer.closedBy && actorKey(drawer.closedBy);
        if (!mayLook(role(), actorKey(me), { by: actorKey(drawer.by), closedBy }))
          deps.fail('not_allowed', 403);
        drawer.looked = { by: me, at: iso() };
        return detail(s, drawer);
      }),
    skipDrawer: ({ id }) =>
      at((s) => {
        boss();
        const drawer = findOpen(s, id);
        Object.assign(drawer, { closedAt: iso(), closedBy: mockActor() });
        return detail(s, drawer);
      }),
  };
}

/** Whether this shop counts its cash at all, lately. */
const countsCash = (s: ShopState, now: Date): boolean =>
  (s.drawers ?? []).some(
    (d) => now.getTime() - new Date(d.openedAt).getTime() < COUNTS_DAYS * 86_400_000,
  );

/** Today's cash that went in no drawer; a shop that doesn't count is not told about it. */
function looseOf(s: ShopState, now: Date): { amount: number; times: number } {
  const drawers = s.drawers ?? [];
  if (!countsCash(s, now)) return { amount: 0, times: 0 };
  const rows = s.orders.flatMap((o) =>
    paymentsOf(o)
      .filter((p) => !isTransfer(p.method) && manilaDate(p.at) === manilaDate(now))
      .filter(
        (p) =>
          !drawers.some((d) => p.at >= d.openedAt && (d.closedAt === null || p.at < d.closedAt)),
      )
      .map((p) => ({ order: o.id, amount: p.kind === 'payment' ? p.amount : -p.amount })),
  );
  return {
    amount: rows.reduce((n, r) => n + r.amount, 0),
    times: new Set(rows.map((r) => r.order)).size,
  };
}

// The drawers of three days: who, how many days ago, from and to, what should have been in it, and how much it was off.
const PAST = [
  { who: 1, day: 1, from: '17:00', to: '22:00', shouldBe: 524_500, gap: -5_000 },
  { who: 0, day: 1, from: '10:00', to: '17:00', shouldBe: 431_000, gap: 0 },
  { who: 1, day: 2, from: '17:00', to: '22:00', shouldBe: 468_200, gap: 0 },
  { who: 0, day: 2, from: '10:00', to: '17:00', shouldBe: 389_000, gap: 500 },
  { who: 1, day: 3, from: '17:00', to: '22:00', shouldBe: 402_000, gap: 0 },
  { who: 0, day: 3, from: '10:00', to: '17:00', shouldBe: 377_500, gap: 0 },
] as const;
const START = 100_000;

/** A few days of a shop that counts its cash: one drawer open now, one that was short, one with a little extra. */
export function sampleDrawers(s: ShopState, now: Date): void {
  if (!hasSampleTeam()) return;
  const people = SAMPLE_PEOPLE[s.shop.storefront.info.kind];
  const manager = people.find((p) => p.role === 'manager');
  const cashiers = people.filter((p) => p.role === 'cashier');
  const first = cashiers[0];
  if (!first || !manager) return;
  const face = (person: typeof first): Actor => ({ kind: 'staff', person });
  const who = [face(first), face(cashiers[1] ?? manager)] as const;
  const today = manilaDate(now);
  const move = (
    id: string,
    at: string,
    by: Actor,
    why: CashOutWhy,
    amount: number,
  ): DrawerMove => ({
    id: `move-sample-${id}`,
    kind: 'out',
    why,
    note: null,
    amount,
    at,
    by,
    yes: null,
  });
  s.drawers = PAST.map((d, i) => {
    const day = addDays(today, -d.day);
    const by = who[d.who];
    const closedAt = manilaToDate(day, d.to).toISOString();
    const spent = i === 0 ? 15_000 : 0;
    const counted = d.shouldBe + d.gap;
    return {
      id: `drawer-sample-${i + 1}`,
      by,
      openedAt: manilaToDate(day, d.from).toISOString(),
      opening: START,
      firstCount: d.gap === 0 ? null : counted,
      counted,
      closedAt,
      closedBy: by,
      looked: d.gap > 0 ? { by: { kind: 'owner' }, at: addMinutes(closedAt, 600) } : null,
      moves:
        spent > 0
          ? [move(`${i}`, manilaToDate(day, '18:20').toISOString(), by, 'supplies', spent)]
          : [],
      sample: {
        cashIn: d.shouldBe - START + spent,
        cashInTimes: 11 + i,
        cashBack: 0,
        cashBackTimes: 0,
      },
    };
  });
  // Today's, since before the first cash of the day.
  const cash = s.orders
    .flatMap((o) => paymentsOf(o))
    .filter((p) => p.kind === 'payment' && !isTransfer(p.method) && manilaDate(p.at) === today)
    .map((p) => p.at);
  const openedAt = addMinutes([addMinutes(now, -180), ...cash].sort()[0] ?? now, -10);
  s.drawers.push({
    id: 'drawer-sample-open',
    by: who[0],
    openedAt,
    // A shop with no cash sale yet today keeps more for change.
    opening: cash.length > 0 ? START : START * 2,
    firstCount: null,
    counted: null,
    closedAt: null,
    closedBy: null,
    looked: null,
    // By the manager: what a cashier may take out alone today is still all there.
    moves: [move('open', addMinutes(now, -55), face(manager), 'supplies', 15_000)],
  });
}
