import { TicketPercentIcon } from 'lucide-react';
import { imageSources, type PointPrize } from '@smartapp/core';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { cn } from 'cn';
import { env } from '../env.js';

/** A points prize at a glance: the item's own photo, or a ticket for money off. */
export function PrizePic({
  prize,
  className,
}: {
  prize: Pick<PointPrize, 'kind' | 'image' | 'title'>;
  className?: string | undefined;
}) {
  if (prize.kind === 'discount')
    return (
      <span
        aria-hidden="true"
        className={cn(
          'flex size-14 shrink-0 items-center justify-center rounded-xl bg-highlight/20 text-warning-text',
          className,
        )}
      >
        <TicketPercentIcon className="size-6" />
      </span>
    );
  return (
    <span className={cn('block size-14 shrink-0 overflow-hidden rounded-xl', className)}>
      <ShopImage
        src={imageSources(prize.image, env.VITE_STOREFRONT_URL)}
        alt=""
        ratio="1:1"
        fallbackText={prize.title}
        sizes="64px"
        assetOrigin={env.VITE_STOREFRONT_URL}
      />
    </span>
  );
}
