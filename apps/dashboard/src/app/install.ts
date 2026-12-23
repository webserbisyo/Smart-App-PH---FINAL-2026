// Smart App on the owner's Home Screen (decision T153): is this the installed app, which add steps fit this
// device, and Chrome's own Install pop-up when it offers one. The rules themselves live in core (shared with
// the storefront).
import { useSyncExternalStore } from 'react';
import { installGuide, type InstallGuide } from '@smartapp/core';

// Chrome's install offer (not in the DOM types yet).
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isInstallPrompt(event: Event): event is InstallPromptEvent {
  return 'prompt' in event && typeof event.prompt === 'function' && 'userChoice' in event;
}

let deferred: InstallPromptEvent | null = null;
let installedHere = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** iPhone or iPad in any browser; iPadOS Safari calls itself a Mac with a touch screen. */
export function isIosDevice(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** A phone or tablet (alerts there are "on this phone"); anything else is a computer. */
export function isPhoneDevice(): boolean {
  return isIosDevice() || /Android/.test(navigator.userAgent);
}

/** Which computer browser this is (T201): Chrome and Edge install, Safari adds to the Dock, others can't. */
export type ComputerBrowser = 'chrome' | 'safari' | 'other';
export function computerBrowser(): ComputerBrowser {
  const ua = navigator.userAgent;
  if (/Chrome\/|Chromium\//.test(ua)) return 'chrome';
  return /Safari\//.test(ua) ? 'safari' : 'other';
}

/** Opened from the Home Screen (iPhone, Android or an installed computer app). */
export function isStandalone(): boolean {
  return (
    installedHere ||
    window.matchMedia('(display-mode: standalone)').matches ||
    Reflect.get(navigator, 'standalone') === true
  );
}

/** Keeps Chrome's install offer for the Install button. Called once at start, before React draws. */
export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (!isInstallPrompt(event)) return;
    event.preventDefault();
    deferred = event;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installedHere = true;
    emit();
  });
}

/** Opens Chrome's install dialog; false when there is no offer or the owner said no. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  await event.prompt();
  const choice = await event.userChoice;
  deferred = null;
  emit();
  return choice.outcome === 'accepted';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const media = window.matchMedia('(display-mode: standalone)');
  media.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener('change', listener);
  };
}

function snapshot(): InstallGuide {
  const guide = installGuide({
    standalone: isStandalone(),
    hasPrompt: deferred !== null,
    userAgent: navigator.userAgent,
  });
  // An iPad in Safari reads as a computer: give it Safari's steps (alerts need the Home Screen app there too).
  return guide === 'desktop' && isIosDevice() ? 'ios_safari' : guide;
}

/** The add steps for this device, kept up to date when Chrome offers to install or the app gets installed. */
export function useInstallGuide(): InstallGuide {
  return useSyncExternalStore(subscribe, snapshot, () => 'desktop');
}
