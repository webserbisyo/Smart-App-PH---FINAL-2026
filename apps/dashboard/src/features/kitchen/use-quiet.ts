import * as React from 'react';
import { wakeSound } from '@/app/orders/chime';

/** True while the browser keeps this page silent: after a restart it waits for the first tap. */
export function useQuiet(soundOn: boolean): boolean {
  const [quiet, setQuiet] = React.useState(false);
  React.useEffect(() => {
    if (!soundOn) return;
    let here = true;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      void wakeSound().then((awake) => {
        if (here) setQuiet(!awake);
      });
    };
    check();
    document.addEventListener('visibilitychange', check);
    // Chrome counts the end of a tap, Safari its start.
    window.addEventListener('pointerdown', check, { passive: true });
    window.addEventListener('click', check, { passive: true });
    return () => {
      here = false;
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pointerdown', check);
      window.removeEventListener('click', check);
    };
  }, [soundOn]);
  return soundOn && quiet;
}
