// The signed-in shell's owner and shop, kept between pages (T158). TanStack runs the shell's beforeLoad on
// every address change, and the order panel's tabs, filters and searches all live in the address, so asking
// the API each time (session, then shop: two calls in a row, about half a second) made every tap wait: the
// panel's Order and Chat lagged, a swipe-down sprang back before closing, and Members search lost letters.
// Now only entering the shell asks; moves inside it use this copy and check again quietly at most once a
// minute. Any call that answers not_signed_in drops the copy, so a lost login still goes to /login.
import type { UserClaims } from '@smartapp/data';
import type { StaffHere } from './me.js';
import type { CurrentShop } from './shop.js';

export interface ShellSession {
  claims: UserClaims;
  shop: CurrentShop;
  // The person of the team who is logged in with a PIN (T227); null for the owner's own login.
  staff: StaffHere | null;
  // The team shares this browser, so an owner logged in here is locked out after a while too.
  teamDevice: boolean;
}

// How long a copy counts as fresh before a quiet check in the background.
export const SHELL_RECHECK_MS = 60_000;

let kept: { session: ShellSession; at: number } | null = null;
let onExpired: (() => void) | null = null;

export function keptShellSession(): ShellSession | null {
  // The same object each time, so the shell's context (and anything keyed on the shop) stays put.
  return kept?.session ?? null;
}

/** True when the copy is older than a minute and should be checked again. */
export function shellSessionDue(now = Date.now()): boolean {
  return kept !== null && now - kept.at > SHELL_RECHECK_MS;
}

export function keepShellSession(session: ShellSession, now = Date.now()): void {
  kept = { session, at: now };
}

/** After a save (a new shop name, say): the next page checks again in the background, without waiting. */
export function markShellSessionDue(): void {
  if (kept) kept = { ...kept, at: Number.NEGATIVE_INFINITY };
}

/** Sign-out, or another shop: the next page asks the API again. */
export function forgetShellSession(): void {
  kept = null;
}

/** The router's re-check, run when a call says the login is gone (set once in router.tsx). */
export function onShellSessionExpired(run: () => void): void {
  onExpired = run;
}

/** A call answered not_signed_in: forget the copy and let the router send the owner to /login. */
export function shellSessionExpired(): void {
  if (!kept) return;
  kept = null;
  onExpired?.();
}

/** Same person with the same rights in the same shop (name, kind and address), so the shell needs no redraw. */
export function sameShellSession(a: ShellSession | null, b: ShellSession): boolean {
  if (!a) return false;
  return (
    a.claims.userId === b.claims.userId &&
    a.claims.isAdmin === b.claims.isAdmin &&
    a.teamDevice === b.teamDevice &&
    JSON.stringify(a.staff) === JSON.stringify(b.staff) &&
    a.shop.slug === b.shop.slug &&
    a.shop.name === b.shop.name &&
    a.shop.kind === b.shop.kind
  );
}
