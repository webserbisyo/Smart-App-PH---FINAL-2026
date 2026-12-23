import * as React from 'react';
import { ChevronDownIcon, ChevronUpIcon, GripVerticalIcon, PlusIcon } from 'lucide-react';
import { catalogWords, editorWords, type Category } from '@smartapp/core';
import { useOwnerCategories, useOwnerItems, useSaveSortOrder } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Sortable, SortableItem, SortableItemHandle } from '@smartapp/ui/components/reui/sortable';
import { notify } from '@smartapp/ui/compositions/notify';
import { CategoryMark } from '@/app/catalog/category-mark';
import { CategorySheet } from '@/app/catalog/category-sheet';
import { useOnlineStatus } from '@/app/use-online-status';
import { PanelBody } from './panel-body.js';
import { MoreLink, PanelWaiting } from './panel-save.js';
import type { PanelProps } from '../panel-types.js';

const W = editorWords.categories;

/** The categories in the order customers see them (T208). A move is live at once, like in the menu page. */
export function CategoriesPanel({ catalogName, live }: PanelProps) {
  const query = useOwnerCategories();
  const items = useOwnerItems().data ?? [];
  const online = useOnlineStatus();
  const saveOrder = useSaveSortOrder();
  const [adding, setAdding] = React.useState(false);
  const [said, setSaid] = React.useState('');
  if (!query.data)
    return <PanelWaiting failed={query.isError} onRetry={() => void query.refetch()} />;
  const categories = query.data;

  const reorder = (next: Category[]) => {
    const before = categories.map((c) => c.id);
    const ids = next.map((c) => c.id);
    live.saved({ categoryIds: ids });
    saveOrder.mutate(
      { kind: 'category', ids },
      {
        onError: () => {
          live.saved({ categoryIds: before });
          notify({ title: catalogWords.reorderFailed, tone: 'error' });
          void query.refetch();
        },
      },
    );
  };
  const move = (index: number, by: -1 | 1) => {
    const next = [...categories];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(index + by, 0, moved);
    setSaid(catalogWords.movedAnnouncement(moved.name, index + by + 1, categories.length));
    reorder(next);
  };

  return (
    <PanelBody footer={<MoreLink to="/catalog/categories">{W.link(catalogName)}</MoreLink>}>
      <p className="text-sm text-muted-foreground">
        {categories.length > 0 ? W.intro(catalogName) : W.none}
      </p>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {categories.length > 0 ? (
        <Sortable
          value={categories}
          getItemValue={(category) => category.id}
          onValueChange={reorder}
          role="list"
          aria-label={editorWords.sections.categories}
          className="-mt-1 flex flex-col gap-2.5"
        >
          {categories.map((category, index) => (
            <SortableItem
              key={category.id}
              value={category.id}
              role="listitem"
              tabIndex={-1}
              disabled={!online}
            >
              <div className="flex min-h-15 items-center gap-2 rounded-2xl border bg-card py-2 pr-1.5 pl-1">
                <SortableItemHandle
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9 shrink-0 touch-none text-muted-foreground pointer-coarse:size-11"
                      aria-label={W.drag(category.name)}
                    />
                  }
                >
                  <GripVerticalIcon aria-hidden />
                </SortableItemHandle>
                <CategoryMark icon={category.icon} size="lg" />
                <span className="min-w-0 flex-1 pl-1">
                  <span className="block truncate text-sm font-semibold">{category.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {W.items(
                      items.filter((i) => i.categoryId === category.id && i.status !== 'archived')
                        .length,
                    )}
                  </span>
                </span>
                <Button
                  variant="secondary"
                  size="icon"
                  className="size-10 shrink-0 rounded-xl pointer-coarse:size-11"
                  aria-label={W.up(category.name)}
                  disabled={index === 0 || !online}
                  onClick={() => move(index, -1)}
                >
                  <ChevronUpIcon />
                </Button>
                <Button
                  variant="secondary"
                  size="icon"
                  className="size-10 shrink-0 rounded-xl pointer-coarse:size-11"
                  aria-label={W.down(category.name)}
                  disabled={index === categories.length - 1 || !online}
                  onClick={() => move(index, 1)}
                >
                  <ChevronDownIcon />
                </Button>
              </div>
            </SortableItem>
          ))}
        </Sortable>
      ) : null}
      <Button
        variant="outline"
        className="h-12 w-full rounded-2xl font-semibold"
        disabled={!online}
        onClick={() => setAdding(true)}
      >
        <PlusIcon />
        {W.add}
      </Button>
      <CategorySheet open={adding} onOpenChange={setAdding} />
    </PanelBody>
  );
}
