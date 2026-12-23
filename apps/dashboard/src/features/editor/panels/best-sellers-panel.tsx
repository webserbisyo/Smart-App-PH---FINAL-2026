import * as React from 'react';
import {
  editorWords,
  imageSources,
  itemPriceLabel,
  type Category,
  type OwnerItem,
} from '@smartapp/core';
import { useOwnerCategories, useOwnerItems, useSaveItem } from '@smartapp/data';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { notify } from '@smartapp/ui/compositions/notify';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { cn } from 'cn';
import { CategoryChips } from '@/app/catalog/category-chips';
import { draftOf } from '@/app/catalog/draft-of';
import {
  ALL_CATEGORIES,
  pickableItems,
  pickerCategories,
  pickerResults,
} from '@/app/catalog/picker-items';
import { env } from '@/app/env';
import { SearchField } from '@/app/search-field';
import { PanelBody } from './panel-body.js';
import { MoreLink, PanelSaveButton, PanelWaiting, usePanelSave } from './panel-save.js';
import type { LiveHost, PanelProps } from '../panel-types.js';
import { useLiveEdit } from './use-live-edit.js';

const W = editorWords.best;

/** Tick the items that open the shop's Best sellers row (T208), live on Save. */
export function BestSellersPanel({ catalogName, live }: PanelProps) {
  const items = useOwnerItems();
  const categories = useOwnerCategories();
  if (!items.data || !categories.data)
    return (
      <PanelWaiting
        failed={items.isError || categories.isError}
        onRetry={() => {
          void items.refetch();
          void categories.refetch();
        }}
      />
    );
  return (
    <BestFields
      all={items.data}
      categories={categories.data}
      catalogName={catalogName}
      live={live}
    />
  );
}

function BestFields({
  all,
  categories,
  catalogName,
  live,
}: {
  all: OwnerItem[];
  categories: Category[];
  catalogName: string;
  live: LiveHost;
}) {
  const items = React.useMemo(() => pickableItems(all), [all]);
  const saveItem = useSaveItem();
  const panel = usePanelSave('bestSellers');
  // Only the ticks that differ from what is saved.
  const [ticks, setTicks] = React.useState<Readonly<Record<string, boolean>>>({});
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState(ALL_CATEGORIES);
  const isOn = (item: OwnerItem) => ticks[item.id] ?? item.featured;
  const changes = items.filter((item) => isOn(item) !== item.featured);
  const picked = items.filter(isOn);
  // The ones picked when the panel opened stay on top, so ticking never makes a row jump away.
  const [first] = React.useState(() => new Set(picked.map((item) => item.id)));
  const found = pickerResults(items, categories, { query, category });
  const shown = [
    ...found.filter((item) => first.has(item.id)),
    ...found.filter((item) => !first.has(item.id)),
  ];

  const save = async () => {
    const done = await panel.save(async () => {
      const results = await Promise.allSettled(
        changes.map((item) =>
          saveItem.mutateAsync({ id: item.id, draft: { ...draftOf(item), featured: isOn(item) } }),
        ),
      );
      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length > 0 && failed.length < results.length)
        notify({ title: W.partly, tone: 'warning' });
      const reason: unknown = failed[0]?.reason;
      if (failed.length > 0) throw reason;
    });
    if (done) {
      live.saved({ bestSellerIds: picked.map((item) => item.id) });
      setTicks({});
    }
    return done;
  };
  useLiveEdit(live, {
    part: 'bestSellers',
    dirty: changes.length > 0,
    live: { bestSellerIds: picked.map((item) => item.id) },
    save,
  });

  if (items.length === 0)
    return (
      <PanelBody>
        <p className="text-sm text-muted-foreground">{W.none(catalogName)}</p>
        <MoreLink to="/catalog">{W.link(catalogName)}</MoreLink>
      </PanelBody>
    );
  return (
    <PanelBody
      footer={
        <>
          <span className="text-sm font-semibold tabular-nums" aria-live="polite">
            {W.picked(picked.length)}
          </span>
          <PanelSaveButton
            status={panel.status}
            disabled={changes.length === 0}
            onSave={() => void save()}
          >
            {W.save}
          </PanelSaveButton>
        </>
      }
    >
      <div className="flex min-w-0 flex-col gap-3">
        <SearchField
          value={query}
          onChange={setQuery}
          ariaLabel={W.search(catalogName)}
          placeholder={W.search(catalogName)}
          clearLabel={W.clear}
        />
        {query.trim() ? null : (
          <CategoryChips
            label={W.chips}
            allLabel={W.all}
            categories={pickerCategories(items, categories).map(({ category: c }) => ({
              category: c,
            }))}
            value={category}
            onChange={setCategory}
          />
        )}
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{W.noMatch}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {shown.map((item) => {
              const on = isOn(item);
              return (
                <li key={item.id}>
                  <label
                    className={cn(
                      'flex min-h-15 cursor-pointer items-center gap-3 rounded-2xl p-2 pr-3',
                      on ? 'bg-primary-soft' : 'hover:bg-muted/60',
                    )}
                  >
                    <span className="block size-11 shrink-0 overflow-hidden rounded-lg">
                      <ShopImage
                        src={imageSources(item.photos[0] ?? null, env.VITE_STOREFRONT_URL)}
                        alt=""
                        ratio="1:1"
                        fallbackText={item.name}
                        sizes="44px"
                        assetOrigin={env.VITE_STOREFRONT_URL}
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-semibold">{item.name}</span>
                      <span className="block text-sm text-muted-foreground tabular-nums">
                        {itemPriceLabel(item)}
                      </span>
                    </span>
                    <Checkbox
                      checked={on}
                      className="size-6 rounded-md"
                      onCheckedChange={(checked) => setTicks((t) => ({ ...t, [item.id]: checked }))}
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PanelBody>
  );
}
