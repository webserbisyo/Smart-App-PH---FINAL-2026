import * as React from 'react';
import { CircleCheckIcon, SearchXIcon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  salesWords,
  settingsWords,
  type ItemCost,
  type SaveCostsInput,
} from '@smartapp/core';
import { errorCodeOf, useItemCosts, useSaveCosts } from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { Segmented } from '../home/home-card.js';
import { ItemPic } from '../item-pic.js';
import { PageError } from '../page-state.js';
import { PesoInput } from '../peso-input.js';
import { SearchField } from '../search-field.js';
import { useLeaveGuard } from '../use-leave-guard.js';

const W = salesWords.costs;
// The most sizes one save carries (SaveCostsInputSchema).
const BATCH = 500;

type Size = ItemCost['sizes'][number];
type Costs = SaveCostsInput['costs'];
type Drafts = Readonly<Record<string, number | null>>;

/** "You earn ₱95", worked out while you type; nothing until there is a cost. */
function EarnLine({ price, cost }: { price: number; cost: number | null }) {
  if (cost === null) return null;
  const earns = price - cost;
  return (
    <span
      className={cn(
        'text-xs font-semibold whitespace-nowrap tabular-nums',
        earns < 0 ? 'text-destructive-text' : 'text-foreground',
      )}
    >
      {earns === 0 ? W.even : earns > 0 ? W.earn(formatPeso(earns)) : W.lose(formatPeso(-earns))}
    </span>
  );
}

function SizeRow({
  item,
  size,
  cost,
  onCost,
}: {
  item: ItemCost;
  size: Size;
  cost: number | null;
  onCost: (cost: number | null) => void;
}) {
  const only = item.sizes.length === 1;
  return (
    <div className="flex items-center gap-3">
      {only ? <ItemPic name={item.name} photo={item.photo} width={96} /> : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn('line-clamp-2 text-sm', only ? 'font-bold' : 'font-semibold')}>
          {only ? item.name : size.label}
        </span>
        <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground tabular-nums">
          {W.sells(formatPeso(size.price))}
          <EarnLine price={size.price} cost={cost} />
        </span>
      </div>
      <PesoInput
        aria-label={W.field(item.name, only ? null : size.label)}
        value={cost ?? 0}
        enterKeyHint="next"
        className="w-28 shrink-0"
        // An empty field is no cost, not a free item.
        onChange={(next) => onCost(next === 0 ? null : next)}
      />
    </div>
  );
}

/** S, M, L and XL often cost the same: type one, tap once. Sizes that have a cost keep it. */
function FillRest({
  item,
  costOf,
  onDraft,
}: {
  item: ItemCost;
  costOf: (size: Size) => number | null;
  onDraft: (variantId: string, cost: number | null) => void;
}) {
  const empty = item.sizes.filter((s) => costOf(s) === null);
  const cost = item.sizes.map(costOf).find((c) => c !== null) ?? null;
  if (cost === null || empty.length === 0) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={W.fillFor(formatPeso(cost), item.name)}
      className="h-11 shrink-0 font-bold tabular-nums md:h-8"
      onClick={() => {
        for (const size of empty) onDraft(size.variantId, cost);
      }}
    >
      {W.fill(formatPeso(cost))}
    </Button>
  );
}

/** Enter goes to the next cost, so a whole menu is typed without lifting your hands. */
function nextField(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
  event.preventDefault();
  const fields = [...event.currentTarget.querySelectorAll('input')];
  const next = fields[fields.indexOf(event.target) + 1];
  if (next) next.focus();
  else event.target.blur();
}

function CostList({
  items,
  itemId,
  drafts,
  onDraft,
}: {
  items: readonly ItemCost[];
  itemId: string | null;
  drafts: Drafts;
  onDraft: (variantId: string, cost: number | null) => void;
}) {
  // An item counts as done once its costs are saved, so a row never leaves while you type in it.
  const missing = items.filter((i) => i.sizes.some((s) => s.cost === null));
  const [show, setShow] = React.useState<'missing' | 'all'>(missing.length > 0 ? 'missing' : 'all');
  const [text, setText] = React.useState('');
  const find = text.trim().toLowerCase();
  const costOf = ({ variantId, cost }: Size): number | null =>
    variantId in drafts ? (drafts[variantId] ?? null) : cost;
  const list = itemId
    ? items.filter((i) => i.itemId === itemId)
    : (find || show === 'all' ? items : missing).filter((i) => i.name.toLowerCase().includes(find));
  return (
    <div className={cn('flex flex-col gap-3', !itemId && 'min-h-80')}>
      {itemId ? null : (
        <div className="sticky -top-6 z-10 -mx-4 -mt-4 flex flex-col gap-2 bg-popover px-4 pt-4 pb-2 sm:-mx-6 sm:px-6">
          <SearchField
            value={text}
            onChange={setText}
            placeholder={W.search}
            ariaLabel={W.search}
            clearLabel={W.clear}
          />
          {find ? null : (
            <div className="flex">
              <Segmented
                label={W.title}
                value={show}
                onChange={setShow}
                options={[
                  { value: 'missing', label: W.missing(missing.length) },
                  { value: 'all', label: W.all },
                ]}
              />
            </div>
          )}
        </div>
      )}
      {list.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
          {find ? (
            <SearchXIcon aria-hidden="true" className="size-8 text-muted-foreground" />
          ) : (
            <CircleCheckIcon aria-hidden="true" className="size-8 text-success-text" />
          )}
          <p className="text-sm font-bold">{find ? W.none : W.done}</p>
          {find ? null : <p className="text-sm text-muted-foreground">{W.doneLine}</p>}
        </div>
      ) : (
        <ul className="flex flex-col divide-y">
          {list.map((item) => (
            <li key={item.itemId} className="flex flex-col gap-3 py-3 first:pt-0">
              {item.sizes.length > 1 ? (
                <div className="flex items-center gap-3">
                  <ItemPic name={item.name} photo={item.photo} width={96} />
                  <span className="line-clamp-2 min-w-0 flex-1 text-sm font-bold">{item.name}</span>
                  <FillRest item={item} costOf={costOf} onDraft={onDraft} />
                </div>
              ) : null}
              <div className={cn('flex flex-col gap-2.5', item.sizes.length > 1 && 'pl-14')}>
                {item.sizes.map((size) => (
                  <SizeRow
                    key={size.variantId}
                    item={item}
                    size={size}
                    cost={costOf(size)}
                    onCost={(cost) => onDraft(size.variantId, cost)}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CostsSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-xl" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-11 w-28 rounded-lg md:h-9" />
        </div>
      ))}
    </div>
  );
}

/**
 * What items cost the shop (T233): the one place a cost is typed, from the whole menu or for one item. Customers never
 * see it, and only the owner's own login opens it.
 */
export function CostsSheet({
  open,
  itemId,
  onClose,
}: {
  open: boolean;
  // Only this item; null for the whole menu.
  itemId: string | null;
  onClose: () => void;
}) {
  const query = useItemCosts({ enabled: open });
  const save = useSaveCosts();
  const [drafts, setDrafts] = React.useState<Drafts>({});
  const [asking, setAsking] = React.useState(false);
  const items = query.data;
  const only = itemId ? items?.find((i) => i.itemId === itemId) : undefined;
  const changed: Costs = (items ?? [])
    .flatMap((i) => i.sizes)
    .flatMap(({ variantId, cost }) => {
      const typed = drafts[variantId];
      return typed === undefined || typed === cost ? [] : [{ variantId, cost: typed }];
    });
  const dirty = open && changed.length > 0;
  const blocker = useLeaveGuard(() => dirty);
  const close = () => {
    setDrafts({});
    setAsking(false);
    onClose();
  };
  const saveAll = async () => {
    try {
      for (let i = 0; i < changed.length; i += BATCH)
        await save.mutateAsync({ costs: changed.slice(i, i + BATCH) });
      notify({ title: W.saved(changed.length), tone: 'success' });
      close();
    } catch (error) {
      notify({ title: W.failed, description: errorWords(errorCodeOf(error)), tone: 'error' });
    }
  };
  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={(next) => {
          if (next || save.isPending) return;
          if (dirty) setAsking(true);
          else close();
        }}
        title={only ? W.one(only.name) : W.title}
        description={W.line}
        scroll
      >
        {items ? (
          <>
            <div onKeyDown={nextField}>
              <CostList
                items={items}
                itemId={itemId}
                drafts={drafts}
                onDraft={(id, cost) => setDrafts((before) => ({ ...before, [id]: cost }))}
              />
            </div>
            <ResponsiveDialogFooter>
              <AsyncButton
                status={save.isPending ? 'loading' : 'idle'}
                busyLabel={settingsWords.saving}
                doneLabel={settingsWords.saved}
                disabled={!dirty}
                className="h-11 w-full font-bold"
                onClick={() => void saveAll()}
              >
                {W.save(itemId ? 0 : changed.length)}
              </AsyncButton>
            </ResponsiveDialogFooter>
          </>
        ) : query.isError ? (
          <PageError
            title={W.loadError}
            message={errorWords(errorCodeOf(query.error))}
            retryLabel={settingsWords.tryAgain}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <CostsSkeleton rows={itemId ? 1 : 6} />
        )}
      </ResponsiveDialog>
      <AlertDialog
        open={asking || blocker.status === 'blocked'}
        onOpenChange={(next) => {
          if (next) return;
          setAsking(false);
          if (blocker.status === 'blocked') blocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.leaveTitle}</AlertDialogTitle>
            <AlertDialogDescription>{W.leaveLine(changed.length)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{W.stay}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 md:h-9"
              onClick={() => {
                const { proceed } = blocker;
                close();
                proceed?.();
              }}
            >
              {W.leave}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Opens the cost sheet from a page: `open()` for the whole menu, `open(itemId)` for one item. */
export function useCostsSheet(): { open: (itemId?: string) => void; sheet: React.ReactNode } {
  const [at, setAt] = React.useState<{ open: boolean; itemId: string | null }>({
    open: false,
    itemId: null,
  });
  return {
    open: (itemId) => setAt({ open: true, itemId: itemId ?? null }),
    // The item stays named while the sheet slides away.
    sheet: (
      <CostsSheet
        open={at.open}
        itemId={at.itemId}
        onClose={() => setAt((before) => ({ ...before, open: false }))}
      />
    ),
  };
}
