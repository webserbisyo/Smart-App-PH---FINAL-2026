// Makes the landing page's lighter pictures (T214): an AVIF beside every WebP in apps/landing/public/landing,
// and a 640 px one for the wide laptop screens, which phones load. Run it again after replacing a picture:
// pnpm --filter @smartapp/tooling landing:media          only what is new or changed
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(root, 'apps/landing/public/landing');
const WIDE = 1200;
const PHONE_WIDTH = 640;
// Screens have small text, so colours keep their full detail (4:4:4).
const AVIF = { quality: 52, effort: 3, chromaSubsampling: '4:4:4' } as const;

function isFresh(target: string, source: string): boolean {
  return fs.existsSync(target) && fs.statSync(target).mtimeMs >= fs.statSync(source).mtimeMs;
}

let before = 0;
let after = 0;
for (const file of fs.readdirSync(DIR).filter((name) => name.endsWith('.webp'))) {
  const source = path.join(DIR, file);
  const base = source.replace(/\.webp$/, '');
  const { width } = await sharp(source).metadata();
  if (!isFresh(`${base}.avif`, source)) await sharp(source).avif(AVIF).toFile(`${base}.avif`);
  if (width >= WIDE && !isFresh(`${base}-${PHONE_WIDTH}.avif`, source)) {
    await sharp(source).resize(PHONE_WIDTH).avif(AVIF).toFile(`${base}-${PHONE_WIDTH}.avif`);
  }
  before += fs.statSync(source).size;
  after += fs.statSync(`${base}.avif`).size;
}
console.log(`WebP ${Math.round(before / 1024)} KB, AVIF ${Math.round(after / 1024)} KB`);
