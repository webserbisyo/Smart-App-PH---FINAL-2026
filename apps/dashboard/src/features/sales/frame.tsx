import type * as React from 'react';
import { Link } from '@tanstack/react-router';
import { useRouterState } from '@tanstack/react-router';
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
  addDays,
  homeWords,
  HOME_PERIOD_MAX_DAYS,
  periodDates,
  startWords,
  type HomePeriod,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { PageError } from '@/app/page-state';
import { PeriodPicker, rangeText, type PeriodPick } from '@/app/period-picker';
import { PageHead, type PageTab } from '@/app/shell/page-bar';
import { useShareShop } from '@/app/shell/share-shop';
import { StartPage } from '@/app/start-page';
import type { SalesSearch } from './search.js';
import type { Sales } from './use-sales.js';

const W = homeWords.period;
type Quick = Exclude<HomePeriod, 'custom'>;
const QUICK: readonly Quick[] = ['today', 'yesterday', '7d', '30d', 'month'];
const PICKS: readonly PeriodPick<Quick>[] = QUICK.map((id) => ({ id, label: W.picks[id] }));

const TABS = [
  { id: 'overview', label: 'Overview', to: '/sales', icon: ChartNoAxesColumnIcon },
  { id: 'items', label: 'Items', to: '/sales/items', icon: TrophyIcon },
  { id: 'team', label: 'Team', to: '/sales/team', icon: UsersIcon },
  { id: 'money', label: 'Money', to: '/sales/money', icon: WalletIcon },
] as const;

function useSalesTabs(): PageTab[] {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return TABS.map((tab) => ({
    id: tab.id,
    label: tab.label,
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

export function salesPeriodLabel(sales: Sales): string {
  return sales.period === 'custom' ? rangeText(sales.dates, W.range) : W.picks[sales.period];
}

/** The top row of every Sales tab, and what shows while its numbers load or when they can't. */
export function SalesFrame({
  sales,
  title,
  pane = false,
  children,
}: {
  sales: Sales;
  title: string;
  // Fills the screen and scrolls inside its own panes (Items on a laptop).
  pane?: boolean;
  children: React.ReactNode;
}) {
  const tabs = useSalesTabs();
  const { today } = sales;
  return (
    <div className={cn('flex flex-col', pane ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
      <PageHead
        title={title}
        tabs={tabs}
        tabsLabel="Sales"
        actions={
          sales.never ? undefined : (
            <PeriodPicker
              picks={PICKS}
              picked={sales.period === 'custom' ? null : sales.period}
              dates={sales.dates}
              label={salesPeriodLabel(sales)}
              words={W}
              earliest={addDays(today, -(HOME_PERIOD_MAX_DAYS - 1))}
              latest={today}
              maxDays={HOME_PERIOD_MAX_DAYS}
              onPick={(p) => sales.setPeriod(p)}
              onRange={(picked) => {
                const quick = QUICK.find((p) => {
                  const d = periodDates(p, today);
                  return d.from === picked.from && d.to === picked.to;
                });
                sales.setPeriod(quick ?? 'custom', quick ? undefined : picked);
              }}
            />
          )
        }
      />
      <div
        className={cn(
          'flex flex-1 flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6 md:pt-4',
          pane && 'min-h-0 pb-4',
        )}
      >
        {sales.failed ? (
          <PageError
            title="Sales could not load"
            message="Check your internet, then try again."
            retryLabel="Try again"
            onRetry={sales.retry}
          />
        ) : sales.pending ? (
          <SalesSkeleton />
        ) : sales.never ? (
          <SalesStart />
        ) : (
          children
        )}
      </div>
    </div>
  );
}

const START_ICONS = [TrophyIcon, FlameIcon, WalletIcon] as const;

/** Every Sales tab before the first order: what the page will answer, not a wall of zeros. */
function SalesStart() {
  const share = useShareShop();
  const W = startWords.sales;
  return (
    <StartPage
      picture="sales"
      page="Sales"
      title={W.title}
      body={W.body}
      steps={W.steps}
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
