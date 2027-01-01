import { describe, expect, it } from 'vitest';
import { SHOP_PACKS } from '../src/demo/packs/index.js';
import { DEMO_SHOP_SLUGS } from '../src/demo/slugs.js';
import { landingWords, planWords, starterPrices } from '../src/plan-words.js';

const all = JSON.stringify(planWords);

describe('Starter plan page words (T168)', () => {
  it('works the prices out from the plan catalog', () => {
    expect(starterPrices()).toEqual({
      monthly: '₱399',
      perDay: '₱14',
      six: '₱1,995',
      sixPerMonth: '₱333',
      freeMonths: 1,
      trialDays: 14,
    });
  });

  it('keeps the fixed lines in step with the catalog', () => {
    // The FAQ takes the trial days from Super Admin › Setup (T261).
    expect(JSON.stringify(planWords.questions.items(7))).toContain('7 days from the day');
    expect(starterPrices(7).trialDays).toBe(7);
  });

  it('never promises what is not built', () => {
    expect(all.toLowerCase()).not.toContain('coming soon');
    expect(all).not.toMatch(/\bPOS\b(?!\?)/);
  });
});

/** Every word on the page: plain text as it is, functions with sample values. */
function everyWord(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [value.toString()];
  if (Array.isArray(value)) return value.flatMap(everyWord);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(everyWord);
  return [];
}

describe('landing page words (T214)', () => {
  const prices = starterPrices();
  const words = everyWord(landingWords).join('\n');

  it('takes the price and the trial days from the catalog, never typed', () => {
    for (const typed of [prices.monthly, prices.six, prices.sixPerMonth, prices.perDay]) {
      expect(words).not.toContain(typed);
    }
    expect(words).not.toMatch(/\b14[ -]days?\b/i);
  });

  it('puts them where they belong', () => {
    expect(landingWords.metaDescription(prices.monthly, prices.trialDays)).toBe(
      'Take walk-in, pickup and delivery orders in one place. A POS, your own ordering app and a stamp card for ₱399 a month. No commission. Free for 14 days.',
    );
    expect(landingWords.price.sixLine(prices.freeMonths, prices.sixPerMonth)).toBe(
      'Pay for 5 months, get 6. About ₱333 a month.',
    );
  });

  it('fits what search results show', () => {
    expect(landingWords.metaTitle.length).toBeLessThanOrEqual(60);
    expect(
      landingWords.metaDescription(prices.monthly, prices.trialDays).length,
    ).toBeLessThanOrEqual(155);
  });

  it('says POS, and says what it does not do', () => {
    const [pos] = landingWords.questions.items(prices.trialDays);
    expect(pos?.a).toContain('Stock counts and staff logins are not in this plan yet');
    expect(landingWords.all.stock.line).toContain('not piece counting');
    expect(words.toLowerCase()).not.toContain('coming soon');
  });

  it('dates the commission rates it quotes', () => {
    expect(landingWords.pera.source).toMatch(/checked on [A-Z][a-z]{2} \d{1,2}, \d{4}/);
  });

  it('names every sample shop, with a prize its own card gives (AquaLinis has its own line)', () => {
    expect(Object.keys(landingWords.samples.shops).sort()).toEqual([...DEMO_SHOP_SLUGS].sort());
    const prizeWord = {
      'kanto-smash': 'Classic Smash',
      'kape-juan': 'Tumbler',
      'lola-remy': 'Ube Cheese Pandesal',
      'tala-apparel': 'Limited Edition Tee',
    };
    // The founder's pick, as on the shop's banner; its card in the sample data is another one (T214).
    expect(landingWords.samples.shops.aqualinis.prize()).toBe('6 stamps = free tube ice');
    for (const slug of DEMO_SHOP_SLUGS) {
      if (slug === 'aqualinis') continue;
      const card = SHOP_PACKS[slug].storefront.stampCard;
      const line = landingWords.samples.shops[slug].prize(card.rule.stampsNeeded);
      expect(card.reward.title).toContain(prizeWord[slug]);
      expect(line.toLowerCase()).toContain(prizeWord[slug].toLowerCase());
    }
  });
});
