import { redirect } from '@tanstack/react-router';
import { z } from 'zod';
import { DEMO_SHOP_SLUGS, type DemoShopSlug, type StaffDoorOf } from '@smartapp/core';
import type { UserClaims } from '@smartapp/data';
import { adapters, ownerAuth, realShops, staffDoor } from './data.js';
import { unsubscribeDevice } from './device-alerts.js';
import { lockWanted } from './lock.js';
import { forgetAnyOfflineLogin, forgetOfflineLogin } from './offline/cold-start.js';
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
  if (!claims) throw toLogin(pathname);
  return claims;
}

function toLogin(pathname: string | undefined) {
  const next = nextPathOf(pathname);
  return redirect({ to: '/login', search: next ? { next } : {} });
}

export type WhoIsHere =
  | { kind: 'owner'; claims: UserClaims; teamDevice: boolean }
  // Someone of the team, with their PIN (T227).
  | { kind: 'staff'; door: StaffDoorOf<'in'> };

// The answer a PIN just got: the shell opens with it at once instead of asking the same thing again.
let justIn: StaffDoorOf<'in'> | null = null;
export function openWith(door: StaffDoorOf<'in'>): void {
  justIn = door;
}

/** Who opens the shell: the owner, or on a team device the person who tapped their face. Anyone else logs in. */
export async function requireSomeone(pathname?: string): Promise<WhoIsHere> {
  if (lockWanted()) throw redirect({ to: '/lock' });
  const fresh = justIn;
  justIn = null;
  if (fresh) return { kind: 'staff', door: fresh };
  const viewer = PREVIEW ? readPreviewViewer() : null;
  if (PREVIEW && viewer) {
    // A sample shop's team device is the tab's own (T227).
    const teamDevice = await ownerAuth.getLogin().then(
      (login) => login.teamDevice,
      () => false,
    );
    return { kind: 'owner', claims: previewClaims(viewer), teamDevice };
  }
  const { claims, teamDevice } = await ownerAuth.getLogin();
  if (claims) return { kind: 'owner', claims, teamDevice };
  if (!teamDevice) throw toLogin(pathname);
  const door = await staffDoor.door();
  if (door.state === 'in') return { kind: 'staff', door };
  // Nobody's device after all: the owner logged it out, or its cookie was too old.
  if (door.state === 'none' && !door.unlinked) throw toLogin(pathname);
  throw redirect({ to: '/lock', search: door.state === 'none' ? { out: true } : {} });
}

// A sample shop's "See the owner side" link (`/login?sample=<slug>`, T109): in development and preview builds
// on sample data it opens the dashboard as that shop's owner; live builds ignore it. `next` (T153): the page
// to open after logging in, from LOGIN_NEXT_PATHS only.
// The two sides of Log in (T255): the owner's email, or the team's short code.
export const LOGIN_SIDES = ['owner', 'team'] as const;
export const LoginSideEnum = z.enum(LOGIN_SIDES);
export type LoginSide = z.infer<typeof LoginSideEnum>;

export const LoginSearchSchema = z.object({
  sample: z.enum(DEMO_SHOP_SLUGS).optional().catch(undefined),
  next: NextPathEnum.optional().catch(undefined),
  side: LoginSideEnum.optional().catch(undefined),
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

/** The sample sign-in of a preview build, for a page outside the shell (T227). Live builds have none. */
export const sampleOwnerHere = (): boolean => PREVIEW && readPreviewViewer() !== null;

/** This browser is the team's now, or locked: the sample owner is logged out of it too. */
export function leaveSampleOwner(): void {
  if (PREVIEW) writePreviewViewer(null);
}

/** This browser is the team's from now on (T227): the owner's alerts and offline login on it stop too. */
export async function leaveOwnerHere(): Promise<void> {
  leaveSampleOwner();
  await forgetAnyOfflineLogin().catch(() => undefined);
  forgetShellSession();
  await unsubscribeDevice().catch(() => null);
}

export async function signOut(): Promise<never> {
  const kept = keptShellSession();
  const teamDevice = kept?.teamDevice === true;
  await forgetOfflineLogin(kept?.claims.userId);
  forgetShellSession();
  if (PREVIEW && readPreviewViewer()) {
    writePreviewViewer(null);
    throw redirect({ to: teamDevice ? '/lock' : '/login' });
  }
  // This device stops getting the shop's alerts (X6): in the browser, then on the API while still signed in.
  const endpoint = await unsubscribeDevice().catch(() => null);
  if (endpoint) {
    await adapters.ownerSettings.turnOffDeviceAlerts({ endpoint }).catch(() => undefined);
  }
  await ownerAuth.signOut().catch(() => undefined);
  // On the team's tablet the faces come back (T227).
  throw redirect({ to: teamDevice ? '/lock' : '/login' });
}
