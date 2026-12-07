// Which install steps a phone or computer gets (T141, moved to core in T153 so the storefront and the
// owner dashboard read the same rules). No React, no browser globals: callers pass the user agent.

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
