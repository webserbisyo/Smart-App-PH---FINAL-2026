import { TicketPercentIcon } from 'lucide-react';
import { imageSources, type PointPrize } from '@smartapp/core';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { cn } from '@smartapp/ui/lib/utils';

/** A points prize as a picture: the item's photo, or a ticket for money off (T240). */
export function PrizePhoto({
  prize,
  sizes,
  className,
}: {
  prize: Pick<PointPrize, 'image' | 'kind'>;
  sizes: string;
  className?: string;
}) {
  if (prize.image)
    return (
      <ShopImage
        src={imageSources(prize.image)}
        alt=""
        ratio="1:1"
        sizes={sizes}
        fallbackIcon="gift"
        className={cn('shrink-0', className)}
      />
    );
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center bg-member-soft text-member-text',
        className,
      )}
    >
      <TicketPercentIcon className="size-1/2" />
    </span>
  );
}
