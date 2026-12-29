import { useBlocker } from '@tanstack/react-router';
import { lockWanted } from './lock.js';

/**
 * Asks before a page with unsaved work is left. The clock's lock always wins (T227): a question nobody answers
 * would leave the shop open on a tablet nobody is at. `keptOnLock` is for work the lock doesn't lose.
 */
export function useLeaveGuard(unsaved: () => boolean, keptOnLock = false) {
  return useBlocker({
    shouldBlockFn: ({ next }) =>
      unsaved() && !lockWanted() && !(keptOnLock && next.pathname === '/lock'),
    enableBeforeUnload: unsaved,
    withResolver: true,
  });
}
