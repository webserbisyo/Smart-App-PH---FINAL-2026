import { describe, expect, it } from 'vitest';
import { testToolsAllowed } from '../../src/platform/test-tools-env.js';

// T140: the billing Test tools load only on a laptop or staging, never on the live API.
describe('billing Test tools', () => {
  it('load on development and staging only', () => {
    expect(testToolsAllowed('development')).toBe(true);
    expect(testToolsAllowed('staging')).toBe(true);
    expect(testToolsAllowed('production')).toBe(false);
    // A missing or odd setting never turns them on.
    expect(testToolsAllowed(undefined)).toBe(false);
    expect(testToolsAllowed('Production')).toBe(false);
    expect(testToolsAllowed('')).toBe(false);
  });
});
