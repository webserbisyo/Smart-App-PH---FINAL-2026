// The location bar line and the How and where sheet details. Pure functions of (storefront, choice, now).
import type { OrderType } from '../schemas/enums.js';
import type { LastAddress } from '../schemas/basket.js';
import type { CustomerAddress } from '../schemas/loyalty.js';
import type { DeliveryZone, Storefront } from '../schemas/storefront.js';
import { words } from '../words.js';
import { pickupSlots } from './hours.js';
import { formatPeso } from './money.js';
import { addDays, formatClock, formatManila, manilaDate } from './time.js';

type LocationInput = Pick<Storefront, 'orderTypes' | 'delivery'>;

/** What the customer picked in the sheet (kept per shop on the phone). */
export interface LocationChoice {
  type: OrderType | null;
  // null = ASAP (pickup) or not chosen yet.
  scheduledAt: string | null;
  zoneId: string | null;
}

/** The order type to use: the saved one if the shop still allows it, else none. */
export function chosenOrderType(sf: LocationInput, type: OrderType | null): OrderType | null {
  return type && sf.orderTypes.includes(type) ? type : null;
}

export function chosenZone(sf: LocationInput, zoneId: string | null): DeliveryZone | null {
  return sf.delivery.zones.find((z) => z.id === zoneId) ?? null;
}

/** A saved address in the shape the phone keeps the last one. */
export function asLastAddress(saved: CustomerAddress): LastAddress {
  return {
    spot: saved.spot,
    zoneId: saved.zoneId,
    addressLine: saved.addressLine,
    houseNo: saved.houseNo ?? '',
    floor: saved.floor ?? '',
    landmark: saved.landmark ?? '',
  };
}

/** The one checkout starts with (T217): the member's pick, else the newest. Saved ones come oldest first. */
export function defaultAddress(saved: readonly CustomerAddress[]): CustomerAddress | undefined {
  return saved.find((a) => a.isDefault) ?? saved.at(-1);
}

/**
 * The delivery address to start with (T215): this phone's own once it has a street; else the account's
 * default, in the area already picked on this phone if there is one.
 */
export function startAddress(
  last: LastAddress | null,
  saved: readonly CustomerAddress[],
): LastAddress | null {
  if (last?.addressLine.trim()) return last;
  const zoneId = last?.zoneId;
  const found = last?.spot
    ? undefined
    : defaultAddress(zoneId ? saved.filter((a) => a.zoneId === zoneId) : saved);
  return found ? asLastAddress(found) : last;
}

/** "Today 3:30 PM", "Tomorrow 9 AM" (pickup and delivery slots are today or tomorrow only). */
export function slotLabel(at: string, now: string | Date): string {
  const time = formatClock(at);
  const day = manilaDate(at);
  const today = manilaDate(now);
  if (day === today) return words.location.today(time);
  if (day === addDays(today, 1)) return words.location.tomorrow(time);
  // Further ahead (O6): "Sat 8 Nov, 3 PM".
  return formatManila(at, 'datetime');
}

const feeText = (centavos: number) => (centavos === 0 ? words.shop.free : formatPeso(centavos));

/** "Walk-in", "Pickup · ASAP", "Pickup · Today 3:30 PM", "Delivery · Concepcion Uno · ₱40", "Choose how you'll order". */
export function locationLabel(
  sf: LocationInput,
  choice: LocationChoice,
  now: string | Date,
): string {
  const type = chosenOrderType(sf, choice.type);
  const join = (...parts: string[]) => parts.join(' · ');
  switch (type) {
    case null:
      return words.location.choose;
    case 'walk_in':
      return words.shop.orderType.walk_in;
    case 'pickup':
      return join(
        words.shop.orderType.pickup,
        choice.scheduledAt ? slotLabel(choice.scheduledAt, now) : words.location.asap,
      );
    case 'delivery': {
      // Shops without named zones take the address at checkout (distance and pins come in T09).
      if (sf.delivery.zones.length === 0) return words.shop.orderType.delivery;
      const zone = chosenZone(sf, choice.zoneId);
      const when = choice.scheduledAt ? [slotLabel(choice.scheduledAt, now)] : [];
      return zone
        ? join(words.shop.orderType.delivery, ...when, zone.name, feeText(zone.fee))
        : join(words.shop.orderType.delivery, ...when, words.location.chooseArea);
    }
  }
}

/** The short top bar pill: "Walk-in", "Pickup", the delivery area's name, or "Delivery" or "Order how?" (redesign I5). */
export function locationShortLabel(sf: LocationInput, choice: LocationChoice): string {
  const type = chosenOrderType(sf, choice.type);
  if (type === null) return words.location.chooseShort;
  if (type === 'delivery')
    return chosenZone(sf, choice.zoneId)?.name ?? words.shop.orderType.delivery;
  return words.shop.orderType[type];
}

/** One line under each order type in the sheet: "Ready in about 20 min", "₱40 to ₱80 · 30 to 45 min". */
export function orderTypeDetail(
  sf: Pick<Storefront, 'delivery' | 'prepMinutes'>,
  type: OrderType,
): string {
  switch (type) {
    case 'walk_in':
      return words.location.walkInDetail;
    case 'pickup':
      return words.shop.readyIn(sf.prepMinutes);
    case 'delivery': {
      const options = [...sf.delivery.distance, ...sf.delivery.zones];
      const fees = options.map((o) => o.fee);
      const first = options[0];
      if (!first) return words.shop.orderType.delivery;
      const range = words.location.feeRange(feeText(Math.min(...fees)), feeText(Math.max(...fees)));
      return words.location.deliveryDetail(range, first.etaText);
    }
  }
}

export interface SlotGroup {
  label: string;
  slots: { value: string; label: string }[];
}

/** Pickup slots grouped Today / Tomorrow for the native select. */
export function slotGroups(sf: Parameters<typeof pickupSlots>[0], now: string | Date): SlotGroup[] {
  const today = manilaDate(now);
  const tomorrow = addDays(today, 1);
  const slots = pickupSlots(sf, now);
  return [
    { label: words.location.todayGroup, day: today },
    { label: words.location.tomorrowGroup, day: tomorrow },
  ]
    .map(({ label, day }) => ({
      label,
      slots: slots
        .filter((s) => manilaDate(s) === day)
        .map((s) => ({ value: s, label: formatClock(s) })),
    }))
    .filter((g) => g.slots.length > 0);
}
