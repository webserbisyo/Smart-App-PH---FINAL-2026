import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { landingWords, starterPrices } from '@smartapp/core/plan-words.js';

// The fonts are cut to the letters the page uses. This reads each file's own letter table (cmap, the first
// table in a WOFF2 file's data) and fails when the words need a letter that is not there.
function lettersIn(file: string): Set<number> {
  const font = readFileSync(new URL(`../fonts/${file}`, import.meta.url));
  let at = 48;
  const number128 = () => {
    let value = 0;
    for (;;) {
      const byte = font.readUInt8(at++);
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
  };
  let before = 0;
  let cmapAt = -1;
  for (let table = 0; table < font.readUInt16BE(12); table += 1) {
    const flags = font.readUInt8(at++);
    const known = flags & 63;
    const version = flags >> 6;
    if (known === 63) at += 4;
    // 0 is cmap; 10 and 11 are glyf and loca, the only two packed further when their version is 0.
    if (known === 0) cmapAt = before;
    const size = number128();
    const packed = known === 10 || known === 11 ? version === 0 : version !== 0;
    before += packed ? number128() : size;
  }
  const data = brotliDecompressSync(font.subarray(at, at + font.readUInt32BE(20)));
  const cmap = data.subarray(cmapAt);
  const letters = new Set<number>();
  for (let i = 0; i < cmap.readUInt16BE(2); i += 1) {
    const sub = cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4));
    if (sub.readUInt16BE(0) !== 4) continue;
    const segments = sub.readUInt16BE(6);
    for (let s = 0; s < segments; s += 2) {
      const last = sub.readUInt16BE(14 + s);
      const first = sub.readUInt16BE(16 + segments + s);
      for (let code = first; code <= last && code !== 0xffff; code += 1) letters.add(code);
    }
  }
  return letters;
}

// Every word, and the source of every line that is worked out: more letters than the page shows, never fewer.
function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'function') return String(value);
  if (typeof value === 'object' && value !== null) return Object.values(value).map(textOf).join('');
  return '';
}

// The signs of the code around those lines; the page never shows them.
const CODE = new Set('${}[]`<>;=');
const needed = [...new Set(textOf(landingWords))].filter((sign) => sign.trim() && !CODE.has(sign));

const missing = (file: string, wanted: Iterable<string>) => {
  const letters = lettersIn(file);
  return [...new Set(wanted)].filter(
    (sign) => sign.trim() && !letters.has(sign.codePointAt(0) ?? 0),
  );
};

const { road, stamps, samples, days, hero, all } = landingWords;

describe('landing fonts', () => {
  it.each(['archivo.woff2', 'plus-jakarta-sans.woff2'])('%s has every letter used', (file) => {
    expect(needed.length).toBeGreaterThan(70);
    expect(missing(file, needed)).toEqual([]);
  });

  it('the handwriting has the letters of the lines written in it', () => {
    const lines = [
      ...Object.values(road.stops).map(({ hand }) => hand),
      road.again,
      stamps.quote,
      samples.ownerSide,
      hero.tapsAdd,
      hero.lands,
      all.plus,
      days.today.when,
      days.menu.when,
      days.live.when,
      days.end.when(starterPrices().trialDays),
    ];
    expect(missing('caveat-brush.woff2', lines.join(''))).toEqual([]);
  });

  it('the strips have the letters of the words on them', () => {
    const { counter, benefits, oras, end } = landingWords;
    const strips = [hero, road, counter, benefits, oras, samples, end].map(({ strip }) => strip);
    const text = [...strips, days.strip(starterPrices().trialDays)].join('');
    expect(missing('fraunces.woff2', text)).toEqual([]);
  });
});
