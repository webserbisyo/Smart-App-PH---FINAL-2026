import {
  giveBackParts,
  isTransfer,
  type Ask,
  type BoardOrder,
  type GiveBackCause,
  type OwnerOrder,
  type PaymentMethod,
  type ReturnedItem,
} from '@smartapp/core';

/** A question about money that goes back: always about an order. Pesos off may be for a sale that is not one yet (T231). */
export type MoneyAsk = Ask & { order: BoardOrder; cause: GiveBackCause };

export const isMoneyAsk = (ask: Ask): ask is MoneyAsk =>
  ask.order !== null && ask.cause !== 'discount';

export interface BackPart {
  method: PaymentMethod;
  amount: number;
}

/** "2 Fries, Smash Classic". */
export const itemsText = (items: readonly Pick<ReturnedItem, 'name' | 'qty'>[]): string =>
  items.map((i) => (i.qty > 1 ? `${i.qty} ${i.name}` : i.name)).join(', ');

/** How the money of a question goes back: the way picked for items, else the way it came in. */
export function partsOfAsk(ask: MoneyAsk, detail: OwnerOrder | undefined): BackPart[] {
  if (ask.method) return [{ method: ask.method, amount: ask.amount }];
  const rows = (detail?.payments ?? []).map((p) => ({ ...p, accountId: null }));
  return giveBackParts(rows, ask.amount, ask.order);
}

export const countOf = (items: readonly { qty: number }[]): number =>
  items.reduce((n, i) => n + i.qty, 0);

/** With `coming` more items back nothing of a member's order is left, so its stamp goes back as well. */
export const takesStamp = (
  order: Pick<BoardOrder, 'memberStamps'>,
  detail: OwnerOrder | undefined,
  coming: number,
): boolean =>
  order.memberStamps !== null &&
  detail !== undefined &&
  detail.lines.reduce((n, l) => n + l.back, 0) + coming >= countOf(detail.lines);

export const allByCash = (parts: readonly BackPart[]): boolean =>
  parts.every((p) => !isTransfer(p.method));
