'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { useReducedMotion } from '@smartapp/ui/hooks/use-reduced-motion';

// ReUI Scrollspy notes (docs/components.md): with the page as its target it reads the first
// scroll-area viewport anywhere in the document, so the Menu page has no ScrollArea. It measures
// sections by offsetTop, so a section's offsetParent must be <body> (no positioned wrapper).

export interface MenuSpy {
  target: RefObject<Document | null>;
  // Height covered by the top bar and the sticky menu bar, plus a gap.
  offset: number;
  smooth: boolean;
}

export function sectionId(categoryId: string): string {
  return `cat-${categoryId}`;
}

/** Scrolls a chip row (x) or the rail (y) just enough to show the active category. */
export function keepInView(container: HTMLElement | null, id: string, axis: 'x' | 'y'): void {
  if (!container) return;
  const anchor = container.querySelector(`[data-scrollspy-anchor="${CSS.escape(id)}"]`);
  if (!(anchor instanceof HTMLElement)) return;
  const box = container.getBoundingClientRect();
  const item = anchor.getBoundingClientRect();
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const behavior = smooth ? 'smooth' : 'auto';
  if (axis === 'x') {
    const delta = item.left - box.left - (box.width - item.width) / 2;
    container.scrollBy({ left: delta, behavior });
  } else if (item.top < box.top || item.bottom > box.bottom) {
    container.scrollBy({ top: item.top - box.top - (box.height - item.height) / 2, behavior });
  }
}

const ANCHOR = 'data-scrollspy-anchor';

function lightAnchor(container: HTMLElement | null, id: string): void {
  container?.querySelectorAll(`[${ANCHOR}]`).forEach((anchor) => {
    if (anchor.getAttribute(ANCHOR) === id) anchor.setAttribute('data-active', 'true');
    else anchor.removeAttribute('data-active');
  });
}

/**
 * The section really under the bar. The installed Scrollspy lights the last category whenever the page
 * reaches its end; a short last category then lit up while the one before still filled the screen (T158).
 * At the end, the last one lights only once its heading is in the top half of the screen.
 */
function sectionUnderBar(reported: string, anchors: readonly string[], offset: number): string {
  const last = anchors[anchors.length - 1];
  if (reported !== last) return reported;
  const lastTop = document.getElementById(last)?.getBoundingClientRect().top ?? 0;
  if (lastTop <= window.innerHeight / 2) return reported;
  let under = anchors[0] ?? reported;
  for (const id of anchors) {
    const top = document.getElementById(id)?.getBoundingClientRect().top;
    if (top !== undefined && top <= offset + 1) under = id;
  }
  return under;
}

/**
 * Follows the spy for the chip row (x) or the rail (y), T158: a tapped category stays lit while the page
 * scrolls to it (the spy used to light every category on the way, and the row slid back and forth), and the
 * row moves only when the lit category changes. A finger or wheel on the page lets the spy lead again.
 */
export function useSpyFollow(
  container: RefObject<HTMLElement | null>,
  axis: 'x' | 'y',
  offset: number,
): { onUpdate: (id: string) => void; onClickCapture: (event: MouseEvent<HTMLElement>) => void } {
  const lit = useRef<string | null>(null);
  const held = useRef<string | null>(null);

  const show = useCallback(
    (id: string) => {
      lightAnchor(container.current, id);
      if (lit.current === id) return;
      lit.current = id;
      keepInView(container.current, id, axis);
    },
    [container, axis],
  );

  const onUpdate = useCallback(
    (reported: string) => {
      if (held.current) {
        show(held.current);
        return;
      }
      const anchors = Array.from(
        container.current?.querySelectorAll(`[${ANCHOR}]`) ?? [],
        (a) => a.getAttribute(ANCHOR) ?? '',
      );
      show(sectionUnderBar(reported, anchors, offset));
    },
    [container, offset, show],
  );

  const onClickCapture = useCallback((event: MouseEvent<HTMLElement>) => {
    if (!(event.target instanceof Element)) return;
    const id = event.target.closest(`[${ANCHOR}]`)?.getAttribute(ANCHOR);
    if (!id) return;
    held.current = id;
    let timer = 0;
    const release = () => {
      held.current = null;
      window.clearTimeout(timer);
      window.removeEventListener('scrollend', release);
      window.removeEventListener('touchstart', release);
      window.removeEventListener('wheel', release);
    };
    // Browsers without scrollend let go after the longest smooth scroll.
    timer = window.setTimeout(release, 1500);
    window.addEventListener('scrollend', release, { once: true });
    window.addEventListener('touchstart', release, { once: true, passive: true });
    window.addEventListener('wheel', release, { once: true, passive: true });
  }, []);

  return { onUpdate, onClickCapture };
}

/**
 * The page as the spy's target and the offset under the sticky bars, measured from the bar
 * itself (its sticky top plus its height), so the safe area and both layouts are covered.
 */
export function useMenuSpy(bar: RefObject<HTMLElement | null>): {
  spy: MenuSpy | null;
  jumpTo: (categoryId: string, smooth: boolean) => boolean;
} {
  const target = useRef<Document | null>(null);
  const [offset, setOffset] = useState(0);
  const reduced = useReducedMotion();

  // Read fresh each time: the bar grows when the chips come back after a search.
  const measure = useCallback(() => {
    const element = bar.current;
    if (!element) return 0;
    return Math.round(Number.parseFloat(getComputedStyle(element).top) + element.offsetHeight + 16);
  }, [bar]);

  useEffect(() => {
    target.current = document;
    const element = bar.current;
    if (!element) return;
    const update = () => setOffset(measure());
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [bar, measure]);

  const jumpTo = useCallback(
    (categoryId: string, smooth: boolean) => {
      const section = document.getElementById(sectionId(categoryId));
      if (!section) return false;
      const top = section.getBoundingClientRect().top + window.scrollY - measure();
      window.scrollTo({ top, behavior: smooth && !reduced ? 'smooth' : 'auto' });
      return true;
    },
    [measure, reduced],
  );

  return { spy: offset > 0 ? { target, offset, smooth: !reduced } : null, jumpTo };
}
