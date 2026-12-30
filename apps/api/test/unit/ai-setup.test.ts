import { afterEach, describe, expect, it, vi } from 'vitest';
import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { bringsFiles, READ_PATH } from '../../src/ai-setup/help-files.js';
import { answerText, GeminiReader } from '../../src/ai-setup/reader.js';
import { toReading } from '../../src/ai-setup/to-reading.js';

const request = (over: { url?: string; headers?: IncomingMessage['headers'] } = {}) => {
  const req = new IncomingMessage(new Socket());
  req.method = 'POST';
  req.url = over.url ?? READ_PATH;
  req.headers = over.headers ?? {
    'x-help-shop': 'shop',
    cookie: 'a=1; __Host-sa_help=x',
    'content-type': 'application/json',
  };
  return req;
};
const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const said = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });

describe('Set up with AI: what the reader answers (T254)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('turns pesos into centavos and full prices into added ones', () => {
    const reading = toReading({
      categories: [{ name: 'Milk tea', icon: 'milk_tea' }],
      items: [
        {
          name: 'Wintermelon',
          category: 'Milk tea',
          price: 79,
          icon: 'milk_tea',
          choices: [
            {
              name: 'Size',
              values: [
                { name: '16 oz', price: 79 },
                { name: '22 oz', price: '₱99.50' },
              ],
            },
          ],
          addOns: ['Sinkers', 'Not on the paper'],
        },
      ],
      addOns: [{ name: 'Sinkers', min: 0, max: 5, options: [{ name: 'Pearls', price: 10 }] }],
    });
    expect(reading?.items[0]).toMatchObject({
      price: 7900,
      choices: [
        {
          values: [
            { name: '16 oz', priceDelta: 0 },
            { name: '22 oz', priceDelta: 2050 },
          ],
        },
      ],
      addOns: ['Sinkers'],
    });
    expect(reading?.addOns[0]).toMatchObject({ max: 1, options: [{ priceDelta: 1000 }] });
  });

  it('never guesses a price: a missing one, or one size without a price, is asked', () => {
    const reading = toReading({
      items: [
        { name: 'Bangsilog', price: null, ask: 'Is it 109?' },
        {
          name: 'Wings',
          price: 179,
          choices: [
            {
              name: 'Pieces',
              values: [
                { name: '6', price: 179 },
                { name: '12', price: null },
              ],
            },
          ],
        },
      ],
    });
    expect(reading?.items.map((i) => i.price)).toEqual([null, null]);
  });

  it('leaves out one odd item, not the menu, and says nothing for empty parts', () => {
    const reading = toReading({
      items: [{ price: 5 }, 'x', { name: 'Tapsilog', price: 99, icon: 'no-such-icon' }],
      shop: { phone: null, messenger: null },
      hours: [{ day: 1, open: '21:00', close: '10:00' }],
      delivery: { areas: [], freeDeliveryFrom: null },
    });
    expect(reading?.items).toHaveLength(1);
    expect(reading?.items[0]?.icon).toBe('other');
    expect([reading?.shop, reading?.hours, reading?.delivery, reading?.look]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(toReading({ items: [] })).toBeNull();
    expect(toReading('sorry')).toBeNull();
  });

  it('reads past the thinking, tries the next model when one is full, and names a bad key', async () => {
    expect(
      answerText({
        candidates: [{ content: { parts: [{ text: 'hm', thought: true }, { text: '{}' }] } }],
      }),
    ).toBe('{}');
    const input = { text: 'Tapsilog 99', files: [] };
    const fetched = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(429, {}))
      .mockResolvedValueOnce(answer(200, said('{"items":[]}')));
    vi.stubGlobal('fetch', fetched);
    const reader = new GeminiReader('secret-key', ['one', 'two']);
    expect(await reader.read('p', input)).toEqual({ kind: 'read', json: { items: [] } });
    // The key never goes in the address, where logs would keep it.
    for (const [url] of fetched.mock.calls) expect(String(url)).not.toContain('secret-key');

    vi.stubGlobal('fetch', () =>
      Promise.resolve(answer(400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } })),
    );
    expect(await reader.read('p', input)).toEqual({ kind: 'no_key' });
    vi.stubGlobal('fetch', () => Promise.reject(new Error('down')));
    expect(await reader.read('p', input)).toEqual({ kind: 'busy' });
  });

  it('takes files only on its own route, from a tab that helps a shop', () => {
    expect(bringsFiles(request())).toBe(true);
    expect(bringsFiles(request({ url: '/owner/items' }))).toBe(false);
    expect(bringsFiles(request({ headers: { 'content-type': 'application/json' } }))).toBe(false);
  });
});
