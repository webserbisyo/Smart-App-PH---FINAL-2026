import { describe, expect, it } from 'vitest';
import { axisToRelink, keptUntil } from '../src/rules/deleted-sets.js';
import type { VariantAxis } from '../src/index.js';

const axis = (over: Partial<VariantAxis> = {}): VariantAxis => ({
  name: 'Cup',
  templateId: null,
  values: ['12 oz', '16 oz'].map((name) => ({ name, photo: null, priceDelta: 0 })),
  ...over,
});
const CUP = { name: 'Cup', options: [{ name: '12 oz' }, { name: '16 oz' }, { name: '22 oz' }] };

describe('recently deleted (T245)', () => {
  it('waits 30 days', () => {
    expect(keptUntil('2026-12-30T04:00:00.000Z')).toBe('2027-01-29T04:00:00.000Z');
  });

  it('a variant goes back behind the choice that did not change', () => {
    expect(axisToRelink([axis({ name: 'Sugar' }), axis()], CUP)).toBe(1);
    expect(axisToRelink([axis({ name: 'Cups' })], CUP)).toBe(-1);
    expect(axisToRelink([axis({ templateId: 'another' })], CUP)).toBe(-1);
    expect(
      axisToRelink([axis({ values: [{ name: 'Large', photo: null, priceDelta: 0 }] })], CUP),
    ).toBe(-1);
    expect(axisToRelink([], CUP)).toBe(-1);
  });
});
