import type { Metadata } from 'next';
import { landingWords, starterPrices, type StarterPrices } from '@smartapp/core/plan-words.js';
import { platformJsonLd, platformTags } from '@smartapp/core/seo.js';
import { JsonLd } from '@smartapp/ui/compositions/json-ld';
import { landingUrl } from '@/env';
import { readTrialDays } from '@/plan-offer';
import { LandingScreen } from '@/features/landing/landing-screen';

const SHARE_PICTURE = '/smart-app-ph.png';

// Static, built again at most every hour (T261): the free trial days come from Super Admin › Setup, and the
// read is cached with the page. When NestJS does not answer, the page says PLAN_TRIAL_DAYS and still builds.
export const revalidate = 3600;

async function readPrices(): Promise<StarterPrices> {
  return starterPrices(await readTrialDays());
}

export async function generateMetadata(): Promise<Metadata> {
  const prices = await readPrices();
  return platformTags({
    title: landingWords.metaTitle,
    description: landingWords.metaDescription(prices.monthly, prices.trialDays),
    url: `${landingUrl}/`,
    picture: SHARE_PICTURE,
  });
}

/** The landing page (T214): every word, price and answer is in the HTML. */
export default async function LandingPage() {
  const prices = await readPrices();
  return (
    <>
      <JsonLd data={platformJsonLd(landingUrl, `${landingUrl}${SHARE_PICTURE}`)} />
      <LandingScreen prices={prices} />
    </>
  );
}
