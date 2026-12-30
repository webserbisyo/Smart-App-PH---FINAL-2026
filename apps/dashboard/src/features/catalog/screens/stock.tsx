import * as React from 'react';
import {
  CameraIcon,
  ClipboardListIcon,
  ListChecksIcon,
  PackageIcon,
  PackageXIcon,
  SmartphoneIcon,
  TagIcon,
  TrendingDownIcon,
  WifiOffIcon,
} from 'lucide-react';
import { Link } from '@tanstack/react-router';
import {
  catalogWords,
  errorWords,
  newOrderWords,
  ordersWords,
  startWords,
  stockWords,
} from '@smartapp/core';
import {
  errorCodeOf,
  useCountStock,
  useOwnerCategories,
  useOwnerItems,
  useStock,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { useCan } from '@/app/me';
import { Notice } from '@/app/notice';
import { Tiles, type Tile } from '@/app/number-tiles';
import { PageError } from '@/app/page-state';
import { ProOnly } from '@/app/pro/pro-only';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { StartPage } from '@/app/start-page';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import { ChooseItems, CountSizes } from '../stock-choose.js';
import { FillSheet } from '../stock-fill.js';
import { BuyList, FastList, StockLine } from '../stock-lists.js';
import { StockStart } from '../stock-pick.js';
import { notCountedYet, stockRows, type StockRow } from '../stock-rows.js';
import { useCatalogTabs } from '../tabs.js';

const W = stockWords;
type Show = 'all' | 'low' | 'out';

/**
 * Menu › Stock (T235): what is running low, how long it lasts at the speed it sells, and a list of what to buy.
 * Something that reaches zero is sold out in the shop's app by itself.
 */
export function CatalogStockScreen() {
  return (
    <ProOnly waiting={<Waiting />}>
      <Stock />
    </ProOnly>
  );
}

function Waiting() {
  return (
    <div className="flex flex-col gap-3 px-4 pt-3 md:px-6">
      <Skeleton className="h-18 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}

function Stock() {
  const tabs = useCatalogTabs();
  const { kind } = useShop();
  const wide = useMediaQuery('(min-width: 1024px)');
  const online = useOnlineStatus();
  const items = useOwnerItems();
  const categories = useOwnerCategories().data ?? [];
  const stock = useStock({ enabled: true });
  const count = useCountStock();
  const first = useAsyncAction();
  const [choosing, setChoosing] = React.useState(false);
  const [late, setLate] = React.useState(false);
  const [show, setShow] = React.useState<Show>('all');
  const [filling, setFilling] = React.useState<string | null>(null);

  const kept = (items.data ?? []).filter((i) => i.status !== 'archived');
  const sizes = stock.data?.sizes ?? [];
  const rows = stockRows(kept, sizes);
  const notYet = notCountedYet(kept, sizes);
  const low = rows.filter((r) => r.level === 'low');
  const out = rows.filter((r) => r.level === 'out');
  const buy = [...out, ...low];
  const list = show === 'low' ? low : show === 'out' ? out : rows;
  const fill = (row: StockRow) => setFilling(row.variantId);

  const loading = items.isPending || stock.isPending;
  const failed = loading || (items.data && stock.data) ? null : (stock.error ?? items.error);

  const tiles: Tile<Show>[] = [
    {
      id: 'all',
      icon: PackageIcon,
      tone: 'bg-primary text-primary-foreground',
      label: W.tiles.all,
      value: String(rows.length),
      note: W.tiles.fine(rows.length - buy.length),
    },
    {
      id: 'low',
      icon: TrendingDownIcon,
      tone: 'bg-warning-soft text-warning-text',
      label: W.tiles.low,
      value: String(low.length),
      note: low.length > 0 ? W.tiles.buySoon : W.tiles.none,
    },
    {
      id: 'out',
      icon: PackageXIcon,
      tone: 'bg-destructive-soft text-destructive-text',
      label: W.tiles.out,
      value: String(out.length),
      note: out.length > 0 ? W.tiles.buyNow : W.tiles.none,
    },
  ];

  const offline = online ? null : (
    <Notice tone="warning" icon={<WifiOffIcon />}>
      {catalogWords.offlineNotice}
    </Notice>
  );

  const body = () => {
    if (loading) return <Waiting />;
    if (failed)
      return (
        <PageError
          title={W.errorTitle}
          message={errorWords(errorCodeOf(failed))}
          retryLabel={ordersWords.states.tryAgain}
          onRetry={() => {
            void stock.refetch();
            void items.refetch();
          }}
        />
      );
    if (kept.length === 0) return <ItemsFirst />;
    if (rows.length === 0)
      return (
        <main className="flex flex-1 flex-col gap-3 px-4 pt-3 md:px-6 md:pb-4">
          {offline}
          <StockStart
            items={kept}
            categories={categories}
            status={first.status}
            onSave={(counts) =>
              void first
                .run(() => count.mutateAsync({ lines: counts.map((c) => ({ ...c, seen: null })) }))
                .then(() => notify({ title: W.start.saved(counts.length), tone: 'success' }))
                .catch((err: unknown) =>
                  notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                )
            }
          />
        </main>
      );
    return (
      <main
        className={cn(
          'flex flex-1 gap-4 px-4 pt-3 max-lg:flex-col md:px-6',
          wide && 'min-h-0 pb-4',
        )}
      >
        <div className={cn('flex min-w-0 flex-1 flex-col gap-3', wide && 'min-h-0')}>
          {offline}
          <Tiles tiles={tiles} value={show} onChange={setShow} label={W.show} />
          {notYet.length > 0 ? (
            <Notice
              tone="info"
              icon={<ClipboardListIcon />}
              action={
                <Button
                  variant="outline"
                  className="h-11 font-bold md:h-9"
                  onClick={() => setLate(true)}
                >
                  {W.notYet.act}
                </Button>
              }
            >
              <span className="font-bold">{W.notYet.title(notYet.length)}</span> {W.notYet.body}
            </Notice>
          ) : null}
          {wide || buy.length === 0 ? null : <BuyList rows={buy} onFill={fill} />}
          <section
            aria-label={W.list}
            className={cn(
              'overflow-hidden rounded-2xl border bg-card shadow-xs',
              wide && 'flex min-h-0 flex-col',
            )}
          >
            {list.length === 0 ? (
              <p className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
                <PackageIcon aria-hidden="true" className="size-4 shrink-0" />
                {W.nothingHere}
              </p>
            ) : (
              <ScrollHint>
                <ul className="divide-y">
                  {list.map((r, i) => (
                    <StockLine key={r.variantId} row={r} index={i} onFill={fill} />
                  ))}
                </ul>
              </ScrollHint>
            )}
          </section>
        </div>
        {wide ? (
          <aside className="flex w-80 shrink-0 flex-col gap-4 xl:w-96">
            <BuyList rows={buy} onFill={fill} fill />
            <FastList rows={rows} />
          </aside>
        ) : (
          <FastList rows={rows} />
        )}
      </main>
    );
  };

  return (
    <div className={cn('flex flex-col', wide ? 'h-pane' : 'min-h-full pb-24')}>
      <PageHead
        title={catalogWords.title(kind)}
        tabs={tabs}
        actions={
          rows.length > 0 ? (
            <Button
              variant="outline"
              className="h-11 gap-2 font-bold max-md:w-full md:h-10"
              onClick={() => setChoosing(true)}
            >
              <ListChecksIcon aria-hidden="true" />
              {W.choose}
            </Button>
          ) : undefined
        }
      />
      {body()}
      <ChooseItems
        open={choosing}
        onClose={() => setChoosing(false)}
        items={kept}
        categories={categories}
        rows={rows}
      />
      <CountSizes open={late && notYet.length > 0} onClose={() => setLate(false)} sizes={notYet} />
      <FillSheet
        row={rows.find((r) => r.variantId === filling) ?? null}
        onClose={() => setFilling(null)}
      />
    </div>
  );
}

const ITEM_ICONS = [CameraIcon, TagIcon, SmartphoneIcon] as const;

/** Nothing on the menu yet, so nothing to count. */
function ItemsFirst() {
  const { kind } = useShop();
  const mayMenu = useCan('menu:manage');
  const S = startWords.items;
  return (
    <main className="flex flex-1 flex-col px-4 pt-3 md:px-6 md:pb-4">
      <StartPage
        picture="items"
        page={catalogWords.title(kind)}
        title={S.title(catalogWords.title(kind))}
        body={W.start.thenPick}
        steps={S.steps}
        icons={ITEM_ICONS}
        action={
          mayMenu ? (
            <Button
              className="h-11 gap-2 font-bold"
              nativeButton={false}
              render={<Link to="/catalog" />}
            >
              {newOrderWords.items.openMenu(catalogWords.title(kind))}
            </Button>
          ) : undefined
        }
      />
    </main>
  );
}
