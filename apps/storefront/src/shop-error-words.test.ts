import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ErrorCode, errorWords, shopErrorWords } from '@smartapp/core';

const root = path.resolve(import.meta.dirname, '../../..');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}
const read = (file: string) => fs.readFileSync(file, 'utf8');

// Shop pages carry only the error words a customer can meet (T216, the JS budget).
describe('error words on shop pages', () => {
  it('the storefront uses shopErrorWords, never the full set', () => {
    const wrong = files(path.join(root, 'apps/storefront/src'))
      .filter((f) => !f.endsWith('.test.ts'))
      .filter((f) => /\berrorWords\b/.test(read(f)));
    expect(wrong).toEqual([]);
  });

  it('every code the public routes answer has its own words there', () => {
    const ownerOnly = ErrorCode.filter((code) => shopErrorWords(code) !== errorWords(code));
    expect(ownerOnly.length).toBeGreaterThan(20);
    const source = [
      ...files(path.join(root, 'apps/api/src/public')),
      path.join(root, 'apps/api/src/members/member-pins.service.ts'),
      path.join(root, 'apps/api/src/members/member-accounts.ts'),
    ]
      .map(read)
      .join('\n');
    expect(ownerOnly.filter((code) => source.includes(`'${code}'`))).toEqual([]);
  });
});
