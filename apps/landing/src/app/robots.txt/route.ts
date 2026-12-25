// Crawlers may read the page, so they can see its noindex tag until launch (T214).
export const dynamic = 'force-static';

export function GET(): Response {
  return new Response('User-agent: *\nAllow: /\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
