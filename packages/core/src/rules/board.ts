// What the kitchen or packing screen shows, and when (T228). The API and the sample data answer the same tickets;
// these rules put them in lists, so the screen never compares a status or a time by itself.
import type { BoardItem, KitchenTicket, MakeLine } from '../schemas/board.js';
import type { Item } from '../schemas/catalog.js';
import { variantAvailability } from './hours.js';
import { lineIdentity, variantLabel } from './options.js';
import { ticketTime } from './order-timing.js';

const MS_PER_MINUTE = 60_000;

/** An order shows under "To cook" this long before it has to be started. Before that it waits under Later. */
export const BOARD_AHEAD_MINUTES = 45;

/** A cancelled order stays on the board this long, unless someone taps OK. */
export const CANCELLED_SHOWS_MINUTES = 15;

/** "Changed" stays on a ticket this long after the shop changed the order. */
export const CHANGED_SHOWS_MINUTES = 10;

const ms = (at: string) => new Date(at).getTime();

/** The shop added something to an order that was Ready already: only the new lines still have to be made. */
export function moreToMake(ticket: KitchenTicket): boolean {
  return (
    ticket.status === 'ready' &&
    ticket.changedAt !== null &&
    ms(ticket.changedAt) >= ms(ticket.lastStepAt) &&
    ticket.lines.some((l) => l.madeAt === null)
  );
}

export interface BoardLists {
  // Oldest due time first, cancelled ones in their old place: that is where the cook looks for them.
  todo: KitchenTicket[];
  ready: KitchenTicket[];
  later: KitchenTicket[];
  // How many of `todo` still have to be made, and how many of those are late.
  open: number;
  late: number;
}

/** Splits the tickets into what to make now, what waits at the counter, and what is for later. */
export function boardLists(
  tickets: readonly KitchenTicket[],
  now: Date,
  // Cancelled tickets someone tapped OK on, on this device.
  hidden: ReadonlySet<string> = new Set(),
): BoardLists {
  const soon = now.getTime() + BOARD_AHEAD_MINUTES * MS_PER_MINUTE;
  const todo: KitchenTicket[] = [];
  const ready: KitchenTicket[] = [];
  const later: KitchenTicket[] = [];
  for (const t of tickets) {
    const forNow = t.status === 'preparing' || ms(t.startBy) <= soon;
    if (t.status === 'cancelled') {
      const gone = now.getTime() - ms(t.lastStepAt) >= CANCELLED_SHOWS_MINUTES * MS_PER_MINUTE;
      if (!gone && !hidden.has(t.id) && ms(t.startBy) <= soon) todo.push(t);
    } else if (t.status === 'ready' && !moreToMake(t)) ready.push(t);
    else if (forNow || t.status === 'ready') todo.push(t);
    else later.push(t);
  }
  const byDue = (a: KitchenTicket, b: KitchenTicket) =>
    ms(a.dueAt) - ms(b.dueAt) || a.orderNo - b.orderNo;
  todo.sort(byDue);
  later.sort(byDue);
  // The one that waits longest at the counter first.
  ready.sort((a, b) => ms(a.lastStepAt) - ms(b.lastStepAt) || a.orderNo - b.orderNo);
  const open = todo.filter((t) => t.status !== 'cancelled');
  return {
    todo,
    ready,
    later,
    open: open.length,
    late: open.filter((t) => ticketTime(t, now).kind === 'late').length,
  };
}

/**
 * One key for everything on "To cook" the kitchen has to hear about: a new order, one whose time has come, one the
 * shop changed or added to, and one that was cancelled. A key that was not there a moment ago rings; Undo brings an
 * old one back, so it stays quiet.
 */
export function boardNews(todo: readonly KitchenTicket[]): string[] {
  return todo.map((t) =>
    [t.id, t.changedAt ?? '', t.status === 'cancelled' ? 'cancelled' : ''].join('|'),
  );
}

export interface MakeCount {
  itemId: string;
  name: string;
  photo: string | null;
  qty: number;
  // Each size's part, only when the item comes in sizes ("Large 3, Regular 2").
  sizes: { label: string; qty: number }[];
}

/** What is still to make across all the tickets, the most first: "7 fries" instead of reading 5 tickets. */
export function toMake(tickets: readonly KitchenTicket[]): MakeCount[] {
  const counts = new Map<string, MakeCount>();
  for (const t of tickets) {
    if (t.status === 'cancelled') continue;
    for (const l of t.lines) {
      if (l.madeAt !== null) continue;
      const count = counts.get(l.itemId) ?? {
        itemId: l.itemId,
        name: l.name,
        photo: l.photo,
        qty: 0,
        sizes: [],
      };
      counts.set(l.itemId, count);
      count.qty += l.qty;
      if (l.variantLabel === null) continue;
      const size = count.sizes.find((s) => s.label === l.variantLabel);
      if (size) size.qty += l.qty;
      else count.sizes.push({ label: l.variantLabel, qty: l.qty });
    }
  }
  const most = (a: { qty: number }, b: { qty: number }) => b.qty - a.qty;
  for (const count of counts.values()) count.sizes.sort(most);
  return [...counts.values()].sort((a, b) => most(a, b) || a.name.localeCompare(b.name));
}

/**
 * The one big button of a ticket. `preparing` starts it, `ready` calls it done; an order whose lines are all
 * ticked goes straight to Ready. `lines` ticks what was added after Ready. Null shows no button: Ready is where the
 * kitchen's work ends, the counter hands it over.
 */
export function boardStep(ticket: KitchenTicket): 'preparing' | 'ready' | 'lines' | null {
  if (ticket.status === 'preparing') return 'ready';
  if (ticket.status === 'placed')
    return ticket.lines.every((l) => l.madeAt !== null) ? 'ready' : 'preparing';
  return moreToMake(ticket) ? 'lines' : null;
}

/** The shop changed the order a moment ago, and it still has to be made. */
export function changedLately(ticket: KitchenTicket, now: Date): boolean {
  if (!ticket.changedAt) return false;
  if (ticket.status === 'cancelled' || (ticket.status === 'ready' && !moreToMake(ticket)))
    return false;
  return now.getTime() - ms(ticket.changedAt) < CHANGED_SHOWS_MINUTES * MS_PER_MINUTE;
}

interface TickLine {
  itemId: string;
  variantId: string;
  optionIds: string[];
  note: string;
  qty: number;
}
export interface Tick {
  at: string;
  by: string | null;
}

/**
 * An edit writes an order's lines again. The ticks stay on lines that did not change (the same item, size, add-ons
 * and note, and not more of it), so nobody cooks them twice; anything new or bigger is open. Everything in an order
 * that was Ready had been made, ticked or not. Answers one tick or null for each line of `after`.
 */
export function keptTicks(
  before: readonly (TickLine & { made: Tick | null })[],
  after: readonly TickLine[],
  readyAt: string | null,
): (Tick | null)[] {
  const left = before.map((l) => ({
    key: lineIdentity(l),
    qty: l.qty,
    made: l.made ?? (readyAt ? { at: readyAt, by: null } : null),
  }));
  return after.map((line) => {
    const key = lineIdentity(line);
    const found = left.find((l) => l.made !== null && l.key === key && l.qty >= line.qty);
    if (!found) return null;
    // Each old line answers for one new line.
    left.splice(left.indexOf(found), 1);
    return found.made;
  });
}

/** The middle one, so one order that waited an hour does not spoil the day's number. Null for none. */
export function usualMinutes(minutes: readonly number[]): number | null {
  if (minutes.length === 0) return null;
  const sorted = [...minutes].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? 0;
  const value = sorted.length % 2 === 1 ? high : ((sorted[middle - 1] ?? high) + high) / 2;
  return Math.max(1, Math.round(value));
}

/** An item as "What ran out?" shows it: its first photo, and its sizes when it has more than one. */
export function boardItem(
  item: Pick<Item, 'id' | 'name' | 'photos' | 'variants'>,
  now: Date,
): BoardItem {
  const sizes = item.variants.map((v) => ({
    id: v.id,
    label: variantLabel(v) ?? item.name,
    soldOut: variantAvailability(v, now) !== 'available',
    byCount: v.left !== undefined && v.left <= 0,
  }));
  return {
    id: item.id,
    name: item.name,
    photo: item.photos[0] ?? null,
    soldOut: sizes.every((s) => s.soldOut),
    byCount: sizes.every((s) => s.byCount),
    sizes: sizes.length > 1 ? sizes : [],
  };
}

/** What ran out first, so it is quick to bring back; then the menu's own order. */
export function soldOutFirst(items: readonly BoardItem[]): BoardItem[] {
  const out = (i: BoardItem) => (i.soldOut ? 2 : i.sizes.some((s) => s.soldOut) ? 1 : 0);
  return [...items].sort((a, b) => out(b) - out(a));
}

export const lineExtras = (l: Pick<MakeLine, 'variantLabel' | 'optionLabels'>): string =>
  [l.variantLabel, ...l.optionLabels].filter(Boolean).join(', ');
