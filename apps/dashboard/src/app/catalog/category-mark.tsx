import type { CategoryIcon as CategoryIconType, IconKey } from '@smartapp/core';
import { CategoryIcon } from '@smartapp/ui/compositions/category-icon';
import { env } from '@/app/env';

/** A category's own picture (Fluent icon, emoji or photo) at text size, beside its name (T200). */
export function CategoryMark({
  icon,
  size = 'sm',
}: {
  icon: CategoryIconType | IconKey;
  // sm beside a chip's or a row's word, md beside a section title, lg on a tile of its own.
  size?: 'sm' | 'md' | 'lg' | undefined;
}) {
  const look = LOOK[size];
  return (
    <CategoryIcon
      icon={icon}
      size={look.px}
      assetOrigin={env.VITE_STOREFRONT_URL}
      className={look.box}
      textClassName={look.text}
    />
  );
}

const LOOK = {
  sm: { px: 20, box: 'size-5 shrink-0 object-contain', text: 'text-base leading-none' },
  md: { px: 24, box: 'size-6 shrink-0 object-contain', text: 'text-xl leading-none' },
  lg: { px: 32, box: 'size-8 shrink-0 object-contain', text: 'text-3xl leading-none' },
} as const;
