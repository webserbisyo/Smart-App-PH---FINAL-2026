import type { Metadata } from 'next';
import type { PublicShop } from '@smartapp/core';
import { sharePictureUrl } from '@/features/install/shop-icons';
import { isIndexableShop, shopUrl } from './site';

/**
 * A shop page's link preview and search tags (T213): the share picture for every shop (a real shop's is
 * drawn), the large X card, and on an indexed shop the canonical link to its own address. Next replaces a
 * parent's openGraph with a page's, so each page passes its whole set.
 */
export function shopShareMeta(
  slug: string,
  shop: PublicShop,
  page: { title: string; description: string; path: string; canonical?: boolean },
): Pick<Metadata, 'openGraph' | 'twitter' | 'alternates'> {
  const { info, look } = shop.storefront;
  const picture = sharePictureUrl(slug, look, info.name, info.tagline, info.logo);
  // The layout's set reaches private pages too, so only a page that names itself gets the canonical link.
  const indexed = (page.canonical ?? true) && isIndexableShop(shop);
  const url = shopUrl(shop.storefront.movedTo ?? slug, page.path);
  return {
    openGraph: {
      type: 'website',
      locale: 'en_PH',
      siteName: info.name,
      title: page.title,
      description: page.description,
      images: [picture],
      ...(indexed ? { url } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: page.title,
      description: page.description,
      images: [picture],
    },
    ...(indexed ? { alternates: { canonical: url } } : {}),
  };
}
