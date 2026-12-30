import { describe, expect, it } from 'vitest';
import {
  customerContact,
  directionsUrl,
  facebookPageUrl,
  googleReviewUrl,
  messengerHandle,
  messengerUrl,
  savedMessenger,
} from '../src/rules/contact-links.js';

const handle = (text: string) => {
  const r = messengerHandle(text);
  return r?.ok ? r.value : r === null ? null : 'BAD';
};

describe('messengerHandle (T156)', () => {
  it('keeps a plain name', () => {
    expect(handle('halodessert')).toBe('halodessert');
    expect(handle('@halo.dessert')).toBe('halo.dessert');
    expect(handle('  kantosmash.sample ')).toBe('kantosmash.sample');
  });
  it('reads m.me, facebook.com and messenger.com links', () => {
    expect(handle('https://m.me/halodessert')).toBe('halodessert');
    expect(handle('m.me/halodessert?ref=x')).toBe('halodessert');
    expect(handle('https://www.facebook.com/juan.miguel.morales.739410')).toBe(
      'juan.miguel.morales.739410',
    );
    expect(handle('facebook.com/halodessert/')).toBe('halodessert');
    expect(handle('https://m.facebook.com/halodessert?mibextid=abc')).toBe('halodessert');
    expect(handle('fb.com/halodessert')).toBe('halodessert');
    expect(handle('https://www.facebook.com/profile.php?id=61550000000000')).toBe('61550000000000');
    expect(handle('https://www.facebook.com/pages/Halo-Dessert/123456789')).toBe('123456789');
    expect(handle('https://www.messenger.com/t/halodessert')).toBe('halodessert');
    expect(handle('https://www.facebook.com/messages/t/halodessert')).toBe('halodessert');
  });
  it('refuses links that cannot open a chat', () => {
    expect(handle('https://www.facebook.com/groups/123')).toBe('BAD');
    expect(handle('https://www.facebook.com/share/p/abc')).toBe('BAD');
    expect(handle('https://instagram.com/halo')).toBe('BAD');
    expect(handle('Halo Dessert Bar')).toBe('BAD');
  });
  it('is null for an empty box', () => {
    expect(handle('  ')).toBeNull();
  });
});

describe('savedMessenger and messengerUrl', () => {
  it('fixes a full link saved before T156', () => {
    expect(savedMessenger('https://www.facebook.com/juan.miguel.morales.739410')).toBe(
      'juan.miguel.morales.739410',
    );
    expect(savedMessenger('https://www.facebook.com/groups/1')).toBeNull();
    expect(savedMessenger(null)).toBeNull();
  });
  it('builds the link, with the text', () => {
    expect(messengerUrl('kantosmash', 'Order #042')).toBe(
      'https://m.me/kantosmash?text=Order%20%23042',
    );
    expect(messengerUrl('@kantosmash')).toBe('https://m.me/kantosmash');
  });
  it('is null when nothing is saved', () => {
    expect(messengerUrl(null)).toBeNull();
    expect(messengerUrl('  ')).toBeNull();
  });
});

describe('facebookPageUrl', () => {
  const page = (t: string) => {
    const r = facebookPageUrl(t);
    return r?.ok ? r.value : r === null ? null : 'BAD';
  };
  it('tidies what owners paste', () => {
    expect(page('facebook.com/halodessert')).toBe('https://www.facebook.com/halodessert');
    expect(page('https://m.facebook.com/halodessert?mibextid=xyz')).toBe(
      'https://www.facebook.com/halodessert',
    );
    expect(page('fb.com/halodessert')).toBe('https://www.facebook.com/halodessert');
    expect(page('halodessert')).toBe('https://www.facebook.com/halodessert');
    expect(page('https://www.facebook.com/profile.php?id=123&ref=x')).toBe(
      'https://www.facebook.com/profile.php?id=123',
    );
  });
  it('refuses other sites and posts', () => {
    expect(page('https://instagram.com/halo')).toBe('BAD');
    expect(page('https://www.facebook.com/groups/1')).toBe('BAD');
    expect(page('')).toBeNull();
  });
});

describe('googleReviewUrl', () => {
  const review = (t: string) => {
    const r = googleReviewUrl(t);
    return r?.ok ? r.value : r === null ? null : 'BAD';
  };
  it('accepts Google review links', () => {
    expect(review('g.page/r/CabcDEF/review')).toBe('https://g.page/r/CabcDEF/review');
    expect(review('https://maps.app.goo.gl/abc123')).toBe('https://maps.app.goo.gl/abc123');
    expect(review('https://search.google.com/local/writereview?placeid=ChIJ')).toBe(
      'https://search.google.com/local/writereview?placeid=ChIJ',
    );
  });
  it('refuses other sites', () => {
    expect(review('https://facebook.com/halo')).toBe('BAD');
    expect(review('https://goo.gl/abc')).toBe('BAD');
  });
});

describe('directionsUrl', () => {
  it('uses the pin, then the address, and hides when the address is hidden', () => {
    expect(directionsUrl({ showAddress: true, pin: { lat: 14.5, lng: 121 }, address: 'x' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=14.5,121',
    );
    expect(directionsUrl({ showAddress: true, pin: null, address: 'Quezon City' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Quezon%20City',
    );
    expect(directionsUrl({ showAddress: false, pin: null, address: 'x' })).toBeNull();
  });
});

describe('customerContact (T229)', () => {
  const contact = { address: '12 Rizal St, Calamba', showAddress: true, pickupNote: 'Blue gate' };
  it('gives the address when the shop shows it', () => {
    expect(customerContact(contact)).toEqual(contact);
  });
  it('leaves a hidden address out and keeps the rest', () => {
    expect(customerContact({ ...contact, showAddress: false })).toEqual({
      address: null,
      showAddress: false,
      pickupNote: 'Blue gate',
    });
  });
});
