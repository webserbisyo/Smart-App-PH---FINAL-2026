import { describe, expect, it } from 'vitest';
import { planWords, starterPrices } from '../src/plan-words.js';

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
    // The FAQ says "14 days"; this fails when the trial changes so the words change with it.
    expect(all).toContain(`${starterPrices().trialDays} days from the day`);
  });

  it('never promises what is not built', () => {
    expect(all.toLowerCase()).not.toContain('coming soon');
    expect(all).not.toMatch(/\bPOS\b(?!\?)/);
  });
});
