import { afterEach, describe, expect, it, vi } from 'vitest';

async function robots(live: string): Promise<string> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_LANDING_LIVE', live);
  const { GET } = await import('./robots.txt/route');
  return GET().text();
}

describe('landing search files (T262)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('names the sitemap only once the page is live', async () => {
    expect(await robots('1')).toContain('Sitemap: https://webserbisyo.com/sitemap.xml');
    expect(await robots('')).not.toContain('Sitemap');
  });

  it('lists the page', async () => {
    const { GET } = await import('./sitemap.xml/route');
    expect(await GET().text()).toContain('<loc>https://webserbisyo.com/</loc>');
  });
});
