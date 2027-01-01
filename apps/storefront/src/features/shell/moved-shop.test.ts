import { describe, expect, it } from 'vitest';
import { movedScript } from './moved-shop';

/** Runs the page's own lines against a pretend browser and answers where it was sent. */
function sentTo(url: string, standalone = false): string | null {
  const at = new URL(url);
  let to: string | null = null;
  const location = {
    protocol: at.protocol,
    host: at.host,
    pathname: at.pathname,
    search: at.search,
    hash: at.hash,
    replace: (next: string) => {
      to = next;
    },
  };
  const run = new Function(
    'location',
    'navigator',
    'matchMedia',
    movedScript('nena', 'kusina-ni-nena'),
  );
  run(location, { standalone }, () => ({ matches: false }));
  return to;
}

describe('a link the shop had before (T263)', () => {
  it("goes to the same page on the shop's own new address", () => {
    expect(sentTo('https://nena.webserbisyo.com/')).toBe('https://kusina-ni-nena.webserbisyo.com/');
    expect(sentTo('https://nena.webserbisyo.com/v/SUKI10?d=1#top')).toBe(
      'https://kusina-ni-nena.webserbisyo.com/v/SUKI10?d=1#top',
    );
    expect(sentTo('https://nena.webserbisyo.com/nena/menu')).toBe(
      'https://kusina-ni-nena.webserbisyo.com/kusina-ni-nena/menu',
    );
  });

  it('and on the backup address', () => {
    expect(sentTo('https://shop.webserbisyo.com/nena')).toBe(
      'https://shop.webserbisyo.com/kusina-ni-nena',
    );
    expect(sentTo('https://shop.webserbisyo.com/nena/app')).toBe(
      'https://shop.webserbisyo.com/kusina-ni-nena/app',
    );
  });

  it('leaves an installed app on the address it was installed from', () => {
    expect(sentTo('https://nena.webserbisyo.com/', true)).toBeNull();
  });
});
