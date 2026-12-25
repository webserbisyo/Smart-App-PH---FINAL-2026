import type { Metadata } from 'next';
import { platformTags } from '@smartapp/core/seo.js';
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
  return platformTags({
    title: page.title,
    description: page.description,
    url: platformUrl(page.path),
    picture: page.picture ?? PLATFORM_SHARE_PICTURE,
  });
}
