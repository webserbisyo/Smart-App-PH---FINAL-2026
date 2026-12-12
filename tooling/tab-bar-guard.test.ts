/**
 * Tab bar guard (decision T161b): screens take Tabs from `@smartapp/ui/compositions/tab-bar`, never from
 * the installed `@smartapp/ui/components/tabs`. The installed list has a fixed 32 px height, so a screen
 * that made its tab buttons taller (44 px touch target) without also freeing the list's height showed a
 * white pill sticking out of the grey bar. The shared tab bar sizes both, so the bug cannot come back.
 *
 * The kit is allowed: it shows the installed component as shipped.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = join(__dirname, '..');
const ROOTS = ['apps/dashboard/src', 'apps/storefront/src'];
const ALLOWED = ['apps/dashboard/src/features/kit/'];
const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.next', '.turbo', 'test-results']);
const RAW_TABS = /['"]@smartapp\/ui\/components\/tabs['"]/;

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) files.push(...sourceFiles(join(dir, entry.name)));
    } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
      files.push(join(dir, entry.name));
    }
  }
  return files;
}

describe('tab bar guard', () => {
  it('screens use the shared tab bar, not the installed tabs', () => {
    const offenders: string[] = [];
    for (const root of ROOTS) {
      for (const file of sourceFiles(join(rootDir, root))) {
        const path = relative(rootDir, file).split(sep).join('/');
        if (ALLOWED.some((part) => path.startsWith(part))) continue;
        if (RAW_TABS.test(readFileSync(file, 'utf-8'))) offenders.push(path);
      }
    }
    expect(
      offenders,
      'Import Tabs, TabBar and TabBarItem from @smartapp/ui/compositions/tab-bar',
    ).toEqual([]);
  });
});
