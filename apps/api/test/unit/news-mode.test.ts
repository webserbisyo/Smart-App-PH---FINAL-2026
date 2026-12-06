import { describe, expect, it } from 'vitest';
import { newsModeFor } from '../../src/members/news-mode.js';

describe('newsModeFor (T146)', () => {
  it('only the staging API runs News with no hours and no limits', () => {
    expect(newsModeFor('staging')).toBe('testing');
    expect(newsModeFor('production')).toBe('live');
    expect(newsModeFor('development')).toBe('live');
    expect(newsModeFor(undefined)).toBe('live');
  });
});
