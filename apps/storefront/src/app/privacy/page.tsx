import type { Metadata } from 'next';
import { legalWords } from '@smartapp/core/legal-words.js';
import { PlatformLegal } from '@/features/legal/components/platform-legal';
import { platformMeta } from '@/features/seo/platform-meta';

// Smart App PH's own Privacy notice for shop owners (T165). Static: the same text for everyone.
export const metadata: Metadata = platformMeta({
  title: `${legalWords.privacy.title} · Smart App PH`,
  description: legalWords.privacy.metaDescription,
  path: '/privacy',
});

export default function PlatformPrivacyPage() {
  return <PlatformLegal page="privacy" />;
}
