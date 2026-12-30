'use client';

import { useSyncExternalStore } from 'react';

// Tailwind's lg: the top bar holds the tabs and the search box from here up.
export const WIDE_SCREEN = '(min-width: 64rem)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(WIDE_SCREEN);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** True from 1024 px, false on phones, tablets and the server: for parts a phone should never download. */
export function useWideScreen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE_SCREEN).matches,
    () => false,
  );
}
