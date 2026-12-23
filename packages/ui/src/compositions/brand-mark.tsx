import { cn } from 'cn';

/**
 * The brand marks we may show next to Lucide (decision T156, widening T77): only where a link opens
 * that brand or a payment goes through it. Each is a small SVG file in `public/brand/marks/` of both apps
 * (copied from `packages/ui/src/brand-marks/`, checked by a tooling test), shown as an image: no JavaScript
 * weight on the storefront, cached once by the phone. Facebook, Messenger, Google and Google Maps are
 * Simple Icons glyphs (CC0), white on the brand's colour in a circle; GCash and Maya are the brands' own
 * files (founder, 12-07).
 */
export const BRAND_MARKS = [
  'facebook',
  'messenger',
  'gcash',
  'maya',
  'google',
  'google-maps',
] as const;
export type BrandMarkName = (typeof BRAND_MARKS)[number];

export function brandMarkSrc(name: BrandMarkName): string {
  return `/brand/marks/${name}.svg`;
}

/**
 * One brand mark at icon size (20 px by default; pass size classes to change it). Decorative: the words
 * beside it name the brand. Maya is a wordmark, so it keeps its height and grows wider.
 */
export function BrandMark({
  name,
  className,
  loading,
}: {
  name: BrandMarkName;
  className?: string | undefined;
  /** `lazy` below the fold: the page then stops preloading the file ahead of its first pictures. */
  loading?: 'eager' | 'lazy' | undefined;
}) {
  return (
    <img
      src={brandMarkSrc(name)}
      loading={loading}
      alt=""
      aria-hidden="true"
      className={cn(
        'pointer-events-none shrink-0 object-contain select-none',
        // Maya's file is its wordmark, about 3 times wider than tall; the rest are round.
        name === 'maya' ? 'h-3 w-10' : 'size-5',
        className,
      )}
    />
  );
}
