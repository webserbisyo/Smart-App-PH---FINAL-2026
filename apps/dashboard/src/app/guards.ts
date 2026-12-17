import { redirect } from '@tanstack/react-router';
import { z } from 'zod';
import { DEMO_SHOP_SLUGS, type DemoShopSlug } from '@smartapp/core';
import type { UserClaims } from '@smartapp/data';
import { adapters, ownerAuth, realShops } from './data.js';
import { unsubscribeDevice } from './device-alerts.js';
import { forgetOfflineLogin } from './offline/cold-start.js';
import { forgetShellSession, keptShellSession } from './shell-session.js';
import { previewActive, previewClaims, readPreviewViewer, writePreviewViewer } from './preview.js';

// Written out (not imported) so Vite folds it and live builds drop the sample sign-in entirely (T100).
const PREVIEW = import.meta.env.DEV || import.meta.env.VITE_APP_ENV === 'preview';

// Pages a link may come back to after logging in (T153): only these, so `next` can never send anyone
// elsewhere. The phone QR on a computer opens Settings › Notifications on the phone.
export const LOGIN_NEXT_PATHS = ['/settings/notifications'] as const;
const NextPathEnum = z.enum(LOGIN_NEXT_PATHS);
export type LoginNextPath = z.infer<typeof NextPathEnum>;

function nextPathOf(pathname: string | undefined): LoginNextPath | undefined {
  const parsed = NextPathEnum.safeParse(pathname);
  return parsed.success ? parsed.data : undefined;
}

export async function requireAuth(pathname?: string): Promise<UserClaims> {
  // Sample sign-in (T100): development and preview builds on sample data only; never asks the API.
  const viewer = PREVIEW ? readPreviewViewer() : null;
  if (PREVIEW && viewer) return previewClaims(viewer);
  const claims = await ownerAuth.getSession();
  if (!claims) {
    const next = nextPathOf(pathname);
    throw redirect({ to: '/login', search: next ? { next } : {} });
  }
  return claims;
}

// A sample shop's "See the owner side" link (`/login?sample=<slug>`, T109): in development and preview builds
// on sample data it opens the dashboard as that shop's owner; live builds ignore it. `next` (T153): the page
// to open after logging in, from LOGIN_NEXT_PATHS only.
export const LoginSearchSchema = z.object({
  sample: z.enum(DEMO_SHOP_SLUGS).optional().catch(undefined),
  next: NextPathEnum.optional().catch(undefined),
});

// The login and sign-up pages only want to know whether someone is signed in: no connection counts as not.
function sessionOrNull(): Promise<UserClaims | null> {
  return ownerAuth.getSession().catch(() => null);
}

export async function requireGuest(
  sample?: DemoShopSlug | undefined,
  next?: LoginNextPath | undefined,
): Promise<void> {
  const to = next ?? '/';
  if (PREVIEW && sample && previewActive()) {
    writePreviewViewer(sample);
    throw redirect({ to });
  }
  if (PREVIEW && readPreviewViewer()) throw redirect({ to });
  const claims = await sessionOrNull();
  if (claims) {
    throw redirect({ to });
  }
}

/**
 * Sign-up (T89): open to guests, and to an owner whose sign-up stopped after the email code (signed in, no
 * shop yet), who finishes the shop step. Anyone with a shop goes to the dashboard.
 */
export async function requireSignupOpen(): Promise<{ finishing: UserClaims | null }> {
  if (PREVIEW && readPreviewViewer()) throw redirect({ to: '/' });
  const claims = await sessionOrNull();
  if (!claims) return { finishing: null };
  if (realShops && !claims.isAdmin && (await adapters.onboarding.getMyShop()) === null) {
    return { finishing: claims };
  }
  throw redirect({ to: '/' });
}

export async function signOut(): Promise<never> {
  await forgetOfflineLogin(keptShellSession()?.claims.userId);
  forgetShellSession();
  if (PREVIEW && readPreviewViewer()) {
    writePreviewViewer(null);
    throw redirect({ to: '/login' });
  }
  // This device stops getting the shop's alerts (X6): in the browser, then on the API while still signed in.
  const endpoint = await unsubscribeDevice().catch(() => null);
  if (endpoint) {
    await adapters.ownerSettings.turnOffDeviceAlerts({ endpoint }).catch(() => undefined);
  }
  await ownerAuth.signOut().catch(() => undefined);
  throw redirect({ to: '/login' });
}
