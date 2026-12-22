import { letterTheme, personInitials, personLetter, type OwnerAvatar } from '@smartapp/core';
import { useOwnerProfile } from '@smartapp/data';
import { Avatar, AvatarFallback } from '@smartapp/ui/components/avatar';
import { AVATAR_BG, PersonAvatar } from '@smartapp/ui/compositions/person-avatar';
import type * as React from 'react';
import { cn } from 'cn';
import { orderPhotoSrc } from './orders/order-photo.js';

// The owner's picture (decision T68): a ready-made face or a picture made from pieces on a theme
// colour, the initials, or their own photo. Ready-made files ship with the app, so they show at once.

// A new photo shows from this device until the page reloads (the mock keeps no file).
const localPhotos = new Map<string, string>();
export function rememberPhoto(ref: string, preview: string): void {
  localPhotos.set(ref, preview);
}

function photoSrc(ref: string): string | null {
  return localPhotos.get(ref) ?? orderPhotoSrc(ref, 256);
}

export function OwnerAvatarView({
  avatar,
  name,
  className,
  badge,
}: {
  avatar: OwnerAvatar;
  name: string;
  className?: string | undefined;
  // An AvatarBadge, such as the online dot.
  badge?: React.ReactNode;
}) {
  return (
    <PersonAvatar
      avatar={avatar}
      name={name}
      photoSrc={photoSrc}
      className={className}
      badge={badge}
    />
  );
}

/** The signed-in owner's picture, from their profile once it has loaded. */
export function MyAvatar({
  fallbackName,
  className,
  badge,
}: {
  fallbackName: string;
  className?: string;
  badge?: React.ReactNode;
}) {
  const profile = useOwnerProfile();
  if (!profile.data)
    return (
      <Avatar className={className}>
        <AvatarFallback>{personInitials(fallbackName) || '?'}</AvatarFallback>
        {badge}
      </Avatar>
    );
  return (
    <OwnerAvatarView
      avatar={profile.data.avatar}
      name={profile.data.name}
      className={className}
      badge={badge}
    />
  );
}

/**
 * A customer's picture on orders, chats and Members (T95, T191): a member's face or photo, or the first
 * letter of their name on one of 5 soft colours. The colour comes from the name, so one person looks the
 * same everywhere; `seed` picks it when there is no name to go by (a walk-in's order number).
 */
export function CustomerFace({
  avatar,
  name,
  seed,
  size,
  className,
  badge,
}: {
  avatar: OwnerAvatar | null;
  name: string;
  seed?: string | undefined;
  size?: 'default' | 'sm' | 'lg' | undefined;
  className?: string | undefined;
  // An AvatarBadge, such as the order type.
  badge?: React.ReactNode;
}) {
  if (avatar && avatar.kind !== 'initials')
    return (
      <PersonAvatar
        avatar={avatar}
        name={name}
        size={size}
        photoSrc={photoSrc}
        className={cn('shrink-0', className)}
        badge={badge}
      />
    );
  const theme = AVATAR_BG[avatar?.theme ?? letterTheme(seed ?? name)];
  return (
    <Avatar size={size ?? 'default'} className={cn('shrink-0', theme, className)}>
      <AvatarFallback
        className={cn('bg-transparent font-extrabold', size === 'lg' && 'text-base', theme)}
      >
        {personLetter(name) || '?'}
      </AvatarFallback>
      {badge}
    </Avatar>
  );
}
