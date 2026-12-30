import type { StaffRole } from '@smartapp/core';

/** The signed-in person, from a verified Supabase access token. */
export interface CallerUser {
  id: string;
  email: string;
  fullName: string | null;
  // The founder's Super Admin flag (app_metadata.platform_admin), set only from Supabase's side.
  isAdmin: boolean;
  // A demo shop's owner login (app_metadata.demo_shop, set only by `seed:demo`).
  demoOwner?: boolean | undefined;
  // This login passed the authenticator app code (Supabase's aal2), for Super Admin's second step (T118 Q16).
  aal2?: boolean | undefined;
  // This login came from an email code rather than a password (Supabase's amr), T135.
  viaCode?: boolean | undefined;
  // When that code was typed, in milliseconds (T217): minutes later it still proves the email is theirs.
  codeAt?: number | undefined;
}

/**
 * The caller's shop, from tenant_members, or from the staff login's own row (rule 12: never from the URL or
 * body). `role` is what the caller may do: an owner who tapped their face on the team's tablet works as a manager.
 */
export interface CallerShop {
  id: string;
  role: StaffRole;
}

/** A person of the team logged in with their PIN (T227). */
export interface CallerStaff {
  id: string;
  role: StaffRole;
  // The tablet or work phone they are on.
  deviceId: string;
}

/**
 * A storefront customer (T216): the email-code login, which works at every shop, and the cards this phone
 * opened with a PIN (shop id → token), each at its own shop only.
 */
export interface MemberCaller {
  user: CallerUser | null;
  cards: ReadonlyMap<string, string>;
}

export interface Caller {
  user: CallerUser | null;
  shop: CallerShop | null;
  staff: CallerStaff | null;
}

// Kept beside the request, not on it, so nothing outside these helpers can set it.
const callers = new WeakMap<object, Caller>();

export function callerOf(request: object): Caller {
  let caller = callers.get(request);
  if (!caller) {
    caller = { user: null, shop: null, staff: null };
    callers.set(request, caller);
  }
  return caller;
}
