import * as React from 'react';
import { ArrowLeftIcon, CheckIcon, PackageOpenIcon, SearchXIcon } from 'lucide-react';
import {
  boardWords,
  errorWords,
  soldOutFirst,
  stockSellWords,
  type BoardItem,
  type ShopKind,
} from '@smartapp/core';
import { errorCodeOf, useBoardItems, useBoardSoldOut } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { ItemPic } from '../item-pic.js';
import { PageEmpty, PageError } from '../page-state.js';
import { SearchField } from '../search-field.js';
import { useShop } from '../shop.js';

const W = boardWords;
const GRID = 'grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4';
// A short menu needs no search.
const SEARCH_FROM = 9;

/**
 * The whole menu as photos (T228): tap what ran out, tap again when it is back. Customers see it at once. The
 * kitchen screen and the counter's own menu open the same one.
 */
export function SoldOutSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const shop = useShop();
  const items = useBoardItems(open);
  const save = useBoardSoldOut(shop.slug);
  const [sizesOf, setSizesOf] = React.useState<string | null>(null);
  const picked = items.data?.find((i) => i.id === sizesOf) ?? null;
  const mark = (item: BoardItem, soldOut: boolean, sizeIds?: string[]) => {
    // The count said so (T235): counting them again brings it back, not a tap here.
    const byCount = sizeIds ? item.sizes.find((s) => s.id === sizeIds[0])?.byCount : item.byCount;
    if (byCount && !soldOut) return notify({ title: stockSellWords.countFirst, tone: 'info' });
    save.mutate(
      { itemId: item.id, soldOut, ...(sizeIds ? { sizeIds } : {}) },
      {
        onError: (error) => notify({ title: errorWords(errorCodeOf(error)), tone: 'error' }),
      },
    );
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setSizesOf(null);
        onOpenChange(next);
      }}
      title={picked ? W.sizesTitle(picked.name) : W.outTitle}
      description={W.outLine}
      scroll
    >
      {items.isPending ? (
        <div aria-hidden="true" className={GRID}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="aspect-square w-full rounded-xl" />
          ))}
        </div>
      ) : !items.data ? (
        <PageError
          title={W.outError}
          message={errorWords(errorCodeOf(items.error))}
          retryLabel={W.tryAgain}
          onRetry={() => void items.refetch()}
        />
      ) : picked ? (
        <Sizes item={picked} onMark={mark} onBack={() => setSizesOf(null)} />
      ) : (
        <Photos
          items={items.data}
          kind={shop.kind}
          onPick={(item) =>
            item.sizes.length > 0 ? setSizesOf(item.id) : mark(item, !item.soldOut)
          }
        />
      )}
    </ResponsiveDialog>
  );
}

function Photos({
  items,
  kind,
  onPick,
}: {
  items: readonly BoardItem[];
  kind: ShopKind;
  onPick: (item: BoardItem) => void;
}) {
  const [q, setQ] = React.useState('');
  // The order it opened with: a photo that jumps away under a finger gets the wrong one tapped next.
  const [order] = React.useState(() => new Map(soldOutFirst(items).map((i, at) => [i.id, at])));
  const place = (item: BoardItem) => order.get(item.id) ?? items.length;
  const list = items
    .filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => place(a) - place(b));
  if (items.length === 0)
    return (
      <PageEmpty
        icon={<PackageOpenIcon />}
        title={W.kind[kind].noItems}
        description={W.noItemsLine}
      />
    );
  return (
    <div className="flex flex-col gap-4">
      {items.length >= SEARCH_FROM ? (
        <SearchField
          value={q}
          onChange={setQ}
          placeholder={W.find}
          ariaLabel={W.find}
          clearLabel={W.clearFind}
          className="md:h-11"
        />
      ) : null}
      {list.length === 0 ? (
        <PageEmpty icon={<SearchXIcon />} title={W.noneFound} description={W.noneFoundLine} />
      ) : (
        <ul className={GRID}>
          {list.map((item) => {
            const some = item.sizes.filter((s) => s.soldOut).length;
            return (
              <li key={item.id} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={item.soldOut}
                  onClick={() => onPick(item)}
                  className="flex w-full pressable flex-col gap-1.5 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="relative block w-full">
                    <ItemPic
                      name={item.name}
                      photo={item.photo}
                      className={cn(
                        'aspect-square h-auto w-full text-xl',
                        item.soldOut && 'opacity-40 grayscale',
                      )}
                    />
                    {item.soldOut ? (
                      <span className="absolute inset-x-1.5 top-1/2 -translate-y-1/2 rounded-full bg-foreground py-1 text-center text-xs font-bold text-background">
                        {item.byCount ? stockSellWords.noneLeft : W.soldOut}
                      </span>
                    ) : some > 0 ? (
                      <span className="absolute right-1.5 bottom-1.5 rounded-full bg-foreground px-2 py-0.5 text-xs font-bold text-background">
                        {W.sizesOut(some)}
                      </span>
                    ) : null}
                  </span>
                  <span className="line-clamp-2 text-sm leading-tight font-semibold">
                    {item.name}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Only the large ran out: each size on its own, or all of it. */
function Sizes({
  item,
  onMark,
  onBack,
}: {
  item: BoardItem;
  onMark: (item: BoardItem, soldOut: boolean, sizeIds?: string[]) => void;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <SizeRow
        label={W.allSizes}
        photo={item}
        out={item.soldOut}
        byCount={item.byCount}
        onClick={() => onMark(item, !item.soldOut)}
      />
      {item.sizes.map((size) => (
        <SizeRow
          key={size.id}
          label={size.label}
          out={size.soldOut}
          byCount={size.byCount}
          onClick={() => onMark(item, !size.soldOut, [size.id])}
        />
      ))}
      <ResponsiveDialogFooter>
        <Button className="h-12 w-full gap-2 text-base font-bold" onClick={onBack}>
          <ArrowLeftIcon aria-hidden="true" />
          {W.backToItems}
        </Button>
      </ResponsiveDialogFooter>
    </div>
  );
}

function SizeRow({
  label,
  photo,
  out,
  byCount,
  onClick,
}: {
  label: string;
  photo?: Pick<BoardItem, 'name' | 'photo'>;
  out: boolean;
  byCount: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={out}
      onClick={onClick}
      className={cn(
        'flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
        out ? 'border-foreground bg-muted' : 'hover:bg-muted/50',
      )}
    >
      {photo ? <ItemPic name={photo.name} photo={photo.photo} width={96} /> : null}
      <span className="min-w-0 flex-1 text-base font-bold">{label}</span>
      {out ? (
        <span className="flex items-center gap-1 rounded-full bg-foreground px-2.5 py-1 text-xs font-bold text-background">
          <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />
          {byCount ? stockSellWords.noneLeft : W.soldOut}
        </span>
      ) : (
        <span className="text-sm text-muted-foreground">{W.stillHave}</span>
      )}
    </button>
  );
}
