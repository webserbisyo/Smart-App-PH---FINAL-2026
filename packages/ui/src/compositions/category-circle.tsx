import { cn } from 'cn';
import type { CategoryIcon as CategoryIconType, IconKey } from '@smartapp/core/icons';
import { IconTile } from '@smartapp/ui/components/reui/icon-tile';
import { CategoryIcon } from './category-icon';

const SIZE = {
  // The small round picture beside a category's name (menu list and headers).
  sm: { tile: 'size-8', px: 32, icon: 'size-5', emoji: 'text-base' },
  md: { tile: 'size-10', px: 40, icon: 'size-6', emoji: 'text-xl' },
  // Home's row: 64 px on a phone, 72 px from 1024 px.
  lg: { tile: 'size-16 lg:size-18', px: 72, icon: 'size-9 lg:size-10', emoji: 'text-3xl' },
} as const;

export interface CategoryCircleProps {
  icon: CategoryIconType | IconKey;
  size?: keyof typeof SIZE | undefined;
  className?: string | undefined;
}

/**
 * A category in one circle with one thin edge (T251): an uploaded photo fills it, an icon or emoji sits in the
 * middle. It is grey until the photo arrives, never an empty white ring.
 */
export function CategoryCircle({ icon, size = 'md', className }: CategoryCircleProps) {
  const at = SIZE[size];
  const photo = typeof icon === 'object' && icon.kind === 'image';
  return (
    <IconTile
      variant="outline"
      radius="full"
      className={cn(
        'overflow-hidden',
        photo ? 'bg-skeleton *:size-full' : 'bg-card',
        at.tile,
        className,
      )}
    >
      <CategoryIcon
        icon={icon}
        size={at.px}
        className={photo ? 'size-full object-cover' : cn(at.icon, 'object-contain')}
        textClassName={at.emoji}
      />
    </IconTile>
  );
}
