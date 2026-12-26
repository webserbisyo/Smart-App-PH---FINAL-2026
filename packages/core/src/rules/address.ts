// Comparing delivery addresses. Apart from location.ts: only checkout and the How and where sheet need it.
import type { LastAddress } from '../schemas/basket.js';

type AddressText = Pick<LastAddress, 'addressLine' | 'zoneId'> & {
  houseNo: string | null;
  floor: string | null;
  landmark: string | null;
};

/** The same place, however it was typed (capitals and extra spaces aside). */
export function sameAddress(a: AddressText, b: AddressText): boolean {
  const key = (v: AddressText) =>
    [v.addressLine, v.houseNo, v.floor, v.landmark]
      .map((part) => (part ?? '').trim().replace(/\s+/g, ' ').toLowerCase())
      .join('|');
  return a.zoneId === b.zoneId && key(a) === key(b);
}
