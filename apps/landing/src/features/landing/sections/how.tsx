import type { ReactNode } from 'react';
import { landingWords } from '@smartapp/core/plan-words.js';
import { links } from '../links';
import { CLIPS } from '../media';
import { Clip } from '../parts/clip';
import { Picture } from '../parts/picture';
import { Road } from '../parts/road';
import { Screen } from '../parts/screen';
import { Section, Sub, Title } from '../parts/section';
import { StartLink } from '../parts/start-link';

const W = landingWords.road;
const S = landingWords.screens;
const cues = landingWords.cues;
const clip = landingWords.clip;

const shows: Record<keyof typeof W.stops, ReactNode> = {
  scan: (
    <figure className="relative w-full max-w-130 -land-tilt-2">
      <Picture
        file="poster_kanto"
        alt={S.poster}
        width={1400}
        height={933}
        sizes="(min-width: 768px) 520px, 80vw"
        className="border-8 border-land-white shadow-2xl"
      />
      <span aria-hidden="true" className="land-scan">
        <i className="motion-safe:animate-land-scan" />
      </span>
    </figure>
  ),
  order: (
    <div className="land-duo">
      <Screen file="s_cart" alt={S.cart} frame="land-phone" />
      <Clip clip={CLIPS.shop} label={S.shop} words={clip} frame="land-phone" />
    </div>
  ),
  paid: (
    <div className="land-mix">
      <Clip clip={CLIPS.pay} label={S.pay} lines={cues.pay} words={clip} frame="land-laptop" />
      <Clip clip={CLIPS.send} label={S.send} words={clip} frame="land-phone" />
    </div>
  ),
  cook: (
    <div className="land-mix">
      <Clip
        clip={CLIPS.orders}
        label={S.orders}
        lines={cues.orders}
        words={clip}
        frame="land-laptop"
      />
      <Clip clip={CLIPS.ordersPhone} label={S.ordersPhone} words={clip} frame="land-phone" />
    </div>
  ),
  stamp: (
    <div className="land-duo">
      <Screen file="s_full" alt={S.fullCard} frame="land-phone" />
      <Clip clip={CLIPS.stamps} label={S.stamps} words={clip} frame="land-phone" />
    </div>
  ),
  back: (
    <Clip
      clip={CLIPS.news}
      label={S.news}
      lines={cues.news}
      words={clip}
      frame="land-tablet"
      className="mx-auto max-w-87.5"
    />
  ),
};
// Stops whose laptop needs the whole width, and where the road goes round the devices on a wide screen.
const wide: ReadonlySet<string> = new Set(['paid', 'cook']);
const ways: Partial<Record<keyof typeof W.stops, 'start' | 'end'>> = {
  order: 'end',
  paid: 'end',
  cook: 'end',
  stamp: 'start',
};
const order = ['scan', 'order', 'paid', 'cook', 'stamp', 'back'] as const;

/** One order from the QR to the next visit, in six stops along a road. */
export function How({ trialDays }: { trialDays: number }) {
  return (
    <Section id="how" tone="land-fill-blue text-land-white">
      <Title strip={W.strip}>{W.title}</Title>
      <Sub>{W.line}</Sub>
      <div className="relative mt-8.5">
        <Road />
        <ol className="land-stops">
          {order.map((id, i) => {
            const stop = W.stops[id];
            return (
              <li key={id} data-wide={wide.has(id) || undefined}>
                {ways[id] === 'start' ? <i data-way="start" aria-hidden="true" /> : null}
                <b data-pin aria-hidden="true" className="land-head">
                  {i + 1}
                </b>
                <div data-say>
                  <b className="mb-3 land-time">{stop.time}</b>
                  <h3>
                    <span className="block land-title land-size-7">{stop.title}</span>{' '}
                    <span className="mt-1 mb-3 ml-1 block -land-tilt-2 land-hand land-size-3 text-land-yellow">
                      {stop.hand}
                    </span>
                  </h3>
                  <p className="max-w-112 text-lg/relaxed">{stop.line}</p>
                </div>
                <div data-show>{shows[id]}</div>
                {ways[id] === 'end' ? <i data-way="end" aria-hidden="true" /> : null}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-15 flex flex-wrap items-center justify-center gap-x-8.5 gap-y-3.5 text-center lg:mt-25">
        <p className="land-hand land-size-4 text-land-yellow">{W.again}</p>
        <StartLink href={links.start} look="yellow">
          {landingWords.start(trialDays)}
        </StartLink>
      </div>
    </Section>
  );
}
