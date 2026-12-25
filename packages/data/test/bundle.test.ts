import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The sample shops load on the first call only (adapters/lazy.ts). The dashboard uses this entry in every build,
// so one plain import of the store here puts all of it (65 KB) on every page of a live build.
const src = resolve(import.meta.dirname, '../src');
const HEAVY = /^\.\/(store|browser|platform|settings|home|news|editor|history|server)$/;

describe('the package entry', () => {
  it('never brings the sample store with it', () => {
    const entry = readFileSync(resolve(src, 'index.ts'), 'utf8');
    const mocks = [...entry.matchAll(/from '\.\/mocks\/([^']+)'/g)].map((m) => m[1] ?? '');
    expect(mocks).toEqual(['activity', 'scenario-state', 'scenario', 'session']);
    for (const file of mocks) {
      const code = readFileSync(resolve(src, `mocks/${file}.ts`), 'utf8');
      const imports = [...code.matchAll(/from '(\.\/[^']+)'/g)].map((m) => m[1] ?? '');
      expect(imports.filter((path) => HEAVY.test(path))).toEqual([]);
    }
  });
});
