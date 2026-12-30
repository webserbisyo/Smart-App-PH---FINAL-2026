'use client';

import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

// Nothing plays when nobody is looking (T214). Every clip and loop on the page asks this one file whether it is
// on stage: on screen, in the tab the person is looking at. One IntersectionObserver serves them all.

interface Watcher {
  /** How much of the element must show, 0 to 1. */
  part: number;
  tell: (on: boolean) => void;
}
interface Watched {
  ratio: number;
  watchers: Set<Watcher>;
}

const PARTS = [0, 0.01, 0.3, 0.6];
const watched = new Map<Element, Watched>();
let observer: IntersectionObserver | null = null;

function tellAll({ ratio, watchers }: Watched): void {
  for (const { part, tell } of watchers) tell(!document.hidden && ratio > 0 && ratio >= part);
}

function getObserver(): IntersectionObserver {
  if (observer) return observer;
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const item = watched.get(entry.target);
        if (!item) continue;
        // Something taller than the screen counts by how much of the screen it fills.
        const screen = entry.rootBounds?.height ?? window.innerHeight;
        const filled = screen > 0 ? entry.intersectionRect.height / screen : 0;
        item.ratio = entry.isIntersecting ? Math.max(entry.intersectionRatio, filled) : 0;
        tellAll(item);
      }
    },
    { threshold: PARTS },
  );
  document.addEventListener('visibilitychange', () => watched.forEach(tellAll));
  return observer;
}

/** Calls `tell` when the element comes on stage or leaves it; returns the way to stop. */
export function watchStage(
  element: Element,
  part: number,
  tell: (on: boolean) => void,
): () => void {
  const watcher: Watcher = { part, tell };
  const item = watched.get(element);
  if (item) {
    item.watchers.add(watcher);
    tellAll(item);
  } else {
    watched.set(element, { ratio: 0, watchers: new Set([watcher]) });
    getObserver().observe(element);
  }
  return () => {
    const current = watched.get(element);
    if (!current) return;
    current.watchers.delete(watcher);
    if (current.watchers.size > 0) return;
    watched.delete(element);
    observer?.unobserve(element);
  };
}

/** Whether the element is on screen and the tab is in front. */
export function useOnStage(ref: RefObject<Element | null>, part = 0.01): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const element = ref.current;
    return element ? watchStage(element, part, setOn) : undefined;
  }, [ref, part]);
  return on;
}

const CALM = '(prefers-reduced-motion: reduce)';

function onCalmChange(tell: () => void): () => void {
  const query = window.matchMedia(CALM);
  query.addEventListener('change', tell);
  return () => query.removeEventListener('change', tell);
}

/** The person asked their device for less motion. */
export function useCalm(): boolean {
  return useSyncExternalStore(
    onCalmChange,
    () => window.matchMedia(CALM).matches,
    () => false,
  );
}

/** Save-Data is on, or the connection is slow: clips wait for a tap. Only some browsers can say. */
export function savesData(connection: unknown): boolean {
  if (typeof connection !== 'object' || connection === null) return false;
  if ('saveData' in connection && connection.saveData === true) return true;
  return (
    'effectiveType' in connection &&
    typeof connection.effectiveType === 'string' &&
    ['slow-2g', '2g', '3g'].includes(connection.effectiveType)
  );
}

const never = () => () => {};

function useSavesData(): boolean {
  return useSyncExternalStore(
    never,
    () => savesData(Reflect.get(navigator, 'connection')),
    () => false,
  );
}

/**
 * What the person wants: `auto` until they tap, then what they tapped. A clip they paused stays paused, also
 * after another tab or a scroll.
 */
export type Wish = 'auto' | 'play' | 'pause';

export function shouldPlay(wish: Wish, onStage: boolean, quiet: boolean): boolean {
  return onStage && (wish === 'play' || (wish === 'auto' && !quiet));
}

/** A play and pause button for something that moves, and whether it may move right now. */
export function usePlaying(ref: RefObject<Element | null>, { part = 0.01, clip = false } = {}) {
  const [wish, setWish] = useState<Wish>('auto');
  const onStage = useOnStage(ref, part);
  const calm = useCalm();
  const saves = useSavesData();
  const quiet = calm || (clip && saves);
  // What the button shows: "on" also while the thing waits off screen.
  const on = wish === 'play' || (wish === 'auto' && !quiet);
  const toggle = useCallback(() => setWish(on ? 'pause' : 'play'), [on]);
  const stop = useCallback(() => setWish('pause'), []);
  return { playing: shouldPlay(wish, onStage, quiet), on, calm, toggle, stop };
}

/** Loads a video the first time it may play, then plays or pauses it. */
export function runVideo(
  video: HTMLVideoElement,
  src: string,
  playing: boolean,
  onBlocked: () => void,
): void {
  if (!playing) {
    video.pause();
    return;
  }
  if (!video.getAttribute('src')) video.src = src;
  video.play().catch((error: unknown) => {
    // The browser said no (iPhone's Low Power Mode): show the play button. A pause that came first is fine.
    if (error instanceof DOMException && error.name === 'NotAllowedError') onBlocked();
  });
}
