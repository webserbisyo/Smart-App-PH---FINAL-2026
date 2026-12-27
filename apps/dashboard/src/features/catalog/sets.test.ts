import { describe, expect, it } from 'vitest';
import { OptionGroupDraftSchema, VariantTemplateDraftSchema } from '@smartapp/core';
import {
  isInShop,
  pickText,
  readyAddOns,
  readyAsGroup,
  readyAsSet,
  readyVariants,
} from './sets.js';

describe('ready-made add-ons and variants (T221)', () => {
  it('can all be saved as they are, for a food and a retail shop', () => {
    for (const kind of ['food', 'retail'] as const) {
      for (const ready of readyAddOns(kind))
        expect(OptionGroupDraftSchema.safeParse(readyAsGroup(ready)).success, ready.name).toBe(
          true,
        );
      for (const ready of readyVariants(kind)) {
        const draft = { name: ready.name, options: ready.options.map((o) => ({ name: o.name })) };
        expect(VariantTemplateDraftSchema.safeParse(draft).success, ready.name).toBe(true);
      }
    }
  });

  it('offers a set only while the shop has none like it', () => {
    const [first, second] = readyVariants('food');
    if (!first || !second) throw new Error('no ready variants');
    // Two sets are called Size: only the one with the same options counts.
    expect(first.name).toBe(second.name);
    expect(isInShop(first, [readyAsSet(first)])).toBe(true);
    expect(isInShop(second, [readyAsSet(first)])).toBe(false);
  });

  it('says the rule in a few words', () => {
    const options = [1, 2, 3].map((n) => ({
      id: String(n),
      name: String(n),
      plus: 0,
      soldOut: false,
    }));
    expect(pickText({ min: 1, max: 1, options })).toBe('Must pick 1');
    expect(pickText({ min: 1, max: 2, options })).toBe('Must pick 1 to 2');
    expect(pickText({ min: 0, max: 1, options })).toBe('Pick 1 or none');
    expect(pickText({ min: 0, max: 2, options })).toBe('Pick up to 2');
    expect(pickText({ min: 0, max: 3, options })).toBe('Pick any');
  });
});
