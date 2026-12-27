import * as React from 'react';
import {
  ArrowUpDownIcon,
  GripVerticalIcon,
  PlusIcon,
  ChevronRightIcon,
  PencilIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  CATEGORY_ICON_STYLES,
  catalogWords,
  errorWords,
  startWords,
  type Category,
  type CategoryIconStyle,
} from '@smartapp/core';
import {
  useOwnerCategories,
  useOwnerItems,
  useSaveCategory,
  useSaveSortOrder,
  errorCodeOf,
} from '@smartapp/data';
import { useShop } from '@/app/shop';
import { useOnlineStatus } from '@/app/use-online-status';
import { CategoryMark } from '@/app/catalog/category-mark';
import { isItemSoldOut } from '@/app/catalog/sold-out';
import { ChoiceChips } from '@/app/choice-chips';
import { PageHead } from '@/app/shell/page-bar';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Sortable, SortableItem, SortableItemHandle } from '@smartapp/ui/components/reui/sortable';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { notify } from '@smartapp/ui/compositions/notify';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';

import { CatalogPhoto } from '../catalog-photo.js';
import { PhoneAddButton } from '../phone-add-button.js';
import { ReadyCategories } from '../ready-categories.js';
import { shopIconStyle } from '@/app/catalog/icon-style';
import { useCatalogTabs } from '../tabs.js';
import { CategorySheet } from '@/app/catalog/category-sheet';
import { cn } from 'cn';

export function CatalogCategoriesScreen() {
  const { kind } = useShop();
  const isOnline = useOnlineStatus();
  const isPhone = useFormFactor() === 'phone';

  const {
    data: categories = [],
    isLoading: catsLoading,
    error: catsError,
    refetch: refetchCats,
  } = useOwnerCategories();

  const { data: items = [] } = useOwnerItems();
  const saveSortOrder = useSaveSortOrder();
  const saveCategory = useSaveCategory();
  const iconStyle = shopIconStyle(categories);
  const styleLabel: Record<CategoryIconStyle, string> = {
    flat: catalogWords.styleFlat,
    color: catalogWords.styleColor,
    '3d': catalogWords.style3d,
  };

  // One icon style for the whole shop (decision T42): changing it restyles every category icon.
  async function handleStyleChange(style: CategoryIconStyle, undoTo?: CategoryIconStyle) {
    try {
      await Promise.all(
        categories.flatMap((cat) =>
          cat.icon && typeof cat.icon === 'object' && cat.icon.kind === 'fluent'
            ? [
                saveCategory.mutateAsync({
                  id: cat.id,
                  name: cat.name,
                  icon: { ...cat.icon, style },
                }),
              ]
            : [],
        ),
      );
      // Restyling every icon is reversible, so it gets Undo (ux.md s8); the Undo itself does not.
      notify({
        title: catalogWords.iconStyleSaved,
        tone: 'success',
        ...(undoTo
          ? { action: { label: catalogWords.undo, onClick: () => void handleStyleChange(undoTo) } }
          : {}),
      });
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  }

  // A shop that starts from nothing keeps the ready-made groups in view while it adds the first few.
  const none = !catsLoading && !catsError && categories.length === 0;
  const [starting, setStarting] = React.useState(none);
  if (none && !starting) setStarting(true);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [selectedCat, setSelectedCat] = React.useState<Category | null>(null);
  const [isReordering, setIsReordering] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState('');
  // The category just added or edited is outlined for a moment, like on Add-ons and Variants.
  const [highlightId, setHighlightId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!highlightId) return;
    document
      .getElementById(`category-${highlightId}`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const timer = window.setTimeout(() => setHighlightId(null), 2400);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  // What each category holds: how many, how many are sold out, and the first few photos.
  const contents = React.useMemo(() => {
    const map = new Map<string, { count: number; soldOut: number; photos: string[] }>();
    for (const item of items) {
      if (item.status === 'archived') continue;
      const entry = map.get(item.categoryId) ?? { count: 0, soldOut: 0, photos: [] };
      entry.count += 1;
      if (isItemSoldOut(item)) entry.soldOut += 1;
      const photo = item.photos[0];
      if (photo && entry.photos.length < 4) entry.photos.push(photo);
      map.set(item.categoryId, entry);
    }
    return map;
  }, [items]);

  function handleOpenAdd() {
    setSelectedCat(null);
    setSheetOpen(true);
  }

  function handleOpenEdit(cat: Category) {
    setSelectedCat(cat);
    setSheetOpen(true);
  }

  // Moves show at once; only a failed save speaks up, then the list reloads the saved order.
  function reorderFailed() {
    notify({ title: catalogWords.reorderFailed, tone: 'error' });
    void refetchCats();
  }

  function handleReorder(newOrder: Category[]) {
    const ids = newOrder.map((c) => c.id);
    saveSortOrder.mutate({ kind: 'category', ids }, { onError: reorderFailed });
  }

  function handleMove(cat: Category, direction: -1 | 1) {
    const currentIndex = categories.findIndex((c) => c.id === cat.id);
    if (currentIndex === -1) return;
    const targetIndex = currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;

    const reordered = [...categories];
    const [moved] = reordered.splice(currentIndex, 1);
    if (!moved) return;
    reordered.splice(targetIndex, 0, moved);

    setAnnouncement(catalogWords.movedAnnouncement(cat.name, targetIndex + 1, categories.length));
    saveSortOrder.mutate(
      { kind: 'category', ids: reordered.map((c) => c.id) },
      { onError: reorderFailed },
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      <PageHead
        title={catalogWords.title(kind)}
        tabs={useCatalogTabs()}
        actions={
          isPhone ? undefined : (
            <Button
              type="button"
              className="h-11 gap-1.5 font-bold md:h-10"
              onClick={handleOpenAdd}
            >
              <PlusIcon className="size-4" />
              {catalogWords.addCategory}
            </Button>
          )
        }
      />

      <div className="mx-auto w-full max-w-4xl flex-1 space-y-4 p-4 pb-24 md:p-6 md:pb-16">
        {/* Screen Reader Announcement */}
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>

        {categories.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">
                {catalogWords.categoriesHint}
              </p>
              {categories.length > 1 ? (
                <Button
                  type="button"
                  variant={isReordering ? 'default' : 'outline'}
                  className="h-11 gap-1.5 md:h-9"
                  onClick={() => setIsReordering(!isReordering)}
                >
                  <ArrowUpDownIcon className="size-4" />
                  {isReordering ? catalogWords.doneReordering : catalogWords.reorder}
                </Button>
              ) : null}
            </div>
            {!isReordering ? (
              <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 id="icon-style" className="text-sm font-bold">
                    {catalogWords.iconStyleLabel}
                  </h2>
                  <p className="text-sm text-muted-foreground">{catalogWords.iconStyleHelp}</p>
                </div>
                <ChoiceChips
                  look="segments"
                  label={catalogWords.iconStyleLabel}
                  labelledBy="icon-style"
                  choices={CATEGORY_ICON_STYLES.map((style) => ({
                    value: style,
                    label: styleLabel[style],
                  }))}
                  value={iconStyle}
                  onChange={(next) => void handleStyleChange(next, iconStyle)}
                  className="sm:w-64"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {catsLoading ? (
          // The hint row and the icon style card, held while loading so the list doesn't jump (T110).
          <div className="space-y-3" aria-hidden="true">
            <Skeleton className="h-11 w-full rounded-lg md:h-9" />
            <Skeleton className="h-18 w-full rounded-xl" />
          </div>
        ) : null}

        {/* Offline Banner */}
        {!isOnline && (
          <Notice tone="warning" icon={<WifiOffIcon />}>
            {catalogWords.offlineNotice}
          </Notice>
        )}

        {/* Loading Skeleton */}
        {catsLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl border border-border/60 bg-card p-4"
              >
                <div className="flex items-center gap-3.5">
                  <Skeleton className="size-10 rounded-xl" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
                <Skeleton className="h-8 w-16" />
              </div>
            ))}
          </div>
        ) : catsError ? (
          <PageError
            title={catalogWords.loadFailed}
            message={errorWords(errorCodeOf(catsError))}
            retryLabel={catalogWords.tryAgain}
            onRetry={() => void refetchCats()}
          />
        ) : categories.length === 0 ? (
          <div className="flex flex-col items-start gap-1">
            <h2 className="text-2xl leading-tight font-extrabold">{startWords.categories.title}</h2>
            <p className="text-muted-foreground">{startWords.categories.body}</p>
          </div>
        ) : (
          <>
            {/* One list (T200): a laptop always has the drag handles; Reorder adds the arrows, and the handles on a phone. */}
            <Sortable
              value={categories}
              getItemValue={(cat) => cat.id}
              onValueChange={handleReorder}
              role="list"
              aria-label={catalogWords.tabCategories}
              className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs"
            >
              {categories.map((cat, index) => (
                <SortableItem key={cat.id} value={cat.id} role="listitem" tabIndex={-1}>
                  <CategoryRow
                    category={cat}
                    {...(contents.get(cat.id) ?? EMPTY_CATEGORY)}
                    highlighted={highlightId === cat.id}
                    onEdit={() => handleOpenEdit(cat)}
                    reordering={isReordering}
                    first={index === 0}
                    last={index === categories.length - 1}
                    onMove={(direction) => handleMove(cat, direction)}
                  />
                </SortableItem>
              ))}
            </Sortable>
            <p className={cn('text-sm text-muted-foreground', !isReordering && 'max-md:hidden')}>
              {catalogWords.dragHint}
            </p>
          </>
        )}
        {starting && !catsLoading && !catsError && !isReordering ? (
          <ReadyCategories
            categories={categories}
            iconStyle={iconStyle}
            disabled={!isOnline}
            onAdded={setHighlightId}
          />
        ) : null}
      </div>

      <CategorySheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        category={selectedCat}
        onSaved={(saved) => setHighlightId(saved.id)}
      />

      {!catsLoading && !isReordering ? (
        <PhoneAddButton label={catalogWords.addCategory} onClick={handleOpenAdd} />
      ) : null}
    </div>
  );
}

const EMPTY_CATEGORY = { count: 0, soldOut: 0, photos: [] };

function CategoryRow({
  category,
  count,
  soldOut,
  photos,
  highlighted,
  onEdit,
  reordering,
  first,
  last,
  onMove,
}: {
  category: Category;
  count: number;
  soldOut: number;
  photos: readonly string[];
  highlighted: boolean;
  onEdit: () => void;
  reordering: boolean;
  first: boolean;
  last: boolean;
  onMove: (direction: -1 | 1) => void;
}) {
  return (
    <div
      id={`category-${category.id}`}
      className={cn(
        'relative flex min-h-20 items-center gap-3 bg-card p-3 transition-colors duration-base md:gap-4 md:px-4',
        reordering ? '' : 'hover:bg-muted/40',
        highlighted && 'bg-primary-soft',
      )}
    >
      {/* The whole row opens the category; the handle and the arrows sit on top of it. */}
      {reordering ? null : (
        <button
          type="button"
          onClick={onEdit}
          aria-label={catalogWords.editCategoryAria(category.name)}
          className="absolute inset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
        />
      )}
      <SortableItemHandle
        role="button"
        tabIndex={0}
        aria-label={catalogWords.reorderAria(category.name)}
        className={cn(
          'relative flex size-11 shrink-0 touch-none items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:size-9',
          !reordering && 'max-md:hidden',
        )}
      >
        <GripVerticalIcon className="size-5" />
      </SortableItemHandle>
      <span className="pointer-events-none relative flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted">
        <CategoryMark icon={category.icon} size="lg" />
      </span>
      <span className="pointer-events-none relative min-w-0 flex-1">
        <span className="block truncate text-base font-bold">{category.name}</span>
        <span className="block text-sm text-muted-foreground tabular-nums">
          {catalogWords.categoryItems(catalogWords.itemCount(count), soldOut)}
        </span>
      </span>
      {reordering ? (
        <span className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 text-muted-foreground hover:text-foreground md:size-9"
            disabled={first}
            aria-label={catalogWords.moveUp}
            onClick={() => onMove(-1)}
          >
            <ChevronUpIcon className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 text-muted-foreground hover:text-foreground md:size-9"
            disabled={last}
            aria-label={catalogWords.moveDown}
            onClick={() => onMove(1)}
          >
            <ChevronDownIcon className="size-4" />
          </Button>
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="pointer-events-none relative flex shrink-0 items-center gap-1.5"
        >
          {photos.map((photo, i) => (
            <CatalogPhoto
              key={`${i}-${photo}`}
              photoRef={photo}
              alt=""
              className={cn('size-11 rounded-lg', i > 1 ? 'max-lg:hidden' : 'max-sm:hidden')}
            />
          ))}
          <span className="ml-2.5 hidden h-10 items-center gap-1.5 rounded-lg border bg-background px-3.5 text-sm font-semibold md:flex">
            <PencilIcon className="size-4" />
            {catalogWords.edit}
          </span>
          <ChevronRightIcon className="size-4 text-muted-foreground md:hidden" />
        </span>
      )}
    </div>
  );
}
