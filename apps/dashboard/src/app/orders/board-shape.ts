import type { BoardOrder, OwnerOrder } from '@smartapp/core';

/** The board's card shape from the full order, for an order opened from a link (no card loaded yet). */
export function boardShape(o: OwnerOrder): BoardOrder {
  return {
    id: o.id,
    token: o.token,
    orderNo: o.orderNo,
    type: o.type,
    status: o.status,
    paymentStatus: o.paymentStatus,
    paymentMethod: o.paymentMethod,
    scheduledAt: o.scheduledAt,
    placedAt: o.placedAt,
    customerName: o.customerName,
    isFirstOrder: o.isFirstOrder,
    isMember: o.isMember,
    hasReward: o.rewardTitle !== null,
    itemsSummary: o.lines.map((l) => `${l.qty} × ${l.name}`).join(', '),
    total: o.totals.total,
    dueAt: o.dueAt,
    startBy: o.startBy,
    pickupCode: o.pickupCode,
    seenAt: o.seenAt,
    lines: o.lines.slice(0, 8).map((l) => ({
      qty: l.qty,
      name: l.name,
      variantLabel: l.variantLabel,
      optionLabels: l.optionLabels,
      note: l.note || null,
      photo: null,
    })),
    moreLines: Math.max(0, o.lines.length - 8),
    note: o.note,
    ownerNote: o.ownerNote,
    deliveryArea: null,
    lastStepAt: o.lastStepAt,
    expiresAt: o.expiresAt,
    memberStamps: null,
    // The face shows once the card loads; the link opens with initials.
    customerAvatar: null,
    source: o.source,
    paidAmount: o.paidAmount,
    downpayment: o.downpayment,
    balanceMethod: o.balanceMethod,
    returnedAmount: o.returnedAmount,
  };
}
