'use client';

import { useSyncExternalStore } from 'react';
import { isInApp, isIos } from './install-rules';
import { isStandalone } from './install-store';

// Order status notifications (T13). iPhone only allows them once the shop is on the home screen.
export const PUSH_STATES = ['unsupported', 'needs_install', 'denied', 'ask', 'granted'] as const;
export type PushState = (typeof PUSH_STATES)[number];

export function pushState(): PushState {
  // Every iPhone browser (Safari, Chrome…) only allows them in the app added to the Home Screen.
  if (isIos(navigator.userAgent) && !isStandalone()) return 'needs_install';
  if (isInApp(navigator.userAgent)) return 'unsupported';
  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' ? 'granted' : 'ask';
}

const listeners = new Set<() => void>();

/**
 * Push state follows the phone (T149): read again when the customer comes back to the page (from the phone's
 * Settings, say) and right after the phone's own question.
 */
function subscribePushState(listener: () => void): () => void {
  const onVisible = () => {
    if (document.visibilityState === 'visible') listener();
  };
  listeners.add(listener);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', listener);
  return () => {
    listeners.delete(listener);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', listener);
  };
}

/** Every screen that shows push state reads it again (after Allow or Don't Allow). */
export function refreshPushState(): void {
  for (const listener of listeners) listener();
}

export function usePushState(): PushState {
  return useSyncExternalStore<PushState>(subscribePushState, pushState, () => 'unsupported');
}

// Which Settings steps to show after Don't Allow.
export const DENIED_GUIDES = ['iphone', 'android', 'computer'] as const;
export type DeniedGuide = (typeof DENIED_GUIDES)[number];

export function deniedGuide(): DeniedGuide {
  if (isIos(navigator.userAgent)) return 'iphone';
  return /Android/.test(navigator.userAgent) ? 'android' : 'computer';
}

export interface EnablePushResult {
  ok: true;
  subscription: PushSubscriptionJSON | null;
}

/** The base64url key from the API as the bytes `pushManager.subscribe` takes. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * After `askPhone` said granted: subscribes through the worker with the platform key (launch phase 5). It never
 * asks again: iPhone answers a second question without a tap with "no", even right after Allow (T258). Sample data has no key: the choice stays on the phone with no subscription.
 */
export async function enablePush(key: string | null): Promise<EnablePushResult> {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return { ok: true, subscription: null };
  const existing = await registration.pushManager.getSubscription();
  if (existing || !key) return { ok: true, subscription: existing ? existing.toJSON() : null };
  const subscribe = () =>
    registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(key),
    });
  // Once more after a moment: a phone can need one after Allow.
  const made = await subscribe().catch(async () => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return subscribe();
  });
  return { ok: true, subscription: made.toJSON() };
}

/** This phone's push address, when it has one (Notify me off tells the server which phone stops). */
export async function currentPushEndpoint(): Promise<string | null> {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  return subscription?.endpoint ?? null;
}

/** Dev only: shows what an order update looks like, through the worker when it runs. */
export async function showTestNotification(input: {
  title: string;
  body: string;
  url: string;
  icon: string | undefined;
}): Promise<boolean> {
  if (!('Notification' in window)) return false;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  const options = {
    body: input.body,
    data: { url: input.url },
    ...(input.icon ? { icon: input.icon } : {}),
  };
  const registration = await navigator.serviceWorker.getRegistration();
  if (registration) await registration.showNotification(input.title, options);
  else new Notification(input.title, options);
  return true;
}

/**
 * The phone's own Allow question, asked straight from the customer's tap (T155: no note of ours first; the
 * line under each button says the phone asks next). Call it first thing in the tap handler, before any
 * await, so iPhone counts the tap. A phone that already answered goes straight on. Every screen reads the
 * push state again afterwards, so Don't Allow shows the Settings steps by itself.
 */
export function askPhone(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return Promise.resolve('denied');
  if (Notification.permission !== 'default') return Promise.resolve(Notification.permission);
  return Notification.requestPermission().then(
    (answer) => {
      refreshPushState();
      return answer;
    },
    () => 'default' as const,
  );
}
