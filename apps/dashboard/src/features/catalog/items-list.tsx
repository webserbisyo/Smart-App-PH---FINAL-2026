import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  PlusIcon,
  ArchiveIcon,
  ArrowUpDownIcon,
  WifiOffIcon,
  CameraIcon,
  SearchXIcon,
  SmartphoneIcon,
  TagIcon,
  ListIcon,
  LayoutGridIcon,
  ListChecksIcon,
  GripVerticalIcon,
  EllipsisIcon,
} from 'lucide-react';
import {
  catalogWords,
  errorWords,
  samplePackFor,
  startWords,
  type OwnerItem,
  type Category,
} from '@smartapp/core';
import {
  useOwnerItems,
  useOwnerCategories,
  useOwnerOptionGroups,
  useSaveSortOrder,
  useSaveItem,
  useSetItemStatus,
  useBulkSetSoldOut,
  useBulkSetItemStatus,
  useBulkMoveCategory,
  useAdapters,
  useApplySamplePack,
  errorCodeOf,
} from '@smartapp/data';
import { useShop } from '@/app/shop';
import { useOnlineStatus } from '@/app/use-online-status';
import { useDockClearance } from '@/app/use-dock-clearance';
import { Notice } from '@/app/notice';
import { SearchField } from '@/app/search-field';
import { PageHead } from '@/app/shell/page-bar';
import { useMediaQuery } from '@/app/use-media-query';
import { useSearchText } from '@/app/use-search-text';
import { PageEmpty, PageError } from '@/app/page-state';
import { StartPage } from '@/app/start-page';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Sortable, SortableItem, SortableItemHandle } from '@smartapp/ui/components/reui/sortable';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { notify } from '@smartapp/ui/compositions/notify';
import { draftOf } from '@/app/catalog/draft-of';
import { ItemPanel } from './item-panel.js';
import { ReorderRow } from './item-row.js';
import { MenuPills, type MenuGroup } from './menu-pills.js';
import { MenuRow } from './menu-row.js';
import { usePrizeItems } from './prize.js';
import { ItemsGrid } from './components/items-grid.js';
import { ItemsActionBar } from './components/items-action-bar.js';
import { SamplesBanner } from './samples-banner.js';
import { PhoneAddButton } from './phone-add-button.js';
import { CategoryMark } from '@/app/catalog/category-mark';
import { isItemSoldOut } from '@/app/catalog/sold-out';
import { useItemActions } from './components/item-actions.js';
import { cn } from 'cn';
import {
  useCatalogSearch,
  useCatalogTabs,
  useSetCatalogSearch,
  type CatalogFilter,
} from './tabs.js';

// Table view is hidden for launch (decision T41); it comes back for big menus.
type CatalogView = 'list' | 'grid';

const START_ICONS = [CameraIcon, TagIcon, SmartphoneIcon] as const;
const LOCAL_STORAGE_VIEW_KEY = 'smartapp:catalog:view';

const FALLBACK_GENERAL_CATEGORY: Category = {
  id: 'uncategorized',
  name: catalogWords.categoryGeneral,
  sort: 0,
  icon: { kind: 'fluent', key: 'other', style: 'flat' },
};

const FALLBACK_OTHER_CATEGORY: Category = {
  id: 'other',
  name: catalogWords.categoryOther,
  sort: 999,
  icon: { kind: 'fluent', key: 'other', style: 'flat' },
};

// The list is the first look (T194): it shows the whole menu's prices and what is sold out at a glance.
function getDefaultView(): CatalogView {
  try {
    return localStorage.getItem(LOCAL_STORAGE_VIEW_KEY) === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}

/**
 * The Menu (T194, the approved board): the groups in one row, short rows by category with one switch each,
 * and the item beside the list on a wide laptop. Photos view, Select, Reorder and the archive are all here.
 */
export function ItemsList() {
  const navigate = useNavigate();
  const { kind, slug } = useShop();
  const isOnline = useOnlineStatus();
  const dockClearance = useDockClearance();
  const { ownerSamples } = useAdapters();
  const applySamples = useApplySamplePack();
  const { actions, dialogs } = useItemActions();
  const tabs = useCatalogTabs();

  const {
    data: items,
    isLoading: itemsLoading,
    error: itemsError,
    refetch: refetchItems,
  } = useOwnerItems();
  const {
    data: categories,
    isLoading: catsLoading,
    error: catsError,
    refetch: refetchCats,
  } = useOwnerCategories();

  const saveSortOrder = useSaveSortOrder();
  const saveItem = useSaveItem();
  const setStatus = useSetItemStatus();
  const bulkSetSoldOut = useBulkSetSoldOut();
  const bulkSetStatus = useBulkSetItemStatus();
  const bulkMoveCategory = useBulkMoveCategory();

  const [view, setView] = React.useState<CatalogView>(getDefaultView);
  const [selecting, setSelecting] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  // Search, group and the open item live in the address, so Back from an item restores them (T47).
  const listSearch = useCatalogSearch();
  const setListSearch = useSetCatalogSearch();
  const q = listSearch.q ?? '';
  const commitQ = React.useCallback(
    (next: string) => setListSearch({ q: next || undefined }, { replace: true }),
    [setListSearch],
  );
  const [search, setSearch] = useSearchText(q, commitQ);
  const filter: CatalogFilter = listSearch.filter ?? 'all';
  const cat = categories?.some((c) => c.id === listSearch.cat) ? listSearch.cat : undefined;
  const isPhone = useFormFactor() === 'phone';
  const wide = useMediaQuery('(min-width: 1280px)');
  const { data: groups } = useOwnerOptionGroups();
  const [isReordering, setIsReordering] = React.useState(false);
  const prizeItems = usePrizeItems();
  const [announcement, setAnnouncement] = React.useState('');

  const nonArchivedItems = React.useMemo(
    () => (items ?? []).filter((item) => item.status !== 'archived'),
    [items],
  );

  const archivedItems = React.useMemo(
    () => (items ?? []).filter((item) => item.status === 'archived'),
    [items],
  );
  const isArchived = filter === 'archived';

  const counts: Record<CatalogFilter, number> = {
    all: nonArchivedItems.length,
    sold_out: nonArchivedItems.filter(isItemSoldOut).length,
    hidden: nonArchivedItems.filter((item) => item.status === 'hidden').length,
    archived: archivedItems.length,
  };
  const perCategory = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const item of nonArchivedItems)
      map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1);
    return map;
  }, [nonArchivedItems]);

  const filteredItems = React.useMemo(() => {
    const query = q.toLowerCase().trim();
    // Archived items show only under their own filter (decision T43).
    const source = filter === 'archived' ? archivedItems : nonArchivedItems;
    return source.filter((item) => {
      if (filter === 'sold_out' && !isItemSoldOut(item)) return false;
      if (filter === 'hidden' && item.status !== 'hidden') return false;
      if (cat && item.categoryId !== cat) return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        (item.description?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [nonArchivedItems, archivedItems, filter, cat, q]);

  const groupedSections = React.useMemo(() => {
    if (!categories || categories.length === 0) {
      return filteredItems.length === 0
        ? []
        : [{ category: FALLBACK_GENERAL_CATEGORY, items: filteredItems }];
    }
    const byCategory = new Map<string, OwnerItem[]>();
    for (const item of filteredItems) {
      const list = byCategory.get(item.categoryId) ?? [];
      list.push(item);
      byCategory.set(item.categoryId, list);
    }
    const sections: { category: Category; items: OwnerItem[] }[] = [];
    for (const cat of categories) {
      const catItems = byCategory.get(cat.id);
      if (catItems && catItems.length > 0) sections.push({ category: cat, items: catItems });
    }
    const listedIds = new Set(categories.map((c) => c.id));
    const orphans = filteredItems.filter((i) => !listedIds.has(i.categoryId));
    if (orphans.length > 0) sections.push({ category: FALLBACK_OTHER_CATEGORY, items: orphans });
    return sections;
  }, [categories, filteredItems]);

  const handleViewChange = (nextView: string) => {
    if (nextView !== 'list' && nextView !== 'grid') return;
    setView(nextView);
    try {
      localStorage.setItem(LOCAL_STORAGE_VIEW_KEY, nextView);
    } catch {
      // Private mode: the view is only remembered for this visit.
    }
  };

  const stopSelecting = () => {
    setSelecting(false);
    setSelectedIds([]);
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const handleReorder = (newItems: OwnerItem[]) => {
    // The list moves at once; only a failed save speaks up (it rolls back on refetch).
    saveSortOrder.mutate(
      { kind: 'item', ids: newItems.map((i) => i.id) },
      {
        onError: () => {
          notify({ title: catalogWords.reorderFailed, tone: 'error' });
          void refetchItems();
        },
      },
    );
  };

  const handleMove = (item: OwnerItem, delta: number) => {
    const idx = nonArchivedItems.findIndex((i) => i.id === item.id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= nonArchivedItems.length) return;
    const list = [...nonArchivedItems];
    const [moved] = list.splice(idx, 1);
    if (!moved) return;
    list.splice(targetIdx, 0, moved);
    handleReorder(list);
    setAnnouncement(catalogWords.movedAnnouncement(item.name, targetIdx + 1, list.length));
  };

  // Bulk actions: each one can be undone from its toast.
  const restoreVariants = (previous: OwnerItem[]) =>
    bulkSetSoldOut.mutate({
      items: previous.flatMap((i) =>
        i.variants.map((v) => ({
          variantId: v.id,
          availability: v.availability,
          soldOutUntil: v.soldOutUntil,
        })),
      ),
    });
  const restoreStatus = (previous: OwnerItem[]) => {
    for (const item of previous) setStatus.mutate({ id: item.id, status: item.status });
  };
  const runBulk = async (
    ids: string[],
    run: (previous: OwnerItem[]) => Promise<unknown>,
    title: string,
    undo: (previous: OwnerItem[]) => void,
  ) => {
    const previous = (items ?? []).filter((i) => ids.includes(i.id));
    try {
      await run(previous);
      stopSelecting();
      notify({
        title,
        tone: 'success',
        action: { label: catalogWords.undo, onClick: () => undo(previous) },
      });
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  const handleBulkSoldOutToday = (ids: string[]) => {
    void runBulk(
      ids,
      (previous) =>
        bulkSetSoldOut.mutateAsync({
          // Back on at the next opening: the server reads the shop's hours.
          items: previous.flatMap((i) =>
            i.variants.map((v) => ({
              variantId: v.id,
              availability: 'sold_out_today' as const,
              soldOutUntil: null,
            })),
          ),
        }),
      catalogWords.bulkUpdated(ids.length),
      restoreVariants,
    );
  };
  const handleBulkBackOn = (ids: string[]) => {
    void runBulk(
      ids,
      (previous) =>
        bulkSetSoldOut.mutateAsync({
          items: previous.flatMap((i) =>
            i.variants.map((v) => ({
              variantId: v.id,
              availability: 'available' as const,
              soldOutUntil: null,
            })),
          ),
        }),
      catalogWords.bulkUpdated(ids.length),
      restoreVariants,
    );
  };
  const handleBulkStatus = (ids: string[], status: 'hidden' | 'active' | 'archived') => {
    void runBulk(
      ids,
      () => bulkSetStatus.mutateAsync({ itemIds: ids, status }),
      status === 'archived'
        ? catalogWords.bulkArchived(ids.length)
        : catalogWords.bulkUpdated(ids.length),
      restoreStatus,
    );
  };
  const handleBulkMoveCategory = (ids: string[], targetCategoryId: string) => {
    const catName = categories?.find((c) => c.id === targetCategoryId)?.name ?? '';
    void runBulk(
      ids,
      (previous) => bulkMoveCategory.mutateAsync({ items: previous, targetCategoryId }),
      catalogWords.bulkMoved(ids.length, catName),
      (previous) => {
        for (const item of previous) {
          saveItem.mutate({
            id: item.id,
            draft: draftOf(item),
          });
        }
      },
    );
  };

  const handlePopulateSamples = async () => {
    if (!ownerSamples) return;
    try {
      await applySamples.mutateAsync({ slug, packSlug: samplePackFor(slug, kind) });
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  const goNew = (name?: string) => {
    void navigate({ to: '/catalog/new', search: name ? { name } : {} });
  };

  const clearList = () => {
    setSearch('');
    setListSearch({ q: undefined, filter: undefined, cat: undefined }, { replace: true });
  };
  const pickGroup = (next: MenuGroup) => {
    if ('cat' in next) setListSearch({ cat: next.cat, filter: undefined }, { replace: true });
    else {
      const f = next.filter === 'all' ? undefined : next.filter;
      setListSearch({ filter: f, cat: undefined }, { replace: true });
      if (f === 'archived') stopSelecting();
    }
  };

  const startReorder = () => {
    // Reorder works on the list, so the photos switch to it first (finding B9).
    if (view !== 'list') handleViewChange('list');
    clearList();
    setIsReordering(true);
  };

  const visibleIds = filteredItems.map((item) => item.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const loading = itemsLoading || catsLoading;
  const error = itemsError ?? catsError;
  const hasItems = (items ?? []).length > 0;
  // The first item stays open beside the list until the owner picks another.
  const docked = wide && !error && (loading || (hasItems && !isReordering));
  const ordered = view === 'grid' ? filteredItems : groupedSections.flatMap((g) => g.items);
  const picked = (items ?? []).find((i) => i.id === listSearch.item);
  const shown = picked ?? (docked ? ordered[0] : undefined);
  const openItem = (item: OwnerItem) => setListSearch({ item: item.id });

  // Opened from Find or a link, the row can sit far down the list.
  const listRef = React.useRef<HTMLDivElement>(null);
  const linkedId = React.useRef(listSearch.item);
  React.useEffect(() => {
    if (loading || !linkedId.current) return;
    linkedId.current = undefined;
    listRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'center' });
  }, [loading]);

  const addButton = (
    <Button
      type="button"
      className="h-11 shrink-0 gap-1.5 font-bold md:h-10"
      onClick={() => goNew()}
    >
      <PlusIcon className="size-4" />
      {catalogWords.addItem(kind)}
    </Button>
  );
  const head = (
    <PageHead
      title={catalogWords.title(kind)}
      tabs={tabs}
      actions={
        isPhone ? undefined : (
          <>
            {hasItems && !isReordering && !isArchived ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 shrink-0 gap-1.5 font-bold md:h-10"
                onClick={() => handleViewChange(view === 'grid' ? 'list' : 'grid')}
              >
                {view === 'grid' ? (
                  <ListIcon className="size-4" />
                ) : (
                  <LayoutGridIcon className="size-4" />
                )}
                <span className="max-lg:sr-only">
                  {view === 'grid' ? catalogWords.listView : catalogWords.photosView}
                </span>
              </Button>
            ) : null}
            {addButton}
          </>
        )
      }
    />
  );

  if (error) {
    return (
      <div className="flex min-h-full flex-col">
        {head}
        <PageError
          title={catalogWords.loadFailed}
          message={errorWords(errorCodeOf(error))}
          retryLabel={catalogWords.tryAgain}
          onRetry={() => {
            void refetchItems();
            void refetchCats();
          }}
        />
      </div>
    );
  }

  // Select, Reorder, and on a phone the photos: what an owner does now and then.
  const moreMenu =
    isArchived || nonArchivedItems.length === 0 ? null : (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11 shrink-0"
              aria-label={catalogWords.moreForList}
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {isPhone ? (
            <DropdownMenuItem
              className="min-h-11"
              onClick={() => handleViewChange(view === 'grid' ? 'list' : 'grid')}
            >
              {view === 'grid' ? (
                <ListIcon className="size-4" />
              ) : (
                <LayoutGridIcon className="size-4" />
              )}
              {view === 'grid' ? catalogWords.listView : catalogWords.photosView}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem className="min-h-11 md:min-h-8" onClick={() => setSelecting(true)}>
            <ListChecksIcon className="size-4" />
            {catalogWords.select}
          </DropdownMenuItem>
          {nonArchivedItems.length > 1 ? (
            <DropdownMenuItem className="min-h-11 md:min-h-8" onClick={startReorder}>
              <ArrowUpDownIcon className="size-4" />
              {catalogWords.reorder}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );

  const toolbar = !hasItems ? null : isReordering ? (
    <div className="flex shrink-0 items-center gap-3">
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">{catalogWords.reorderHint}</p>
      <Button type="button" className="h-11 md:h-10" onClick={() => setIsReordering(false)}>
        {catalogWords.doneReordering}
      </Button>
    </div>
  ) : (
    <div className="flex shrink-0 items-center gap-2.5">
      <MenuPills
        kind={kind}
        categories={categories ?? []}
        counts={perCategory}
        states={counts}
        value={cat ? { cat } : { filter }}
        phone={isPhone}
        onChange={pickGroup}
      />
      {selecting ? (
        <>
          <Button
            type="button"
            variant="ghost"
            className="h-11 shrink-0 md:h-10"
            disabled={visibleIds.length === 0}
            onClick={() => setSelectedIds(allSelected ? [] : visibleIds)}
          >
            {allSelected ? catalogWords.selectNone : catalogWords.selectAll}
          </Button>
          <Button type="button" className="h-11 shrink-0 md:h-10" onClick={stopSelecting}>
            {catalogWords.selectDone}
          </Button>
        </>
      ) : (
        <>
          {/* A phone finds an item with Find in the top bar. */}
          {isPhone ? null : (
            <SearchField
              value={search}
              onChange={setSearch}
              ariaLabel={catalogWords.searchPlaceholder(kind)}
              placeholder={catalogWords.searchPlaceholder(kind)}
              clearLabel={catalogWords.clearSearch}
              className="w-56 shrink-0 md:h-11"
            />
          )}
          {moreMenu}
        </>
      )}
    </div>
  );

  let body: React.ReactNode;
  if (loading) {
    body = <ListSkeleton />;
  } else if (!hasItems) {
    body = (
      <StartPage
        picture="items"
        page={catalogWords.title(kind)}
        title={startWords.items.title(catalogWords.title(kind))}
        body={startWords.items.body}
        steps={startWords.items.steps}
        icons={START_ICONS}
        action={
          <>
            {addButton}
            {ownerSamples ? (
              <Button
                variant="outline"
                className="h-11 md:h-10"
                onClick={() => void handlePopulateSamples()}
              >
                {catalogWords.startWithSamples}
              </Button>
            ) : null}
          </>
        }
      />
    );
  } else if (isReordering) {
    body = (
      <Sortable
        value={nonArchivedItems}
        getItemValue={(item) => item.id}
        onValueChange={handleReorder}
      >
        <div className="flex flex-col gap-2">
          {nonArchivedItems.map((item, index) => (
            <SortableItem key={item.id} value={item.id}>
              <ReorderRow
                item={item}
                canMoveUp={index > 0}
                canMoveDown={index < nonArchivedItems.length - 1}
                onMoveUp={() => handleMove(item, -1)}
                onMoveDown={() => handleMove(item, 1)}
                dragHandle={
                  <SortableItemHandle
                    className="flex size-11 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-muted active:cursor-grabbing md:size-9"
                    aria-label={catalogWords.reorder}
                  >
                    <GripIcon />
                  </SortableItemHandle>
                }
              />
            </SortableItem>
          ))}
        </div>
      </Sortable>
    );
  } else if (filteredItems.length === 0) {
    body = (
      <PageEmpty
        icon={isArchived && !q ? <ArchiveIcon /> : <SearchXIcon />}
        description={
          q
            ? catalogWords.noSearchResults(q)
            : isArchived
              ? catalogWords.emptyArchived
              : catalogWords.noFilterMatch
        }
        action={
          <>
            {q && !isArchived ? (
              <Button className="h-11 gap-1.5 font-semibold md:h-9" onClick={() => goNew(q)}>
                <PlusIcon className="size-4" />
                {catalogWords.addNamed(q)}
              </Button>
            ) : null}
            <Button variant="outline" className="h-11 md:h-9" onClick={clearList}>
              {q ? catalogWords.clearSearch : catalogWords.showAll}
            </Button>
          </>
        }
      />
    );
  } else if (view === 'grid' && !isArchived) {
    body = (
      <ItemsGrid
        items={filteredItems}
        categories={categories ?? []}
        actions={actions}
        prizeItems={prizeItems}
        selecting={selecting}
        selectedIds={selectedIds}
        activeId={docked && !selecting ? shown?.id : undefined}
        onOpen={openItem}
        onToggleSelect={handleToggleSelect}
      />
    );
  } else {
    body = (
      <div className="@container flex flex-col gap-3">
        {groupedSections.map(({ category, items: sectionItems }) => (
          <section
            key={category.id}
            aria-labelledby={`menu-${category.id}`}
            className="overflow-hidden rounded-2xl border bg-card shadow-xs"
          >
            <div className="flex min-h-12 items-center gap-2.5 border-b px-3.5 py-2">
              <CategoryMark icon={category.icon} size="md" />
              <h2 id={`menu-${category.id}`} className="min-w-0 truncate text-base font-extrabold">
                {category.name}
              </h2>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {catalogWords.itemCount(sectionItems.length)}
              </span>
            </div>
            <ul className="divide-y">
              {sectionItems.map((item) => (
                <MenuRow
                  key={item.id}
                  item={item}
                  actions={actions}
                  prize={prizeItems.has(item.id)}
                  active={docked && !selecting && item.id === shown?.id}
                  selecting={selecting}
                  selected={selectedIds.includes(item.id)}
                  onOpen={openItem}
                  onToggleSelect={handleToggleSelect}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  const panel = {
    items: items ?? [],
    categories: categories ?? [],
    groups: groups ?? [],
    actions,
    prizeItems,
    online: isOnline,
    onClose: () => setListSearch({ item: undefined }, { replace: true }),
  };

  return (
    <div className={cn('flex flex-col', docked ? 'h-pane' : 'min-h-full')}>
      {head}
      <div
        className={cn(
          'flex flex-1 flex-col gap-3 px-4 pt-3 md:px-6',
          docked ? 'min-h-0 pb-4' : 'pb-24 md:pb-12',
        )}
      >
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>

        {!isOnline ? (
          <Notice tone="warning" icon={<WifiOffIcon />}>
            {catalogWords.offlineNotice}
          </Notice>
        ) : null}
        {!selecting && !isReordering && !isArchived ? <SamplesBanner items={items ?? []} /> : null}
        {loading ? (
          <div className="flex gap-2 overflow-hidden" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-28 shrink-0 rounded-xl" />
            ))}
          </div>
        ) : (
          toolbar
        )}
        {isArchived && archivedItems.length > 0 ? (
          <Notice tone="info" icon={<ArchiveIcon />}>
            {catalogWords.archivedHint}
          </Notice>
        ) : null}

        {docked ? (
          <div className="flex min-h-0 flex-1 gap-4">
            <div ref={listRef} className="flex min-h-0 min-w-0 flex-1 flex-col">
              <ScrollHint>{body}</ScrollHint>
            </div>
            <aside
              aria-label={catalogWords.pickItem}
              className="flex w-96 shrink-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs 2xl:w-104"
            >
              {shown ? (
                <ItemPanel {...panel} docked item={shown} />
              ) : loading ? null : (
                <div className="flex flex-1 items-center justify-center">
                  <PageEmpty
                    icon={<LayoutGridIcon className="size-8 text-muted-foreground" />}
                    title={catalogWords.pickItem}
                    description={catalogWords.pickItemHint}
                  />
                </div>
              )}
            </aside>
          </div>
        ) : (
          <div ref={listRef}>{body}</div>
        )}
      </div>

      {docked ? null : <ItemPanel {...panel} item={picked} />}

      <ItemsActionBar
        selected={nonArchivedItems.filter((item) => selectedIds.includes(item.id))}
        categories={categories ?? []}
        sideOffset={dockClearance}
        onClearSelection={stopSelecting}
        onBulkSoldOutToday={handleBulkSoldOutToday}
        onBulkBackOn={handleBulkBackOn}
        onBulkHide={(ids) => handleBulkStatus(ids, 'hidden')}
        onBulkShow={(ids) => handleBulkStatus(ids, 'active')}
        onBulkMoveCategory={handleBulkMoveCategory}
        onBulkArchive={(ids) => handleBulkStatus(ids, 'archived')}
      />

      {dialogs}

      {!loading && !selecting && !isReordering ? (
        <PhoneAddButton label={catalogWords.addItem(kind)} onClick={() => goNew()} />
      ) : null}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card" aria-hidden="true">
      <div className="border-b px-3.5 py-3">
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="divide-y">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="flex h-18 items-center gap-3 px-3.5 md:h-14.5">
            <Skeleton className="size-13 shrink-0 rounded-xl md:size-10.5" />
            <div className="flex-1">
              <Skeleton className="h-4 w-40" />
            </div>
            <Skeleton className="h-6 w-11 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

function GripIcon() {
  return <GripVerticalIcon className="size-5" />;
}
