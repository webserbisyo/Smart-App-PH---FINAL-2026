import { describe, expect, it } from 'vitest';
import { hasBlockedNewsWord, newsWordsOf } from '../src/index.js';

// Words a News may not carry (T150).
describe('news words (T150)', () => {
  it('passes everyday shop news', () => {
    for (const text of [
      'New: Classic Halo-Halo',
      'Leche flan is back today!',
      'Shiitake rice bowl, 20% off until 5 PM',
      'Order ahead and skip the line. Pickup and delivery are open.',
      'Food porn alert: Ube cheese cookie',
      'Scunthorpe tote bag, sizes S M L',
      'Buy 1 take 1 on Boba milk tea',
      'Get 2 stamps today. Your Free Halo Angel Pint Set is ready',
    ]) {
      expect(hasBlockedNewsWord(text), text).toBe(false);
    }
  });

  it('stops swear words and slurs in English and Filipino', () => {
    for (const text of ['what the fuck', 'Shit happens', 'putangina mo', 'Gago ka', 'tanginamo']) {
      expect(hasBlockedNewsWord(text), text).toBe(true);
    }
  });

  it('sees through simple tricks', () => {
    for (const text of [
      'sh1t',
      '$hit',
      'f*ck this',
      'F U C K',
      's.h.i.t',
      'FUCKING good',
      'Pákyu',
    ]) {
      expect(hasBlockedNewsWord(text), text).toBe(true);
    }
  });

  it('reads a sign after a word as a sign', () => {
    expect(newsWordsOf('Shit!')).toContain('shit');
    expect(hasBlockedNewsWord('Wow!!! New flavour!')).toBe(false);
  });
});
