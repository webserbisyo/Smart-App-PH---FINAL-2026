import type { Metadata } from 'next';
import { starterPrices } from '@smartapp/core/plan-words.js';
import { platformJsonLd, seoWords } from '@smartapp/core/seo.js';
import { PlansScreen } from '@/features/plans/plans-screen';
import { JsonLd } from '@/features/seo/json-ld';
import { PLATFORM_SHARE_PICTURE, platformMeta } from '@/features/seo/platform-meta';
import { LIVE_SITE_URL, platformUrl } from '@/features/seo/site';
import { getTrialDays } from '@/server/shop-read';

// The landing page (T184) at the platform's own root (T213): before, `/` sent a temporary redirect to
// /plans, so the address people link to most passed on nothing. /plans now redirects here for good. A shop's
// own address never reaches this page (proxy.ts rewrites it). Prices come from the plan catalog, the trial days from Setup.
// The free trial days come from Super Admin › Setup (T261), kept up to an hour.
export async function generateMetadata(): Promise<Metadata> {
  const prices = starterPrices(await getTrialDays());
  return platformMeta({
    title: seoWords.landingTitle,
    description: seoWords.landingDescription(prices.monthly, prices.trialDays),
    path: '/',
  });
}

export default async function PlatformPage() {
  const trialDays = await getTrialDays();
  return (
    <>
      <JsonLd data={platformJsonLd(LIVE_SITE_URL, platformUrl(PLATFORM_SHARE_PICTURE))} />
      <PlansScreen trialDays={trialDays} />
    </>
  );
}
