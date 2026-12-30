// What a customer gets back for items of a finished order (T230): what they really paid for them, never the menu's
// price. The API works the amount out; the screens show the same number before anyone is asked.
import type {
  OrderPaymentKind,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RewardKind,
} from '../schemas/enums.js';
import { isTransfer } from './order-rules.js';

/** What the sums need of one line of the order. */
export interface PaidLine {
  id: string;
  qty: number;
  lineTotal: number;
  // One of these was the member's free prize: what the prize takes off is its price.
  isReward: boolean;
}

export interface ReturnPick {
  lineId: string;
  qty: number;
}

const isPeso = (amount: number) => amount % 100 === 0;

/** Whole pesos while everything on the order is in whole pesos, so nobody has to count centavos at the counter. */
const stepOf = (amounts: readonly number[]) => (amounts.every(isPeso) ? 100 : 1);

const roundTo = (amount: number, step: number) => Math.round(amount / step) * step;

export interface PaidForLine {
  // What the line cost, a free prize taken off, and what was really paid once any other discount is shared out.
  cost: number;
  paid: number;
}

/**
 * What was paid for each line: the member's prize takes off its own line when it is an item, and every line carries its
 * share of all the rest: `given`, the part of the discount from the counter (T231), or a prize of pesos off. The lines
 * always add up to exactly what the items cost, also when the shares don't divide evenly.
 */
export function paidForLines(
  lines: readonly PaidLine[],
  discount: number,
  given = 0,
): ReadonlyMap<string, PaidForLine> {
  const out = new Map<string, PaidForLine>();
  let rest = discount - given;
  let prize = lines.find((l) => l.isReward);
  for (const line of lines) {
    const off = line === prize ? Math.min(rest, line.lineTotal) : 0;
    if (line === prize) prize = undefined;
    rest -= off;
    out.set(line.id, { cost: line.lineTotal - off, paid: line.lineTotal - off });
  }
  rest += given;
  const whole = [...out.values()].reduce((n, l) => n + l.cost, 0);
  if (rest <= 0 || whole <= 0) return out;
  const shared = Math.min(rest, whole);
  const step = stepOf([...[...out.values()].map((l) => l.cost), shared]);
  let run = 0;
  let done = 0;
  for (const line of out.values()) {
    run += line.cost;
    const upTo = roundTo((shared * run) / whole, step);
    line.paid = line.cost - (upTo - done);
    done = upTo;
  }
  return out;
}

/** The money for the first `count` of a line. The free one counts last: whoever keeps one keeps the free one. */
function firstOfLine(line: PaidLine, { cost, paid }: PaidForLine, count: number): number {
  if (cost === 0) return 0;
  const unit = line.lineTotal / line.qty;
  return roundTo((paid * Math.min(cost, unit * count)) / cost, stepOf([paid, unit]));
}

/**
 * What `picks` are worth, after what already came back (`back`, by line). Giving a line back in parts always adds up
 * to the same money as giving it back at once. Null when a pick is not on the order, or more than is left of it.
 */
export function returnAmount(
  lines: readonly PaidLine[],
  discount: number,
  back: ReadonlyMap<string, number>,
  picks: readonly ReturnPick[],
  given = 0,
): number | null {
  const paid = paidForLines(lines, discount, given);
  const seen = new Set<string>();
  let amount = 0;
  for (const pick of picks) {
    const line = lines.find((l) => l.id === pick.lineId);
    if (!line || seen.has(line.id) || pick.qty < 1) return null;
    seen.add(line.id);
    const before = back.get(line.id) ?? 0;
    if (before + pick.qty > line.qty) return null;
    const worth = paid.get(line.id);
    if (!worth) return null;
    amount += firstOfLine(line, worth, before + pick.qty) - firstOfLine(line, worth, before);
  }
  return amount;
}

/** Nothing of the order is left with the customer once these came back too. */
export function isWholeOrder(
  lines: readonly PaidLine[],
  back: ReadonlyMap<string, number>,
  picks: readonly ReturnPick[],
): boolean {
  return lines.every(
    (l) => (back.get(l.id) ?? 0) + (picks.find((p) => p.lineId === l.id)?.qty ?? 0) >= l.qty,
  );
}

/**
 * The ways money of a finished order can go back: each account the customer sent money to, the last one first, and
 * cash from the drawer. `rows` is oldest first; an order from before payments had their own rows has none.
 */
export function returnWays(
  rows: readonly { kind: OrderPaymentKind; method: PaymentMethod }[],
  order: { paymentMethod: PaymentMethod },
): PaymentMethod[] {
  const used = rows.filter((r) => r.kind === 'payment').map((r) => r.method);
  const sent = (used.length > 0 ? used.reverse() : [order.paymentMethod]).filter(isTransfer);
  return [...new Set<PaymentMethod>([...sent, 'cash'])];
}

/** Items can come back this long after the order was finished; the nightly check of the money looks back further. */
export const RETURN_DAYS = 30;

/** Whether money can go back for items of this order: finished, paid, not too long ago, and something is left. */
export function canReturnItems(
  order: {
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    lastStepAt: string;
    lines: readonly { qty: number; back: number }[];
  },
  now: Date,
): boolean {
  return (
    order.status === 'completed' &&
    order.paymentStatus === 'paid' &&
    now.getTime() - new Date(order.lastStepAt).getTime() < RETURN_DAYS * 86_400_000 &&
    order.lines.some((l) => l.back < l.qty)
  );
}

/** The line whose one piece was the member's free prize, or none when the prize was pesos off. */
export function prizeLine<L extends { variantId: string }>(
  lines: readonly L[],
  prize: number,
  reward: { kind: RewardKind; variantId: string | null } | null,
): L | undefined {
  return prize > 0 && reward?.kind === 'free_item'
    ? lines.find((l) => l.variantId === reward.variantId)
    : undefined;
}
