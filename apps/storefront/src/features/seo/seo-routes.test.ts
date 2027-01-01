import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// A live build (T213): these answers only ever differ by address, so the test plays the live build.
vi.hoisted(() => {
  process.env['NEXT_PUBLIC_SHOP_DOMAIN'] = 'webserbisyo.com';
});
vi.mock('@/env', () => ({ appEnv: 'production' }));
const shops = vi.hoisted(() => ({
  read: (slug: string) =>
    slug === 'aling-nena'
      ? { storefront: { info: { isDemo: false, isTest: false } } }
      : slug === 'test-shop'
        ? { storefront: { info: { isDemo: false, isTest: true } } }
        : null,
}));
vi.mock('@/server/shop-read', () => ({ getShop: async (slug: string) => shops.read(slug) }));

const { isLiveHost, shopUrl, platformUrl } = await import('./site');
const robots = await import('@/app/robots.txt/route');
const sitemap = await import('@/app/sitemap.xml/route');
const { proxy } = await import('@/proxy');

const get = (host: string, path: string) =>
  new NextRequest(`https://${host}${path}`, { headers: { host } });

describe('search addresses (T213)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('knows the live addresses', () => {
    expect(isLiveHost('shop.webserbisyo.com')).toBe(true);
    expect(isLiveHost('aling-nena.webserbisyo.com')).toBe(true);
    expect(isLiveHost('Aling-Nena.webserbisyo.com:443')).toBe(true);
    expect(isLiveHost('staging.webserbisyo.com')).toBe(false);
    expect(isLiveHost('app.webserbisyo.com')).toBe(false);
    expect(isLiveHost('smartapp-staging-storefront-delta.vercel.app')).toBe(false);
    expect(isLiveHost(null)).toBe(false);
    expect(shopUrl('aling-nena', '/menu')).toBe('https://aling-nena.webserbisyo.com/menu');
    expect(platformUrl('/terms')).toBe('https://shop.webserbisyo.com/terms');
  });

  it('names the sitemap only on a live address', async () => {
    const live = await robots.GET(get('aling-nena.webserbisyo.com', '/robots.txt')).text();
    expect(live).toContain('Sitemap: https://aling-nena.webserbisyo.com/sitemap.xml');
    const staging = await robots.GET(get('staging.webserbisyo.com', '/robots.txt')).text();
    expect(staging).toContain('User-agent: *');
    expect(staging).not.toContain('Sitemap');
  });

  it("lists a shop's pages on its own address, and none for a test shop", async () => {
    const shop = await (
      await sitemap.GET(get('aling-nena.webserbisyo.com', '/sitemap.xml'))
    ).text();
    expect(shop).toContain('<loc>https://aling-nena.webserbisyo.com/</loc>');
    expect(shop).toContain('<loc>https://aling-nena.webserbisyo.com/menu</loc>');
    const test = await (await sitemap.GET(get('test-shop.webserbisyo.com', '/sitemap.xml'))).text();
    expect(test).not.toContain('<loc>');
    const platform = await (await sitemap.GET(get('shop.webserbisyo.com', '/sitemap.xml'))).text();
    expect(platform).not.toContain('<loc>https://shop.webserbisyo.com/</loc>');
    expect(platform).toContain('<loc>https://shop.webserbisyo.com/terms</loc>');
    const elsewhere = await sitemap.GET(get('staging.webserbisyo.com', '/sitemap.xml'));
    expect(elsewhere.status).toBe(404);
  });

  it('moves the old landing page to webserbisyo.com for good, and nothing else (T262)', () => {
    const moved = proxy(get('shop.webserbisyo.com', '/?utm_source=facebook'));
    expect(moved.status).toBe(308);
    expect(moved.headers.get('location')).toBe('https://webserbisyo.com/?utm_source=facebook');
    expect(proxy(get('shop.webserbisyo.com', '/plans')).headers.get('location')).toBe(
      'https://webserbisyo.com/',
    );
    const stays = [
      get('shop.webserbisyo.com', '/terms'),
      get('shop.webserbisyo.com', '/aling-nena'),
      get('aling-nena.webserbisyo.com', '/'),
      get('smartapp-staging-storefront-delta.vercel.app', '/'),
    ];
    for (const request of stays) expect(proxy(request).headers.get('location')).toBeNull();
  });

  it('keeps every other address out of search, and serves the shop on its own address', () => {
    const vercel = proxy(get('smartapp-staging-storefront-delta.vercel.app', '/aling-nena'));
    expect(vercel.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const live = proxy(get('aling-nena.webserbisyo.com', '/menu'));
    expect(live.headers.get('x-robots-tag')).toBeNull();
    expect(live.headers.get('x-middleware-rewrite')).toBe(
      'https://aling-nena.webserbisyo.com/aling-nena/menu',
    );
    const files = proxy(get('aling-nena.webserbisyo.com', '/sitemap.xml'));
    expect(files.headers.get('x-middleware-rewrite')).toBeNull();
  });
});
