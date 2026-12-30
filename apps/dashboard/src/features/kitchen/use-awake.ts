import * as React from 'react';

/**
 * Keeps the tablet's screen on while this page is in view: a kitchen can't wake it up for every order. The browser
 * lets go when the page is hidden or the battery is low, so it is asked again when it shows and at each tap.
 */
export function useAwake(): void {
  React.useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let held: WakeLockSentinel | null = null;
    let asking = false;
    let here = true;
    const ask = async () => {
      if (asking || document.visibilityState !== 'visible' || held?.released === false) return;
      asking = true;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (here) held = lock;
        else await lock.release();
      } catch {
        // Not allowed right now (low battery): the next tap asks again.
      } finally {
        asking = false;
      }
    };
    const onAsk = () => void ask();
    onAsk();
    document.addEventListener('visibilitychange', onAsk);
    window.addEventListener('pointerdown', onAsk, { passive: true });
    return () => {
      here = false;
      document.removeEventListener('visibilitychange', onAsk);
      window.removeEventListener('pointerdown', onAsk);
      void held?.release().catch(() => undefined);
    };
  }, []);
}
