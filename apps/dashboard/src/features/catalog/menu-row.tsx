import { GiftIcon, RotateCcwIcon, StarIcon } from 'lucide-react';
import { catalogWords, itemPriceRange, stockSellWords, type OwnerItem } from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { BigSwitch } from '@smartapp/ui/compositions/big-switch';
import { cn } from 'cn';
import { isItemSoldOut, isOutByCount, isSizeOut } from '@/app/catalog/sold-out';
import { CatalogPhoto } from './catalog-photo.js';
import type { ItemActions } from './components/item-actions.js';
import { ItemStatusBadges } from './item-row.js';
import { PrizeBadge } from './prize.js';

/** What customers can do with the item now, in the row's words. */
export function availabilityWord(item: Pick<OwnerItem, 'variants'>): string {
  if (isOutByCount(item)) return stockSellWords.noneLeft;
  if (isItemSoldOut(item)) {
    return item.variants.some((v) => v.availability === 'sold_out_today')
      ? catalogWords.soldOutTodayWord
      : catalogWords.soldOutBadge;
  }
  return item.variants.some(isSizeOut) ? catalogWords.someSoldOut : catalogWords.available;
}

export interface MenuRowProps {
  item: OwnerItem;
  actions: ItemActions;
  // Members win this item with their stamps.
  prize: boolean;
  // The item open beside the list.
  active: boolean;
  selecting: boolean;
  selected: boolean;
  onOpen: (item: OwnerItem) => void;
  onToggleSelect: (id: string) => void;
}

/**
 * One item in the Menu list (T194, the approved board): photo, name, price and one switch that says
 * whether customers can order it now. The rest is on the item beside the list.
 */
export function MenuRow({
  item,
  actions,
  prize,
  active,
  selecting,
  selected,
  onOpen,
  onToggleSelect,
}: MenuRowProps) {
  const soldOut = isItemSoldOut(item);
  const archived = item.status === 'archived';
  const word = availabilityWord(item);
  const versions = item.axes.length > 0 ? catalogWords.versionCount(item.variants.length) : null;
  return (
    <li
      data-slot="menu-row"
      data-active={active || undefined}
      className={cn(
        'relative flex min-h-18 items-center gap-3 px-3.5 py-2 transition-colors duration-base hover:bg-muted/40 md:min-h-14.5 md:gap-3.5 md:py-1.5',
        (active || selected) && 'bg-primary-soft hover:bg-primary-soft',
      )}
    >
      {/* The whole row opens the item (or ticks it); the switch sits on top of it. */}
      <button
        type="button"
        onClick={() => (selecting ? onToggleSelect(item.id) : onOpen(item))}
        aria-current={active || undefined}
        aria-label={item.name}
        className="absolute inset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      />
      {selecting ? (
        <Checkbox
          checked={selected}
          onCheckedChange={() => onToggleSelect(item.id)}
          aria-label={catalogWords.selectItemAria(item.name)}
          className="relative size-5"
        />
      ) : null}
      <CatalogPhoto
        photoRef={item.photos[0] ?? null}
        alt=""
        className={cn(
          'pointer-events-none relative size-13 rounded-xl md:size-10.5',
          (soldOut || archived) && 'opacity-50 grayscale',
        )}
      />
      <span className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-sm font-bold md:text-base md:font-semibold">
            {item.name}
          </span>
          {prize ? (
            <GiftIcon
              aria-hidden="true"
              className="size-3.5 shrink-0 text-member-text @2xl:hidden"
            />
          ) : null}
          {item.featured ? (
            <StarIcon
              role="img"
              aria-label={catalogWords.featuredLabel}
              className="size-3.5 shrink-0 fill-current text-warning-text @2xl:hidden"
            />
          ) : null}
        </span>
        <span className="truncate text-sm text-muted-foreground tabular-nums @xl:hidden">
          {[
            itemPriceRange(item),
            prize ? catalogWords.prizeBadge : null,
            word === catalogWords.available ? versions : word,
          ]
            .filter((part) => part !== null)
            .join(' · ')}
        </span>
      </span>
      <span className="pointer-events-none relative flex shrink-0 gap-1.5 empty:hidden">
        {prize ? <PrizeBadge className="hidden @2xl:inline-flex" /> : null}
        <ItemStatusBadges item={item} soldOut={false} />
        {item.featured ? (
          <Badge variant="warning-light" radius="full" className="hidden gap-1 @2xl:inline-flex">
            <StarIcon aria-hidden="true" />
            {catalogWords.featuredLabel}
          </Badge>
        ) : null}
      </span>
      <span className="pointer-events-none relative hidden w-32 shrink-0 text-right text-sm font-bold tabular-nums @xl:block">
        {itemPriceRange(item)}
      </span>
      {selecting ? null : archived ? (
        <Button
          type="button"
          variant="outline"
          className="relative h-11 gap-1.5 md:h-9"
          onClick={() => actions.restore(item)}
        >
          <RotateCcwIcon className="size-4" />
          {catalogWords.restore}
        </Button>
      ) : (
        <span className="relative flex shrink-0 items-center justify-end gap-2 @xl:w-40">
          <span
            className={cn(
              'pointer-events-none hidden truncate text-sm font-semibold text-muted-foreground @xl:inline',
              soldOut && 'text-destructive-text',
              word === catalogWords.someSoldOut && 'text-warning-text',
            )}
          >
            {word}
          </span>
          <BigSwitch
            checked={!soldOut}
            disabled={isOutByCount(item)}
            aria-label={catalogWords.availableAria(item.name)}
            onCheckedChange={(on) =>
              actions.setAvailability(item, on ? 'available' : 'sold_out_today')
            }
          />
        </span>
      )}
    </li>
  );
}
