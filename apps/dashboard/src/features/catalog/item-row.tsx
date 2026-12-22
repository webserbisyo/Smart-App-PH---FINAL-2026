import type * as React from 'react';
import {
  ArchiveIcon,
  BanIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  EyeOffIcon,
  HourglassIcon,
} from 'lucide-react';
import { catalogWords, itemPriceRange, type OwnerItem } from '@smartapp/core';
import { Status, StatusLabel } from '@smartapp/ui/components/status';
import { Button } from '@smartapp/ui/components/button';
import { Item } from '@smartapp/ui/components/item';
import { cn } from 'cn';
import { isItemSoldOut } from '@/app/catalog/sold-out';
import { CatalogPhoto } from './catalog-photo.js';

const statusLook = 'gap-1 px-2 py-0.5 font-semibold';

// Item states on the installed DiceUI Status (icon + word + colour), the same on every view (decision T43).
export function ItemStatusBadges({
  item,
  soldOut: withSoldOut = true,
}: {
  item: OwnerItem;
  // The list and the item say sold out beside their switch, so the badge stays out there (T194).
  soldOut?: boolean | undefined;
}) {
  if (item.status === 'archived') {
    return (
      <Status className={cn(statusLook, 'border-border bg-muted text-muted-foreground')}>
        <ArchiveIcon aria-hidden="true" className="size-3" />
        <StatusLabel>{catalogWords.archivedBadge}</StatusLabel>
      </Status>
    );
  }
  return (
    <>
      {withSoldOut && isItemSoldOut(item) ? (
        <Status className={cn(statusLook, 'border-warning/40 bg-warning-soft text-warning-text')}>
          <BanIcon aria-hidden="true" className="size-3" />
          <StatusLabel>{catalogWords.soldOutBadge}</StatusLabel>
        </Status>
      ) : null}
      {item.status === 'hidden' ? (
        <Status className={cn(statusLook, 'border-border bg-secondary text-secondary-foreground')}>
          <EyeOffIcon aria-hidden="true" className="size-3" />
          <StatusLabel>{catalogWords.hiddenBadge}</StatusLabel>
        </Status>
      ) : null}
      {item.noticeDays > 0 ? (
        <Status className={cn(statusLook, 'border-info/30 bg-info-soft text-info-text')}>
          <HourglassIcon aria-hidden="true" className="size-3" />
          <StatusLabel>{catalogWords.noticeBadge(item.noticeDays)}</StatusLabel>
        </Status>
      ) : null}
    </>
  );
}

/** An item while the owner changes the order (T46): the handle, the photo and name, and Move up and down. */
export function ReorderRow({
  item,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  dragHandle,
}: {
  item: OwnerItem;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  dragHandle: React.ReactNode;
}) {
  return (
    <Item variant="outline" className="flex-nowrap gap-3 rounded-2xl bg-card p-2.5">
      {dragHandle}
      <CatalogPhoto photoRef={item.photos[0] ?? null} alt="" className="size-10.5 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{item.name}</p>
        <p className="text-sm text-muted-foreground tabular">{itemPriceRange(item)}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 md:size-9"
        disabled={!canMoveUp}
        aria-label={catalogWords.moveUp}
        onClick={onMoveUp}
      >
        <ChevronUpIcon className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 md:size-9"
        disabled={!canMoveDown}
        aria-label={catalogWords.moveDown}
        onClick={onMoveDown}
      >
        <ChevronDownIcon className="size-4" />
      </Button>
    </Item>
  );
}
