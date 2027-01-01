import { NextResponse, type NextRequest } from 'next/server';
import { appEnv } from '@/env';
import { isLiveHost, movedToLanding } from '@/features/seo/site';
import { shopOfHost, shopPath } from '@/features/shell/shop-address';

// The shops' own addresses (launch phase 5, R9): <slug>.<NEXT_PUBLIC_SHOP_DOMAIN>/menu serves /<slug>/menu.
// Without the domain set (a laptop, a demo link) every request passes through.
const shopDomain = process.env.NEXT_PUBLIC_SHOP_DOMAIN || undefined;

// Search engines index only the live addresses (T213): a live-type build on any other host (staging, the
// vercel.app addresses) tells them to stay away, so its pages never compete with the real ones. Sample-data
// builds already send this from next.config.ts.
function keepOutOfSearch(request: NextRequest, response: NextResponse): NextResponse {
  if (appEnv === 'production' && !isLiveHost(request.headers.get('host'))) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const moved =
    appEnv === 'production' && movedToLanding(request.headers.get('host'), pathname, search);
  if (moved) return NextResponse.redirect(moved, 308);
  const slug = shopOfHost(request.headers.get('host'), shopDomain);
  if (!slug) return keepOutOfSearch(request, NextResponse.next());
  const path = shopPath(slug, request.nextUrl.pathname);
  if (!path) return keepOutOfSearch(request, NextResponse.next());
  const url = request.nextUrl.clone();
  url.pathname = path;
  return keepOutOfSearch(request, NextResponse.rewrite(url));
}

export const config = {
  // Never the build's own files or the worker.
  matcher: ['/((?!_next/static|_next/image|serwist|favicon.ico).*)'],
};
