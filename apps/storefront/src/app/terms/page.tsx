import type { Metadata } from 'next';
import { legalWords } from '@smartapp/core/legal-words.js';
import { PlatformLegal } from '@/features/legal/components/platform-legal';

// Smart App PH's own Terms of service for shop owners (T165). Static: the same text for everyone.
export const metadata: Metadata = {
  title: `${legalWords.terms.title} · Smart App PH`,
  description: legalWords.terms.metaDescription,
};

export default function PlatformTermsPage() {
  return <PlatformLegal page="terms" />;
}
