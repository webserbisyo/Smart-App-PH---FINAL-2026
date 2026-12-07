import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Decision T156: the six brand marks live once in packages/ui and are copied into both apps' public
// folders, so each app serves them as plain files (no JavaScript weight).
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(projectRoot, 'packages/ui/src/brand-marks');
const COPIES = ['apps/storefront/public/brand/marks', 'apps/dashboard/public/brand/marks'];
// The names in BRAND_MARKS, read from the component file (tooling type-checks without JSX).
const list = /BRAND_MARKS = \[([^\]]+)\]/.exec(
  fs.readFileSync(path.join(projectRoot, 'packages/ui/src/compositions/brand-mark.tsx'), 'utf8'),
);
const BRAND_MARKS: string[] = [...(list?.[1] ?? '').matchAll(/'([a-z-]+)'/g)].flatMap((m) =>
  m[1] ? [m[1]] : [],
);

describe('Brand marks (T156)', () => {
  it('has exactly one SVG per mark in packages/ui', () => {
    expect(BRAND_MARKS).toHaveLength(6);
    const files = fs.readdirSync(SOURCE).filter((f) => f.endsWith('.svg'));
    expect(files.sort()).toEqual(BRAND_MARKS.map((m) => `${m}.svg`).sort());
  });

  for (const dir of COPIES) {
    it(`${dir} matches packages/ui byte for byte`, () => {
      for (const mark of BRAND_MARKS) {
        const source = fs.readFileSync(path.join(SOURCE, `${mark}.svg`));
        const copy = fs.readFileSync(path.join(projectRoot, dir, `${mark}.svg`));
        expect(copy.equals(source), `${dir}/${mark}.svg differs from packages/ui`).toBe(true);
      }
    });
  }

  it('keeps every mark small and free of scripts', () => {
    for (const mark of BRAND_MARKS) {
      const text = fs.readFileSync(path.join(SOURCE, `${mark}.svg`), 'utf8');
      expect(text.length, mark).toBeLessThan(4_000);
      expect(text, mark).not.toMatch(/<script|on\w+=|href="http/i);
    }
  });
});
