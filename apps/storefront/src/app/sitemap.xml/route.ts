import { appEnv } from '@/env';
import {
  isIndexableShop,
  isLiveHost,
  LIVE_SHOP_DOMAIN,
  platformUrl,
  shopUrl,
} from '@/features/seo/site';
import { shopOfHost } from '@/features/shell/shop-address';
import { getShop } from '@/server/shop-read';

// The platform pages people may find in search (the sample shops, Terms, Privacy). The landing
// page is webserbisyo.com's own (T262).
const PLATFORM_PATHS = ['/samples', '/terms', '/privacy'] as const;

function sitemap(urls: readonly string[]): Response {
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `  <url><loc>${url}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}

/**
 * One sitemap per live address (T213): a shop's own address lists its Home and menu, shop.webserbisyo.com
 * lists the platform pages. No "last changed" date: Google ignores one that isn't exact. Any other address
 * (staging, vercel.app, a laptop) has none.
 */
export async function GET(request: Request): Promise<Response> {
  const host = request.headers.get('host');
  if (appEnv !== 'production' || !isLiveHost(host)) return new Response(null, { status: 404 });
  const slug = shopOfHost(host, LIVE_SHOP_DOMAIN);
  if (!slug) return sitemap(PLATFORM_PATHS.map((path) => platformUrl(path)));
  const shop = await getShop(slug);
  if (!shop || !isIndexableShop(shop)) return sitemap([]);
  const now = shop.storefront.movedTo ?? slug;
  return sitemap([shopUrl(now, '/'), shopUrl(now, '/menu')]);
}
