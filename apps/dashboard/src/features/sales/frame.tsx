import type * as React from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  ChartNoAxesColumnIcon,
  FlameIcon,
  PlusIcon,
  Share2Icon,
  TrophyIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react';
import {
  errorWords,
  homeWords,
  SALES_MAX_DAYS,
  SALES_PERIODS,
  salesEarliest,
  salesPeriodOf,
  salesWords,
  settingsWords,
  startWords,
  type SalesPeriod,
} from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { PageError } from '@/app/page-state';
import { PeriodPicker, rangeText, type PeriodPick } from '@/app/period-picker';
import { ProOnly } from '@/app/pro/pro-only';
import { PageHead, type PageTab } from '@/app/shell/page-bar';
import { useShareShop } from '@/app/shell/share-shop';
import { StartPage } from '@/app/start-page';
import type { SalesSearch } from './search.js';
import { useSalesPage, type SalesPage } from './use-sales-page.js';

const W = salesWords;
// The date picker talks like Home's, with one more quick pick and its own limit.
const PERIOD = {
  ...homeWords.period,
  picks: { ...homeWords.period.picks, last_month: W.period.lastMonth },
  limit: W.period.limit,
};
type Quick = Exclude<SalesPeriod, 'custom'>;
const isQuick = (period: SalesPeriod): period is Quick => period !== 'custom';
const PICKS: readonly PeriodPick<Quick>[] = SALES_PERIODS.filter(isQuick).map((id) => ({
  id,
  label: PERIOD.picks[id],
}));

const TABS = [
  { id: 'overview', to: '/sales', icon: ChartNoAxesColumnIcon },
  { id: 'items', to: '/sales/items', icon: TrophyIcon },
  { id: 'team', to: '/sales/team', icon: UsersIcon },
  { id: 'money', to: '/sales/money', icon: WalletIcon },
] as const;
export type SalesTab = (typeof TABS)[number]['id'];

function useSalesTabs(): PageTab[] {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return TABS.map((tab) => ({
    id: tab.id,
    label: W.tabs[tab.id],
    icon: <tab.icon aria-hidden="true" />,
    // The picked days stay when you change tab; the open item does not.
    link: (
      <Link
        to={tab.to}
        search={(before: SalesSearch) => ({
          period: before.period,
          from: before.from,
          to: before.to,
        })}
        preload="intent"
        activeOptions={{ exact: true, includeSearch: false }}
      />
    ),
    active: pathname === tab.to,
  }));
}

export const salesPeriodLabel = ({ period, dates }: Pick<SalesPage, 'period' | 'dates'>): string =>
  isQuick(period) ? PERIOD.picks[period] : rangeText(dates, PERIOD.range);

type Loaded = SalesPage & { data: NonNullable<SalesPage['data']> };
const isLoaded = (page: SalesPage): page is Loaded => page.data !== undefined;

/** A Sales tab: its top row, and what shows while the numbers load, when they can't, or before the first order. */
export function SalesTabPage({
  tab,
  pane = false,
  children,
}: {
  tab: SalesTab;
  // Fills the screen and scrolls inside its own panes (Items on a laptop).
  pane?: boolean;
  children: (page: Loaded) => React.ReactNode;
}) {
  return (
    <ProOnly
      waiting={
        <Shell tab={tab}>
          <SalesSkeleton />
        </Shell>
      }
    >
      <Loader tab={tab} pane={pane}>
        {children}
      </Loader>
    </ProOnly>
  );
}

function Loader({
  tab,
  pane,
  children,
}: {
  tab: SalesTab;
  pane: boolean;
  children: (page: Loaded) => React.ReactNode;
}) {
  const page = useSalesPage();
  const { today, period, dates, setDays } = page;
  if (page.error)
    return (
      <Shell tab={tab}>
        <PageError
          title={W.states.errorTitle}
          message={errorWords(errorCodeOf(page.error))}
          retryLabel={settingsWords.tryAgain}
          onRetry={page.retry}
        />
      </Shell>
    );
  if (page.never)
    return (
      <Shell tab={tab}>
        <SalesStart />
      </Shell>
    );
  return (
    <Shell
      tab={tab}
      pane={pane}
      actions={
        <PeriodPicker
          picks={PICKS}
          picked={isQuick(period) ? period : null}
          dates={dates}
          label={salesPeriodLabel(page)}
          words={PERIOD}
          earliest={salesEarliest(today)}
          latest={today}
          maxDays={SALES_MAX_DAYS}
          onPick={(picked) => setDays(picked)}
          onRange={(picked) => setDays(salesPeriodOf(picked, today), picked)}
        />
      }
    >
      {isLoaded(page) && !page.pending ? (
        <div
          aria-busy={page.moving}
          className={cn(
            'flex flex-1 flex-col gap-3 transition-opacity duration-base md:gap-4',
            pane && 'min-h-0',
            page.moving && 'opacity-60',
          )}
        >
          {children(page)}
        </div>
      ) : (
        <SalesSkeleton />
      )}
    </Shell>
  );
}

function Shell({
  tab,
  pane = false,
  actions,
  children,
}: {
  tab: SalesTab;
  pane?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const tabs = useSalesTabs();
  return (
    <div className={cn('flex flex-col', pane ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
      <PageHead
        title={tab === 'overview' ? W.title : W.titles[tab]}
        tabs={tabs}
        tabsLabel={W.tabsLabel}
        actions={actions}
      />
      <div className={cn('flex flex-1 flex-col px-4 pt-3 md:px-6 md:pt-4', pane && 'min-h-0 pb-4')}>
        {children}
      </div>
    </div>
  );
}

const START_ICONS = [TrophyIcon, FlameIcon, WalletIcon] as const;

/** Every Sales tab before the first order: what the page will answer, not a wall of zeros. */
function SalesStart() {
  const share = useShareShop();
  const S = startWords.sales;
  return (
    <StartPage
      picture="sales"
      page={W.title}
      title={S.title}
      body={S.body}
      steps={S.steps}
      icons={START_ICONS}
      action={
        <>
          <Button className="h-11 gap-2 font-bold" onClick={() => share()}>
            <Share2Icon aria-hidden="true" />
            {startWords.orders.share}
          </Button>
          <Button
            variant="outline"
            className="h-11 gap-2 font-bold"
            nativeButton={false}
            render={<Link to="/orders/new" />}
          >
            <PlusIcon aria-hidden="true" />
            {startWords.orders.own}
          </Button>
        </>
      }
    />
  );
}

function SalesSkeleton() {
  return (
    <div className="flex flex-col gap-3 md:gap-4" aria-busy="true" aria-hidden="true">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-18 rounded-2xl max-md:nth-3:hidden max-md:nth-4:hidden" />
        ))}
      </div>
      <div className="grid gap-3 md:gap-4 lg:grid-cols-12">
        <Skeleton className="h-96 rounded-2xl lg:col-span-8" />
        <Skeleton className="h-96 rounded-2xl lg:col-span-4" />
      </div>
    </div>
  );
}
