// Fails when a storefront or landing page's first JavaScript grows past its budget (decisions T31, R49 and
// T214). Reads the built pages in apps/<app>/.next (run `pnpm build` first) and adds up the gzipped size of
// every script a page loads before anything else happens. Old-browser polyfills (noModule) are skipped:
// phones never download them. Run: pnpm --filter @smartapp/tooling budget
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KB = 1024;

// Every page a customer can land on: 300 KB (T31). Checkout is only reached from the basket, whose code
// Next has already loaded in the background by then (R47), so it gets 20 KB more for its form parts. The
// preview is no customer page: it only opens inside the owner's Editor, and carries the two sample shops its
// examples come from (T166), so it gets the same 320 KB.
const DEFAULT_BUDGET = 300 * KB;
const BUDGETS: Record<string, number> = {
  '/<shop>/checkout': 320 * KB,
  '/<shop>/preview': 320 * KB,
};
// The landing page may never load more than the page it takes over from did: 222 KB (T214).
const LANDING_BUDGET = 222 * KB;

const SCRIPT = /<script([^>]*)\ssrc="\/_next\/(static\/[^"]+\.js)"([^>]*)>/g;

function htmlFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(full);
    return entry.name.endsWith('.html') ? [full] : [];
  });
}

const gzipped = new Map<string, number>();
function scriptSize(file: string): number {
  const known = gzipped.get(file);
  if (known !== undefined) return known;
  const size = gzipSync(fs.readFileSync(file)).length;
  gzipped.set(file, size);
  return size;
}

// "/kanto-smash/o/demo-preparing.html" -> "/<shop>/o/<token>", so each kind of page is one row.
function pageKind(page: string, shops: ReadonlySet<string>): string {
  const parts = page.replace(/\.html$/, '').split(path.sep);
  const [first, second, third] = parts;
  if (first === undefined) return '/';
  const shop = shops.has(first) || first === '[shop]' ? '<shop>' : first;
  if (second === 'o' && third !== undefined) return `/${shop}/o/<token>`;
  return `/${[shop, ...parts.slice(1)].join('/')}`;
}

/** Prints one row per kind of page of a built app; returns how many are over their budget. */
function checkApp(app: string, budgetOf: (kind: string) => number): number {
  const nextDir = path.join(root, 'apps', app, '.next');
  const pagesDir = path.join(nextDir, 'server/app');
  if (!fs.existsSync(pagesDir)) {
    console.error(`No ${app} build: run \`pnpm build\` first.`);
    process.exit(1);
  }
  // A folder next to a page of the same name is a shop (kanto-smash.html and kanto-smash/).
  const shops = new Set(
    fs
      .readdirSync(pagesDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          !entry.name.startsWith('_') &&
          fs.existsSync(path.join(pagesDir, `${entry.name}.html`)),
      )
      .map((entry) => entry.name),
  );

  const largest = new Map<string, number>();
  for (const file of htmlFiles(pagesDir)) {
    const html = fs.readFileSync(file, 'utf8');
    const scripts = new Set(
      [...html.matchAll(SCRIPT)]
        .filter((match) => !/nomodule/i.test(`${match[1] ?? ''}${match[3] ?? ''}`))
        .flatMap((match) => (match[2] === undefined ? [] : [match[2]])),
    );
    const total = [...scripts].reduce((sum, src) => sum + scriptSize(path.join(nextDir, src)), 0);
    const kind = pageKind(path.relative(pagesDir, file), shops);
    largest.set(kind, Math.max(largest.get(kind) ?? 0, total));
  }

  let over = 0;
  console.log(app);
  for (const [kind, size] of [...largest.entries()].sort((a, b) => b[1] - a[1])) {
    const budget = budgetOf(kind);
    const ok = size <= budget;
    if (!ok) over += 1;
    console.log(
      `${ok ? 'ok  ' : 'OVER'} ${(size / KB).toFixed(1).padStart(6)} KB of ${budget / KB} KB  ${kind}`,
    );
  }
  return over;
}

const over =
  checkApp('storefront', (kind) => BUDGETS[kind] ?? DEFAULT_BUDGET) +
  checkApp('landing', () => LANDING_BUDGET);

if (over > 0) {
  console.error(
    `\n${over} page kind(s) over budget. Load parts that are not needed for the first paint later (next/dynamic or React.lazy).`,
  );
  process.exit(1);
}
