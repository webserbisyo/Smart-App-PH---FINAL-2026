import { cn } from 'cn';
import { srcsetUrls, type ImageSources } from '@smartapp/core/media';
import { cssVars } from '../lib/css-vars';

/**
 * The cover photo on top of Shop info, the Home info card and the Editor's Cover photo part (T206). The photo
 * fills its box and `y` says which part shows (0 top, 100 bottom), so it is cut, never stretched. No photo:
 * the shop's colour with two soft circles. The colour also sits behind a photo while it loads or when it fails.
 * Decoration: the shop's name is always written next to it. Works on the server (no hooks).
 */
export function ShopCover({
  src,
  y,
  sizes,
  priority = false,
  className,
}: {
  src: ImageSources | null;
  y: number;
  sizes: string;
  priority?: boolean | undefined;
  // The box: its height or shape.
  className?: string | undefined;
}) {
  return (
    <div
      data-slot="shop-cover"
      className={cn('relative w-full shrink-0 overflow-hidden bg-shop-10', className)}
      style={cssVars({ '--cover-at': `50% ${y}%` })}
    >
      <span
        aria-hidden="true"
        className="absolute -top-10 -right-8 size-44 rounded-full bg-shop-10-foreground/10"
      />
      <span
        aria-hidden="true"
        className="absolute right-24 -bottom-16 size-36 rounded-full bg-scrim/10"
      />
      {src ? (
        <picture>
          {src.avif ? <source type="image/avif" srcSet={src.avif} sizes={sizes} /> : null}
          <source type="image/webp" srcSet={src.webp} sizes={sizes} />
          <img
            src={srcsetUrls(src.webp).at(-1)}
            alt=""
            sizes={sizes}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
            className="absolute inset-0 size-full object-cover object-(--cover-at)"
          />
        </picture>
      ) : null}
    </div>
  );
}
