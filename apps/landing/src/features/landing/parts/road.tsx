'use client';

import { useEffect, useRef } from 'react';
import { setCssVars } from '@smartapp/ui/lib/css-vars';
import { mediaUrl } from '../media';
import { pointAt, roadPath, type Point } from '../road-line';
import { useCalm } from '../stage';

const SAMPLES = 160;
// The burger rolls at this part of the screen's height.
const EYE = 0.6;

/**
 * The road between the six stops and the burger that follows the scroll (T214). It measures the pins only when
 * the page changes size; a scroll reads nothing from the page and moves transforms only.
 */
export function Road() {
  const root = useRef<HTMLDivElement>(null);
  const all = useRef<SVGPathElement>(null);
  const done = useRef<SVGPathElement>(null);
  const calm = useCalm();

  useEffect(() => {
    const road = root.current;
    const stops = road?.parentElement;
    if (!road || !stops || !all.current || !done.current) return undefined;
    const allLine = all.current;
    const doneLine = done.current;
    const pins = [...stops.querySelectorAll('[data-pin]')];
    const marks = [...stops.querySelectorAll('[data-pin], [data-way]')];
    let top = 0;
    let screen = 0;
    let heights: number[] = [];
    let points: Point[] = [];
    let frame = 0;

    const move = () => {
      frame = 0;
      const y = calm ? Infinity : window.scrollY + screen * EYE - top;
      const { point, index } = pointAt(points, y);
      setCssVars(road, {
        '--done': `${point[1].toFixed(1)}px`,
        '--run-x': `${point[0].toFixed(1)}px`,
        '--run-turn': `${index * 9}deg`,
      });
      pins.forEach((pin, i) => pin.toggleAttribute('data-hit', y >= (heights[i] ?? 0) - 4));
    };
    const measure = () => {
      const box = stops.getBoundingClientRect();
      top = box.top + window.scrollY;
      screen = window.innerHeight;
      const middle = (mark: Element): Point => {
        const markBox = mark.getBoundingClientRect();
        return [
          Math.round(markBox.left + markBox.width / 2 - box.left),
          Math.round(markBox.top + markBox.height / 2 - box.top),
        ];
      };
      heights = pins.map((pin) => middle(pin)[1]);
      // A way point that is not shown at this size has no box.
      const shown = marks.filter((mark) => mark.getClientRects().length > 0);
      const middles = shown.map(middle);
      const ways = shown.flatMap((mark, i) => (mark.hasAttribute('data-way') ? [i] : []));
      const swing = window.innerWidth >= 864 ? Math.min(46, box.width * 0.045) : 9;
      const path = roadPath(middles, swing, new Set(ways));
      allLine.setAttribute('d', path);
      doneLine.setAttribute('d', path);
      const length = doneLine.getTotalLength();
      points = Array.from({ length: SAMPLES + 1 }, (_, i): Point => {
        const at = doneLine.getPointAtLength((length * i) / SAMPLES);
        return [at.x, at.y];
      });
      move();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(move);
    };
    // The body too: something above that grows moves the road down.
    const sizes = new ResizeObserver(measure);
    sizes.observe(stops);
    sizes.observe(document.body);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sizes.disconnect();
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [calm]);

  return (
    <div ref={root} aria-hidden="true" className="land-road">
      <svg>
        <path ref={all} data-line="all" />
      </svg>
      <div data-window>
        <div>
          <svg>
            <path ref={done} data-line="done" />
          </svg>
        </div>
      </div>
      <img
        data-runner
        src={mediaUrl('c-hero_burger.webp')}
        alt=""
        width={360}
        height={345}
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
