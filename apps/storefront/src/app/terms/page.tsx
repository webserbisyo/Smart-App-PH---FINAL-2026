import type { Metadata } from 'next';
import { legalWords } from '@smartapp/core/legal-words.js';
import { PlatformLegal } from '@/features/legal/components/platform-legal';
import { platformMeta } from '@/features/seo/platform-meta';
import { getTrialDays } from '@/server/shop-read';

// Smart App PH's own Terms of service for shop owners (T165). Static: the same text for everyone.
export const metadata: Metadata = platformMeta({
  title: `${legalWords.terms.title} · Smart App PH`,
  description: legalWords.terms.metaDescription,
  path: '/terms',
});

export default async function PlatformTermsPage() {
  return <PlatformLegal page="terms" trialDays={await getTrialDays()} />;
}
