// The mock back end for Team (T226): the Activity page, put together on each read from the orders, members and
// the shop's own log, the way NestJS reads it from their tables.
import {
  ActivityPageSchema,
  ActivityTodaySchema,
  itemLog,
  addOnLog,
  accountLog,
  askStatus,
  isTransfer,
  manilaDate,
  type AccountLogLine,
  type CashierLimit,
  actorKey,
  type ActivityPerson,
  type Actor,
  type ActivityGroup,
  type ActivityKind,
  type ActivityLine,
  type MenuLogLine,
  type OwnerItem,
  type OwnerOptionGroup,
  type PauseLogAction,
  type PlanTier,
  type StaffFaceData,
} from '@smartapp/core';
import type { OwnerTeamAdapter } from '../adapters/types';
import { mockActor, mockActorAt } from './team-browser';
import { sampleWho } from './team-sample';
import { actorFace, askOrder } from './asks';
import { shownCards, standing, type GivenRecord } from './discounts';
import { drawerLines, spentLine } from './drawers';
import { paymentsOf } from './order-payments';
import { addMinutes, memberId, type OrderRecord, type ShopState } from './state';

// Smaller than the real 40, so sample data shows "Show older" too.
const PAGE = 20;

const GROUP_KINDS: Readonly<Record<Exclude<ActivityGroup, 'all'>, readonly ActivityKind[]>> = {
  money: [
    'give_back',
    'cancelled',
    'asked',
    'discount',
    'discount_off',
    'cash_out',
    'cash_in',
    'drawer_opened',
    'drawer_closed',
    'account_added',
    'account_changed',
    'account_removed',
    'voucher_added',
    'voucher_changed',
    'voucher_off',
    'voucher_on',
    'voucher_removed',
  ],
  orders: [
    'cancelled',
    'photo_approved',
    'photo_refused',
    'order_changed',
    'shop_busy',
    'shop_paused',
    'shop_opened',
  ],
  members: ['stamps', 'stamps_undone', 'prize_given', 'member_changed'],
  menu: [
    'stock_started',
    'stock_counted',
    'stock_added',
    'price_changed',
    'item_sold_out',
    'item_back',
  ],
  team: [
    'person_added',
    'job_changed',
    'person_off',
    'person_on',
    'pin_new',
    'limit_changed',
    'device_added',
    'device_off',
  ],
};

type TeamKind =
  | 'person_added'
  | 'job_changed'
  | 'person_off'
  | 'person_on'
  | 'pin_new'
  | 'device_added'
  | 'device_off'
  | 'limit_changed';

type VoucherKindOfLog =
  'voucher_added' | 'voucher_changed' | 'voucher_off' | 'voucher_on' | 'voucher_removed';

/** What only the shop's log keeps: menu, ways to pay, changed orders and the team. */
export type ShopLogEntry = Extract<
  ActivityLine,
  {
    kind:
      | 'order_changed'
      | 'price_changed'
      | 'item_sold_out'
      | 'item_back'
      | 'stock_started'
      | 'stock_counted'
      | 'stock_added'
      | 'account_added'
      | 'account_changed'
      | 'account_removed'
      | VoucherKindOfLog
      | 'shop_busy'
      | 'shop_paused'
      | 'shop_opened'
      | TeamKind;
  }
>;

let nextId = 0;
const newLine = (at: string, by: Actor = mockActor()) => ({ id: `log-${++nextId}`, at, by });

export function logMenu(s: ShopState, lines: readonly MenuLogLine[], at: string, by?: Actor): void {
  s.log ??= [];
  for (const { action, ...rest } of lines) {
    if (action === 'price_changed' && 'before' in rest)
      s.log.push({ ...newLine(at, by), kind: action, ...rest });
    else if (action !== 'price_changed')
      s.log.push({ ...newLine(at, by), kind: action, itemId: rest.itemId, subject: rest.subject });
  }
}

export function logAccounts(
  s: ShopState,
  lines: readonly AccountLogLine[],
  at: string,
  by?: Actor,
): void {
  s.log ??= [];
  for (const line of lines)
    s.log.push({ ...newLine(at, by), kind: line.action, subject: line.subject });
}

/** A voucher made, changed, stopped or removed (T241). */
export function logVoucher(s: ShopState, kind: VoucherKindOfLog, code: string, at: string): void {
  s.log ??= [];
  s.log.push({ ...newLine(at), kind, subject: code });
}

export function logOrderChange(
  s: ShopState,
  o: OrderRecord,
  before: number,
  after: number,
  at: string,
  by?: Actor,
): void {
  if (before === after) return;
  s.log ??= [];
  s.log.push({
    ...newLine(at, by),
    kind: 'order_changed',
    order: { id: o.id, orderNo: o.receipt.orderNo },
    before,
    after,
  });
}

export type StockLogEntry =
  | {
      kind: 'stock_started' | 'stock_counted';
      count: number;
      subject: string | null;
      missing: number;
      extra: number;
    }
  | { kind: 'stock_added'; subject: string; qty: number };

export function logStock(s: ShopState, entry: StockLogEntry, at: string, by?: Actor): void {
  s.log ??= [];
  s.log.push({ ...newLine(at, by), ...entry });
}

export type TeamLogEntry =
  | { kind: Exclude<TeamKind, 'limit_changed'>; subject: string }
  | { kind: 'limit_changed'; limit: CashierLimit };

export function logTeam(s: ShopState, entry: TeamLogEntry, at: string): void {
  s.log ??= [];
  s.log.push({ ...newLine(at), ...entry });
}

export function logPause(s: ShopState, kind: PauseLogAction | null, at: string): void {
  if (!kind) return;
  s.log ??= [];
  s.log.push({ ...newLine(at), kind });
}

/** Runs a menu save and writes down each price and sold-out mark it left different. */
export function watchMenu<T>(s: ShopState, now: Date, save: () => T): T {
  const items: OwnerItem[] = structuredClone(
    s.shop.catalog.items.map((i) => ({ ...i, hasOrders: false })),
  );
  const groups: OwnerOptionGroup[] = structuredClone(
    s.shop.catalog.optionGroups.map((g) => ({ ...g, usedBy: 0 })),
  );
  const result = save();
  const lines = [
    ...items.flatMap((was) => {
      const item = s.shop.catalog.items.find((i) => i.id === was.id);
      return item ? itemLog(was, { ...item, hasOrders: false }, now) : [];
    }),
    ...groups.flatMap((was) => {
      const group = s.shop.catalog.optionGroups.find((g) => g.id === was.id);
      return group ? addOnLog(was, { ...group, usedBy: 0 }) : [];
    }),
  ];
  logMenu(s, lines, now.toISOString());
  return result;
}

/**
 * A few lines so a sample shop's Activity looks like a shop at work: a price, something sold out and back, a new
 * GCash number and one order that got smaller with its change given back.
 */
export function sampleLog(s: ShopState, now: Date): void {
  const owner: Actor = { kind: 'owner' };
  const at = (minutesAgo: number) => addMinutes(now, -minutesAgo);
  const [first, second] = s.shop.catalog.items.filter((i) => i.status === 'active');
  if (first) {
    const price = first.variants[0]?.price ?? first.basePrice;
    logMenu(
      s,
      [
        {
          action: 'price_changed',
          itemId: first.id,
          subject: first.name,
          before: Math.max(0, price - 1000),
          after: price,
        },
      ],
      at(150),
      owner,
    );
  }
  if (second) {
    const line = { itemId: second.id, subject: second.name };
    logMenu(s, [{ action: 'item_sold_out', ...line }], at(95), owner);
    logMenu(s, [{ action: 'item_back', ...line }], at(14), owner);
  }
  const account = s.shop.storefront.payments.find((p) => isTransfer(p.method) && p.accountNumber);
  if (account)
    logAccounts(
      s,
      accountLog([{ ...account, accountNumber: null }], [account]),
      at(51 * 60),
      owner,
    );
  const smaller = s.orders
    .filter((o) => o.receipt.status === 'completed' && o.receipt.paymentStatus === 'paid')
    .sort((a, b) => b.receipt.placedAt.localeCompare(a.receipt.placedAt))[0];
  if (!smaller) return;
  const r = smaller.receipt;
  const extra = r.lines[0]?.unitPrice ?? 5000;
  const changed = addMinutes(r.placedAt, 4);
  const by = sampleWho(smaller.slug, smaller.id, 'anyone');
  const paid = { method: r.paymentMethod, by, photo: false, yes: null, back: null };
  smaller.payments = [
    {
      ...paid,
      id: `${smaller.id}-pay-1`,
      kind: 'payment',
      cause: null,
      amount: r.totals.total + extra,
      at: addMinutes(r.placedAt, 1),
    },
    {
      ...paid,
      id: `${smaller.id}-back-2`,
      kind: 'give_back',
      cause: 'smaller_order',
      amount: extra,
      at: addMinutes(changed, 1),
    },
  ];
  logOrderChange(s, smaller, r.totals.total + extra, r.totals.total, changed, by);
}

/** The discounts of one order (T231): each one given, and each taken off with nothing in its place. */
function discountLines(s: ShopState, o: OrderRecord): ActivityLine[] {
  const order = { id: o.id, orderNo: o.receipt.orderNo };
  const all = o.discounts ?? [];
  return all.flatMap((d): ActivityLine[] => {
    const { id, at, by, amount, input, yes, ended } = d;
    const given: ActivityLine = {
      id: `discount-${id}`,
      at,
      by,
      kind: 'discount',
      order,
      amount,
      cards: shownCards(input),
      why: input.kind === 'pesos' ? input.why : null,
      yes: yes?.by ?? null,
      again: sameCardThatDay(s, o, d),
    };
    return ended && !all.some((n) => n.at === ended.at)
      ? [
          given,
          { id: `discount_off-${id}`, ...ended, kind: 'discount_off' as const, order, amount },
        ]
      : [given];
  });
}

const cardKeys = ({ input }: GivenRecord): string[] =>
  input.kind === 'cards' ? input.cards.map((c) => `${c.kind} ${c.idNo.replaceAll('-', '')}`) : [];

/** On how many other orders of that day one of these cards was used too. */
function sameCardThatDay(s: ShopState, o: OrderRecord, d: GivenRecord): number {
  const mine = cardKeys(d);
  if (mine.length === 0) return 0;
  return s.orders.filter(
    (other) =>
      other.id !== o.id &&
      other.discounts?.some(
        (x) =>
          x.ended === null &&
          manilaDate(x.at) === manilaDate(d.at) &&
          cardKeys(x).some((key) => mine.includes(key)),
      ),
  ).length;
}

export function linesOf(s: ShopState, opened: string, now: string): ActivityLine[] {
  // In this visit: whoever was on then. Before it: a person of the sample team.
  const who = (at: string, key: string, job: 'anyone' | 'manager' | 'owner'): Actor =>
    at >= opened ? mockActorAt(at) : sampleWho(s.shop.storefront.slug, key, job);
  const out: ActivityLine[] = [...(s.log ?? []), ...drawerLines(s)];
  for (const a of s.asks ?? []) {
    const about = s.orders.find((o) => o.id === askOrder(a));
    if (a.usedAt === null)
      out.push({
        id: `asked-${a.id}`,
        at: a.askedAt,
        by: { kind: 'staff', person: a.by },
        kind: 'asked',
        cause: a.input.cause,
        order: about ? { id: about.id, orderNo: about.receipt.orderNo } : null,
        amount: a.input.amount,
        status: askStatus({ ...a, answeredAt: a.answer?.at ?? null }, new Date(now)),
        reply: a.answer?.reply ?? null,
        answer: a.answer ? actorFace(a.answer.by) : null,
      });
  }
  for (const o of s.orders) {
    const order = { id: o.id, orderNo: o.receipt.orderNo };
    const rows = paymentsOf(o);
    const asks = (s.asks ?? []).filter((a) => askOrder(a) === o.id);
    // A cancelled order whose money somebody sent later (T230): the sending is a line of its own.
    const sentLater = asks.some((a) => a.input.cause === 'cancelled' && a.promisedAt !== null);
    for (const row of rows)
      if (row.kind === 'give_back' && (row.cause !== 'cancelled' || sentLater))
        out.push({
          id: `give_back-${row.id}`,
          at: row.at,
          by: row.by ?? { kind: 'owner' },
          kind: 'give_back',
          order,
          amount: row.amount,
          method: row.method,
          yes: row.yes,
          subject:
            row.back?.items.map((i) => (i.qty > 1 ? `${i.qty} × ${i.name}` : i.name)).join(', ') ??
            null,
          why: row.back?.why ?? null,
        });
    out.push(...discountLines(s, o));
    const cancelled = o.receipt.events.find((e) => e.status === 'cancelled');
    const gone = rows.find((r) => r.cause === 'cancelled');
    if (cancelled)
      out.push({
        id: `cancelled-${o.id}`,
        at: cancelled.at,
        by: (sentLater ? null : gone?.by) ?? who(cancelled.at, o.id, 'manager'),
        kind: 'cancelled',
        order,
        amount: sentLater ? 0 : (o.receipt.refund?.amount ?? 0),
        note: o.receipt.cancelReason,
        yes: sentLater ? null : (gone?.yes ?? null),
      });
    for (const p of o.proofs) {
      if (p.status === 'pending') continue;
      const line = { id: `photo-${o.id}-${p.id}`, order };
      if (p.status === 'approved') {
        const paid = rows.find((r) => r.photo && r.at >= p.uploadedAt);
        out.push({
          ...line,
          at: paid?.at ?? p.uploadedAt,
          by: paid?.by ?? who(p.uploadedAt, o.id, 'manager'),
          kind: 'photo_approved',
          amount: paid?.amount ?? null,
        });
      } else {
        const answer = o.receipt.messages.find(
          (m) => m.from === 'shop' && m.proof === null && m.at >= p.uploadedAt,
        );
        out.push({
          ...line,
          at: answer?.at ?? p.uploadedAt,
          by: who(answer?.at ?? p.uploadedAt, o.id, 'manager'),
          kind: 'photo_refused',
          note: p.rejectReason,
        });
      }
    }
  }
  for (const m of s.members) {
    const member = { id: memberId(m), name: m.name };
    m.ledger.forEach((e, i) => {
      const id = `stamps-${member.id}-${i}`;
      const line = { id, at: e.at, by: who(e.at, id, 'anyone'), member };
      if (e.kind === 'given' || e.kind === 'removed')
        out.push({
          ...line,
          kind: 'stamps',
          count: e.delta,
          unit: e.unit,
          reason: e.reasonCategory,
          note: e.note ?? null,
        });
      else if (e.kind === 'undone') out.push({ ...line, kind: 'stamps_undone', count: e.delta });
      else if (e.kind === 'used' && e.orderNo === null)
        out.push({ ...line, kind: 'prize_given', subject: null });
    });
    m.claims.forEach((c, i) => {
      if (c.status === 'given' && c.givenAt)
        out.push({
          id: `prize-${member.id}-${i}`,
          at: c.givenAt,
          by: who(c.givenAt, member.id, 'anyone'),
          kind: 'prize_given',
          member,
          subject: c.title,
        });
    });
    (m.changes ?? []).forEach((c, i) => {
      if (c.by === 'shop' && c.what !== 'own_pin')
        out.push({
          id: `member-${member.id}-${i}`,
          at: c.at,
          by: who(c.at, member.id, c.what === 'added' ? 'anyone' : 'owner'),
          kind: 'member_changed',
          member,
          count: 1,
          what: c.what,
        });
    });
  }
  return onePerList(out)
    .filter((l) => l.at <= now)
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
}

/** Members pasted as one list share one moment: one line that says how many. */
function onePerList(lines: readonly ActivityLine[]): ActivityLine[] {
  const out: ActivityLine[] = [];
  const lists = new Map<string, Extract<ActivityLine, { kind: 'member_changed' }>>();
  for (const line of lines) {
    if (line.kind !== 'member_changed') {
      out.push(line);
      continue;
    }
    const key = `${line.at} ${line.what}`;
    const same = lists.get(key);
    if (same) {
      same.count += 1;
      same.member = null;
    } else {
      const own = { ...line };
      lists.set(key, own);
      out.push(own);
    }
  }
  return out;
}

export interface TeamMockDeps {
  run: <T>(area: 'team', fn: () => T) => Promise<T>;
  ownerShop: () => Promise<string>;
  requireShop: (slug: string) => ShopState;
  tier: (slug: string) => Promise<PlanTier>;
  // Everyone who can log in, for the faces above the list (T227).
  people: (slug: string) => readonly StaffFaceData[];
  now: () => Date;
  // The Empty switch shows a new shop: only what its owner does in this visit.
  empty: () => boolean;
  fail: (code: 'plan_needed' | 'invalid_input', status: number) => never;
}

/** Each person's part of today, the way the API counts it: one order is one time. */
function partsOf(
  people: readonly StaffFaceData[],
  out: readonly Extract<
    ActivityLine,
    { kind: 'give_back' | 'cancelled' | 'discount' | 'cash_out' }
  >[],
  given: readonly Extract<ActivityLine, { kind: 'stamps' }>[],
): ActivityPerson[] {
  const everyone: Actor[] = [
    { kind: 'owner' },
    ...people.map((person): Actor => ({ kind: 'staff', person })),
  ];
  for (const { by } of [...out, ...given])
    if (!everyone.some((a) => actorKey(a) === actorKey(by))) everyone.push(by);
  return everyone.map((by) => {
    const mine = out.filter((l) => actorKey(l.by) === actorKey(by));
    return {
      by,
      out: mine.reduce((n, l) => n + l.amount, 0),
      // Money that went back, and a discount, are two times on one order; cash from the drawer is one each.
      outTimes: new Set(
        mine.map((l) =>
          l.kind === 'cash_out' ? l.id : `${l.kind === 'discount' ? 'off' : 'back'} ${l.order.id}`,
        ),
      ).size,
      stamps: given.filter((l) => actorKey(l.by) === actorKey(by)).reduce((n, l) => n + l.count, 0),
    };
  });
}

export function createTeamMock(
  deps: TeamMockDeps,
): Pick<OwnerTeamAdapter, 'listActivity' | 'getActivityToday'> {
  const opened = deps.now().toISOString();
  async function read<T>(fn: (lines: ActivityLine[], slug: string) => T): Promise<T> {
    const slug = await deps.ownerShop();
    const tier = await deps.tier(slug);
    return deps.run('team', () => {
      if (tier === 'starter') deps.fail('plan_needed', 403);
      const lines = linesOf(deps.requireShop(slug), opened, deps.now().toISOString());
      return fn(deps.empty() ? lines.filter((l) => l.at >= opened) : lines, slug);
    });
  }
  return {
    listActivity: ({ group, who, cursor }) =>
      read((every) => {
        const all = who ? every.filter((l) => actorKey(l.by) === who) : every;
        const lines =
          group === 'all'
            ? all
            : all.filter(
                (l) =>
                  GROUP_KINDS[group].some((k) => k === l.kind) &&
                  (group !== 'money' || l.kind !== 'cancelled' || l.amount > 0),
              );
        const from = cursor === null ? 0 : lines.findIndex((l) => l.id === cursor) + 1;
        if (cursor !== null && from === 0) deps.fail('invalid_input', 400);
        const page = lines.slice(from, from + PAGE);
        return ActivityPageSchema.parse({
          lines: page,
          next: lines.length > from + PAGE ? (page.at(-1)?.id ?? null) : null,
        });
      }),
    getActivityToday: () =>
      read((all, slug) => {
        const today = manilaDate(deps.now());
        const lines = all.filter((l) => manilaDate(l.at) === today);
        const sum = (amounts: number[]) => amounts.reduce((n, a) => n + a, 0);
        const back = lines.filter((l) => l.kind === 'give_back');
        const on = new Set(
          deps.requireShop(slug).orders.flatMap((o) => standing(o).map((d) => `discount-${d.id}`)),
        );
        const off = lines.filter((l) => l.kind === 'discount').filter((l) => on.has(l.id));
        const gone = lines.filter((l) => l.kind === 'cancelled').filter((l) => l.amount > 0);
        const spent = lines.filter(spentLine);
        const given = lines.filter((l) => l.kind === 'stamps').filter((l) => l.count > 0);
        return ActivityTodaySchema.parse({
          gaveBack: sum(back.map((l) => l.amount)),
          gaveBackTimes: new Set(back.map((l) => l.order.id)).size,
          cancelled: sum(gone.map((l) => l.amount)),
          cancelledTimes: gone.length,
          stampsByHand: sum(given.map((l) => l.count)),
          discounts: sum(off.map((l) => l.amount)),
          discountsTimes: off.length,
          cashOut: sum(spent.map((l) => l.amount)),
          cashOutTimes: spent.length,
          people: partsOf(deps.people(slug), [...back, ...gone, ...off, ...spent], given),
        });
      }),
  };
}
