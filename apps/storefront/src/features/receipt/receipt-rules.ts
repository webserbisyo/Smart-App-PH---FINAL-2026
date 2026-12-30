// Pure rules for the receipt screen (T10): countdown, Messenger text, timeline steps, formatting.
import {
  awaitsTransfer,
  isTransfer,
  messengerUrl,
  receiptDate,
  timelineSteps,
  vocab,
  words,
  type LedgerEntry,
  type OrderEvent,
  type OrderReceipt,
  type OrderStatus,
  type OrderType,
  type PaymentMethod,
  type PaymentStatus,
  type ShopKind,
} from '@smartapp/core';

export interface CountdownResult {
  readonly totalSecs: number;
  readonly minutes: number;
  readonly seconds: number;
  readonly formatted: string;
  readonly isExpired: boolean;
  readonly shouldAnnounce: boolean;
  readonly progressPercent: number;
}

export const COUNTDOWN_TOTAL_SECS = 25 * 60; // 25 minutes default

export function formatOrderNumber(orderNo: number): string {
  return `#${String(Math.max(1, Math.floor(orderNo))).padStart(3, '0')}`;
}

/**
 * Calculates remaining pay-within countdown.
 * Announces via aria-live only at 10 minutes, 5 minutes, and 1 minute.
 */
export function formatCountdown(
  expiresAt: string | Date | null | undefined,
  now = new Date(),
): CountdownResult {
  if (!expiresAt) {
    return {
      totalSecs: 0,
      minutes: 0,
      seconds: 0,
      formatted: '00:00',
      isExpired: true,
      shouldAnnounce: false,
      progressPercent: 0,
    };
  }

  const expTime =
    typeof expiresAt === 'string' ? new Date(expiresAt).getTime() : expiresAt.getTime();
  const diffMs = expTime - now.getTime();
  const totalSecs = Math.max(0, Math.floor(diffMs / 1000));
  const minutes = Math.floor(totalSecs / 60);
  const seconds = totalSecs % 60;
  const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isExpired = totalSecs <= 0;

  // Announce only at 10 min, 5 min, 1 min
  const shouldAnnounce = totalSecs === 600 || totalSecs === 300 || totalSecs === 60;
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((totalSecs / COUNTDOWN_TOTAL_SECS) * 100)),
  );

  return {
    totalSecs,
    minutes,
    seconds,
    formatted,
    isExpired,
    shouldAnnounce,
    progressPercent,
  };
}

/**
 * The shop's m.me link with the order as its text (Meta's m.me `text` parameter). Messenger apps that
 * support it put the text in the message box; the copy on tap covers the ones that don't.
 */
export function buildMessengerUrl(pageIdOrUsername: string, text: string): string | null {
  // One reader for every Messenger link (T156): a full facebook.com link saved before T156 still works.
  return messengerUrl(pageIdOrUsername, text);
}

export type ReceiptStepId = OrderStatus | 'paid';

export interface ReceiptStepItem {
  readonly id: ReceiptStepId;
  readonly label: string;
  readonly timestamp: string | null;
  readonly state: 'completed' | 'current' | 'upcoming';
}

/** Formats an ISO date into Manila time (e.g. "3:42 PM") */
export function formatManilaTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-PH', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Manila',
    }).format(d);
  } catch {
    return '';
  }
}

/**
 * A receipt's date and time in Manila (Q10): "Today, 3:30 PM", "Tomorrow, 3:30 PM", else "Sat, Nov 29,
 * 3:30 PM". Without `now` (the server's first paint, the printed slip) always the full date.
 */
export function formatManilaDateTime(isoString: string, now?: string | null): string {
  if (Number.isNaN(new Date(isoString).getTime())) return '';
  return receiptDate(isoString, now ?? undefined);
}

export function isOrderCancelled(status: OrderStatus): boolean {
  return status === 'cancelled' || status === 'expired';
}

export interface ReceiptStepOrder {
  readonly type: OrderType;
  readonly status: OrderStatus;
  readonly events: readonly OrderEvent[];
  readonly paymentMethod: PaymentMethod;
  readonly paymentStatus: PaymentStatus;
  readonly paidAmount: number;
}

// The step happening now reads in the present tense ("Checking payment"); the others as a plain step.
function stepLabel(id: ReceiptStepId, type: OrderType, kind: ShopKind, now: boolean): string {
  const S = now ? { ...words.receipt.steps, ...words.receipt.stepsNow } : words.receipt.steps;
  switch (id) {
    case 'placed':
      return S.placed;
    case 'paid':
      return S.paid;
    case 'preparing':
      return vocab(kind).prepStep;
    case 'ready':
      return words.receipt.hero.ready[type];
    case 'out_for_delivery':
      return S.outForDelivery;
    default:
      return S.completed;
  }
}

export interface ReadyEstimateOrder {
  readonly status: OrderStatus;
  readonly scheduledAt: string | null;
  // When the kitchen can start: the time it was placed, or the time the shop took a booking off (T199).
  readonly startBy: string;
  readonly events: readonly OrderEvent[];
  readonly paymentMethod: PaymentMethod;
  readonly paymentStatus: PaymentStatus;
  readonly paidAmount: number;
}

/**
 * About when an ASAP order is ready: the shop's one prep time after it started (or after it was
 * placed). None while a transfer waits on payment, for a scheduled order (its time is already shown)
 * and once the order is ready or over.
 */
export function readyAboutAt(order: ReadyEstimateOrder, prepMinutes: number): string | null {
  if (order.status !== 'placed' && order.status !== 'preparing') return null;
  if (order.scheduledAt) return null;
  if (awaitsTransfer(order)) return null;
  const started = order.events.find((event) => event.status === 'preparing')?.at ?? order.startBy;
  const at = new Date(started).getTime() + prepMinutes * 60_000;
  return Number.isNaN(at) ? null : new Date(at).toISOString();
}

/**
 * The status track (c-timeline-3, R48): placed, payment checked (transfers only), preparing, ready,
 * out for delivery (delivery only), completed. Done steps show their Manila time, the step happening
 * now shows its time or "Now", and Ready shows "about 4:02 PM" when `readyAt` is known.
 */
export function resolveReceiptSteps(
  order: ReceiptStepOrder,
  kind: ShopKind,
  readyAt: string | null = null,
): readonly ReceiptStepItem[] {
  const statuses = timelineSteps(order.type);
  const transfer = isTransfer(order.paymentMethod);
  const ids: ReceiptStepId[] = transfer
    ? [statuses[0] ?? 'placed', 'paid', ...statuses.slice(1)]
    : statuses;
  const times = new Map<ReceiptStepId, string>();
  for (const event of order.events) times.set(event.status, event.at);

  // A placed transfer waits on the payment step (its downpayment is enough, T195), then on the shop
  // starting it.
  const currentId: ReceiptStepId =
    transfer && order.status === 'placed'
      ? awaitsTransfer(order)
        ? 'paid'
        : 'preparing'
      : order.status;
  const currentIndex = ids.indexOf(currentId);

  return ids.map((id, idx) => {
    const done =
      currentIndex !== -1 && (idx < currentIndex || (idx === currentIndex && id === 'completed'));
    const state = done ? 'completed' : idx === currentIndex ? 'current' : 'upcoming';
    const at = times.get(id);
    const timestamp =
      state === 'upcoming'
        ? id === 'ready' && readyAt
          ? words.receipt.readyAbout(formatManilaTime(readyAt))
          : null
        : at
          ? formatManilaTime(at)
          : state === 'current'
            ? words.receipt.now
            : null;
    return {
      id,
      label: stepLabel(id, order.type, kind, state === 'current'),
      timestamp,
      state,
    };
  });
}

/**
 * A payment photo is with the shop, waiting for their check. `sentAfter` = how many photos the order had
 * when this phone sent one, or null. Once that photo is on the order, only the order itself counts, so a
 * photo the shop says no to can be sent again without closing the chat (T199).
 */
export function proofWaits(
  paymentStatus: PaymentStatus,
  proofs: number,
  sentAfter: number | null,
): boolean {
  return paymentStatus === 'pending' || (sentAfter !== null && proofs <= sentAfter);
}

/**
 * What a member's order does for their stamp card (T199), read from their own stamp history, so the receipt
 * never says "earned" for an order that did not (under the minimum, or over the card's limit). Null = say
 * nothing.
 */
export function receiptStamp(
  orderNo: number,
  completed: boolean,
  history: readonly LedgerEntry[],
  limitReached: boolean,
): 'earned' | 'pending' | 'limit' | null {
  const mine = history.filter((entry) => entry.orderNo === orderNo);
  if (mine.some((entry) => entry.kind === 'earned')) return 'earned';
  if (completed) return null;
  if (mine.some((entry) => entry.kind === 'pending')) return 'pending';
  return limitReached ? 'limit' : null;
}

/**
 * True while a transfer is unpaid or being checked: the pay card shows and the chat takes photos. Once a
 * downpayment is in (T195), the shop collects the rest itself.
 */
export function paymentOpen(order: OrderReceipt): boolean {
  return (
    isTransfer(order.paymentMethod) &&
    !isOrderCancelled(order.status) &&
    order.paidAmount === 0 &&
    (order.paymentStatus === 'unpaid' || order.paymentStatus === 'pending')
  );
}
