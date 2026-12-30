'use client';

import { PlusIcon } from 'lucide-react';
import { imageSources, itemPriceLabel, words, type Item } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Hitbox } from '@smartapp/ui/components/hitbox';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { cn } from '@smartapp/ui/lib/utils';
import { useQuickAdd } from '../../menu/use-quick-add';

export interface BasketGoesWellWithProps {
  items: readonly Item[];
  // An item with choices opens over the basket and comes back to it (T127).
  onOpenItem: (itemId: string) => void;
  // One row high from tablets up, for checkout where the page is about finishing.
  compact?: boolean | undefined;
  className?: string | undefined;
}

/**
 * "Goes well with" (T127): photo tiles side by side on a tinted band, so it never reads as more lines of
 * the order. The "+" sits on the photo, like the menu.
 */
export function BasketGoesWellWith({
  items,
  onOpenItem,
  compact = false,
  className,
}: BasketGoesWellWithProps) {
  const quickAdd = useQuickAdd();
  if (items.length === 0) return null;

  // Same rule as the menu "+": added with its default add-ons, else its sheet opens (T127).
  const handleAdd = (item: Item) => {
    if (!quickAdd(item, { inBasket: true })) onOpenItem(item.id);
  };

  return (
    <section
      aria-label={words.basket.goesWellWith}
      className={cn('flex flex-col gap-2.5 bg-muted/60', className)}
    >
      <h3 className="text-sm font-semibold text-foreground">{words.basket.goesWellWith}</h3>
      <ul className="grid grid-cols-3 gap-2.5">
        {items.map((item) => (
          <li key={item.id} className="relative min-w-0">
            <button
              type="button"
              onClick={() => onOpenItem(item.id)}
              className={cn(
                'flex w-full min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                compact &&
                  'sm:max-lg:flex-row sm:max-lg:items-center sm:max-lg:gap-2.5 sm:max-lg:pr-9',
              )}
            >
              <ShopImage
                src={item.photos[0] ? imageSources(item.photos[0]) : null}
                alt=""
                ratio="4:3"
                sizes="200px"
                fallbackText={item.name}
                className={cn('rounded-xl', compact && 'sm:max-lg:w-16 sm:max-lg:shrink-0')}
              />
              <span className="flex w-full min-w-0 flex-col">
                <span
                  className={cn(
                    'truncate text-xs font-medium text-foreground',
                    compact && 'sm:max-lg:line-clamp-2 sm:max-lg:whitespace-normal',
                  )}
                >
                  {item.name}
                </span>
                <span className="text-xs text-muted-foreground tabular">
                  {itemPriceLabel(item)}
                </span>
              </span>
            </button>
            <Hitbox
              size="lg"
              radius="full"
              className={cn(
                'absolute top-1.5 right-1.5',
                compact && 'sm:max-lg:top-1/2 sm:max-lg:right-0 sm:max-lg:-translate-y-1/2',
              )}
              render={
                <Button
                  size="icon-sm"
                  className="rounded-full shadow-sm"
                  aria-label={words.storefrontShell.menu.addItem(item.name)}
                  onClick={() => handleAdd(item)}
                >
                  <PlusIcon aria-hidden="true" className="size-4" />
                </Button>
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
