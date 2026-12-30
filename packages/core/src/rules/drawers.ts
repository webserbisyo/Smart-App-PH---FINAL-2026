// The cash drawer (T232): what should be inside, and what a count says about it. The API decides; the screens and the
// sample shops use the same.
import { CASH_OUT_WHYS, type CashOutWhy } from '../schemas/ask-enums.js';
import type { StaffRole } from '../schemas/enums.js';
import { manilaDate } from './time.js';

export interface DrawerSums {
  opening: number;
  // Cash of orders, and cash that went back for them.
  cashIn: number;
  cashBack: number;
  // Cash put in and taken out for something else.
  movedIn: number;
  movedOut: number;
}

/** What should be inside. It can be below zero: more went out than anybody wrote down as going in. */
export function shouldBeInside(sums: DrawerSums): number {
  return sums.opening + sums.cashIn - sums.cashBack + sums.movedIn - sums.movedOut;
}

export interface CountedOnce {
  counted: number | null;
  shouldBe: number | null;
}

/** Above zero is extra, below zero is short; null when nobody counted it or nobody may see it yet. */
export function drawerGap(drawer: CountedOnce): number | null {
  return drawer.counted === null || drawer.shouldBe === null
    ? null
    : drawer.counted - drawer.shouldBe;
}

/** Somebody forgot to close it: open since another day, and longer than a shift that goes past midnight. */
export function leftOpen(openedAt: string, now: Date): boolean {
  return (
    manilaDate(openedAt) !== manilaDate(now) &&
    now.getTime() - new Date(openedAt).getTime() > 12 * 3_600_000
  );
}

/** Exact drawers in a row, from the newest. One that nobody counted says nothing about anybody. */
export function exactInARow(newestFirst: readonly CountedOnce[]): number {
  const gaps = newestFirst.map(drawerGap).filter((gap) => gap !== null);
  const miss = gaps.findIndex((gap) => gap !== 0);
  return miss === -1 ? gaps.length : miss;
}

/** A closed drawer the owner or a manager still has to look at: not exact, or not counted at all. */
export function needsLook(
  drawer: CountedOnce & { closedAt: string | null; looked: unknown },
): boolean {
  return drawer.closedAt !== null && drawer.looked === null && drawerGap(drawer) !== 0;
}

/**
 * Who may say "I talked to them". Never the person whose drawer it was; a manager neither for one they closed. `me` is
 * named the same way as `by` and `closedBy`.
 */
export function mayLook(
  role: StaffRole,
  me: string,
  drawer: { by: string; closedBy: string | null },
): boolean {
  return closesForOthers(role) && me !== drawer.by && (role === 'owner' || me !== drawer.closedBy);
}

/**
 * Whether somebody sees what should be inside while a drawer is still open. Only the owner: a manager may be the next
 * one to count it, and a count is only worth something when nobody knows the answer.
 */
export const seesOpenDrawer = (role: StaffRole): boolean => role === 'owner';

/** Whether they may count a drawer somebody else opened without going on with it (the end of the day). */
export const closesForOthers = (role: StaffRole): boolean => role === 'owner' || role === 'manager';

/** Out of the drawer, but still the shop's money. */
const KEPT: readonly CashOutWhy[] = ['safe', 'change'];
export const isSpent = (why: CashOutWhy): boolean => !KEPT.includes(why);
export const SPENT_WHYS: readonly CashOutWhy[] = CASH_OUT_WHYS.filter(isSpent);

/** Philippine bills and coins in centavos, biggest first. The ₱20 coin is counted with the ₱20 bill. */
export const CASH_BILLS = [100_000, 50_000, 20_000, 10_000, 5_000, 2_000] as const;
export const CASH_COINS = [1_000, 500, 100, 25] as const;

/** How many of each bill and coin. */
export type CashCount = Readonly<Record<number, number>>;

export function countTotal(count: CashCount): number {
  return Object.entries(count).reduce((sum, [piece, n]) => sum + Number(piece) * n, 0);
}

/** The bills and coins that make an amount, biggest first; what is smaller than the smallest coin is left out. */
export function piecesOf(amount: number): CashCount {
  let left = Math.max(0, amount);
  const pieces: Record<number, number> = {};
  for (const piece of [...CASH_BILLS, ...CASH_COINS]) {
    const n = Math.floor(left / piece);
    if (n > 0) pieces[piece] = n;
    left -= n * piece;
  }
  return pieces;
}
