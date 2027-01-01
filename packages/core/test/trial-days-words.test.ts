import { describe, expect, it } from 'vitest';
import { legalWords, termsWords } from '../src/legal-words.js';
import { landingWords, planWords } from '../src/plan-words.js';
import * as allWords from '../src/words.js';

// T261: the free trial length is set in Super Admin › Setup, so no sentence may have a number of trial days
// typed in. A sentence about the trial is a function that takes the days.
const TYPED_TRIAL =
  /\d+[- ]day (free )?trial|free for \d+ days|\d+ days from the day your shop|unang \d+ araw/i;

describe('free trial days (T261)', () => {
  it('has no trial days typed into any words', () => {
    const typed = [allWords, planWords, landingWords, legalWords.privacy].map((w) =>
      JSON.stringify(w),
    );
    for (const text of typed) expect(text).not.toMatch(TYPED_TRIAL);
  });

  it('says the days it is given', () => {
    const terms = JSON.stringify(termsWords(9));
    expect(terms).toContain('9-day free trial');
    expect(terms).toContain('free for 9 days');
    expect(terms).toContain('unang 9 araw');
    expect(terms).not.toContain('14');
    expect(JSON.stringify(landingWords.questions.items(9))).toContain('Yes, 9 days');
    expect(allWords.adminWords.setup.reply('a', 'b', 9)).toContain('9-day free trial');
  });
});
