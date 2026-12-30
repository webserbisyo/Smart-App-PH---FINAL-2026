import type { AiItem } from '@smartapp/core';
import { cn } from 'cn';
import { CategoryIcon } from '@smartapp/ui/compositions/category-icon';
import { env } from '@/app/env';
import { ItemPic } from '@/app/item-pic';

/** The item's photo, or the icon that stands in for it on a soft tile (T254). */
export function ItemFace({
  item,
  className,
}: {
  item: Pick<AiItem, 'name' | 'photo' | 'icon'>;
  className?: string | undefined;
}) {
  if (item.photo) return <ItemPic name={item.name} photo={item.photo} className={className} />;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10',
        className,
      )}
    >
      <CategoryIcon
        icon={{ kind: 'fluent', key: item.icon, style: '3d' }}
        size={64}
        assetOrigin={env.VITE_STOREFRONT_URL}
        className="size-2/3"
      />
    </span>
  );
}
