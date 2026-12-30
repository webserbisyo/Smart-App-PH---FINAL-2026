'use client';

import type { ReactNode } from 'react';
import { cn } from 'cn';
import { srcsetUrls, type ImageSources } from '@smartapp/core/media';
import type { LogoBackground } from '@smartapp/core/schemas/enums';
import { Avatar, AvatarFallback, AvatarImage } from '@smartapp/ui/components/avatar';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { LOGO_BACKGROUND_CLASS } from '../lib/logo-background';
import { initials } from './shop-image';

const SIZE_CLASS = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-16 text-xl',
  // The logo over the Shop info cover (T206).
  xl: 'size-22 text-3xl sm:size-24',
} as const;

export interface ShopLogoProps {
  name: string;
  src: ImageSources | null;
  size?: keyof typeof SIZE_CLASS | undefined;
  isLoading?: boolean | undefined;
  // Square in lists (c-avatar-4); round inside the status ring (c-avatar-33).
  shape?: 'square' | 'round' | undefined;
  // Behind a see-through logo (T251): the owner's pick on the shop's own pages, none elsewhere.
  background?: LogoBackground | undefined;
  className?: string | undefined;
  // A small mark on the corner (the status dot, AvatarBadge), drawn inside the avatar.
  badge?: ReactNode;
}

const SHAPE_CLASS = { square: 'rounded-lg', round: 'rounded-full' } as const;

// Square logo (pattern c-avatar-4); initials on the shop colour when there is no logo or it fails (c-avatar-14).
export function ShopLogo({
  name,
  src,
  size = 'md',
  isLoading = false,
  shape = 'square',
  background = 'none',
  className,
  badge,
}: ShopLogoProps) {
  const radius = SHAPE_CLASS[shape];
  if (isLoading) {
    return <Skeleton className={cn('shrink-0 bg-skeleton', radius, SIZE_CLASS[size], className)} />;
  }
  const webp = src ? srcsetUrls(src.webp) : null;
  return (
    <Avatar
      className={cn(
        radius,
        shape === 'round' ? 'after:rounded-full' : 'after:rounded-lg',
        SIZE_CLASS[size],
        className,
      )}
      aria-label={name}
    >
      {src && webp ? (
        <AvatarImage
          src={webp[webp.length - 1]}
          srcSet={src.webp}
          sizes={size === 'xl' ? '96px' : '64px'}
          alt={name}
          className={cn(radius, LOGO_BACKGROUND_CLASS[background])}
        />
      ) : null}
      <AvatarFallback className={cn(radius, 'bg-shop-10 font-semibold text-shop-10-foreground')}>
        {initials(name)}
      </AvatarFallback>
      {badge}
    </Avatar>
  );
}
