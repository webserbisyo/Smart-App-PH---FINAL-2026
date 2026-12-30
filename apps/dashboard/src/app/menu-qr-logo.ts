// The shop link QR's centre logo (T252): on for every shop unless the owner turns it off. Kept on this device
// only (no shop setting, no migration); the App QR always has its icon (T170).
import { useSyncExternalStore } from 'react';

const KEY = 'smartapp:menu-qr-logo';
let onInMemory = true;
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== 'off';
  } catch {
    return onInMemory;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setMenuQrLogo(on: boolean): void {
  onInMemory = on;
  try {
    if (on) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, 'off');
  } catch {
    // Storage blocked: it holds until the page closes.
  }
  for (const listener of listeners) listener();
}

/** Whether the shop link QR shows the shop's app icon in its middle. */
export function useMenuQrLogo(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}
