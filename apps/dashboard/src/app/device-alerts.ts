// New-order alerts on this phone or laptop (launch phase 5, Q2): the browser side. The push worker
// (/push-sw.js) is registered only when the owner turns alerts on.
import { isIosDevice as isIos, isStandalone } from './install.js';

export const DEVICE_ALERT_STATES = ['unsupported', 'needs_install', 'denied', 'ready'] as const;
export type DeviceAlertState = (typeof DEVICE_ALERT_STATES)[number];

const WORKER = '/push-sw.js';
// Sample data has no push key: "this device" is one switch, kept under this name.
export const SAMPLE_DEVICE = 'sample-device';

export function deviceAlertState(): DeviceAlertState {
  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return isIos() && !isStandalone() ? 'needs_install' : 'unsupported';
  }
  if (isIos() && !isStandalone()) return 'needs_install';
  return Notification.permission === 'denied' ? 'denied' : 'ready';
}

/** The browser has not asked yet: our note goes first, since a Don't Allow can't be asked again (T153). */
export function notYetAsked(): boolean {
  return 'Notification' in window && Notification.permission === 'default';
}

export const DENIED_GUIDES = ['iphone', 'android', 'computer'] as const;
export type DeniedGuide = (typeof DENIED_GUIDES)[number];

/** Which Settings steps fit this device after Don't Allow. */
export function deniedGuide(): DeniedGuide {
  if (isIos()) return 'iphone';
  return /Android/.test(navigator.userAgent) ? 'android' : 'computer';
}

/**
 * The test alert on sample data (no push key, T153): the page shows the notice itself through the push worker
 * when there is one, else straight from the page (desktop browsers).
 */
export async function showSampleAlert(title: string, body: string): Promise<void> {
  const reg = await registration();
  if (reg) {
    await reg.showNotification(title, { body, icon: '/icon-192.png', tag: 'owner-test' });
    return;
  }
  const notice = new Notification(title, { body, icon: '/icon-192.png', tag: 'owner-test' });
  notice.onclick = () => {
    window.focus();
    notice.close();
  };
}

const listeners = new Set<() => void>();

/** Read again when the owner comes back (from the phone's Settings) and after the browser's question (T149). */
export function subscribeDeviceAlertState(listener: () => void): () => void {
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

function refreshDeviceAlertState(): void {
  for (const listener of listeners) listener();
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  return navigator.serviceWorker.getRegistration('/');
}

/** This device's push address, when it has one. */
export async function deviceEndpoint(): Promise<string | null> {
  if (deviceAlertState() !== 'ready') return null;
  const reg = await registration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return sub?.endpoint ?? null;
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export type SubscribeResult =
  | { ok: true; endpoint: string; subscription: PushSubscriptionJSON | null }
  | { ok: false; reason: 'denied' };

/** Asks on the owner's tap, then subscribes this device with the platform key. */
export async function subscribeDevice(key: string | null): Promise<SubscribeResult> {
  const permission = await Notification.requestPermission();
  refreshDeviceAlertState();
  if (permission !== 'granted') return { ok: false, reason: 'denied' };
  if (!key) return { ok: true, endpoint: SAMPLE_DEVICE, subscription: null };
  const reg =
    (await registration()) ?? (await navigator.serviceWorker.register(WORKER, { scope: '/' }));
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(key),
    }));
  return { ok: true, endpoint: sub.endpoint, subscription: sub.toJSON() };
}

/** Stops pushes to this device in the browser too; answers the address it had. */
export async function unsubscribeDevice(): Promise<string | null> {
  const reg = await registration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return null;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  return endpoint;
}
