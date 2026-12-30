import { openState, readyEstimate, type OrderType, type Schedule } from '@smartapp/core';

/**
 * Whether one tap on an order type is the whole answer at checkout (T220): walk-in while the shop is open, or
 * pickup while it can be made now. Delivery needs its address, and anything booked needs its time. In its own
 * file, so checkout does not load the When picker's rules (JS budget).
 */
export function oneTapType(
  sf: Parameters<typeof readyEstimate>[0],
  type: OrderType,
  noticeItem: Schedule['noticeItem'],
  now: string | Date,
): boolean {
  if (type === 'walk_in') return openState(sf, now).state !== 'closed';
  return type === 'pickup' && !noticeItem && readyEstimate(sf, now) !== null;
}
