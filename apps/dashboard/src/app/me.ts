import { createContext, useCallback, useContext } from 'react';
import {
  formatPeso,
  pinRole,
  roleAllows,
  type CashierLimit,
  type Permission,
  type ShopDeviceKind,
  type StaffDoorOf,
  type StaffFaceData,
  type StaffRole,
} from '@smartapp/core';
import type { UserClaims } from '@smartapp/data';

/** Who tapped their face on this device (T227). An owner with their email login has none. */
export interface StaffHere {
  person: StaffFaceData;
  device: { kind: ShopDeviceKind; name: string };
  // What a cashier may give back alone; null for anyone without a limit.
  limit: CashierLimit | null;
}

export function staffOf(door: StaffDoorOf<'in'>): StaffHere {
  return { person: door.person, device: door.device, limit: door.limit };
}

/** A staff login has no email: the shell and its pages only need a name and an id of its own. */
export function staffClaims({ person }: StaffHere): UserClaims {
  return { userId: `staff:${person.id}`, email: '', fullName: person.name || undefined };
}

/** The job whose rights this login has: the owner's own email login may do everything. */
export const jobOf = (staff: StaffHere | null): StaffRole =>
  staff ? pinRole(staff.person.role) : 'owner';

export const StaffContext = createContext<StaffHere | null>(null);

/** The person of the team who is logged in with a PIN, or null for the owner. */
export function useStaff(): StaffHere | null {
  return useContext(StaffContext);
}

/**
 * Whether this login may do something, for what to show. The API checks the same list again on every call, so a
 * hidden button is a kindness, never the lock.
 */
export function useCan(permission: Permission): boolean {
  return roleAllows(jobOf(useStaff()), permission);
}

/**
 * What a day or a stage adds up to, or null for a cashier (T227): each order shows its price, but how much the
 * shop makes, and how much cash the drawer should hold, is for the owner and the manager.
 */
export function useTotalText(): (centavos: number) => string | null {
  const may = useCan('sales:view');
  return useCallback((centavos: number) => (may ? formatPeso(centavos) : null), [may]);
}

/** Whether an answer, a yes or a payment is this login's own: the owner's email login has no face of its own. */
export function useIsMe(): (person: Pick<StaffFaceData, 'id' | 'role'>) => boolean {
  const me = useStaff()?.person;
  return useCallback((person) => (me ? person.id === me.id : person.role === 'owner'), [me]);
}
