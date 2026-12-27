import type { OwnerItem } from '@smartapp/core';
import { ItemPic } from '@/app/pro/photo';
import { cn } from 'cn';

/** The items that use a set, as photos one over the other: the owner knows them faster than a count. */
export function ItemStack({
  items,
  max = 3,
  className,
}: {
  items: readonly OwnerItem[];
  max?: number;
  className?: string | undefined;
}) {
  const more = items.length - max;
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 -space-x-3', className)}>
      {items.slice(0, max).map((i) => (
        <ItemPic
          key={i.id}
          name={i.name}
          photo={i.photos[0] ?? null}
          width={128}
          className="size-10 ring-2 ring-card"
        />
      ))}
      {more > 0 ? (
        <span className="z-10 flex size-10 items-center justify-center rounded-xl bg-muted text-xs font-bold tabular-nums ring-2 ring-card">
          +{more}
        </span>
      ) : null}
    </span>
  );
}
