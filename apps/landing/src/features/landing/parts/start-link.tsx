'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { cn } from '@smartapp/ui/lib/utils';
import { adSourceQuery } from '../ad-source';

const never = () => () => {};

/** Every Start button: a plain link to sign up, with the ad source added once the page runs. */
export function StartLink({
  href,
  look,
  size,
  className,
  children,
}: {
  href: string;
  look?: 'yellow';
  size?: 'sm';
  className?: string;
  children: ReactNode;
}) {
  const query = useSyncExternalStore(
    never,
    () => adSourceQuery(window.location.search),
    () => '',
  );
  return (
    <a
      href={`${href}${query}`}
      data-look={look}
      data-size={size}
      className={cn('land-btn', className)}
    >
      {children}
    </a>
  );
}
