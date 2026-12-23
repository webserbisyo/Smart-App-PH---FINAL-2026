import type { Metadata } from 'next';
import { seoWords } from '@smartapp/core/seo.js';
import { platformUrl } from './site';

/** The landing page's link preview picture (app/smart-app-ph.png). */
export const PLATFORM_SHARE_PICTURE = '/smart-app-ph.png';

/**
 * A platform page's search and link preview tags (T213): its canonical link on shop.webserbisyo.com, the
 * share picture (the landing page's unless the page has its own) and the large X card.
 */
export function platformMeta(page: {
  title: string;
  description: string;
  path: string;
  picture?: string;
}): Pick<Metadata, 'title' | 'description' | 'alternates' | 'openGraph' | 'twitter'> {
  const url = platformUrl(page.path);
  const picture = page.picture ?? PLATFORM_SHARE_PICTURE;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'en_PH',
      siteName: seoWords.platformName,
      url,
      title: page.title,
      description: page.description,
      images: [picture],
    },
    twitter: {
      card: 'summary_large_image',
      title: page.title,
      description: page.description,
      images: [picture],
    },
  };
}
