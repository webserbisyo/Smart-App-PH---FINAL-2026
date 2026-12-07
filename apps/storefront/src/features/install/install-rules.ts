// Install as an app (T13): which install help to show, when the card hides, and the app's short name.

import type { InstallGuide } from '@smartapp/core';

// The install rules live in core (T152) so the dashboard's phone alerts setup reads the same ones.
export {
  INSTALL_GUIDES,
  inAppName,
  installGuide,
  iosMajor,
  isInApp,
  isIos,
  isIosSafari,
  manualGuide,
  type InstallGuide,
} from '@smartapp/core';
// The card stays hidden this long after the customer hides it (per shop).
export const INSTALL_DISMISS_DAYS = 30;
const DAY_MS = 86_400_000;
// The home screen label moved to core (T94) so the Editor counts it the same way.
export { SHORT_NAME_MAX, shortName } from '@smartapp/core';

// The installed app's splash (T94): its element id. It leaves once the page can be tapped, but never before
// 1 s from launch (T121), so a fast phone still sees the logo instead of a flash; CSS removes it at 3 s.
export const SPLASH_ID = 'app-splash';
export const SPLASH_MIN_MS = 1000;

/**
 * The card shows on a phone that has not added the shop yet, unless it was hidden in the last 30 days. The
 * Get the app page and Account › Get the app always show the steps (T141).
 */
export function installCardVisible(input: {
  guide: InstallGuide;
  dismissedAt: string | null;
  now: string | null;
}): boolean {
  if (input.guide === 'installed' || input.guide === 'desktop') return false;
  if (!input.dismissedAt) return true;
  if (!input.now) return false;
  return (
    new Date(input.now).getTime() - new Date(input.dismissedAt).getTime() >
    INSTALL_DISMISS_DAYS * DAY_MS
  );
}

// The launch pictures' screens moved to core (T121) so the dashboard makes the same set.
export {
  IOS_SCREENS,
  splashMedia,
  splashScreen,
  splashSizeName,
  type IosScreen,
} from '@smartapp/core';
