import { isLive, landingUrl } from '@/env';

// Every crawler may read the page (search, link previews, AI search): until launch it meets the page's own
// noindex (T214), after launch it finds the sitemap here (T262).
export const dynamic = 'force-static';

export function GET(): Response {
  const lines = ['User-agent: *', 'Allow: /'];
  if (isLive) lines.push('', `Sitemap: ${landingUrl}/sitemap.xml`);
  return new Response(`${lines.join('\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
