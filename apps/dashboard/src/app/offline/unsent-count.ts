// How many offline sales on this phone are not sent yet (T180), kept outside React so Log out can ask before
// anything else runs (decision 11A): the account menu, Settings › Account and the /logout address itself.

let unsent = 0;
let openGuard: (() => void) | null = null;

export function unsentNow(): number {
  return unsent;
}

export function setUnsentNow(count: number): void {
  unsent = count;
}

/** The dialog that explains why Log out waits (set by the offline provider while it is shown). */
export function onLogoutBlocked(open: (() => void) | null): void {
  openGuard = open;
}

/** True when Log out must wait: the guard dialog opens instead. */
export function logoutBlocked(): boolean {
  if (unsent === 0) return false;
  openGuard?.();
  return true;
}
