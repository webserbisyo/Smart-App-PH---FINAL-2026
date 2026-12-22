// What an order keeps when the shop changes it (T199), shared by the API and the sample data. Its own file:
// the storefront's first JavaScript never needs it.
import { dueTimes, type DueTimes } from './order-timing.js';

/**
 * When an edited order is due (T199). The booked time stays as it was unless it changed; taken off, the
 * order counts from now, not from the day it was placed (it would start out late and count on a past day).
 */
export function editedDueTimes(input: {
  was: { scheduledAt: string | null; dueAt: string; startBy: string };
  scheduledAt: string | null;
  prepMinutes: number;
  now: Date;
}): DueTimes {
  const same = (value: string | null) => (value ? new Date(value).getTime() : null);
  if (same(input.scheduledAt) === same(input.was.scheduledAt)) {
    return { dueAt: input.was.dueAt, startBy: input.was.startBy };
  }
  return dueTimes({
    placedAt: input.now.toISOString(),
    scheduledAt: input.scheduledAt,
    prepMinutes: input.prepMinutes,
  });
}

interface DeliveryInfo {
  name: string | null;
  phone: string | null;
  provider: string | null;
  trackingUrl: string | null;
}

/**
 * The rider and tracking link after a save (T199): a field left out stays, an empty one is taken off, and
 * without a rider there is no phone or delivery service. Null when a phone or service has no rider name.
 */
export function deliveryInfoChange(
  was: DeliveryInfo,
  input: {
    riderName?: string | undefined;
    riderPhone?: string | undefined;
    provider?: string | undefined;
    trackingUrl?: string | undefined;
  },
): DeliveryInfo | null {
  const pick = (value: string | undefined, kept: string | null, max: number) =>
    value === undefined ? kept : value.trim().slice(0, max) || null;
  const name = pick(input.riderName, was.name, 60);
  if (!name && (input.riderPhone?.trim() || input.provider?.trim())) return null;
  return {
    name,
    phone: name ? pick(input.riderPhone, was.phone, 20) : null,
    provider: name ? pick(input.provider, was.provider, 40) : null,
    trackingUrl: pick(input.trackingUrl, was.trackingUrl, 500),
  };
}
