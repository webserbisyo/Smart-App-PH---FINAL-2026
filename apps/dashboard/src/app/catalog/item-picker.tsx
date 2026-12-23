import * as React from 'react';
import { CheckIcon, PackageOpenIcon, SearchXIcon, XIcon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  imageSources,
  itemPickerWords,
  itemPriceLabel,
  variantLabel,
  vocab,
  type Category,
  type OwnerItem,
  type ShopKind,
} from '@smartapp/core';
import { errorCodeOf, useOwnerCategories, useOwnerItems } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@smartapp/ui/components/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@smartapp/ui/components/drawer';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Scroller } from '@smartapp/ui/components/scroller';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { env } from '@/app/env';
import { PageEmpty, PageError } from '@/app/page-state';
import { SearchField } from '@/app/search-field';
import { CategoryChips } from './category-chips.js';
import { ALL_CATEGORIES, pickableItems, pickerCategories, pickerResults } from './picker-items.js';
import { isItemSoldOut } from './sold-out.js';

const W = itemPickerWords;

export interface ItemPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // A food shop reads Menu, a retail shop Products.
  kind: ShopKind;
  title: string;
  description?: string | undefined;
  // What the page uses now; the picker opens on it.
  itemId: string | null;
  variantId?: string | null | undefined;
  // Ask which size or version as well (the stamp card's prize).
  withVariants?: boolean | undefined;
  actionLabel: string;
  onUse: (item: OwnerItem, variantId: string | null) => void;
}

/**
 * Picks one item the way New order does (T200): search, categories with their icons, photo tiles with the
 * price, then the size. A wide dialog on a laptop, a full sheet on a phone. The stamp card's prize and the
 * item a news post opens use it, so a menu of 200 items is as quick to pick from as one of 10.
 */
export function ItemPicker({ open, onOpenChange, title, description, ...rest }: ItemPickerProps) {
  const isPhone = useFormFactor() === 'phone';
  const searchRef = React.useRef<HTMLInputElement>(null);
  const close = () => onOpenChange(false);
  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerContent className="h-full max-h-vh-92 overflow-hidden pb-safe">
          <RootMark mark="sheet" />
          <PickerBody
            {...rest}
            onClose={close}
            title={<DrawerTitle className="text-lg font-extrabold">{title}</DrawerTitle>}
            description={
              description ? <DrawerDescription>{description}</DrawerDescription> : undefined
            }
            phone
          />
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        // Type right away with a mouse; a finger would only get the keyboard over the photos.
        initialFocus={(opened) => (opened === 'touch' ? true : searchRef.current)}
        className="flex h-190 max-h-vh-85 flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-5xl"
      >
        <PickerBody
          {...rest}
          searchRef={searchRef}
          onClose={close}
          title={<DialogTitle className="text-xl font-extrabold">{title}</DialogTitle>}
          description={
            description ? <DialogDescription>{description}</DialogDescription> : undefined
          }
        />
      </DialogContent>
    </Dialog>
  );
}

interface PickerBodyProps extends Omit<
  ItemPickerProps,
  'open' | 'onOpenChange' | 'title' | 'description'
> {
  title: React.ReactNode;
  description?: React.ReactNode;
  onClose: () => void;
  searchRef?: React.Ref<HTMLInputElement>;
  phone?: boolean;
}

/** Mounted only while the picker is open, so every visit starts on the item in use with an empty search. */
function PickerBody({
  kind,
  title,
  description,
  itemId,
  variantId = null,
  withVariants = false,
  actionLabel,
  onUse,
  onClose,
  searchRef,
  phone = false,
}: PickerBodyProps) {
  const catalogWord = vocab(kind).catalog;
  const itemsQuery = useOwnerItems();
  const categoriesQuery = useOwnerCategories();
  const all = itemsQuery.data;
  const items = React.useMemo(() => pickableItems(all ?? []), [all]);
  const categories = React.useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState<string>(ALL_CATEGORIES);
  const [picked, setPicked] = React.useState({ itemId, variantId });

  const item = (all ?? []).find((i) => i.id === picked.itemId);
  const variant = item?.variants.find((v) => v.id === picked.variantId) ?? item?.variants[0];
  const searching = query.trim() !== '';
  const shown = React.useMemo(
    () => pickerResults(items, categories, { query, category }),
    [items, categories, query, category],
  );
  const heading = searching
    ? W.found(shown.length)
    : (categories.find((c) => c.id === category)?.name ?? W.allItems);

  let body: React.ReactNode;
  if (itemsQuery.isPending) body = <PickerSkeleton />;
  else if (itemsQuery.isError)
    body = (
      <PageError
        title={W.errorTitle}
        message={errorWords(errorCodeOf(itemsQuery.error))}
        retryLabel={W.tryAgain}
        onRetry={() => void itemsQuery.refetch()}
      />
    );
  else if (items.length === 0)
    body = (
      <PageEmpty
        variant="box"
        icon={<PackageOpenIcon />}
        title={W.empty(catalogWord)}
        description={W.emptyBody}
      />
    );
  else if (shown.length === 0)
    body = (
      <PageEmpty
        variant="box"
        icon={<SearchXIcon />}
        title={W.noMatch(query.trim())}
        description={W.noMatchBody}
        action={
          <Button variant="outline" className="h-11" onClick={() => setQuery('')}>
            {W.clearSearch}
          </Button>
        }
      />
    );
  else
    body = (
      <section className="flex flex-col gap-2.5" aria-label={heading}>
        <p className="text-sm font-semibold text-muted-foreground" aria-live="polite">
          {heading}
        </p>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
          {shown.map((i, index) => (
            <li key={i.id} className="min-w-0">
              <PickTile
                item={i}
                icon={categories.find((c) => c.id === i.categoryId)?.icon}
                active={i.id === picked.itemId}
                priority={index < 6}
                onPick={() =>
                  setPicked((now) =>
                    now.itemId === i.id
                      ? now
                      : { itemId: i.id, variantId: i.variants[0]?.id ?? null },
                  )
                }
              />
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <>
      <div className="flex shrink-0 flex-col gap-3 px-4 pt-3 pb-3 md:px-6 md:pt-5">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1.5">
            {title}
            {description}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={W.close}
            onClick={onClose}
            className="size-11 shrink-0 rounded-xl"
          >
            <XIcon />
          </Button>
        </div>
        <SearchField
          inputRef={searchRef}
          value={query}
          onChange={setQuery}
          placeholder={W.search(catalogWord)}
          ariaLabel={W.search(catalogWord)}
          clearLabel={W.clearSearch}
          className="bg-background md:h-11 dark:bg-background"
        />
        <CategoryChips
          label={W.categories}
          allLabel={W.all}
          total={items.length}
          categories={pickerCategories(items, categories)}
          value={searching ? '' : category}
          onChange={(next) => {
            setCategory(next);
            setQuery('');
          }}
        />
      </div>
      <ScrollHint className="px-4 pb-3 md:px-6">{body}</ScrollHint>
      <div className="flex shrink-0 flex-col gap-3 border-t bg-popover px-4 py-3 md:flex-row md:items-center md:gap-4 md:px-6">
        {item ? (
          <div className="flex min-w-0 items-center gap-3 md:max-w-xs md:shrink-0">
            <span className="block size-12 shrink-0 overflow-hidden rounded-xl">
              <ItemPhoto item={item} categories={categories} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-bold">{item.name}</span>
              <span className="block text-sm font-semibold text-muted-foreground tabular-nums">
                {withVariants && variant ? formatPeso(variant.price) : itemPriceLabel(item)}
              </span>
            </span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{W.nothingPicked}</p>
        )}
        {withVariants && item && variant && item.variants.length > 1 ? (
          <Scroller
            orientation="horizontal"
            hideScrollbar
            className="min-w-0 md:ml-auto md:flex-initial"
          >
            <ChoiceChips
              label={W.which}
              value={variant.id}
              onChange={(id) => setPicked({ itemId: item.id, variantId: id })}
              choices={item.variants.map((v) => ({
                value: v.id,
                label: (
                  <span className="flex flex-col items-center leading-tight">
                    <span>{variantLabel(v)}</span>
                    <span className="tabular-nums">{formatPeso(v.price)}</span>
                  </span>
                ),
              }))}
              className="w-max min-w-full flex-nowrap md:min-w-0"
              itemClassName="h-12 flex-1 md:flex-initial"
            />
          </Scroller>
        ) : null}
        <Button
          type="button"
          disabled={!item}
          onClick={() => {
            if (!item) return;
            onUse(item, variant?.id ?? null);
            onClose();
          }}
          className={cn(
            'h-12 shrink-0 px-6 text-base font-bold',
            (!withVariants || !item || item.variants.length < 2) && 'md:ml-auto',
          )}
        >
          {actionLabel}
        </Button>
      </div>
      {phone ? <span className="h-1 shrink-0" aria-hidden="true" /> : null}
    </>
  );
}

function ItemPhoto({ item, categories }: { item: OwnerItem; categories: readonly Category[] }) {
  const photo = item.photos[0];
  return (
    <ShopImage
      src={photo ? imageSources(photo, env.VITE_STOREFRONT_URL) : null}
      alt=""
      ratio="1:1"
      fallbackIcon={categories.find((c) => c.id === item.categoryId)?.icon}
      fallbackText={item.name}
      sizes="64px"
      assetOrigin={env.VITE_STOREFRONT_URL}
    />
  );
}

function PickTile({
  item,
  icon,
  active,
  priority,
  onPick,
}: {
  item: OwnerItem;
  icon: Category['icon'] | undefined;
  active: boolean;
  priority: boolean;
  onPick: () => void;
}) {
  const photo = item.photos[0];
  const soldOut = isItemSoldOut(item);
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={cn(
        'relative flex h-full w-full flex-col gap-1.5 rounded-2xl bg-muted p-1.5 text-left ring-1 ring-border transition-shadow duration-base outline-none focus-visible:ring-3 focus-visible:ring-ring hover-hover:hover:shadow-md',
        active && 'bg-primary-soft ring-2 ring-primary',
      )}
    >
      <span className="relative block overflow-hidden rounded-xl">
        <ShopImage
          src={photo ? imageSources(photo, env.VITE_STOREFRONT_URL) : null}
          alt=""
          ratio="1:1"
          fallbackIcon={icon}
          fallbackText={item.name}
          sizes="(min-width: 1024px) 150px, (min-width: 640px) 22vw, 31vw"
          priority={priority}
          assetOrigin={env.VITE_STOREFRONT_URL}
        />
        {soldOut ? (
          <Badge
            variant="invert"
            size="sm"
            radius="full"
            className="absolute inset-x-1 bottom-1 justify-center"
          >
            {W.soldOut}
          </Badge>
        ) : null}
        {active ? (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm"
          >
            <CheckIcon className="size-4" />
          </span>
        ) : null}
      </span>
      <span className="line-clamp-2 min-h-8 px-1 text-xs leading-4 font-semibold break-words sm:min-h-10 sm:text-sm sm:leading-5">
        {item.name}
      </span>
      <span className="px-1 pb-1 text-sm font-semibold whitespace-nowrap text-muted-foreground tabular-nums">
        {itemPriceLabel(item)}
      </span>
    </button>
  );
}

function PickerSkeleton() {
  return (
    <div
      className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6"
      aria-hidden="true"
    >
      {Array.from({ length: 12 }, (_, i) => (
        <Skeleton key={i} className="aspect-3/4 w-full rounded-2xl" />
      ))}
    </div>
  );
}
