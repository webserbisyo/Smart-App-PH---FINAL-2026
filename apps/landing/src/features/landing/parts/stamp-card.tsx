'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { formatPeso } from '@smartapp/core/rules/money.js';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from '@smartapp/ui/lib/utils';
import { usePlaying } from '../stage';
import { Picture } from './picture';
import { PlayButton } from './play-button';

const COLUMNS = 4;
const COUNT_MS = 380;
const CONFETTI = [
  'bg-land-red',
  'bg-land-blue',
  'bg-land-yellow',
  'bg-land-mint',
  'bg-land-ink',
  'bg-land-white',
];
const PIECES = Array.from({ length: 12 }, (_, i) => ({
  look: CONFETTI[i % CONFETTI.length],
  vars: {
    '--x': `${Math.round(Math.cos(i * 0.524) * 170)}px`,
    '--y': `${Math.round(Math.sin(i * 0.524) * 130 - 40)}px`,
    '--delay': `${(i % 3) * 60}ms`,
  },
}));

export interface StampCardWords {
  card: string;
  free: string;
  play: string;
  pause: string;
  prize: string;
  none: string;
  welcome: string;
  full: string;
  /** One line per number of stamps, from 1 on: `soFar[1]` has 1 stamp. */
  soFar: readonly string[];
  stamps: readonly string[];
}

/** Sales behind the card: the first stamp is a gift, every one after it is a paid order. */
export const salesOf = (stamps: number, minOrder: number) => Math.max(0, stamps - 1) * minOrder;

/** Counts a number up or down to its new value; jumps there when nothing moves. */
function useCount(value: number, moving: boolean): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (!moving || start === value) return undefined;
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const part = Math.min(1, Math.max(0, (now - began) / COUNT_MS));
      // Whole pesos on the way: no centavos flashing past.
      setShown(part < 1 ? Math.round((start + (value - start) * part) / 100) * 100 : value);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, moving]);
  return moving ? shown : value;
}

/** One stamp card filling up by itself, with what the shop sold on the way (T214). */
export function StampCard({
  words,
  needed,
  minOrder,
  phone,
}: {
  words: StampCardWords;
  needed: number;
  minOrder: number;
  phone: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);
  const { playing, on, calm, toggle, stop } = usePlaying(card, { part: 0.3 });
  // Nothing yet: a card on its way, or a full one for a person who asked for less motion.
  const [stamps, setStamps] = useState<number | null>(null);
  const [pressing, setPressing] = useState(false);
  const [out, setOut] = useState(false);

  const press = useCallback(() => {
    setPressing(false);
    setStamps((count) => Math.min(needed, (count ?? 0) + 1));
  }, [needed]);

  // One step at a time: wait, press the stamp, count; when the card is full it leaves and a new one comes.
  useEffect(() => {
    if (!playing) return undefined;
    const timers: number[] = [];
    const later = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    if (stamps === null) {
      later(0, () => setStamps(0));
    } else if (stamps >= needed) {
      later(4600, () => setOut(true));
      later(5050, () => {
        setStamps(0);
        setOut(false);
      });
    } else {
      const wait = stamps === 0 ? 800 : stamps === 1 ? 1400 : 860;
      later(wait, () => setPressing(true));
      later(wait + 200, press);
    }
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      setPressing(false);
      setOut(false);
    };
  }, [playing, stamps, needed, press]);

  const shown = stamps ?? (calm ? needed : 3);
  const full = shown === needed;
  const sales = useCount(salesOf(shown, minOrder), playing);
  const next = Math.min(shown, needed - 1);
  const line = full
    ? words.full
    : shown === 0
      ? words.none
      : shown === 1 && playing
        ? words.welcome
        : words.soFar[shown];
  return (
    <div className="land-cols-stamps mt-7.5 grid items-center gap-x-15 gap-y-10">
      <div
        ref={card}
        className={cn(
          'relative rotate-1 border-2 border-land-ink bg-land-white p-3 pb-4 shadow-xl transition duration-slow',
          out && '-translate-x-1/7 -rotate-6 opacity-0',
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="land-head land-size-3 uppercase">{words.card}</h3>
          <PlayButton on={on} play={words.play} pause={words.pause} onClick={toggle} />
        </div>
        <div className="land-stamp-grid mt-4 land-head">
          {words.stamps.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              aria-pressed={i < shown}
              data-on={i < shown}
              data-free={i === 0 || undefined}
              onClick={() => {
                stop();
                setStamps(shown === i + 1 ? i : i + 1);
              }}
              className={i < shown ? 'motion-safe:animate-land-thump' : undefined}
            >
              {i === 0 ? words.free : i}
            </button>
          ))}
          {on && !calm ? (
            <span
              data-stamper
              aria-hidden="true"
              style={cssVars({
                '--col': next % COLUMNS,
                '--row': Math.floor(next / COLUMNS),
              })}
            >
              <svg
                viewBox="0 0 70 96"
                className={cn(
                  'fill-land-red stroke-land-ink stroke-3',
                  pressing && 'animate-land-press',
                )}
              >
                <circle cx="35" cy="17" r="15" />
                <path d="M27 30h16l3 28H24z" strokeLinejoin="round" />
                <rect x="8" y="56" width="54" height="20" rx="6" />
                <rect x="12" y="77" width="46" height="10" rx="3" className="fill-land-ink" />
              </svg>
            </span>
          ) : null}
        </div>
        <ul aria-hidden="true" className="mt-4.5 flex gap-1.25">
          {words.stamps.slice(1).map((label, i) => (
            <li
              key={label}
              className={cn(
                'flex-1 land-stub text-center text-xs font-extrabold',
                i < shown - 1 ? 'motion-safe:animate-land-slip' : 'opacity-30',
              )}
            >
              {formatPeso(minOrder)}
            </li>
          ))}
        </ul>
      </div>
      {phone}
      <div className="relative grid grid-cols-3 items-center gap-x-6 lg:block">
        <Picture
          file="hero_burger"
          alt={words.prize}
          width={720}
          height={691}
          className={cn(
            'h-auto w-full transition duration-slow lg:w-57',
            full ? 'motion-safe:animate-land-win' : 'scale-75 opacity-35 grayscale',
          )}
        />
        <div className="col-span-2">
          <b className="block land-title land-size-7">{formatPeso(sales)}</b>
          <p className="mt-2 text-lg leading-snug font-semibold lg:min-h-24">{line}</p>
        </div>
        {full && !calm
          ? PIECES.map(({ look, vars }) => (
              <i
                key={`${vars['--x']}${vars['--y']}`}
                aria-hidden="true"
                style={cssVars(vars)}
                className={cn('land-confetti animate-land-confetti', look)}
              />
            ))
          : null}
      </div>
    </div>
  );
}
