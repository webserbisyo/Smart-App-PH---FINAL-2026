import { useBlocker } from '@tanstack/react-router';
import { lockWanted } from './lock.js';

const KEEPS: readonly string[] = ['/lock', '/drawer'];

/**
 * Asks before a page with unsaved work is left. The clock's lock always wins (T227): a question nobody answers
 * would leave the shop open on a tablet nobody is at. `kept` is for work that has its own copy on this phone: the lock
 * and a look at the cash drawer (T232) don't lose it, so they don't ask.
 */
export function useLeaveGuard(unsaved: () => boolean, kept = false) {
  return useBlocker({
    shouldBlockFn: ({ next }) =>
      unsaved() && !lockWanted() && !(kept && KEEPS.includes(next.pathname)),
    enableBeforeUnload: unsaved,
    withResolver: true,
  });
}
