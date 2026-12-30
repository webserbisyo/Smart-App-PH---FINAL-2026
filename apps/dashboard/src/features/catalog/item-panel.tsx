import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { PackageXIcon, PencilIcon, RotateCcwIcon, XIcon } from 'lucide-react';
import {
  catalogWords,
  formatPeso,
  itemPriceRange,
  type Category,
  type OptionGroup,
  type OwnerItem,
  stockSellWords,
  stockWords,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { BigSwitch } from '@smartapp/ui/compositions/big-switch';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { CategoryMark } from '@/app/catalog/category-mark';
import { isItemSoldOut, isOutByCount, isSizeOut } from '@/app/catalog/sold-out';
import { Notice } from '@/app/notice';
import { CatalogPhoto } from './catalog-photo.js';
import type { ItemActions } from './components/item-actions.js';
import { ItemMenu } from './components/item-menu.js';
import { ItemStatusBadges } from './item-row.js';
import { PrizeNotice } from './prize.js';

const W = catalogWords;

export interface ItemPanelProps {
  item: OwnerItem | undefined;
  items: readonly OwnerItem[];
  categories: readonly Category[];
  groups: readonly OptionGroup[];
  actions: ItemActions;
  // The item members win with their stamps.
  prizeItems: ReadonlySet<string>;
  online: boolean;
  // Beside the list on a wide laptop instead of over the page.
  docked?: boolean | undefined;
  onClose: () => void;
}

/**
 * One item (T194): what customers see, its prices, and the three switches an owner uses in the middle of a
 * day. Docked beside the list on a wide laptop, a side sheet on a tablet, a drawer on a phone, `?item=` in
 * the address. Everything else is behind Edit item.
 */
export function ItemPanel({ item, docked = false, onClose, ...rest }: ItemPanelProps) {
  // Keep the last item while the sheet slides away.
  const [last, setLast] = React.useState(item);
  if (item && item !== last) setLast(item);
  const shown = item ?? last;
  if (!shown) return null;
  const body = <PanelBody item={shown} {...rest} />;
  const footer = <PanelFooter item={shown} actions={rest.actions} online={rest.online} />;
  if (docked) {
    return (
      <section aria-label={shown.name} className="flex min-h-0 flex-1 flex-col">
        <ScrollHint>
          <CatalogPhotoBand item={shown} />
          <h2 className="px-4 pt-4 pb-1 text-xl leading-tight font-extrabold">{shown.name}</h2>
          {body}
        </ScrollHint>
        <div className="shrink-0 border-t px-4 py-3">{footer}</div>
      </section>
    );
  }
  return (
    <ResponsiveSheet
      open={item !== undefined}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={shown.name}
      header={
        <div className="flex shrink-0 items-center gap-3 border-b bg-muted py-2 pr-2 pl-4">
          <h2 className="min-w-0 flex-1 truncate text-lg font-extrabold">{shown.name}</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={W.closeItem}
            className="size-11 shrink-0"
          >
            <XIcon />
          </Button>
        </div>
      }
      footer={footer}
    >
      <CatalogPhotoBand item={shown} />
      <div className="pt-4">{body}</div>
    </ResponsiveSheet>
  );
}

/** The cover photo across the panel; an item with no photo keeps the space small. */
function CatalogPhotoBand({ item }: { item: OwnerItem }) {
  const photo = item.photos[0] ?? null;
  return (
    <div className={cn('overflow-hidden bg-muted', photo ? 'h-52' : 'h-28')}>
      <CatalogPhoto
        photoRef={photo}
        alt={photo ? item.name : ''}
        size="lg"
        className={cn('size-full rounded-none border-0', isItemSoldOut(item) && 'grayscale')}
      />
    </div>
  );
}

function PanelBody({
  item,
  items,
  categories,
  groups,
  actions,
  prizeItems,
  online,
}: Omit<ItemPanelProps, 'item' | 'docked' | 'onClose'> & { item: OwnerItem }) {
  const soldOut = isItemSoldOut(item);
  const today = item.variants.some((v) => v.availability === 'sold_out_today');
  const addOns = item.optionGroupIds
    .map((id) => groups.find((g) => g.id === id)?.name)
    .filter((name) => name !== undefined);
  const pairs = item.pairingIds
    .map((id) => items.find((i) => i.id === id)?.name)
    .filter((name) => name !== undefined);
  const category = categories.find((c) => c.id === item.categoryId);
  const outByCount = isOutByCount(item);
  const counted = item.variants.flatMap((v) => (v.left === undefined ? [] : [v.left]));
  const inStock = counted.reduce((n, left) => n + Math.max(0, left), 0);
  const facts = [
    [stockWords.tab, counted.length === 0 ? undefined : stockSellWords.left(inStock)],
    [W.sectionAddOns, addOns.join(', ')],
    [W.goesWith, pairs.join(', ')],
    [W.dailyLimitFact, item.dailyLimit === null ? undefined : String(item.dailyLimit)],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <div className="flex flex-col gap-2">
        {category ? (
          <p className="flex items-center gap-2 text-sm font-semibold">
            <CategoryMark icon={category.icon} />
            <span className="min-w-0 truncate">{category.name}</span>
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">{item.description || W.noDescription}</p>
        <div className="flex flex-wrap gap-1.5 empty:hidden">
          <ItemStatusBadges item={item} soldOut={false} />
        </div>
      </div>

      {prizeItems.has(item.id) ? <PrizeNotice /> : null}

      <Prices item={item} onEdit={() => actions.edit(item)} />

      {item.status === 'archived' ? null : (
        <div className="flex flex-col">
          {outByCount ? (
            <Notice
              tone="warning"
              icon={<PackageXIcon />}
              className="mb-2"
              action={
                <Button
                  variant="outline"
                  className="h-11 font-bold md:h-9"
                  nativeButton={false}
                  render={<Link to="/catalog/stock" />}
                >
                  {stockWords.openStock}
                </Button>
              }
            >
              {stockWords.outByCount}
            </Notice>
          ) : (
            <SwitchRow
              title={W.availableToday}
              hint={
                soldOut ? (today ? W.backTomorrowHint : W.backByHandHint) : W.availableTodayHint
              }
              checked={!soldOut}
              disabled={!online}
              onChange={(on) => actions.setAvailability(item, on ? 'available' : 'sold_out_today')}
            />
          )}
          {soldOut && !outByCount ? (
            <ToggleGroup
              value={[today ? 'sold_out_today' : 'sold_out']}
              onValueChange={(next) => {
                if (next[0] === 'sold_out_today' || next[0] === 'sold_out') {
                  actions.setAvailability(item, next[0]);
                }
              }}
              aria-label={W.comesBack}
              spacing={2}
              className="mb-2 grid w-full grid-cols-2"
            >
              {(
                [
                  ['sold_out_today', W.soldOutToday],
                  ['sold_out', W.soldOutIndefinitely],
                ] as const
              ).map(([value, label]) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  disabled={!online}
                  className="h-11 rounded-xl border border-border bg-card text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary md:h-10"
                >
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ) : null}
          <SwitchRow
            title={W.showInShop}
            hint={W.showInShopHint}
            checked={item.status === 'active'}
            disabled={!online}
            onChange={(on) => actions.setVisible(item, on)}
          />
          <SwitchRow
            title={W.featuredLabel}
            hint={W.bestSellerHint}
            checked={item.featured}
            disabled={!online}
            onChange={(on) => actions.setFeatured(item, on)}
          />
        </div>
      )}

      {facts.length > 0 ? (
        <dl className="flex flex-col gap-2 border-t pt-4 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4">
              <dt className="shrink-0 text-muted-foreground">{label}</dt>
              <dd className="min-w-0 text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

/** One choice reads as a price list; two or more as their options, since every pair has its own price. */
function Prices({ item, onEdit }: { item: OwnerItem; onEdit: () => void }) {
  const [axis] = item.axes;
  const rows: {
    key: string;
    label: string;
    value: string;
    off: boolean;
    left?: number | undefined;
  }[] =
    item.axes.length === 1
      ? item.variants.map((v) => ({
          key: v.id,
          label: v.values[0] ?? '',
          value: formatPeso(v.price),
          off: isSizeOut(v),
          left: v.left,
        }))
      : [
          { key: 'price', label: W.priceRow, value: itemPriceRange(item), off: false },
          ...item.axes.map((a, i) => ({
            key: `${i}-${a.name}`,
            label: a.name,
            value: a.values.map((v) => v.name).join(', '),
            off: false,
          })),
        ];
  return (
    <section aria-label={axis?.name ?? W.priceRow}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h3 className="text-sm font-bold">
          {item.axes.length === 1 && axis ? axis.name : W.pricesTitle}
        </h3>
        <Button variant="link" className="h-11 px-1 md:h-9" onClick={onEdit}>
          {W.edit}
        </Button>
      </div>
      <dl className="flex flex-col divide-y border-t">
        {rows.map((row) => (
          <div key={row.key} className="flex min-h-10.5 items-center justify-between gap-4 text-sm">
            <dt className={cn('shrink-0 font-medium', row.off && 'text-muted-foreground')}>
              {row.label}
              {row.off ? (
                <span className="ml-2 text-xs font-semibold text-destructive-text">
                  {W.soldOutBadge}
                </span>
              ) : row.left !== undefined ? (
                <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">
                  {stockSellWords.left(row.left)}
                </span>
              ) : null}
            </dt>
            <dd className="min-w-0 py-1.5 text-right font-bold tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function SwitchRow({
  title,
  hint,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = React.useId();
  return (
    <div className="flex min-h-13 items-center gap-3">
      <div className="min-w-0 flex-1">
        <p id={id} className="text-sm font-bold">
          {title}
        </p>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <BigSwitch
        aria-labelledby={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}

function PanelFooter({
  item,
  actions,
  online,
}: {
  item: OwnerItem;
  actions: ItemActions;
  online: boolean;
}) {
  return (
    <div className="flex gap-2">
      {item.status === 'archived' ? (
        <Button
          className="h-12 min-w-0 flex-1 gap-2 text-base font-bold"
          disabled={!online}
          onClick={() => actions.restore(item)}
        >
          <RotateCcwIcon aria-hidden="true" />
          {W.restore}
        </Button>
      ) : (
        <Button
          className="h-12 min-w-0 flex-1 gap-2 text-base font-bold"
          onClick={() => actions.edit(item)}
        >
          <PencilIcon aria-hidden="true" />
          {W.editItem}
        </Button>
      )}
      <ItemMenu
        item={item}
        actions={actions}
        withEdit={false}
        variant="outline"
        className="size-12 md:size-12"
      />
    </div>
  );
}
