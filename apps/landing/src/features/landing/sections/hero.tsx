import { CheckIcon } from 'lucide-react';
import { landingWords, type StarterPrices } from '@smartapp/core/plan-words.js';
import { links } from '../links';
import { HeroStage } from '../parts/hero-stage';
import { StartLink } from '../parts/start-link';
import { burger } from '../sample';

const W = landingWords.hero;

/** The phone bar shows once this row has left the screen. */
export const HERO_START_ID = 'hero-start';

/** First screen: what it is, one Start button, and one order going from a phone to the shop's laptop. */
export function Hero({ prices }: { prices: StarterPrices }) {
  return (
    <section className="land-paper overflow-hidden land-fill-red pt-6 pb-15 text-land-ink md:pt-8 lg:pt-11 lg:pb-22">
      <i aria-hidden="true" className="land-dots" />
      <div className="land-wrap land-hero">
        <div>
          <h1 className="land-title land-h1 text-land-white">
            {W.title} <span className="mt-1.5 land-strip">{W.strip}</span>
          </h1>
          <p className="mt-4 mb-4.5 max-w-155 text-lg/normal font-semibold md:mt-5 md:mb-5.5 xl:text-xl/normal">
            {W.lead}
          </p>
          <div id={HERO_START_ID} className="flex flex-wrap items-center gap-3.5">
            <StartLink href={links.start} className="w-full sm:w-auto">
              {landingWords.start(prices.trialDays)}
            </StartLink>
            <a
              href="#how"
              className="flex min-h-13.5 w-full items-center justify-center px-2 text-lg font-extrabold underline underline-offset-5 sm:w-auto"
            >
              {W.see}
            </a>
          </div>
          <ul className="mt-5.5 flex flex-wrap gap-x-4 gap-y-1.5 land-size-0 font-bold">
            {W.facts(prices.monthly).map((fact) => (
              <li key={fact} className="inline-flex items-center gap-1">
                <CheckIcon aria-hidden="true" className="size-4.5 stroke-4" />
                {fact}
              </li>
            ))}
          </ul>
        </div>
        <HeroStage
          words={{
            board: W.board,
            phone: W.phone,
            tapsAdd: W.tapsAdd,
            lands: W.lands,
            ...landingWords.clip,
          }}
          ticket={W.ticket(burger.name)}
          price={burger.priceText}
        />
      </div>
      <p className="land-wrap mt-5 text-sm font-semibold md:text-right">{W.note}</p>
    </section>
  );
}
