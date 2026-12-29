import * as React from 'react';
import type { BoardOrder } from '@smartapp/core';
import { chime, savedSound, saveSound } from './chime.js';

/** The chime on a locked tablet (T227), when this device has its sound on. */
export function chimeIfOn(): void {
  if (savedSound() === true) chime();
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
 * Rings once when something is on the list that never was before. Give it every key, never a searched or filtered
 * list, and undefined until that list has loaded.
 */
export function useChime(
  ids: readonly string[] | undefined,
  // What this device starts with when nobody chose: a desk stays quiet, a kitchen wall rings.
  { kind = 'soft', on: first = false }: { kind?: 'soft' | 'loud'; on?: boolean } = {},
) {
  const [soundEnabled, setSoundEnabled] = React.useState<boolean>(() => savedSound() ?? first);

  // Everything seen on this visit; null until the first list arrives, which never chimes.
  const seenIdsRef = React.useRef<Set<string> | null>(null);

  const enableSound = React.useCallback(() => {
    setSoundEnabled(true);
    saveSound(true);
    // The tap that turns it on is also what the browser waits for.
    chime(kind);
  }, [kind]);

  const disableSound = React.useCallback(() => {
    setSoundEnabled(false);
    saveSound(false);
  }, []);

  React.useEffect(() => {
    if (!ids) return;
    const next = orderArrivals(seenIdsRef.current, ids);
    seenIdsRef.current = next.seen;
    if (next.arrived && soundEnabled) chime(kind);
  }, [ids, kind, soundEnabled]);

  return {
    soundEnabled,
    enableSound,
    disableSound,
  };
}

/** The new order chime (T191), for the dashboard's shell. */
export function useOrderSound(orders: readonly Pick<BoardOrder, 'id'>[] | undefined) {
  return useChime(React.useMemo(() => orders?.map((o) => o.id), [orders]));
}
