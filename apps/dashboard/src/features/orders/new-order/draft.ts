// The owner's order being made or changed (T111): one state for the three steps, and the payload the
// quote, New order and Edit order send. Prices are never kept here; the quote works them out.
import {
  formatPhPhone,
  lineIdentity,
  type BasketLine,
  type DeliveryDetails,
  type OrderType,
  type OwnerOrder,
  type OwnerOrderPayload,
  type OwnerPay,
  type PaymentMethod,
} from '@smartapp/core';
import {
  NEW_ORDER_STEPS,
  type NewOrderCustomer,
  type NewOrderDraft,
  type NewOrderStep,
} from '@smartapp/data';

// The shape lives with its saved copy on the phone (T175), so a reload brings the same order back.
export const STEPS = NEW_ORDER_STEPS;
export type Step = NewOrderStep;
export type CustomerChoice = NewOrderCustomer;
export type Draft = NewOrderDraft;

export function emptyDraft(type: OrderType, method: PaymentMethod): Draft {
  return {
    lines: [],
    customer: { kind: 'guest', name: '', phone: '' },
    type,
    scheduledAt: null,
    later: false,
    addressLine: '',
    landmark: '',
    zoneId: null,
    deliveryFee: 0,
    paymentMethod: method,
    paymentAccountId: null,
    note: '',
    useReward: false,
    override: false,
    // A walk-in at the counter usually pays now; anything for later is usually not paid yet. Handed
    // over stays off: a food order still goes through the kitchen, so the owner turns it on.
    paidKind: type === 'walk_in' ? 'paid' : 'unpaid',
    partAmount: 0,
    handedOver: false,
    discount: null,
    voucherCode: null,
    asking: null,
  };
}

/** The order as it is now, ready to change (Edit order). */
export function draftFromOrder(order: OwnerOrder, memberName: string | null): Draft {
  const address = order.deliveryAddress ?? '';
  return {
    lines: order.lines.map((l) => ({
      itemId: l.itemId,
      variantId: l.variantId,
      optionIds: [...l.optionIds].sort(),
      note: l.note,
      qty: l.qty,
    })),
    customer:
      order.memberId !== null
        ? {
            kind: 'member',
            memberId: order.memberId,
            name: memberName ?? order.customerName,
            stamps: null,
            prizeReady: false,
          }
        : {
            kind: 'guest',
            name: order.customerName,
            phone: order.customerPhone ? formatPhPhone(order.customerPhone) : '',
          },
    type: order.type,
    scheduledAt: order.scheduledAt,
    later: order.scheduledAt !== null,
    addressLine: address,
    landmark: '',
    zoneId: null,
    deliveryFee: order.totals.deliveryFee,
    paymentMethod: order.paymentMethod,
    paymentAccountId: order.payment?.accountId ?? null,
    note: order.note ?? '',
    useReward: false,
    override: false,
    paidKind: 'unpaid',
    partAmount: 0,
    handedOver: false,
    discount: null,
    voucherCode: null,
    asking: null,
  };
}

/** Adds a line, or more of the same line (same item, choices and note). */
export function addLine(lines: readonly BasketLine[], line: BasketLine): BasketLine[] {
  const id = lineIdentity(line);
  const found = lines.findIndex((l) => lineIdentity(l) === id);
  if (found === -1) return [...lines, line];
  return lines.map((l, i) => (i === found ? { ...l, qty: Math.min(99, l.qty + line.qty) } : l));
}

export function itemCount(lines: readonly BasketLine[]): number {
  return lines.reduce((sum, l) => sum + l.qty, 0);
}

export function qtyOfItem(lines: readonly BasketLine[], itemId: string): number {
  return lines.filter((l) => l.itemId === itemId).reduce((sum, l) => sum + l.qty, 0);
}

/** The longest address line an order keeps (DeliveryDetailsSchema). */
export const ADDRESS_MAX = 160;

/** Whether an edited delivery still has the address it was placed with (its area and landmark too). */
export function addressKept(draft: Draft, placedAddress: string | null): boolean {
  return (
    draft.type === 'delivery' &&
    placedAddress !== null &&
    draft.addressLine.trim() === placedAddress.trim() &&
    draft.landmark.trim() === ''
  );
}

function delivery(draft: Draft, placedAddress: string | null): DeliveryDetails | null {
  if (draft.type !== 'delivery') return null;
  // Null keeps the customer's own pin, house, floor and landmark (T199); the box shows them as one line,
  // so sending that line back would lose them.
  if (addressKept(draft, placedAddress)) return null;
  return {
    spot: null,
    zoneId: draft.zoneId,
    addressLine: draft.addressLine.trim(),
    houseNo: null,
    floor: null,
    landmark: draft.landmark.trim() || null,
  };
}

/**
 * What the quote, New order and Edit order send. Null until there is at least one item. Edit order passes
 * the address the order has now, so an address nobody changed is kept as it is.
 */
export function payloadOf(
  draft: Draft,
  placedAddress: string | null = null,
): OwnerOrderPayload | null {
  if (draft.lines.length === 0) return null;
  const usesPrize =
    draft.customer.kind === 'member' && draft.customer.memberId !== '' && draft.useReward;
  return {
    type: draft.type,
    scheduledAt: draft.type === 'walk_in' || !draft.later ? null : draft.scheduledAt,
    lines: draft.lines,
    // Member tapped but nobody picked yet counts as a guest, so the price keeps showing (T212).
    customer:
      draft.customer.kind === 'guest'
        ? {
            kind: 'guest',
            name: draft.customer.name.trim(),
            phone: draft.customer.phone.trim() || null,
          }
        : draft.customer.memberId === ''
          ? { kind: 'guest', name: '', phone: null }
          : { kind: 'member', memberId: draft.customer.memberId },
    delivery: delivery(draft, placedAddress),
    deliveryFee: draft.type === 'delivery' ? draft.deliveryFee : null,
    paymentMethod: draft.paymentMethod,
    paymentAccountId: draft.paymentAccountId,
    note: draft.note.trim() || null,
    useReward: usesPrize,
    prizeId: usesPrize ? (draft.prizeId ?? null) : null,
    override: draft.override,
    // Only a new order carries one (T231): Edit order keeps the discount the order has.
    ...(draft.discount ? { discount: draft.discount } : {}),
    ...(draft.voucherCode ? { voucherCode: draft.voucherCode } : {}),
  };
}

/** No items, so nothing to take a discount off: the discount goes too, and a question about one is over (T231). */
export function emptied(draft: Draft): Draft {
  return draft.lines.length === 0 && (draft.discount || draft.asking || draft.voucherCode)
    ? { ...draft, discount: null, asking: null, voucherCode: null }
    : draft;
}

export function payOf(draft: Draft): OwnerPay {
  return {
    kind: draft.paidKind,
    amount: draft.paidKind === 'part' ? draft.partAmount : null,
  };
}

/** A part payment must be more than ₱0 and less than the total. */
export function partValid(draft: Draft, total: number): boolean {
  return draft.paidKind !== 'part' || (draft.partAmount > 0 && draft.partAmount < total);
}

/** The last step (T185): Charge for a walk-in, Schedule for pickup and delivery, Save when editing. */
export type FinalStep = 'charge' | 'schedule' | 'save';

export function finalStepOf(type: OrderType, editing: boolean): FinalStep {
  if (editing) return 'save';
  return type === 'walk_in' ? 'charge' : 'schedule';
}

/** Member is tapped but nobody is picked from the list yet. */
export function memberUnpicked(draft: Pick<Draft, 'customer'>): boolean {
  return draft.customer.kind === 'member' && draft.customer.memberId === '';
}

/** Pickup and delivery need to know who it is for: a member, or a guest with a name. */
export function needsCustomer(draft: Pick<Draft, 'type' | 'customer'>): boolean {
  if (draft.type === 'walk_in') return false;
  return draft.customer.kind === 'guest'
    ? draft.customer.name.trim() === ''
    : memberUnpicked(draft);
}

/**
 * Cash the customer may hand over (T185), in centavos: the exact amount, then the next ₱100, ₱500 and
 * ₱1,000 above it, without repeats, always four when the total is above ₱0.
 */
export function cashPresets(total: number): number[] {
  if (total <= 0) return [];
  const up = (step: number) => Math.ceil((total + 1) / step) * step;
  const list = [total, up(10_000), up(50_000), up(100_000)].filter(
    (v, i, all) => all.indexOf(v) === i,
  );
  while (list.length < 4) list.push((list[list.length - 1] ?? total) + 50_000);
  return list.slice(0, 4);
}
