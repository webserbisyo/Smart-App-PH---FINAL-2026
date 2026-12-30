import { coverOf, imageSources, type Storefront } from '@smartapp/core';
import { cn } from 'cn';
import { ShopCover } from './shop-cover';
import { ShopLogo } from './shop-logo';

// Where the cover and logo stand: the Shop info sheet, the Home card, or the Settings preview, which is a
// phone's sheet in a narrow column of a wide screen (so no wide-screen sizes there).
const LOOK = {
  sheet: {
    cover: 'h-48 sm:h-56',
    sizes: '(min-width: 640px) 512px, 100vw',
    logo: 'xl',
    logoAt: '-bottom-10 left-4 ring-popover sm:left-6',
  },
  card: {
    cover: 'h-26 lg:h-28',
    sizes: '(min-width: 1024px) 368px, 100vw',
    logo: 'lg',
    logoAt: '-bottom-7 left-3.5 ring-card',
  },
  preview: {
    cover: 'h-40',
    sizes: '352px',
    logo: 'xl',
    logoAt: '-bottom-10 left-4 ring-popover',
  },
} as const;

/**
 * The cover with the shop's logo over its edge (T206), on top of the Shop info sheet, the Home card and the
 * Settings › Shop preview (T229). The logo hangs half below the photo, so what follows starts beside it.
 */
export function ShopHead({
  storefront,
  size,
  origin,
}: {
  storefront: Pick<Storefront, 'info' | 'look'>;
  size: keyof typeof LOOK;
  // Where sample pictures live when this is not the storefront itself (the dashboard's previews).
  origin?: string | undefined;
}) {
  const { info, look } = storefront;
  const cover = coverOf(look);
  const at = LOOK[size];
  return (
    <div className="relative">
      <ShopCover
        src={imageSources(cover?.ref ?? null, origin)}
        y={cover?.y ?? 50}
        sizes={at.sizes}
        priority={size === 'sheet'}
        className={at.cover}
      />
      <ShopLogo
        name={info.name}
        src={imageSources(info.logo, origin)}
        size={at.logo}
        shape={look.logoShape === 'circle' ? 'round' : 'square'}
        background={look.logoBackground}
        className={cn('absolute ring-4', at.logoAt)}
      />
    </div>
  );
}
