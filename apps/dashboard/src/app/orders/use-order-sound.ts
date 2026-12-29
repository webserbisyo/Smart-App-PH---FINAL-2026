import * as React from 'react';
import type { BoardOrder } from '@smartapp/core';

const STORAGE_KEY = 'smartapp:order-sound-enabled';

function playChime() {
  try {
    // Safari has had the unprefixed AudioContext since 14.1.
    const AudioContextClass = window.AudioContext;
    if (typeof AudioContextClass !== 'function') return;

    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    // Gentle two-tone chime: D5 (587 Hz) -> A5 (880 Hz)
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // AudioContext blocked or user interaction not yet registered
  }
}

/** The chime on a locked tablet (T227), when this device has its sound on. */
export function chimeIfOn(): void {
  try {
    if (window.localStorage.getItem(STORAGE_KEY) === 'true') playChime();
  } catch {
    // Private mode: the sound is off after a reload anyway.
  }
}

/** What is new against every order seen before; the first list (nothing seen yet) is never new. */
export function orderArrivals(
  seen: ReadonlySet<string> | null,
  ids: readonly string[],
): { seen: Set<string>; arrived: boolean } {
  return {
    seen: new Set([...(seen ?? []), ...ids]),
    arrived: seen !== null && ids.some((id) => !seen.has(id)),
  };
}

/**
 * The new order chime (T191): give it every open order, never a searched or filtered list, and undefined
 * until that list has loaded, so it rings for a new order and nothing else.
 */
export function useOrderSound(orders: readonly Pick<BoardOrder, 'id'>[] | undefined) {
  const [soundEnabled, setSoundEnabled] = React.useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Every order seen on this visit; null until the first list arrives, which never chimes.
  const seenIdsRef = React.useRef<Set<string> | null>(null);

  const enableSound = React.useCallback(() => {
    setSoundEnabled(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, 'true');
    } catch {
      // Private mode: sound stays on for this visit only.
    }
    // Play once on enable to unlock audio context
    playChime();
  }, []);

  const disableSound = React.useCallback(() => {
    setSoundEnabled(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, 'false');
    } catch {
      // Private mode: nothing to remember.
    }
  }, []);

  React.useEffect(() => {
    if (!orders) return;
    const next = orderArrivals(
      seenIdsRef.current,
      orders.map((o) => o.id),
    );
    seenIdsRef.current = next.seen;
    if (next.arrived && soundEnabled) playChime();
  }, [orders, soundEnabled]);

  return {
    soundEnabled,
    enableSound,
    disableSound,
  };
}
