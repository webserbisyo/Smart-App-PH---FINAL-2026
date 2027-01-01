import type { Metadata } from 'next';
import { samplesWords } from '@smartapp/core';
import { SamplesScreen } from '@/features/samples/samples-screen';
import { platformMeta } from '@/features/seo/platform-meta';
import { getTrialDays } from '@/server/shop-read';

// The Sample shops page (T109). Share previews use Kanto Smash's picture, the first sample shop.
export const metadata: Metadata = platformMeta({
  title: samplesWords.title,
  description: samplesWords.metaDescription,
  path: '/samples',
  picture: '/demo/kanto-smash/brand/og.jpg',
});

export default async function SamplesPage() {
  return <SamplesScreen trialDays={await getTrialDays()} />;
}
