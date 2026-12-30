// What the owner's Members page reads, worked out from orders and the stamp history (D6). The SQL functions
// in phase 4 return the same shapes, with the same core rules.
import {
  ACTIVITY_SHOWN,
  changesLeftToday,
  CustomerPageSchema,
  CustomerRowSchema,
  formatPhPhone,
  inWindow,
  isFinal,
  MemberDetailSchema,
  memberCodeMatches,
  memberSegments,
  MembersOverviewSchema,
  ordersEarning,
  OwnerClaimSchema,
  PULSE_DAYS,
  recentCounterStamp,
  STAMP_WEEK_DAYS,
  TOP_SUKI,
  usuallyBuys,
  USUALLY_BUYS_DAYS,
  COUNTED_FILTERS,
  type CounterEntry,
  type CustomerFilter,
  type CustomerPage,
  type CustomerRow,
  type ListCustomersInput,
  type MemberActivity,
  type MemberDetail,
  type MemberSales,
  type MembersOverview,
  type MembersPulse,
  type OrderStatus,
  type OwnerClaim,
  type OwnerLedgerEntry,
  goalOf,
  stepOf,
  stepsOf,
  type PublicStampCard,
  unitOf,
} from '@smartapp/core';
import {
  guestId,
  memberBalance,
  memberEmail,
  memberFace,
  memberId,
  type MemberRecord,
  type OrderRecord,
  type ShopState,
  type StoredClaim,
  type StoredLedgerEntry,
} from './state';
import { earnsOn } from './points.js';

const DAY_MS = 86_400_000;
const NEAR_LIMIT = 20;
const ORDERS_SHOWN = 20;

export interface PersonOrder {
  id: string;
  orderNo: number;
  placedAt: string;
  status: OrderStatus;
  total: number;
  lines: { name: string; qty: number }[];
}

export interface Person {
  id: string;
  member: MemberRecord | null;
  name: string;
  phone: string;
  email: string | null;
  orders: PersonOrder[];
}

/** Members (by email, the way orders link) and guests (by mobile number, for display only, M12). */
export function peopleOf(s: ShopState): Person[] {
  const byEmail = new Map<string, Person>();
  const people: Person[] = s.members.map((m) => {
    const p: Person = {
      id: memberId(m),
      member: m,
      name: m.name,
      phone: m.phone,
      email: memberEmail(m),
      orders: [],
    };
    byEmail.set(m.email, p);
    return p;
  });
  const guests = new Map<string, Person>();
  const place = (email: string | null, phone: string, name: string, order: PersonOrder): void => {
    const member = email ? byEmail.get(email) : undefined;
    if (member) {
      member.orders.push(order);
      return;
    }
    // A walk-in made without a mobile number is not a guest anyone can find again (T111).
    if (!phone) return;
    let guest = guests.get(phone);
    if (!guest) {
      guest = { id: guestId(phone), member: null, name, phone, email, orders: [] };
      guests.set(phone, guest);
    }
    guest.orders.push(order);
  };
  for (const a of s.archive ?? []) {
    place(a.customerEmail, a.customerPhone, a.customerName, {
      id: a.id,
      orderNo: a.orderNo,
      placedAt: a.placedAt,
      status: a.status,
      total: a.total,
      lines: a.lines,
    });
  }
  for (const o of s.orders) {
    place(o.memberEmail ?? o.customerEmail, o.customerPhone, o.receipt.customerName, {
      id: o.id,
      orderNo: o.receipt.orderNo,
      placedAt: o.receipt.placedAt,
      status: o.receipt.status,
      total: o.receipt.totals.total - o.receipt.returnedAmount,
      lines: o.receipt.lines.map((l) => ({ name: l.name, qty: l.qty })),
    });
  }
  for (const p of [...people, ...guests.values()])
    p.orders.sort((a, b) => b.placedAt.localeCompare(a.placedAt));
  return [...people, ...guests.values()];
}

export const entryIdOf = (member: MemberRecord, e: StoredLedgerEntry, index: number): string =>
  e.id ?? `${memberId(member)}-l${index}`;

export const claimIdOf = (member: MemberRecord, c: StoredClaim): string =>
  c.id ?? `${memberId(member)}-${c.code}`;

/** Lines the owner made at the counter; older lines without the flag count by their kind. */
const isByOwner = (e: StoredLedgerEntry): boolean =>
  e.byOwner ?? (e.kind === 'given' || e.kind === 'removed');

export function counterEntries(member: MemberRecord): CounterEntry[] {
  return member.ledger.map((e) => ({
    kind: e.kind,
    at: e.at,
    byOwner: isByOwner(e),
    undone: e.undone ?? false,
    reasonCategory: e.reasonCategory,
  }));
}

export function ownerLedger(member: MemberRecord): OwnerLedgerEntry[] {
  return member.ledger
    .map((e, index) => ({
      id: entryIdOf(member, e, index),
      kind: e.kind,
      delta: e.delta,
      reasonCategory: e.reasonCategory,
      orderNo: e.orderNo,
      at: e.at,
      note: e.note ?? null,
      byOwner: isByOwner(e),
      undone: e.undone ?? false,
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

export function ownerClaim(member: MemberRecord, c: StoredClaim): OwnerClaim {
  return OwnerClaimSchema.parse({
    id: claimIdOf(member, c),
    code: c.code,
    status: c.status,
    title: c.title,
    createdAt: c.createdAt,
    givenAt: c.givenAt ?? null,
    cancelledAt: c.cancelledAt ?? null,
    cancelReason: c.cancelReason ?? null,
    customerId: memberId(member),
    memberName: member.name,
  });
}

interface Stats {
  visits: number;
  spent: number;
  lastOrderAt: string | null;
  firstOrderAt: string | null;
}

function statsOf(p: Person): Stats {
  const done = p.orders.filter((o) => o.status === 'completed');
  return {
    visits: done.length,
    spent: done.reduce((sum, o) => sum + o.total, 0),
    lastOrderAt: done[0]?.placedAt ?? null,
    firstOrderAt: done[done.length - 1]?.placedAt ?? null,
  };
}

export function customerRow(s: ShopState, p: Person, now: Date): CustomerRow {
  const card = s.shop.storefront.stampCard;
  const goal = goalOf(card);
  const stats = statsOf(p);
  const m = p.member;
  const balance = m ? Math.max(0, memberBalance(m)) : 0;
  return CustomerRowSchema.parse({
    id: p.id,
    isMember: m !== null,
    avatar: m ? memberFace(m) : null,
    name: p.name,
    phone: formatPhPhone(p.phone),
    memberCode: m?.memberCode ?? null,
    balance,
    goal,
    segments: m
      ? memberSegments(
          {
            balance,
            goal,
            cardStatus: card.status,
            completedOrders: stats.visits,
            lastOrderAt: stats.lastOrderAt,
            joinedAt: m.joinedAt,
          },
          now,
        )
      : [],
    visits: stats.visits,
    spent: stats.spent,
    lastOrderAt: stats.lastOrderAt,
    joinedAt: m?.joinedAt ?? null,
    prizeToGive: m?.claims.some((c) => c.status === 'pending') ?? false,
    waiting: m?.addedByShop === true && m.pin?.kind !== 'own',
  });
}

/** The member's open orders that will earn a stamp under the card's limit (T199), as the API counts them. */
export function stampOrders(s: ShopState, member: MemberRecord, now: Date): OrderRecord[] {
  const open = s.orders
    .filter(
      (o) => o.memberEmail === member.email && o.stamp === 'pending' && !isFinal(o.receipt.status),
    )
    .map((order) => ({ order, dueAt: order.receipt.dueAt }));
  const card = s.shop.storefront.stampCard;
  if (card.points) return open.map((o) => o.order).filter((o) => earnsOn(card, o) > 0);
  const earnedAt = member.ledger.filter((e) => e.kind === 'earned').map((e) => e.at);
  return ordersEarning(card.rule, open, earnedAt, now).map((o) => o.order);
}

export function memberDetail(s: ShopState, p: Person, now: Date): MemberDetail {
  const row = customerRow(s, p, now);
  const stats = statsOf(p);
  const m = p.member;
  const since = now.getTime() - USUALLY_BUYS_DAYS * DAY_MS;
  const recentLines = p.orders
    .filter((o) => o.status === 'completed' && new Date(o.placedAt).getTime() >= since)
    .flatMap((o) => o.lines);
  const pendingStamps = m
    ? stampOrders(s, m, now).reduce((n, o) => n + earnsOn(s.shop.storefront.stampCard, o), 0)
    : 0;
  const pin = m?.pin;
  const pinState = !pin
    ? 'none'
    : pin.tries.offAt
      ? 'off'
      : pin.kind === 'own'
        ? 'own'
        : pin.until && new Date(pin.until) <= now
          ? 'expired'
          : 'starter';
  return MemberDetailSchema.parse({
    ...row,
    email: p.email,
    pendingStamps,
    averageOrder: stats.visits > 0 ? Math.round(stats.spent / stats.visits) : 0,
    usuallyBuys: usuallyBuys(recentLines),
    firstOrderAt: stats.firstOrderAt,
    note: m?.note ?? null,
    changesLeftToday: m ? changesLeftToday(counterEntries(m), now) : 0,
    lastCounterStampAt: m ? recentCounterStamp(counterEntries(m), now) : null,
    history: m ? ownerLedger(m) : [],
    orders: p.orders.slice(0, ORDERS_SHOWN).map((o) => ({
      id: o.id,
      orderNo: o.orderNo,
      placedAt: o.placedAt,
      status: o.status,
      total: o.total,
      itemsSummary: o.lines.map((l) => `${l.qty} × ${l.name}`).join(', '),
    })),
    claims: m
      ? [...m.claims]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((c) => ownerClaim(m, c))
      : [],
    pin: { state: pinState, until: pin?.until ?? null },
    emailLinked: m ? !m.addedByShop : false,
    changes: (m?.changes ?? []).slice(0, 10),
  });
}

const inFilter = (row: CustomerRow, filter: CustomerFilter): boolean => {
  if (filter === 'guests') return !row.isMember;
  if (!row.isMember) return false;
  if (filter === 'all') return true;
  if (filter === 'waiting') return row.waiting;
  return row.segments.includes(filter);
};

function matchesQuery(row: CustomerRow, q: string): boolean {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  if (row.name.toLowerCase().includes(query)) return true;
  const digits = query.replace(/\D/g, '');
  // "0917 000 2001", "9170002001" and "+63 917…" all find the same number.
  const phoneDigits = row.phone.replace(/\D/g, '');
  const wanted = digits.startsWith('63') ? `0${digits.slice(2)}` : digits;
  if (digits.length >= 4 && (phoneDigits.includes(wanted) || `0${phoneDigits}`.includes(wanted)))
    return true;
  return row.memberCode !== null && memberCodeMatches(row.memberCode, q);
}

const byName = (a: CustomerRow, b: CustomerRow): number => a.name.localeCompare(b.name);

function sortRows(rows: CustomerRow[], sort: ListCustomersInput['sort']): CustomerRow[] {
  return [...rows].sort((a, b) => {
    switch (sort) {
      case 'stamps':
        return b.balance - a.balance || byName(a, b);
      case 'spent':
        return b.spent - a.spent || byName(a, b);
      case 'name':
        return byName(a, b);
      default:
        return (b.lastOrderAt ?? '').localeCompare(a.lastOrderAt ?? '') || byName(a, b);
    }
  });
}

export function listPage(
  card: PublicStampCard,
  rows: CustomerRow[],
  input: ListCustomersInput,
): CustomerPage {
  const filtered = sortRows(
    rows.filter(
      (r) =>
        inFilter(r, input.filter) &&
        matchesQuery(r, input.q) &&
        (input.stamps === null ||
          stepOf(card, r.balance) === Math.min(input.stamps, stepsOf(card))),
    ),
    input.sort,
  );
  const page = filtered.slice(input.cursor, input.cursor + input.limit);
  const next = input.cursor + page.length;
  return CustomerPageSchema.parse({
    rows: page,
    total: filtered.length,
    nextCursor: next < filtered.length ? next : null,
  });
}

function salesIn(people: readonly Person[], end: Date, days: number): MemberSales {
  const sales: MemberSales = { members: 0, guests: 0, memberOrders: 0, guestOrders: 0 };
  for (const p of people) {
    for (const o of p.orders) {
      if (o.status !== 'completed' || !inWindow(o.placedAt, end, days)) continue;
      if (p.member) {
        sales.members += o.total;
        sales.memberOrders += 1;
      } else {
        sales.guests += o.total;
        sales.guestOrders += 1;
      }
    }
  }
  return sales;
}

const STAMP_KINDS = new Set(['earned', 'given', 'reversed']);

function stampsIn(s: ShopState, end: Date, days: number): number {
  // After a change over, only what counts now: old stamps are not points.
  const now = unitOf(s.shop.storefront.stampCard);
  return s.members.reduce(
    (sum, m) =>
      sum +
      m.ledger
        .filter(
          (e) =>
            STAMP_KINDS.has(e.kind) &&
            (e.unit ?? 'stamp') === now &&
            !(e.undone ?? false) &&
            inWindow(e.at, end, days),
        )
        .reduce((n, e) => n + e.delta, 0),
    0,
  );
}

function activityOf(s: ShopState, end: Date): MemberActivity[] {
  const lines: MemberActivity[] = [];
  for (const m of s.members) {
    const base = { customerId: memberId(m), name: m.name };
    lines.push({ ...base, id: `${memberId(m)}-joined`, kind: 'joined', at: m.joinedAt, stamps: 0 });
    m.ledger.forEach((e, index) => {
      if (e.undone ?? false) return;
      const id = entryIdOf(m, e, index);
      if (STAMP_KINDS.has(e.kind) && e.delta > 0)
        lines.push({
          ...base,
          id,
          kind: 'stamp',
          at: e.at,
          stamps: e.delta,
          unit: e.unit ?? 'stamp',
        });
      else if (e.kind === 'used') lines.push({ ...base, id, kind: 'reward', at: e.at, stamps: 0 });
    });
    for (const c of m.claims) {
      if (c.status === 'given' && c.givenAt)
        lines.push({ ...base, id: claimIdOf(m, c), kind: 'prize', at: c.givenAt, stamps: 0 });
    }
  }
  return lines
    .filter((l) => new Date(l.at).getTime() <= end.getTime())
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, ACTIVITY_SHOWN);
}

/** The numbers behind the stat cards, the story line, Member sales, Top suki and the feed (T61, T63). */
export function pulseOf(
  s: ShopState,
  people: readonly Person[],
  rows: readonly CustomerRow[],
  now: Date,
): MembersPulse {
  const before = new Date(now.getTime() - PULSE_DAYS * DAY_MS);
  const weekBefore = new Date(now.getTime() - STAMP_WEEK_DAYS * DAY_MS);
  const joinedIn = (end: Date) =>
    s.members.filter((m) => inWindow(m.joinedAt, end, PULSE_DAYS)).length;
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const top = people
    .filter((p) => p.member !== null)
    .map((p) => {
      const recent = p.orders.filter(
        (o) => o.status === 'completed' && inWindow(o.placedAt, now, PULSE_DAYS),
      );
      return {
        row: rowById.get(p.id),
        visits: recent.length,
        spent: recent.reduce((sum, o) => sum + o.total, 0),
      };
    })
    .filter((t): t is { row: CustomerRow; visits: number; spent: number } =>
      Boolean(t.row && t.visits > 0),
    )
    .sort((a, b) => b.visits - a.visits || b.spent - a.spent || byName(a.row, b.row))
    .slice(0, TOP_SUKI)
    .map(({ row, visits }) => ({ row, visits }));
  return {
    joined: joinedIn(now),
    joinedBefore: joinedIn(before),
    stamps: stampsIn(s, now, STAMP_WEEK_DAYS),
    stampsBefore: stampsIn(s, weekBefore, STAMP_WEEK_DAYS),
    sales: salesIn(people, now, PULSE_DAYS),
    salesBefore: salesIn(people, before, PULSE_DAYS),
    top,
    activity: activityOf(s, now),
  };
}

export function overview(s: ShopState, people: readonly Person[], now: Date): MembersOverview {
  const card = s.shop.storefront.stampCard;
  const goal = goalOf(card);
  const rows = people.map((p) => customerRow(s, p, now));
  const members = rows.filter((r) => r.isMember);
  const progress = Array.from({ length: stepsOf(card) + 1 }, () => 0);
  for (const r of members) {
    const at = stepOf(card, r.balance);
    progress[at] = (progress[at] ?? 0) + 1;
  }
  const counts = Object.fromEntries(
    COUNTED_FILTERS.map((f) => [f, rows.filter((r) => inFilter(r, f)).length]),
  );
  const rewardsGiven = s.members.reduce(
    (sum, m) =>
      sum +
      m.ledger.filter((e) => e.kind === 'used' && !(e.undone ?? false)).length +
      m.claims.filter((c) => c.status === 'given').length,
    0,
  );
  return MembersOverviewSchema.parse({
    cardStatus: card.status,
    goal,
    members: members.length,
    guests: rows.length - members.length,
    rewardsGiven,
    counts,
    waiting: rows.filter((r) => r.waiting).length,
    progress,
    prizesToGive: members.filter((r) => r.prizeToGive).length,
    near:
      card.status === 'off'
        ? []
        : sortRows(
            members.filter((r) => r.segments.includes('almost')),
            'last_order',
          ).slice(0, NEAR_LIMIT),
    pulse: pulseOf(s, people, rows, now),
  });
}
