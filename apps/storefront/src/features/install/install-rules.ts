// Install as an app (T13): which install help to show, when the card hides, and the app's short name.

// Which install steps this phone and browser get (T141). `prompt` = the browser's own Install pop-up is ready.
export const INSTALL_GUIDES = [
  'installed',
  'prompt',
  'ios_safari',
  'ios_old',
  'ios_chrome',
  'ios_other',
  'in_app',
  'android',
  'samsung',
  'desktop',
] as const;
export type InstallGuide = (typeof INSTALL_GUIDES)[number];

// The card stays hidden this long after the customer hides it (per shop).
export const INSTALL_DISMISS_DAYS = 30;
const DAY_MS = 86_400_000;
// The home screen label moved to core (T94) so the Editor counts it the same way.
export { SHORT_NAME_MAX, shortName } from '@smartapp/core';

// The installed app's splash (T94): its element id. It leaves once the page can be tapped, but never before
// 1 s from launch (T121), so a fast phone still sees the logo instead of a flash; CSS removes it at 3 s.
export const SPLASH_ID = 'app-splash';
export const SPLASH_MIN_MS = 1000;

/** iPhone and iPad Safari (not Chrome, Firefox, Edge or the Google app on iPhone). */
export function isIosSafari(userAgent: string): boolean {
  const ios = /iPhone|iPad|iPod/.test(userAgent);
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(userAgent);
  return ios && !otherBrowser && /Safari\//.test(userAgent);
}

/** iPhone, iPad or iPod, in any browser. */
export function isIos(userAgent: string): boolean {
  return /iPhone|iPad|iPod/.test(userAgent);
}

/**
 * The app whose own browser opened the link (Facebook, Messenger and the like), or null. Those browsers can't
 * add to the home screen or show notifications, so the page asks to open Safari or Chrome.
 */
export function inAppName(userAgent: string): string | null {
  if (/FBAN\/Messenger|MessengerForiOS|FB_IAB\/MESSENGER|Orca-Android/i.test(userAgent))
    return 'Messenger';
  if (/FBAN|FBAV|FB_IAB|FBIOS/.test(userAgent)) return 'Facebook';
  if (/Instagram/.test(userAgent)) return 'Instagram';
  if (/musical_ly|BytedanceWebview|TikTok/i.test(userAgent)) return 'TikTok';
  if (/\bLine\//.test(userAgent)) return 'LINE';
  if (/Viber/.test(userAgent)) return 'Viber';
  return null;
}

/** Another app's built-in browser: a named one, or Android's plain web view (`; wv)`). */
export function isInApp(userAgent: string): boolean {
  return inAppName(userAgent) !== null || /; wv\)/.test(userAgent);
}

/**
 * Safari's version on iPhone: iOS 26 keeps the system number in the browser line at 18, so Safari's own
 * `Version/26` is read first.
 */
export function iosMajor(userAgent: string): number | null {
  const safari = /Version\/(\d+)/.exec(userAgent);
  if (safari?.[1]) return Number(safari[1]);
  const os = /OS (\d+)_/.exec(userAgent);
  return os?.[1] ? Number(os[1]) : null;
}

/**
 * The steps to show (T141): installed beats everything; another app's browser can only point to Safari or
 * Chrome; then the browser's own Install pop-up; then the menu steps for each phone browser; else a computer.
 */
export function installGuide(input: {
  standalone: boolean;
  hasPrompt: boolean;
  userAgent: string;
}): InstallGuide {
  const ua = input.userAgent;
  if (input.standalone) return 'installed';
  if (isInApp(ua)) return 'in_app';
  if (input.hasPrompt) return 'prompt';
  if (isIos(ua)) {
    if (/CriOS\//.test(ua)) return 'ios_chrome';
    if (isIosSafari(ua)) return (iosMajor(ua) ?? 0) >= 26 ? 'ios_safari' : 'ios_old';
    return 'ios_other';
  }
  if (/Android/.test(ua)) return /SamsungBrowser\//.test(ua) ? 'samsung' : 'android';
  return 'desktop';
}

/** The menu steps that stand behind the Install pop-up on Android (Samsung Internet has its own menu). */
export function manualGuide(userAgent: string): 'android' | 'samsung' {
  return /SamsungBrowser\//.test(userAgent) ? 'samsung' : 'android';
}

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
