import * as React from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { LOCK_AFTER_MINUTES } from '@smartapp/core';
import { lockAfter, rememberPage, setLockWanted } from '../lock.js';
import { useStaff } from '../me.js';
import { forgetShellSession } from '../shell-session.js';

// An owner who logged in with their email on the team's tablet and walked away.
const OWNER_ON_TEAM_DEVICE_MINUTES = 15;
const CHECK_MS = 5000;

/**
 * Locks the screen now, for the staff menu and the clock below. The lock screen itself logs the person out. The
 * clock marks the lock first, so no "Leave this page?" question can keep a tablet open that nobody is at
 * (useLeaveGuard); somebody who taps Switch person still gets the question for work that is not saved. `page` is
 * what the next person should find open, when it isn't the page on the screen.
 */
export function useLock(): (how?: { byClock?: boolean; page?: string }) => void {
  const navigate = useNavigate();
  const router = useRouter();
  const staff = useStaff();
  const person = staff?.person ?? null;
  return React.useCallback(
    ({ byClock = false, page = router.state.location.href } = {}) => {
      rememberPage(person, page);
      if (byClock) setLockWanted(true);
      forgetShellSession();
      void navigate({ to: '/lock', replace: true });
    },
    [navigate, router, person],
  );
}

/**
 * Locks a team device nobody touches: 2 minutes on a shared tablet, 30 on someone's own phone. Not while offline,
 * because then nobody could open it again, and a little later while somebody waits for a yes (holdLock).
 */
export function useAutoLock(teamDevice: boolean): void {
  const lock = useLock();
  const kind = useStaff()?.device.kind;
  const minutes = !teamDevice
    ? null
    : kind
      ? LOCK_AFTER_MINUTES[kind]
      : OWNER_ON_TEAM_DEVICE_MINUTES;
  React.useEffect(() => {
    if (minutes === null) return;
    let last = Date.now();
    const over = () => navigator.onLine && Date.now() - last > lockAfter(minutes) * 60_000;
    const check = () => {
      if (over()) lock({ byClock: true });
    };
    // The first tap on a tablet that was asleep must not count as somebody being here all along.
    const touched = () => {
      if (over()) lock({ byClock: true });
      else last = Date.now();
    };
    const timer = window.setInterval(check, CHECK_MS);
    const passive = { capture: true, passive: true } as const;
    window.addEventListener('pointerdown', touched, passive);
    window.addEventListener('keydown', touched, passive);
    window.addEventListener('scroll', touched, passive);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pointerdown', touched, passive);
      window.removeEventListener('keydown', touched, passive);
      window.removeEventListener('scroll', touched, passive);
      document.removeEventListener('visibilitychange', check);
    };
  }, [minutes, lock]);
}
