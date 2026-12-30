import type { Metadata } from 'next';
import { landingWords, starterPrices } from '@smartapp/core/plan-words.js';
import { platformJsonLd, platformTags } from '@smartapp/core/seo.js';
import { JsonLd } from '@smartapp/ui/compositions/json-ld';
import { landingUrl } from '@/env';
import { LandingScreen } from '@/features/landing/landing-screen';

const prices = starterPrices();
const SHARE_PICTURE = '/smart-app-ph.png';

export const metadata: Metadata = platformTags({
  title: landingWords.metaTitle,
  description: landingWords.metaDescription(prices.monthly, prices.trialDays),
  url: `${landingUrl}/`,
  picture: SHARE_PICTURE,
});

/** The landing page (T214). Static: every word, price and answer is in the HTML. */
export default function LandingPage() {
  return (
    <>
      <JsonLd data={platformJsonLd(landingUrl, `${landingUrl}${SHARE_PICTURE}`)} />
      <LandingScreen />
    </>
  );
}
