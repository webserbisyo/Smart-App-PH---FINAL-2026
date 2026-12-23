'use client';

import { useEffect } from 'react';

/**
 * Marks on <html> that say what is on screen, so the one stylesheet can place toasts and the Preview pill
 * (T171). They replace `body:has(...)` rules: with those, Chrome re-checked the whole page on every change,
 * which cost about a third of the time to open a sheet on a phone. A part that shows calls useRootMark (or
 * renders <RootMark>), and globals.css reads `:root[data-mark-<name>]`.
 */
export type RootMarkName =
  // A drawer or sheet is open (toasts drop in at the top on phones; the Preview pill steps aside).
  | 'sheet'
  // The dashboard's bulk action bar is open (toasts drop in at the top on phones).
  | 'bulk-bar'
  // The photo library's picked bar takes the dock's place on a phone (T202).
  | 'pick-bar'
  // A dock sits at the bottom with the keyboard closed (toasts and the Preview pill sit above it).
  | 'dock'
  // The dashboard account menu is open (the Preview pill steps aside).
  | 'menu'
  // The dashboard side nav is shown, and open wide (the Preview pill sits past it).
  | 'rail'
  | 'rail-open'
  // New order's step bar replaces the dock on a phone (the Preview pill sits above it).
  | 'step-bar';

// Two parts can hold the same mark (a sheet over a sheet), so each mark counts its holders.
const holders: Partial<Record<RootMarkName, number>> = {};

function hold(mark: RootMarkName, change: 1 | -1): void {
  const count = Math.max(0, (holders[mark] ?? 0) + change);
  holders[mark] = count;
  const attribute = `data-mark-${mark}`;
  if (count > 0) document.documentElement.setAttribute(attribute, '');
  else document.documentElement.removeAttribute(attribute);
}

/** Holds a mark on <html> while this part is shown and `on` is true. */
export function useRootMark(mark: RootMarkName, on = true): void {
  useEffect(() => {
    if (!on) return;
    hold(mark, 1);
    return () => hold(mark, -1);
  }, [mark, on]);
}

/** The same as a part to drop inside installed content (a drawer's or sheet's body). */
export function RootMark({ mark, on = true }: { mark: RootMarkName; on?: boolean }): null {
  useRootMark(mark, on);
  return null;
}
