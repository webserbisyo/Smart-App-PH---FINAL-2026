// Order steps in one place. Screens never compare statuses themselves (foundation section 4).
import type { OrderStatus, OrderType, PaymentMethod, PaymentStatus } from '../schemas/enums.js';
import { TRANSFER_METHODS } from '../schemas/enums.js';
import { manilaDate } from './time.js';

export const TONES = ['info', 'warning', 'success', 'destructive', 'muted'] as const;
export type Tone = (typeof TONES)[number];

// Lucide icon names; apps map them to components.
export const STATUS_TONE: Readonly<Record<OrderStatus, { tone: Tone; icon: string }>> = {
  placed: { tone: 'info', icon: 'bell' },
  preparing: { tone: 'warning', icon: 'chef-hat' },
  ready: { tone: 'success', icon: 'check' },
  out_for_delivery: { tone: 'info', icon: 'bike' },
  completed: { tone: 'success', icon: 'check' },
  cancelled: { tone: 'destructive', icon: 'x-circle' },
  expired: { tone: 'muted', icon: 'clock' },
};

export const PAYMENT_TONE: Readonly<Record<PaymentStatus, { tone: Tone; icon: string }>> = {
  unpaid: { tone: 'muted', icon: 'wallet' },
  pending: { tone: 'warning', icon: 'hourglass' },
  paid: { tone: 'success', icon: 'circle-check' },
  refunded: { tone: 'muted', icon: 'undo-2' },
};

export function statusTone(status: OrderStatus): { tone: Tone; icon: string } {
  return STATUS_TONE[status];
}

/** The status track the customer sees for an order type. */
export function timelineSteps(type: OrderType): OrderStatus[] {
  return type === 'delivery'
    ? ['placed', 'preparing', 'ready', 'out_for_delivery', 'completed']
    : ['placed', 'preparing', 'ready', 'completed'];
}

export function isFinal(status: OrderStatus): boolean {
  return status === 'completed' || status === 'cancelled' || status === 'expired';
}

export function canCancel(status: OrderStatus): boolean {
  return (
    status === 'placed' ||
    status === 'preparing' ||
    status === 'ready' ||
    status === 'out_for_delivery'
  );
}

export function isTransfer(method: PaymentMethod): boolean {
  return TRANSFER_METHODS.some((m) => m === method);
}

/**
 * An open order whose payment is on the move (T147): a transfer not paid yet (a photo may come any second)
 * or a photo waiting for the owner's check. Both apps check such orders every few seconds.
 */
export function paymentInMotion(order: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paidAmount: number;
}): boolean {
  if (isFinal(order.status)) return false;
  return (
    order.paymentStatus === 'pending' || (order.paymentStatus === 'unpaid' && awaitsTransfer(order))
  );
}

/**
 * The shop account an order pays (T84): the one picked when it takes this method, else the first account
 * for the method. Null when the shop has no account for it.
 */
export function paymentAccountFor<T extends { id: string; method: PaymentMethod }>(
  payments: readonly T[],
  method: PaymentMethod,
  accountId?: string | null,
): T | null {
  const own = payments.filter((p) => p.method === method);
  return own.find((p) => p.id === accountId) ?? own[0] ?? null;
}

/** The last 4 digits of an account or mobile number, for "•••• 4821". Null when it has fewer than 4. */
export function accountEnding(accountNumber: string | null): string | null {
  const digits = (accountNumber ?? '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : null;
}

/** Cash and COD are paid later; transfers must be paid before the shop starts. */
export function isPayLater(method: PaymentMethod): boolean {
  return !isTransfer(method);
}

export interface OrderStepInput {
  status: OrderStatus;
  type: OrderType;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  // Money in so far: a downpayment or part payment lets the order start (T195).
  paidAmount: number;
}

/** The one next step forward, or null at the end. */
export function nextStatus(order: Pick<OrderStepInput, 'status' | 'type'>): OrderStatus | null {
  const steps = timelineSteps(order.type);
  const index = steps.indexOf(order.status);
  return index >= 0 && index < steps.length - 1 ? (steps[index + 1] ?? null) : null;
}

/** Every step after the current one for the order's type (forward skips, decision T55). */
export function laterSteps(order: Pick<OrderStepInput, 'status' | 'type'>): OrderStatus[] {
  const steps = timelineSteps(order.type);
  const index = steps.indexOf(order.status);
  return index >= 0 ? steps.slice(index + 1) : [];
}

export type AdvanceCheck = { ok: true } | { ok: false; code: 'invalid_transition' | 'not_paid' };

/**
 * Steps only move forward, to any later step for the type (T55: New to Done for a walk-in coffee is fine).
 * A transfer can't leave New until its money, or its downpayment (T195), is in; nothing completes until
 * all of it is paid.
 */
export function canAdvance(order: OrderStepInput, to: OrderStatus): AdvanceCheck {
  if (!laterSteps(order).includes(to)) return { ok: false, code: 'invalid_transition' };
  const paid = order.paymentStatus === 'paid';
  if (awaitsTransfer(order)) return { ok: false, code: 'not_paid' };
  if (to === 'completed' && !paid) return { ok: false, code: 'not_paid' };
  return { ok: true };
}

/** The one next-step button for the owner (at most one, decision T35). */
export function nextActions(order: OrderStepInput): OrderStatus[] {
  const next = nextStatus(order);
  return next && canAdvance(order, next).ok ? [next] : [];
}

/** Steps the order can jump to now, for the "Move to" menu (payment rules included). */
export function moveTargets(order: OrderStepInput): OrderStatus[] {
  return laterSteps(order).filter((to) => canAdvance(order, to).ok);
}

/** A transfer with no money in yet: it waits for the customer (or the owner's check) before it can start. */
export function awaitsTransfer(
  order: Pick<OrderStepInput, 'paymentStatus' | 'paymentMethod' | 'paidAmount'>,
) {
  return (
    order.paymentStatus !== 'paid' && order.paidAmount === 0 && isTransfer(order.paymentMethod)
  );
}

/** Some of the money is in and some is still to collect: a downpayment, a part payment, a bigger order. */
export function isPartPaid(order: Pick<OrderStepInput, 'paymentStatus' | 'paidAmount'>): boolean {
  return order.paymentStatus === 'unpaid' && order.paidAmount > 0;
}

/** A placed, unpaid transfer whose pay window has ended: it leaves the board before the server expires it. */
export function payWindowOver(
  order: {
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    paymentMethod: PaymentMethod;
    expiresAt: string | null;
  },
  now: string | Date,
): boolean {
  if (order.status !== 'placed' || order.paymentStatus !== 'unpaid') return false;
  if (!isTransfer(order.paymentMethod) || !order.expiresAt) return false;
  const t = (now instanceof Date ? now : new Date(now)).getTime();
  return t >= new Date(order.expiresAt).getTime();
}

export const BOARD_COLUMNS = ['scheduled', 'new', 'preparing', 'ready', 'out', 'done'] as const;
export type BoardColumn = (typeof BOARD_COLUMNS)[number];

// The stages the owner sees on the board and in the List view, each with its own colour (decision T56).
export const ORDER_STAGES = ['new', 'preparing', 'ready', 'out', 'done'] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

/** The stage of a status; cancelled and expired orders have none. */
export function statusStage(status: OrderStatus): OrderStage | null {
  switch (status) {
    case 'placed':
      return 'new';
    case 'preparing':
      return 'preparing';
    case 'ready':
      return 'ready';
    case 'out_for_delivery':
      return 'out';
    case 'completed':
      return 'done';
    default:
      return null;
  }
}

/** The status an order gets when it is dropped on a stage (the stage's own step). */
export function stageStatus(stage: OrderStage): OrderStatus {
  switch (stage) {
    case 'new':
      return 'placed';
    case 'preparing':
      return 'preparing';
    case 'ready':
      return 'ready';
    case 'out':
      return 'out_for_delivery';
    case 'done':
      return 'completed';
  }
}

/** Board column; a placed order sits in Scheduled when now < startBy, else New. */
export function boardColumn(
  order: { status: OrderStatus; startBy: string },
  now: string | Date,
): BoardColumn | null {
  switch (order.status) {
    case 'placed': {
      const t = (now instanceof Date ? now : new Date(now)).getTime();
      const startByTime = new Date(order.startBy).getTime();
      return t < startByTime ? 'scheduled' : 'new';
    }
    case 'preparing':
      return 'preparing';
    case 'ready':
      return 'ready';
    case 'out_for_delivery':
      return 'out';
    case 'completed':
      return 'done';
    default:
      return null;
  }
}

/** Whether an order status advance can be recalled (within 10s grace period and has a previous step). */
export function canRecall(
  order: { status: OrderStatus; lastStepAt: string },
  now: string | Date,
): boolean {
  if (isFinal(order.status)) return false;
  if (order.status === 'placed') return false;
  const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
  const lastStepMs = new Date(order.lastStepAt).getTime();
  const diff = nowMs - lastStepMs;
  return diff >= 0 && diff <= 10_000;
}

/** Whether an order can be rescheduled: pickup or delivery that is New, Preparing or Ready (T95). */
export function canReschedule(order: { type: OrderType; status: OrderStatus }): boolean {
  if (order.type !== 'pickup' && order.type !== 'delivery') return false;
  return order.status === 'placed' || order.status === 'preparing' || order.status === 'ready';
}

/**
 * An order due on a day before today that was never finished (T95): the Calendar and the List mark it so
 * the owner moves it, marks it done or cancels it.
 */
export function isStillOpenPast(
  order: { status: OrderStatus; dueAt: string },
  today: string,
): boolean {
  return !isFinal(order.status) && manilaDate(order.dueAt) < today;
}

export const PAY_WINDOW_MINUTES = 30;

export interface PayCountdown {
  secondsLeft: number;
  expired: boolean;
  // "25:00"
  label: string;
  // 1 at the start of the window, 0 at the end.
  fraction: number;
}

export function payCountdown(
  expiresAt: string,
  now: string | Date,
  windowMinutes = PAY_WINDOW_MINUTES,
): PayCountdown {
  const t = (now instanceof Date ? now : new Date(now)).getTime();
  const secondsLeft = Math.max(0, Math.floor((new Date(expiresAt).getTime() - t) / 1000));
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  return {
    secondsLeft,
    expired: secondsLeft === 0,
    label: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
    fraction: Math.min(1, secondsLeft / (windowMinutes * 60)),
  };
}

/** T111: an order can be edited while it is New, Preparing or Ready (not on the way, done or closed). */
export function canEditOrder(order: { status: OrderStatus }): boolean {
  return order.status === 'placed' || order.status === 'preparing' || order.status === 'ready';
}

/**
 * Why Edit order is not allowed right now, or null: the order moved past Ready (`order_locked`), or a
 * payment photo still waits for the owner's answer (`proof_waiting`), so a photo is never checked
 * against a changed amount.
 */
export function editBlock(order: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
}): 'order_locked' | 'proof_waiting' | null {
  if (!canEditOrder(order)) return 'order_locked';
  if (order.paymentStatus === 'pending') return 'proof_waiting';
  return null;
}

export interface Balance {
  // Still to collect from the customer.
  due: number;
  // Paid more than the total (an edit made it smaller): give this back.
  back: number;
}

/** What is left to pay, or to give back, from the total and what was paid so far (T111, P4). */
export function balanceOf(order: { total: number; paidAmount: number }): Balance {
  const diff = order.total - order.paidAmount;
  return { due: Math.max(0, diff), back: Math.max(0, -diff) };
}

/** Payment status from what was paid: all of it is paid, anything less is not paid yet. */
export function paidStatusFor(total: number, paidAmount: number): PaymentStatus {
  return paidAmount >= total ? 'paid' : 'unpaid';
}

/** The longest words the owner writes on an order (the API cuts or refuses more). */
export const OWNER_NOTE_MAX = 300;
export const ORDER_REASON_MAX = 200;
