import { appEnv } from '@/env';
import { isLiveHost } from '@/features/seo/site';

// One robots.txt per address (T213; before it was robots.ts, decision R44). Every address lets crawlers in,
// so they can read each page's own noindex; only a live address names its sitemap. The worker and the
// offline page are app files, never pages.
export function GET(request: Request): Response {
  const host = request.headers.get('host');
  const lines = ['User-agent: *', 'Allow: /', 'Disallow: /serwist/', 'Disallow: /~offline'];
  if (appEnv === 'production' && host && isLiveHost(host)) {
    lines.push('', `Sitemap: https://${host.toLowerCase()}/sitemap.xml`);
  }
  return new Response(`${lines.join('\n')}\n`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
