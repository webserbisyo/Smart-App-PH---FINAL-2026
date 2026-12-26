import type * as React from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@smartapp/ui/components/avatar';
import { initials } from '@smartapp/ui/compositions/shop-image';
import { cn } from 'cn';
import { orderPhotoSrc } from '../orders/order-photo.js';

/** An item's photo at any size (the small lists use LinePhoto); its initials when there is none. */
export function ItemPic({
  name,
  photo,
  width = 256,
  className,
  children,
}: {
  name: string;
  photo: string | null;
  // The width to ask the picture server for.
  width?: number;
  className?: string | undefined;
  // A badge on the photo.
  children?: React.ReactNode;
}) {
  const src = orderPhotoSrc(photo, width);
  return (
    <Avatar
      aria-hidden="true"
      className={cn('size-11 overflow-hidden rounded-xl after:hidden', className)}
    >
      {src ? (
        <AvatarImage src={src} alt="" loading="lazy" className="aspect-auto rounded-none" />
      ) : null}
      <AvatarFallback className="rounded-none font-bold">{initials(name)}</AvatarFallback>
      {children}
    </Avatar>
  );
}
