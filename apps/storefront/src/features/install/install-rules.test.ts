import { describe, expect, it } from 'vitest';
import {
  IOS_SCREENS,
  inAppName,
  installCardVisible,
  installGuide,
  iosMajor,
  isIosSafari,
  manualGuide,
  shortName,
  splashMedia,
  splashScreen,
  splashSizeName,
} from './install-rules';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
// iOS 26 keeps "OS 18_6" in the line; Safari's own version says 26.
const IPHONE_SAFARI_26 =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const IPHONE_FACEBOOK =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.97;FBBV/1;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/80]';
const ANDROID_MESSENGER =
  'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/470.0]';
const SAMSUNG =
  'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36';
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

describe('install rules', () => {
  it('shows iPhone steps only in Safari', () => {
    expect(isIosSafari(IPHONE_SAFARI)).toBe(true);
    expect(isIosSafari(IPHONE_CHROME)).toBe(false);
    expect(isIosSafari(ANDROID_CHROME)).toBe(false);
  });

  it('picks the steps for each phone and browser', () => {
    const pick = (userAgent: string, hasPrompt = false, standalone = false) =>
      installGuide({ standalone, hasPrompt, userAgent });
    expect(pick(ANDROID_CHROME, true, true)).toBe('installed');
    expect(pick(ANDROID_CHROME, true)).toBe('prompt');
    expect(pick(ANDROID_CHROME)).toBe('android');
    expect(pick(SAMSUNG)).toBe('samsung');
    expect(pick(SAMSUNG, true)).toBe('prompt');
    expect(manualGuide(SAMSUNG)).toBe('samsung');
    expect(manualGuide(ANDROID_CHROME)).toBe('android');
    expect(pick(IPHONE_SAFARI)).toBe('ios_old');
    expect(pick(IPHONE_SAFARI_26)).toBe('ios_safari');
    expect(pick(IPHONE_CHROME)).toBe('ios_chrome');
    expect(pick(IPHONE_FACEBOOK)).toBe('in_app');
    // A web view never gets the pop-up, even if it says it has one.
    expect(pick(ANDROID_MESSENGER, true)).toBe('in_app');
    expect(pick(DESKTOP_CHROME)).toBe('desktop');
  });

  it('reads Safari 26 and names the app that opened the link', () => {
    expect(iosMajor(IPHONE_SAFARI_26)).toBe(26);
    expect(iosMajor(IPHONE_SAFARI)).toBe(17);
    expect(inAppName(IPHONE_FACEBOOK)).toBe('Facebook');
    expect(inAppName(ANDROID_MESSENGER)).toBe('Messenger');
    expect(inAppName(ANDROID_CHROME)).toBeNull();
  });

  it('hides the card when installed, on a computer or hidden in the last 30 days', () => {
    const now = '2026-10-26T00:00:00.000Z';
    expect(installCardVisible({ guide: 'prompt', dismissedAt: null, now })).toBe(true);
    expect(installCardVisible({ guide: 'android', dismissedAt: null, now })).toBe(true);
    expect(installCardVisible({ guide: 'installed', dismissedAt: null, now })).toBe(false);
    expect(installCardVisible({ guide: 'desktop', dismissedAt: null, now })).toBe(false);
    expect(
      installCardVisible({ guide: 'ios_safari', dismissedAt: '2026-10-20T00:00:00.000Z', now }),
    ).toBe(false);
    expect(
      installCardVisible({ guide: 'ios_safari', dismissedAt: '2026-09-20T00:00:00.000Z', now }),
    ).toBe(true);
  });

  it('trims the home screen name', () => {
    expect(shortName('Kanto Smash')).toBe('Kanto Smash');
    expect(shortName('Kapé Juan Coffee House')).toBe('Kapé Juan');
    expect(shortName('Supercalifragilistic')).toBe('Supercalifra');
  });

  it('names each iPhone launch picture by its real pixels and finds it again', () => {
    const iphone13 = { width: 390, height: 844, ratio: 3, statusBar: 47 } as const;
    expect(splashSizeName(iphone13)).toBe('1170x2532');
    expect(splashScreen('1170x2532')).toEqual(iphone13);
    expect(splashScreen('1170x2533')).toBeNull();
    expect(splashScreen('../etc')).toBeNull();
    expect(splashMedia(iphone13)).toBe(
      '(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
    );
    // Two screens never share a picture name.
    expect(new Set(IOS_SCREENS.map(splashSizeName)).size).toBe(IOS_SCREENS.length);
  });
});
