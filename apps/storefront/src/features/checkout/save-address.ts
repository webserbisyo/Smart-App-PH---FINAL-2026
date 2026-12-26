import { sameAddress, type CustomerAddress, type LastAddress } from '@smartapp/core';

// The API keeps at most this many addresses per member.
const ACCOUNT_ADDRESSES = 10;

/**
 * The address of a placed delivery as it goes on the member's account (T215), or null when it is there
 * already or the account is full. Loaded only once an order went through (JS budget).
 */
export function addressToSave(
  saved: readonly CustomerAddress[],
  address: LastAddress,
  id: string,
): CustomerAddress | null {
  if (saved.length >= ACCOUNT_ADDRESSES || saved.some((place) => sameAddress(place, address)))
    return null;
  return {
    id,
    label: address.addressLine.trim().slice(0, 30),
    addressLine: address.addressLine,
    houseNo: address.houseNo || null,
    floor: address.floor || null,
    landmark: address.landmark || null,
    spot: address.spot,
    zoneId: address.zoneId,
  };
}
