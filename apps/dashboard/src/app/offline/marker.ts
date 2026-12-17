// Which shop this phone sells offline for (T180), kept in localStorage so the dashboard knows at once,
// before any network call, whether to load the offline engine. Nothing secret: ids only. A phone that was
// never turned on has no marker and never loads the engine (blueprint 6.4 rule 2).
import { z } from 'zod';

const ArmedMarkerSchema = z
  .object({ userId: z.string().min(1), shopId: z.string().min(1), slug: z.string().min(1) })
  .strict();
export type ArmedMarker = z.infer<typeof ArmedMarkerSchema>;

const keyOf = (userId: string) => `smartapp-offline-armed:${userId}`;

export function readArmedMarker(userId: string): ArmedMarker | null {
  try {
    const raw = window.localStorage.getItem(keyOf(userId));
    if (!raw) return null;
    const parsed = ArmedMarkerSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Any marker on this phone (cold start offline, before the login is known). */
export function anyArmedMarker(): ArmedMarker | null {
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key?.startsWith('smartapp-offline-armed:')) continue;
      const found = readArmedMarker(key.slice('smartapp-offline-armed:'.length));
      if (found) return found;
    }
  } catch {
    // storage blocked: no marker
  }
  return null;
}

export function writeArmedMarker(marker: ArmedMarker): void {
  try {
    window.localStorage.setItem(keyOf(marker.userId), JSON.stringify(marker));
  } catch {
    // storage blocked: arming already checked it works
  }
}

export function clearArmedMarker(userId: string): void {
  try {
    window.localStorage.removeItem(keyOf(userId));
  } catch {
    // nothing to clear
  }
}
