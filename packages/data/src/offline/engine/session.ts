// The login copy that lets the dashboard open with no internet (6.4 rule 10, W6): saved after each good
// session check, used only when the API can't be reached, wiped on 401 or 403 and on logout.
import { OFFLINE_MAX_MS, type OfflineSessionCopy } from '@smartapp/core';
import type { Clock, SnapshotStore } from './ports.js';

export type SessionFailure = 'network' | 'auth' | 'other';

export type SessionResult<T> =
  { kind: 'live'; value: T } | { kind: 'copy'; copy: OfflineSessionCopy };

/**
 * Runs the live session check. On success the copy is refreshed; on a 401/403 it is wiped and the error is
 * thrown again; on a network failure a copy younger than the max offline time is answered instead.
 */
export async function sessionWithCopy<T>(
  deps: { snapshots: SnapshotStore; clock: Clock },
  check: () => Promise<T>,
  toCopy: (value: T, savedAt: string) => OfflineSessionCopy | null,
  classify: (error: unknown) => SessionFailure,
): Promise<SessionResult<T>> {
  try {
    const value = await check();
    await deps.snapshots.writeSession(toCopy(value, deps.clock.now().toISOString()));
    return { kind: 'live', value };
  } catch (error) {
    const failure = classify(error);
    if (failure === 'auth') {
      await deps.snapshots.writeSession(null);
      throw error;
    }
    if (failure === 'network') {
      const copy = await deps.snapshots.readSession();
      if (copy && deps.clock.now().getTime() - new Date(copy.savedAt).getTime() <= OFFLINE_MAX_MS) {
        return { kind: 'copy', copy };
      }
    }
    throw error;
  }
}
