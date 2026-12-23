import { coverOf, imageSources, type Storefront } from '@smartapp/core';
import { ShopCover } from '@smartapp/ui/compositions/shop-cover';
import { ShopLogo } from '@smartapp/ui/compositions/shop-logo';
import { cn } from '@smartapp/ui/lib/utils';

/**
 * The cover with the shop's logo over its edge (T206), on top of the Shop info sheet and the Home card. The
 * logo hangs half below the photo, so what follows starts beside it.
 */
export function ShopHead({
  storefront,
  size,
}: {
  storefront: Pick<Storefront, 'info' | 'look'>;
  size: 'sheet' | 'card';
}) {
  const { info, look } = storefront;
  const cover = coverOf(look);
  const sheet = size === 'sheet';
  return (
    <div className="relative">
      <ShopCover
        src={imageSources(cover?.ref ?? null)}
        y={cover?.y ?? 50}
        sizes={sheet ? '(min-width: 640px) 512px, 100vw' : '(min-width: 1024px) 368px, 100vw'}
        priority={sheet}
        className={sheet ? 'h-48 sm:h-56' : 'h-26 lg:h-28'}
      />
      <ShopLogo
        name={info.name}
        src={imageSources(info.logo)}
        size={sheet ? 'xl' : 'lg'}
        shape={look.logoShape === 'circle' ? 'round' : 'square'}
        className={cn(
          'absolute ring-4',
          sheet ? '-bottom-10 left-4 ring-popover sm:left-6' : '-bottom-7 left-3.5 ring-card',
        )}
      />
    </div>
  );
}
