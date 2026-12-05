'use client';

import { useSyncExternalStore } from 'react';
import { installGuide, type InstallGuide } from './install-rules';

// Chrome's install prompt event (not in the DOM types yet).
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

function emit() {
  for (const listener of listeners) listener();
}

/**
 * Keeps Chrome's install prompt for the Install button and hears when the app gets installed. Mounted once
 * in the shop frame; `onInstalled` shows the one-time toast.
 */
export function watchInstall(onInstalled: () => void): () => void {
  const onPrompt = (event: Event) => {
    if (!isInstallPrompt(event)) return;
    event.preventDefault();
    deferred = event;
    emit();
  };
  const onAppInstalled = () => {
    deferred = null;
    installedHere = true;
    emit();
    onInstalled();
  };
  window.addEventListener('beforeinstallprompt', onPrompt);
  window.addEventListener('appinstalled', onAppInstalled);
  return () => {
    window.removeEventListener('beforeinstallprompt', onPrompt);
    window.removeEventListener('appinstalled', onAppInstalled);
  };
}

/** Opens Chrome's install dialog; false when there is no prompt or the customer said no. */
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

/** Opened from the home screen (Android, desktop or iPhone). */
export function isStandalone(): boolean {
  const iosStandalone = 'standalone' in navigator && navigator.standalone === true;
  return window.matchMedia('(display-mode: standalone)').matches || iosStandalone;
}

function snapshot(): InstallGuide {
  return installGuide({
    standalone: installedHere || isStandalone(),
    hasPrompt: deferred !== null,
    userAgent: navigator.userAgent,
  });
}

/** Which install steps this browser gets; 'installed' on the server so nothing flashes. */
export function useInstallGuide(): InstallGuide {
  return useSyncExternalStore(subscribe, snapshot, () => 'installed');
}

/**
 * Fetches this phone's launch picture while the customer reads the iPhone steps (T123), so it is already on
 * Vercel's edge and in the phone's cache when they tap Add to Home Screen. Only the one picture that matches.
 */
export function warmLaunchPicture(): void {
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-startup-image"]');
  for (const link of links) {
    if (link.media && matchMedia(link.media).matches) {
      new Image().src = link.href;
      return;
    }
  }
}

/**
 * Fetches the home screen icon a few seconds after an iPhone visitor opens the shop in Safari (2026-12-05),
 * so it is on Vercel's edge and in the phone's cache before they tap Add to Home Screen. iPhone keeps a grey
 * letter for good when the icon is slow at that moment. About 20 KB, once a year per phone.
 */
export function warmHomeScreenIcon(): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (link) new Image().src = link.href;
}
