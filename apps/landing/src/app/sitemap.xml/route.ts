import { landingUrl } from '@/env';

// The landing page is this app's one page (T262). No "last changed" date: Google ignores one that isn't exact.
export const dynamic = 'force-static';

export function GET(): Response {
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${landingUrl}/</loc></url>`,
    '</urlset>',
    '',
  ].join('\n');
  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
