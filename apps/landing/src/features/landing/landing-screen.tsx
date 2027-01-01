import { landingWords, type StarterPrices } from '@smartapp/core/plan-words.js';
import { links } from './links';
import { PhoneBar } from './parts/phone-bar';
import { StartLink } from './parts/start-link';
import { All } from './sections/all';
import { Benefits } from './sections/benefits';
import { Counter } from './sections/counter';
import { Days } from './sections/days';
import { End, Footer } from './sections/end';
import { Header } from './sections/header';
import { Hero, HERO_START_ID } from './sections/hero';
import { How } from './sections/how';
import { Oras } from './sections/oras';
import { Pera } from './sections/pera';
import { Price } from './sections/price';
import { Questions } from './sections/questions';
import { Samples } from './sections/samples';
import { Stamps } from './sections/stamps';

/** The landing page, top to bottom (T214). Drawn on the server; only the parts that move or answer run in the browser. */
export function LandingScreen({ prices }: { prices: StarterPrices }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-40 bg-land-ink p-4 font-bold text-land-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {landingWords.skip}
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero prices={prices} />
        <How trialDays={prices.trialDays} />
        <Counter />
        <Benefits />
        <Pera />
        <Stamps />
        <Oras />
        <Samples />
        <All />
        <Days prices={prices} />
        <Price prices={prices} />
        <Questions trialDays={prices.trialDays} />
        <End trialDays={prices.trialDays} />
      </main>
      <Footer />
      <PhoneBar watchId={HERO_START_ID}>
        <p className="flex-1 leading-tight font-extrabold">
          {landingWords.bar.title}
          <small className="block text-sm font-medium">
            {landingWords.bar.line(prices.monthly, prices.trialDays)}
          </small>
        </p>
        <StartLink href={links.start} size="sm">
          {landingWords.nav.start}
        </StartLink>
      </PhoneBar>
    </>
  );
}
