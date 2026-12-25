'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from '@smartapp/ui/lib/utils';
import { usePlaying } from '../stage';
import { Picture } from './picture';
import { PlayButton } from './play-button';

export interface ShopScreen {
  file: string;
  label: string;
  alt: string;
  /** Where the finger taps to open the next screen, in percent. */
  tap?: { x: number; y: number } | undefined;
}
export interface ShopTab {
  slug: string;
  name: string;
  kind: string;
  /** The section's colour while this shop shows. */
  tone: string;
  logo: string;
  /** What flies in beside the owner's screen: the shop's own product. */
  product: { file: string; width: number; height: number };
  screens: readonly ShopScreen[];
  screensLabel: string;
  /** The owner side from the server: two short notes, the owner's screen, and the links. */
  notes: ReactNode;
  owner: ReactNode;
  links: ReactNode;
}

const STEP_MS = 2300;

/** Five sample shops that show themselves one screen at a time; a tap takes over (T214). */
export function ShopTabs({
  shops,
  words,
  heading,
}: {
  shops: readonly ShopTab[];
  words: { group: string; play: string; pause: string };
  heading: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ shop: 0, screen: 0 });
  const { playing, on, calm, toggle, stop } = usePlaying(stage, { part: 0.3 });

  const openShop = useCallback((shop: number) => {
    setAt({ shop, screen: 0 });
    // On a phone the shops are one row that slides: bring the open one into view, without moving the page.
    const button = row.current?.children[shop];
    if (
      row.current &&
      button instanceof HTMLElement &&
      row.current.scrollWidth > row.current.clientWidth
    ) {
      row.current.scrollTo({ left: button.offsetLeft - 20, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setTimeout(() => {
      const count = shops[at.shop]?.screens.length ?? 0;
      if (at.screen + 1 < count) setAt({ shop: at.shop, screen: at.screen + 1 });
      else openShop((at.shop + 1) % shops.length);
    }, STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, at, shops, openShop]);

  return (
    <div className={cn('land-paper land-pad text-land-white', shops[at.shop]?.tone)}>
      <i aria-hidden="true" className="land-torn" />
      <div className="land-wrap">
        <div className="flex items-end justify-between gap-5">
          {heading}
          <PlayButton on={on} play={words.play} pause={words.pause} onClick={toggle} />
        </div>
        <div
          ref={row}
          role="group"
          aria-label={words.group}
          className="relative mt-7 mb-9 scrollbar-none flex gap-2.5 overflow-x-auto py-2 lg:grid lg:grid-cols-5 lg:overflow-visible"
        >
          {shops.map((shop, i) => (
            <button
              key={shop.slug}
              type="button"
              aria-pressed={at.shop === i}
              onClick={() => openShop(i)}
              className={cn(
                'flex min-h-17 w-46 flex-none items-center gap-2.5 px-2.75 py-2 text-left text-sm font-semibold transition-transform duration-base lg:w-auto',
                at.shop === i
                  ? '-rotate-1 bg-land-paper text-land-ink land-scrap'
                  : 'bg-land-ink/20',
              )}
            >
              <img
                src={shop.logo}
                alt=""
                width={96}
                height={96}
                loading="lazy"
                decoding="async"
                className="size-11.5 flex-none rounded-full border-2 border-land-white"
              />
              <span className="leading-tight">
                <b className="block text-base font-extrabold">{shop.name}</b>
                {shop.kind}
              </span>
            </button>
          ))}
        </div>
        <div ref={stage}>
          {shops.map((shop, i) => {
            const open = at.shop === i;
            const screen = open ? at.screen : 0;
            const tap = shop.screens[screen]?.tap;
            return (
              <div
                key={shop.slug}
                hidden={!open}
                className={cn(
                  'land-cols-shop items-center gap-x-19 gap-y-8.5 motion-safe:animate-land-in',
                  open && 'grid',
                )}
              >
                <div>
                  <figure className="land-device land-phone mx-auto max-w-62 md:max-w-none">
                    <div data-frame>
                      <div data-screen>
                        {shop.screens.map(({ file, alt }, s) => (
                          <Picture
                            key={file}
                            file={file}
                            alt={alt}
                            width={560}
                            height={1217}
                            className={cn(
                              'transition-opacity duration-slow',
                              s === screen ? 'opacity-100' : 'opacity-0',
                            )}
                          />
                        ))}
                        {tap && open && on && !calm ? (
                          <i
                            key={screen}
                            aria-hidden="true"
                            style={cssVars({ '--tap-x': `${tap.x}%`, '--tap-y': `${tap.y}%` })}
                            className="land-tap animate-land-ring delay-900"
                          />
                        ) : null}
                      </div>
                    </div>
                  </figure>
                  <div
                    role="group"
                    aria-label={shop.screensLabel}
                    className="mt-4 flex justify-center gap-1.5"
                  >
                    {shop.screens.map(({ file, label }, s) => (
                      <button
                        key={file}
                        type="button"
                        aria-pressed={s === screen}
                        onClick={() => {
                          stop();
                          setAt({ shop: i, screen: s });
                        }}
                        className={cn(
                          'min-h-11 rounded-full border-2 px-3 text-sm font-bold',
                          s === screen
                            ? 'border-land-white bg-land-white text-land-ink'
                            : 'border-land-white/60',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid justify-items-start gap-5.5">
                  {shop.notes}
                  <div className="relative w-full">
                    {shop.owner}
                    <img
                      key={screen === shop.screens.length - 1 ? 'prize' : 'start'}
                      src={shop.product.file}
                      alt=""
                      width={shop.product.width}
                      height={shop.product.height}
                      loading="lazy"
                      decoding="async"
                      className="absolute -bottom-2 -left-3 z-4 h-auto w-1/5 motion-safe:animate-land-fly"
                    />
                  </div>
                  {shop.links}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
