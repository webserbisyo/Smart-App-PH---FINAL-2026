// Opening the dashboard with no signal on a phone that sells offline (T180, blueprint 6.4 rule 10): the login
// copy saved on the phone stands in for the session until the network answers. Nothing secret is kept: the
// login cookies stay with the browser, and the first answer from the API replaces this copy.
import type { ShellSession } from '../shell-session.js';
import { shopFromCopy } from '../shop.js';
import { anyArmedMarker, readArmedMarker } from './marker.js';

export async function offlineShellSession(): Promise<ShellSession | null> {
  const marker = anyArmedMarker();
  if (!marker) return null;
  const { readOfflineLogin } = await import('./runtime.js');
  const login = await readOfflineLogin(marker);
  if (!login) return null;
  const kind = login.pack?.shop.storefront.info.kind ?? 'food';
  return {
    claims: { userId: login.session.userId, email: '' },
    shop: shopFromCopy(login.session.slug, login.session.shopName, kind),
    // Only the owner's own login sells offline; a PIN never opens without the API (T227).
    staff: null,
    teamDevice: false,
  };
}

/** A team device keeps no way in without the API (T227): whoever's copy is here goes. Their unsent sales stay. */
export async function forgetAnyOfflineLogin(): Promise<void> {
  await forgetOfflineLogin(anyArmedMarker()?.userId);
}

/** Log out (decision 11A): the login copy goes too, so the phone no longer opens offline as this owner. */
export async function forgetOfflineLogin(userId: string | undefined): Promise<void> {
  const marker = userId ? readArmedMarker(userId) : null;
  if (!marker) return;
  const { forgetLoginCopy } = await import('./runtime.js');
  await forgetLoginCopy(marker).catch(() => undefined);
}
