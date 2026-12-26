import type { ShopKind } from '@smartapp/core';
import { AvatarBadge } from '@smartapp/ui/components/avatar';
import { cn } from 'cn';
import { OwnerAvatarView } from '../owner-avatar.js';
import { useShop } from '../shop.js';
import { roleLook, type StaffPerson } from './people.js';

const SIZE = {
  sm: { face: 'size-8', badge: 'size-4! *:size-2.5!' },
  md: { face: 'size-11', badge: 'size-5! *:size-3!' },
  lg: { face: 'size-16', badge: 'size-6! *:size-3.5!' },
  xl: { face: 'size-20', badge: 'size-7! *:size-4!' },
} as const;

/** A staff member's face with their job on the corner, like the order type on a customer's face (T191). */
export function StaffFace({
  person,
  size = 'md',
  badge = true,
  className,
}: {
  person: StaffPerson;
  size?: keyof typeof SIZE;
  badge?: boolean;
  className?: string | undefined;
}) {
  const shop = useShop();
  const look = SIZE[size];
  const Icon = roleLook(person.role, shop.kind).icon;
  return (
    <OwnerAvatarView
      avatar={person.avatar}
      name={person.name}
      className={cn('shrink-0', look.face, className)}
      badge={
        badge ? (
          <AvatarBadge
            aria-hidden="true"
            className={cn('-right-1 -bottom-1 bg-foreground text-background ring-card', look.badge)}
          >
            <Icon strokeWidth={2.5} />
          </AvatarBadge>
        ) : undefined
      }
    />
  );
}

/** "Cashier" with its icon, on one quiet pill. */
export function RoleTag({
  person,
  kind,
  className,
}: {
  person: StaffPerson;
  kind: ShopKind;
  className?: string | undefined;
}) {
  const look = roleLook(person.role, kind);
  const Icon = look.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground',
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {look.name}
    </span>
  );
}
