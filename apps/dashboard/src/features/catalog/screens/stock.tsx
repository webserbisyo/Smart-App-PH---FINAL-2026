import * as React from 'react';
import {
  CameraIcon,
  CheckIcon,
  ClockIcon,
  FlameIcon,
  ListChecksIcon,
  HourglassIcon,
  PackageIcon,
  PackageXIcon,
  PlusIcon,
  RefreshCwIcon,
  SendIcon,
  ShoppingBasketIcon,
  SmartphoneIcon,
  TagIcon,
  TrendingDownIcon,
  type LucideIcon,
} from 'lucide-react';
import { Link } from '@tanstack/react-router';
import {
  catalogWords,
  formatClock,
  newOrderWords,
  startWords,
  type Category,
  type OwnerItem,
  type ShopKind,
} from '@smartapp/core';
import { useOwnerCategories, useOwnerItems } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { useNow } from '@/app/orders/use-now';
import { ItemPic } from '@/app/pro/photo';
import { usePro } from '@/app/pro/store';
import { Tiles, type Tile } from '@/app/pro/tiles';
import { useMe } from '@/app/pro/use-pro';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { useMediaQuery } from '@/app/use-media-query';
import { StartPage } from '@/app/start-page';
import { ItemTiles, StockStart } from '../stock-pick.js';
import { useCatalogTabs } from '../tabs.js';

type Show = 'all' | 'low' | 'out';
type Level = 'ok' | 'low' | 'out';

interface StockRow {
  item: OwnerItem;
  left: number;
  // What a full shelf holds.
  full: number;
  perHour: number;
  level: Level;
}

// PROTOTYPE counts: made up from the item itself, always the same for the same item.
function steady(text: string): number {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h / 9973;
}

// Food leaves the shelf by the hour, clothes by the day.
const SPEED: Readonly<Record<ShopKind, number>> = { food: 1, retail: 0.12 };

function rowOf(
  item: OwnerItem,
  index: number,
  added: number,
  speed: number,
  counted: number | undefined,
): StockRow {
  // Counted by hand on the first day: a full shelf is that number, and nothing sold yet to know the speed.
  if (counted !== undefined) {
    const left = counted + added;
    const full = Math.max(counted, 10);
    return {
      item,
      left,
      full,
      perHour: 0,
      level: left === 0 ? 'out' : left < full * 0.2 ? 'low' : 'ok',
    };
  }
  const luck = steady(item.id);
  const full = 20 + Math.round(luck * 8) * 10;
  // Every fifth item runs low and one is out, so every state shows.
  const part = index === 6 ? 0 : index % 5 === 1 ? 0.06 + luck * 0.08 : 0.35 + luck * 0.55;
  const left = Math.min(full * 2, Math.round(full * part) + added);
  const level: Level = left === 0 ? 'out' : left < full * 0.2 ? 'low' : 'ok';
  return { item, left, full, perHour: (1.5 + luck * 5) * speed, level };
}

// Green = enough, amber = buy soon, red = none left: icon, word and colour together.
const LOOK: Readonly<Record<Level, { icon: LucideIcon; bar: string; text: string; tint: string }>> =
  {
    ok: { icon: ClockIcon, bar: 'bg-success', text: 'text-foreground', tint: 'text-success-text' },
    low: {
      icon: TrendingDownIcon,
      bar: 'bg-warning',
      text: 'text-warning-text',
      tint: 'text-warning-text',
    },
    out: {
      icon: PackageXIcon,
      bar: 'bg-destructive',
      text: 'text-destructive-text',
      tint: 'text-destructive-text',
    },
  };

function lastsText(row: StockRow, now: Date): string {
  if (row.left === 0) return 'Sold out in app';
  if (row.perHour === 0) return 'Every sale takes one off';
  const hours = row.left / row.perHour;
  const at = new Date(now.getTime() + hours * 3_600_000);
  if (hours < 9) return `Enough until about ${formatClock(at)}`;
  return `Enough for ${Math.max(1, Math.round(hours / 12))} ${hours / 12 < 1.5 ? 'day' : 'days'}`;
}

/** How many to buy to fill the shelf again, in tens. */
function buyText(row: StockRow): number {
  return Math.max(10, Math.ceil((row.full - row.left) / 10) * 10);
}

/**
 * Menu › Stock: what is running low, how long it lasts at today's speed, and a list of what to buy. An item
 * that reaches zero turns sold out in the shop's app by itself.
 */
export function CatalogStockScreen() {
  const tabs = useCatalogTabs();
  const shop = useShop();
  const now = useNow(60_000);
  const wide = useMediaQuery('(min-width: 1024px)');
  const items = useOwnerItems();
  const categories = useOwnerCategories().data ?? [];
  const added = usePro((s) => s.added);
  const counting = usePro((s) => s.counting);
  const counts = usePro((s) => s.counts);
  const setCounting = usePro((s) => s.setCounting);
  const [choosing, setChoosing] = React.useState(false);
  const [show, setShow] = React.useState<Show>('all');
  const [filling, setFilling] = React.useState<StockRow | null>(null);
  const active = (items.data ?? []).filter((i) => i.status === 'active');
  const rows = active
    .map((item, i) => rowOf(item, i, added[item.id] ?? 0, SPEED[shop.kind], counts[item.id]))
    .filter((r) => counting === null || counting.includes(r.item.id));
  const starting = items.isSuccess && active.length > 0 && rows.length === 0;
  const order: Record<Level, number> = { out: 0, low: 1, ok: 2 };
  const sorted = [...rows].sort((a, b) => order[a.level] - order[b.level] || a.left - b.left);
  const low = rows.filter((r) => r.level === 'low');
  const out = rows.filter((r) => r.level === 'out');
  const list =
    show === 'low'
      ? sorted.filter((r) => r.level === 'low')
      : show === 'out'
        ? sorted.filter((r) => r.level === 'out')
        : sorted;
  const buy = sorted.filter((r) => r.level !== 'ok');

  const tiles: Tile<Show>[] = [
    {
      id: 'all',
      icon: PackageIcon,
      tone: 'bg-primary text-primary-foreground',
      label: 'Counted',
      value: String(rows.length),
      note: `${rows.length - low.length - out.length} are fine`,
    },
    {
      id: 'low',
      icon: TrendingDownIcon,
      tone: 'bg-warning-soft text-warning-text',
      label: 'Running low',
      value: String(low.length),
      note: low.length > 0 ? 'Buy soon' : 'None right now',
    },
    {
      id: 'out',
      icon: PackageXIcon,
      tone: 'bg-destructive-soft text-destructive-text',
      label: 'Sold out',
      value: String(out.length),
      note: out.length > 0 ? 'Buy now' : 'None right now',
    },
  ];

  return (
    <div className={cn('flex flex-col', wide ? 'h-pane' : 'min-h-full pb-24')}>
      <PageHead
        title={catalogWords.title(shop.kind)}
        tabs={tabs}
        actions={
          rows.length > 0 ? (
            <Button
              variant="outline"
              className="h-11 gap-2 font-bold max-md:w-full md:h-10"
              onClick={() => setChoosing(true)}
            >
              <ListChecksIcon aria-hidden="true" />
              Choose items
            </Button>
          ) : undefined
        }
      />
      {starting ? (
        <main className="flex flex-1 flex-col px-4 pt-3 md:px-6 md:pb-4">
          <StockStart
            items={active}
            categories={categories}
            onDone={(first) => {
              setCounting(Object.keys(first), first);
              const n = Object.keys(first).length;
              notify({ title: `${n} ${n === 1 ? 'item' : 'items'} counted`, tone: 'success' });
            }}
          />
        </main>
      ) : items.isSuccess && active.length === 0 ? (
        <ItemsFirst />
      ) : (
        <main
          className={cn(
            'flex flex-1 gap-4 px-4 pt-3 max-lg:flex-col md:px-6',
            wide && 'min-h-0 pb-4',
          )}
        >
          <div className={cn('flex min-w-0 flex-1 flex-col gap-3', wide && 'min-h-0')}>
            <Tiles tiles={tiles} value={show} onChange={setShow} label="Show" />
            {wide || buy.length === 0 ? null : <BuyList rows={buy} onFill={setFilling} />}
            <section
              aria-label="Stock"
              className={cn(
                'overflow-hidden rounded-2xl border bg-card shadow-xs',
                wide && 'flex min-h-0 flex-1 flex-col',
              )}
            >
              {items.isPending ? (
                <Skeleton className="h-96" />
              ) : (
                <ScrollHint>
                  <ul className="divide-y">
                    {list.map((r, i) => {
                      const Icon = LOOK[r.level].icon;
                      return (
                        <li
                          key={r.item.id}
                          className={cn('flex items-center gap-3.5 px-3.5 py-2.5', staggerIn(i))}
                        >
                          <ItemPic
                            name={r.item.name}
                            photo={r.item.photos[0] ?? null}
                            width={128}
                            className={cn('size-14', r.level === 'out' && 'opacity-50 grayscale')}
                          />
                          <span className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="truncate text-sm font-bold">{r.item.name}</span>
                            <span
                              aria-hidden="true"
                              className="h-2 w-full max-w-md overflow-hidden rounded-full bg-muted"
                            >
                              <span
                                style={cssVars({
                                  '--left': `${Math.min(100, Math.round((r.left / r.full) * 100))}%`,
                                })}
                                className={cn(
                                  'block h-full w-(--left) rounded-full transition-all duration-slow',
                                  LOOK[r.level].bar,
                                )}
                              />
                            </span>
                            <span
                              className={cn(
                                'flex min-w-0 items-center gap-1.5 text-xs',
                                r.level === 'ok'
                                  ? 'text-muted-foreground'
                                  : cn('font-semibold', LOOK[r.level].text),
                              )}
                            >
                              <Icon
                                aria-hidden="true"
                                className={cn('size-3.5 shrink-0', LOOK[r.level].tint)}
                              />
                              <span className="truncate">{lastsText(r, now)}</span>
                            </span>
                          </span>
                          <span className="flex w-14 flex-col items-end">
                            <span
                              className={cn(
                                'text-xl leading-tight font-extrabold tabular-nums',
                                LOOK[r.level].text,
                              )}
                            >
                              {r.left}
                            </span>
                            <span className="text-xs text-muted-foreground">left</span>
                          </span>
                          <Button
                            variant="outline"
                            className={cn(
                              'size-11 gap-1.5 font-bold sm:w-auto sm:px-3.5 md:h-10',
                              r.level !== 'ok' &&
                                'border-primary/30 bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary dark:border-primary/50 dark:bg-primary-soft dark:hover:bg-primary-soft',
                            )}
                            aria-label={`Add ${r.item.name}`}
                            onClick={() => setFilling(r)}
                          >
                            <PlusIcon aria-hidden="true" />
                            <span className="max-sm:hidden">Add</span>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </ScrollHint>
              )}
            </section>
          </div>
          {wide ? (
            <aside className="flex w-80 shrink-0 flex-col gap-4 xl:w-96">
              <BuyList rows={buy} onFill={setFilling} fill />
              <FastList rows={rows} />
            </aside>
          ) : null}
        </main>
      )}
      <ChooseItems
        open={choosing}
        onClose={() => setChoosing(false)}
        items={active}
        categories={categories}
        counting={rows.map((r) => r.item.id)}
        onSave={setCounting}
      />
      <FillSheet row={filling} onClose={() => setFilling(null)} />
    </div>
  );
}

const ITEM_ICONS = [CameraIcon, TagIcon, SmartphoneIcon] as const;

/** Nothing on the menu yet, so nothing to count. */
function ItemsFirst() {
  const { kind } = useShop();
  const W = startWords.items;
  return (
    <main className="flex flex-1 flex-col px-4 pt-3 md:px-6 md:pb-4">
      <StartPage
        picture="items"
        page={catalogWords.title(kind)}
        title={W.title(catalogWords.title(kind))}
        body="Then pick here what to count."
        steps={W.steps}
        icons={ITEM_ICONS}
        action={
          <Button
            className="h-11 gap-2 font-bold"
            nativeButton={false}
            render={<Link to="/catalog" />}
          >
            {newOrderWords.items.openMenu(catalogWords.title(kind))}
          </Button>
        }
      />
    </main>
  );
}

/** Which items are counted, any time later. What is taken off keeps its last number. */
function ChooseItems({
  open,
  onClose,
  items,
  categories,
  counting,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  items: readonly OwnerItem[];
  categories: readonly Category[];
  counting: readonly string[];
  onSave: (ids: readonly string[]) => void;
}) {
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(new Set());
  const [was, setWas] = React.useState(open);
  if (open !== was) {
    setWas(open);
    if (open) setPicked(new Set(counting));
  }
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? undefined : onClose())}
      title="Choose items to count"
      scroll
    >
      <div className="flex flex-col gap-5">
        <ItemTiles items={items} categories={categories} picked={picked} onChange={setPicked} />
        <ResponsiveDialogFooter>
          <Button
            className="h-12 w-full text-base font-bold"
            disabled={picked.size === 0}
            onClick={() => {
              onSave([...picked]);
              onClose();
            }}
          >
            Count {picked.size} {picked.size === 1 ? 'item' : 'items'}
          </Button>
        </ResponsiveDialogFooter>
      </div>
    </ResponsiveDialog>
  );
}

/** What to buy, written by itself from what is low. Tick it off at the market, or send it to someone. */
function BuyList({
  rows,
  onFill,
  fill = false,
}: {
  rows: readonly StockRow[];
  onFill: (row: StockRow) => void;
  fill?: boolean;
}) {
  const [got, setGot] = React.useState<ReadonlySet<string>>(new Set());
  return (
    <section
      aria-labelledby="buy-title"
      className={cn('flex flex-col rounded-2xl border bg-card shadow-xs', fill && 'min-h-48')}
    >
      <div className="flex items-center gap-3 border-b p-4">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-xl bg-highlight/20 text-warning-text"
        >
          <ShoppingBasketIcon className="size-5" />
        </span>
        <div className="flex flex-col">
          <h2 id="buy-title" className="text-base font-extrabold">
            What to buy
          </h2>
          <p className="text-xs text-muted-foreground">Made from what is running low</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <CheckIcon aria-hidden="true" className="size-8 text-success-text" />
          <p className="text-sm font-bold">Everything is full</p>
          <p className="max-w-56 text-sm text-muted-foreground">
            What runs low writes itself here, with how many to buy.
          </p>
        </div>
      ) : (
        <ScrollHint>
          <ul className="divide-y px-4">
            {rows.map((r) => {
              const id = `buy-${r.item.id}`;
              const has = got.has(r.item.id);
              return (
                <li key={r.item.id}>
                  <label
                    htmlFor={id}
                    className="flex min-h-14 cursor-pointer items-center gap-3 py-2"
                  >
                    <Checkbox
                      id={id}
                      checked={has}
                      onCheckedChange={(on) => {
                        setGot((b) => {
                          const next = new Set(b);
                          if (on) next.add(r.item.id);
                          else next.delete(r.item.id);
                          return next;
                        });
                        if (on) onFill(r);
                      }}
                      className="size-6 rounded-sm"
                    />
                    <ItemPic
                      name={r.item.name}
                      photo={r.item.photos[0] ?? null}
                      width={128}
                      className="size-10"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={cn(
                          'truncate text-sm font-semibold',
                          has && 'text-muted-foreground line-through',
                        )}
                      >
                        {r.item.name}
                      </span>
                      <span className={cn('text-xs font-semibold', LOOK[r.level].text)}>
                        {r.left === 0 ? 'None left' : `${r.left} left`}
                      </span>
                    </span>
                    <span className="flex flex-col items-end">
                      <span className="text-xs text-muted-foreground">Buy</span>
                      <span className="text-base leading-tight font-extrabold tabular-nums">
                        {buyText(r)}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </ScrollHint>
      )}
      {rows.length > 0 ? (
        <div className="border-t p-3">
          <Button
            variant="outline"
            className="h-11 w-full gap-2 font-bold"
            onClick={() => notify({ title: 'List copied. Paste it in Messenger', tone: 'success' })}
          >
            <SendIcon aria-hidden="true" />
            Send the list
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** What leaves the shelf fastest right now, so the owner knows what to never run out of. */
function FastList({ rows }: { rows: readonly StockRow[] }) {
  const top = rows
    .filter((r) => r.perHour > 0)
    .sort((a, b) => b.perHour - a.perHour)
    .slice(0, 6);
  const most = top[0]?.perHour ?? 1;
  if (top.length === 0) return null;
  return (
    <section
      aria-labelledby="fast-title"
      className="flex min-h-48 flex-1 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs"
    >
      <div className="flex items-center gap-3 border-b p-4">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-xl bg-chart-2/15 text-chart-2"
        >
          <FlameIcon className="size-5" />
        </span>
        <div className="flex flex-col">
          <h2 id="fast-title" className="text-base font-extrabold">
            Going fastest
          </h2>
          <p className="text-xs text-muted-foreground">Never run out of these</p>
        </div>
      </div>
      <ScrollHint>
        <ul className="flex flex-col gap-3 p-4">
          {top.map((r) => (
            <li key={r.item.id} className="flex items-center gap-3">
              <ItemPic
                name={r.item.name}
                photo={r.item.photos[0] ?? null}
                width={128}
                className="size-10"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-sm font-semibold">{r.item.name}</span>
                <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    style={cssVars({ '--speed': `${(r.perHour / most) * 100}%` })}
                    className="block h-full w-(--speed) rounded-full bg-chart-2"
                  />
                </span>
              </span>
              <span className="text-sm font-extrabold tabular-nums">
                {Math.max(1, Math.round(r.perHour * 11))}
                <span className="pl-1 text-xs font-normal text-muted-foreground">a day</span>
              </span>
            </li>
          ))}
        </ul>
      </ScrollHint>
    </section>
  );
}

const QUICK = ['10', '20', '50'] as const;

/** Add what came in, or fix the count: one number, big buttons. */
function FillSheet({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  const me = useMe();
  const addStock = usePro((s) => s.addStock);
  const addLog = usePro((s) => s.addLog);
  const [shown, setShown] = React.useState(row);
  const [qty, setQty] = React.useState(0);
  const [mode, setMode] = React.useState<'add' | 'fix'>('add');
  if (row && row !== shown) {
    setShown(row);
    setQty(buyText(row));
    setMode('add');
  }
  if (!shown) return null;
  const after = mode === 'add' ? shown.left + qty : qty;
  const save = () => {
    addStock(shown.item.id, after - shown.left);
    addLog({
      who: me.person.id,
      kind: 'stock',
      text: mode === 'add' ? 'added stock' : 'counted stock',
      detail: `${shown.item.name}, now ${after}`,
      amount: null,
      photo: shown.item.photos[0] ?? null,
      look: false,
    });
    notify({ title: `${shown.item.name}: ${after} left`, tone: 'success' });
    onClose();
  };
  return (
    <ResponsiveDialog
      open={row !== null}
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={shown.item.name}
      scroll
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <ItemPic
            name={shown.item.name}
            photo={shown.item.photos[0] ?? null}
            className="size-20 rounded-2xl"
          />
          <div>
            <p className="text-sm text-muted-foreground">Now</p>
            <p className="text-3xl font-extrabold tabular-nums">
              {shown.left}
              <span className="px-2 text-muted-foreground">→</span>
              <span className="text-primary">{after}</span>
            </p>
          </div>
        </div>
        <ChoiceChips
          label="What are you doing"
          look="segments"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setQty(m === 'add' ? buyText(shown) : shown.left);
          }}
          choices={[
            {
              value: 'add',
              label: (
                <>
                  <PlusIcon aria-hidden="true" />
                  New stock came
                </>
              ),
            },
            {
              value: 'fix',
              label: (
                <>
                  <RefreshCwIcon aria-hidden="true" />I counted it
                </>
              ),
            },
          ]}
        />
        <div className="flex items-center justify-center gap-4">
          <Button
            variant="outline"
            className="size-16 rounded-2xl text-3xl"
            aria-label="One less"
            disabled={qty === 0}
            onClick={() => setQty((n) => Math.max(0, n - 1))}
          >
            −
          </Button>
          <span
            className="w-28 text-center text-5xl font-extrabold tabular-nums"
            aria-live="polite"
          >
            {mode === 'add' ? `+${qty}` : qty}
          </span>
          <Button
            variant="outline"
            className="size-16 rounded-2xl text-3xl"
            aria-label="One more"
            onClick={() => setQty((n) => n + 1)}
          >
            +
          </Button>
        </div>
        <ToggleGroup
          value={[]}
          onValueChange={(v) => setQty((n) => n + Number(v[0] ?? 0))}
          aria-label="Add more"
          spacing={2}
          className="grid w-full grid-cols-3"
        >
          {QUICK.map((q) => (
            <ToggleGroupItem
              key={q}
              value={q}
              className="h-12 rounded-xl border border-border bg-card font-bold hover:bg-muted/60"
            >
              +{q}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <HourglassIcon aria-hidden="true" className="size-4 shrink-0" />
          Every sale takes one off. At zero your app says Sold out by itself.
        </p>
        <ResponsiveDialogFooter>
          <Button className="h-12 w-full gap-2 text-base font-bold" onClick={save}>
            <CheckIcon aria-hidden="true" />
            Save, {after} left
          </Button>
        </ResponsiveDialogFooter>
      </div>
    </ResponsiveDialog>
  );
}
