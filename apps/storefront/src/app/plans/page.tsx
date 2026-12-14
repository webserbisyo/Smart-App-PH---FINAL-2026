import type { Metadata } from 'next';
import { planWords, starterPrices } from '@smartapp/core/plan-words.js';
import { PlansScreen } from '@/features/plans/plans-screen';

// The public Starter plan page (T168). Static: the same page for everyone, prices from the plan catalog.
const prices = starterPrices();
const description = planWords.metaDescription(prices.monthly, prices.trialDays);

export const metadata: Metadata = {
  title: planWords.metaTitle,
  description,
  openGraph: { title: planWords.metaTitle, description },
};

export default function PlansPage() {
  return <PlansScreen />;
}
