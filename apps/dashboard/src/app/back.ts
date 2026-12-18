import * as React from 'react';
import type { MouseEvent } from 'react';
import { useCanGoBack, useRouter } from '@tanstack/react-router';

// The path of the page before this one, kept by the router (see router.tsx).
let previousPath: string | null = null;

export function rememberPreviousPath(path: string): void {
  previousPath = path;
}

/**
 * Click handler for a sub-page's Back button and breadcrumb (decision T47). When the page before was
 * under the same parent (another Menu tab, or the list with its search and scroll), it goes back in
 * history so that page comes back as the owner left it. Otherwise the link opens the parent as usual.
 */
export function useBackToParent(parentTo: string | undefined) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (event: MouseEvent) => {
    if (!parentTo || !canGoBack || previousPath === null) return;
    if (previousPath !== parentTo && !previousPath.startsWith(`${parentTo}/`)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    router.history.back();
  };
}

// A page with its own steps (New order, T185) can take the phone header's back arrow for one step back.
let stepBack: (() => boolean) | null = null;

/**
 * While the page is open, the phone header's back arrow first asks `back`: it returns true when it moved
 * one step back, so the arrow does nothing else; false lets the arrow leave the page as usual.
 */
export function useStepBack(back: () => boolean): void {
  const latest = React.useRef(back);
  React.useEffect(() => {
    latest.current = back;
  });
  React.useEffect(() => {
    const run = () => latest.current();
    stepBack = run;
    return () => {
      if (stepBack === run) stepBack = null;
    };
  }, []);
}

/** The phone header's back arrow: one step back on a page with steps, else back to the parent. */
export function usePhoneBack(parentTo: string | undefined) {
  const toParent = useBackToParent(parentTo);
  return (event: MouseEvent) => {
    if (stepBack?.()) {
      event.preventDefault();
      return;
    }
    toParent(event);
  };
}
