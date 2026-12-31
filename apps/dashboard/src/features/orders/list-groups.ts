import {
  addDays,
  balanceOf,
  canAdvance,
  isFinal,
  isPartPaid,
  isPayLater,
  isStillOpenPast,
  manilaDate,
  needsProofCheck,
  payWindowOver,
  statusStage,
  type BoardOrder,
  type OrderType,
  type PeriodDates,
} from '@smartapp/core';
import type { ListPeriod, ListSort, ListStatus, OrderFilter } from './search.js';

// The List's groups (T193): orders sit on the day they are due, not the day they were made, so "Today" is
// what has to go out today. Orders from earlier days nobody finished get one card of their own.

/** Where an order sits in the list: its stage, or Cancelled/Expired. An unpaid order past its window is Expired. */
export function listStatus(order: BoardOrder, now: Date): ListStatus {
  if (order.status === 'cancelled') return 'cancelled';
  if (order.status === 'expired' || payWindowOver(order, now)) return 'expired';
  return statusStage(order.status) ?? 'done';
}

/**
 * The day an order is listed on: the day it is due; a cancelled or expired one, the day it was made; a done
 * one, the day it was finished, so a late order from last week finished today shows in Today's Done (T257).
 */
export function listDay(order: BoardOrder, now: Date): string {
  const status = listStatus(order, now);
  if (status === 'cancelled' || status === 'expired') return manilaDate(order.placedAt);
  if (order.status === 'completed') return manilaDate(order.lastStepAt);
  return manilaDate(order.dueAt);
}

/** Nothing left to do on it: done, cancelled or expired. */
export function isOver(order: BoardOrder, now: Date): boolean {
  return isFinal(order.status) || payWindowOver(order, now);
}

export interface DayGroup {
  day: string;
  open: BoardOrder[];
  over: BoardOrder[];
}

export interface ListGroups {
  // Still open from before the period, when the period reaches today.
  old: BoardOrder[];
  days: DayGroup[];
}

/** The days a period reads: Today also shows what is booked for tomorrow. */
export function readDays(pick: ListPeriod | null, dates: PeriodDates, today: string): PeriodDates {
  return pick === 'today' ? { from: dates.from, to: addDays(today, 1) } : dates;
}

function byDue(a: BoardOrder, b: BoardOrder): number {
  return a.dueAt.localeCompare(b.dueAt) || a.orderNo - b.orderNo;
}

const SORTS: Record<ListSort, (a: BoardOrder, b: BoardOrder) => number> = {
  time: byDue,
  order: (a, b) => a.orderNo - b.orderNo || byDue(a, b),
  total: (a, b) => b.total - a.total || byDue(a, b),
};

/**
 * The list in groups. Days ahead read soonest first; a stretch that ends today or earlier reads newest day
 * first, because looking back starts from the latest day. `keepDay` keeps its heading with no orders, so
 * Today never opens on tomorrow.
 */
export function groupOrders(
  orders: readonly BoardOrder[],
  options: {
    now: Date;
    from: string;
    to: string;
    sort: ListSort;
    anyDay: boolean;
    keepDay?: string | undefined;
  },
): ListGroups {
  const { now, from, to, sort, anyDay } = options;
  const today = manilaDate(now);
  const old: BoardOrder[] = [];
  const byDay = new Map<string, DayGroup>();
  if (options.keepDay) byDay.set(options.keepDay, { day: options.keepDay, open: [], over: [] });
  for (const order of [...orders].sort(SORTS[sort])) {
    const day = listDay(order, now);
    if (!anyDay && day < from) {
      if (isStillOpenPast(order, today)) old.push(order);
      continue;
    }
    if (!anyDay && day > to) continue;
    const group = byDay.get(day) ?? { day, open: [], over: [] };
    (isOver(order, now) ? group.over : group.open).push(order);
    byDay.set(day, group);
  }
  const back = anyDay || (from < to && to <= today);
  const days = [...byDay.values()].sort((a, b) =>
    back ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day),
  );
  return { old: old.sort(byDue), days };
}

/** Whether an order passes the type filter; To check is every photo that waits. */
export function matchesFilter(order: BoardOrder, filter: OrderFilter | undefined): boolean {
  if (!filter) return true;
  return filter === 'to_check' ? needsProofCheck(order) : order.type === filter;
}

export function countTypes(orders: readonly BoardOrder[]): Record<OrderType, number> {
  const out: Record<OrderType, number> = { walk_in: 0, pickup: 0, delivery: 0 };
  for (const o of orders) out[o.type] += 1;
  return out;
}

/** What "Mark all done" does with a list: who can finish now, what it marks as paid, and who stays. */
export function finishPlan(orders: readonly BoardOrder[]): {
  ready: BoardOrder[];
  skipped: BoardOrder[];
  due: number;
} {
  const ready: BoardOrder[] = [];
  const skipped: BoardOrder[] = [];
  let due = 0;
  for (const order of orders) {
    const paid = canAdvance(order, 'completed').ok;
    // A GCash or bank order waits for its own payment check; cash is paid on handover, and so is the rest
    // after a downpayment (T195).
    if (!paid && !isPayLater(order.paymentMethod) && !isPartPaid(order)) {
      skipped.push(order);
      continue;
    }
    ready.push(order);
    if (!paid) due += balanceOf(order).due;
  }
  return { ready, skipped, due };
}
