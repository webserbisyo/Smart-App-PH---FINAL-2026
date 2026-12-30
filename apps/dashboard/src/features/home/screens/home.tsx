import * as React from 'react';
import { BanknoteIcon, QrCodeIcon, ShieldCheckIcon, TrophyIcon, WifiOffIcon } from 'lucide-react';
import { errorWords, formatClock, homeWords, words } from '@smartapp/core';
import {
  errorCodeOf,
  useHomePeriod as useHomePeriodData,
  useNewsOverview,
  useOnboarding,
  useStorefront,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { PageHead } from '@/app/shell/page-bar';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { AsksHome } from '@/app/asks/asks-home';
import { RingCard } from '@/app/asks/ring-card';
import { DrawersHome } from '@/app/drawers/drawers-home';
import { useCan } from '@/app/me';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { ProHome } from '@/app/sales/pro-home';
import { StartPage } from '@/app/start-page';
import { useShareShop } from '@/app/shell/share-shop';
import { useShop } from '@/app/shop';
import { useOnlineStatus } from '@/app/use-online-status';
import { useOwnerFirstName } from '@/app/use-owner-name';
import { BestCard } from '../best-card.js';
import { NowCard } from '../now-card.js';
import { ComingCard, hasBookings } from '../coming-card.js';
import { CARD, HomeCard } from '@/app/home/home-card';
import { HomeHello, PauseNotice } from '../home-hello.js';
import { MembersCard } from '../members-card.js';
import { MoneyCard, MoneyCardSkeleton } from '../money-card.js';
import { NewsHomeCard, waitingNews } from '../news-card.js';
import { NeedsCard } from '../needs-card.js';
import { PlanBanner } from '../plan-banner.js';
import { OfflineHomeRow } from '@/app/offline/offline-home-row';
import { PeriodPicker, periodLabel } from '../period-picker.js';
import { useHomePeriodSearch, useSetHomePeriod } from '../search.js';
import { GoLiveCard } from '../go-live-card.js';
import { SalesDetails } from '../sales-details.js';
import { SetupCard } from '../setup-card.js';
import { useHomeView } from '../use-home-view.js';

const W = homeWords;
// What to do now beside the money, then booked, best sellers and members; one column on a phone (T194).
const TOP_ROW = 'grid gap-3 md:gap-4 lg:grid-cols-8 lg:items-stretch';
const LOWER_ROW = 'grid gap-3 md:grid-cols-2 md:gap-4';

/**
 * Home (decisions T69 to T71, T83, T194): what to do, then the money. Needs you across the top, Now with the
 * next orders and their buttons beside today's sales, then booked, best sellers and members. The bigger
 * sales charts open under "More about these sales". Now comes from the same open orders as Orders, so the
 * two never disagree.
 */
export function HomeScreen() {
  const shop = useShop();
  const online = useOnlineStatus();
  const ownerName = useOwnerFirstName();
  const isPhone = useFormFactor() === 'phone';
  const view = useHomeView();
  const storefront = useStorefront(shop.slug);
  // Going live (T89): until the founder approves, the go-live card leads the page.
  // Setting up, the plan and News are the owner's (T227).
  const owner = useCan('settings:manage');
  const onboarding = useOnboarding(owner);
  // News that waits for the owner is one of the Needs you cards; Home waits for it so nothing is pushed
  // down after the page shows (T110). If News fails, the card is simply left out.
  const news = useNewsOverview(owner);
  const { summary, home, now, needs, live, today } = view;
  const { period, dates } = useHomePeriodSearch(today);
  const setPeriod = useSetHomePeriod();
  const periodData = useHomePeriodData(dates, today);
  const periodText = periodLabel(period, dates);
  const liveDates = dates.to === today;
  // One day: the money rows open that day's orders (T84).
  const oneDay = dates.from === dates.to ? (liveDates ? 'today' : dates.to) : null;

  const delivers = storefront.data?.storefront.orderTypes.includes('delivery') ?? true;
  const activeItems =
    storefront.data?.catalog.items.filter((i) => i.status === 'active').length ?? 0;
  const updated = home.dataUpdatedAt > 0 ? formatClock(new Date(home.dataUpdatedAt)) : null;

  let body: React.ReactNode;
  if (home.isPending || (owner && news.isPending)) {
    body = <HomeSkeleton />;
  } else if (home.isError && !summary) {
    body = (
      <PageError
        title={W.states.errorTitle}
        message={errorWords(errorCodeOf(home.error))}
        retryLabel={W.states.tryAgain}
        onRetry={() => void home.refetch()}
      />
    );
  } else if (summary) {
    // A shop's first orders can all be for later days (T194), so those count too.
    const fresh = summary.daysWithOrders === 0 && summary.upcomingCount === 0 && live.length === 0;
    const booked = hasBookings(summary.comingUp);
    const waiting = waitingNews(news.data?.news ?? []);
    const picker = (
      <PeriodPicker period={period} dates={dates} today={today} onChange={setPeriod} />
    );
    const data = periodData.data;
    body = (
      <div className="flex flex-col gap-3 md:gap-4">
        {onboarding.data && onboarding.data.stage !== 'live' ? (
          <GoLiveCard onboarding={onboarding.data} />
        ) : summary.setup && owner ? (
          <SetupCard steps={summary.setup} activeItems={activeItems} />
        ) : null}
        <AsksHome now={now} />
        <RingCard />
        <DrawersHome now={now} />
        {fresh ? (
          <FirstDay />
        ) : (
          <>
            <NeedsCard
              needs={needs}
              news={waiting}
              live={live}
              soldOut={summary.soldOut}
              storagePercent={view.storagePercent}
              now={now}
              alertsHereOnly={view.alertsHereOnly}
            />
            <div className={TOP_ROW}>
              <NowCard
                live={live}
                todays={view.todays}
                slug={shop.slug}
                kind={shop.kind}
                delivers={delivers}
                now={now}
                online={online}
                shown={isPhone ? 3 : 6}
                className="lg:col-span-5"
              />
              {data ? (
                <MoneyCard
                  data={data}
                  periodText={periodText}
                  live={oneDay === 'today'}
                  day={oneDay}
                  action={picker}
                  className="lg:col-span-3"
                />
              ) : periodData.isError ? (
                <PeriodError
                  id="sales-total"
                  title={homeWords.money.title}
                  action={picker}
                  onRetry={() => void periodData.refetch()}
                  className="lg:col-span-3"
                />
              ) : (
                <MoneySkeleton action={picker} className="lg:col-span-3" />
              )}
            </div>
            <ProHome today={today} />
            <div className={cn(LOWER_ROW, booked && 'xl:grid-cols-3')}>
              {booked ? (
                <ComingCard
                  days={summary.comingUp}
                  upcoming={summary.upcoming}
                  upcomingCount={summary.upcomingCount}
                  today={summary.businessDate}
                  shown={2}
                />
              ) : null}
              {data ? (
                <BestCard
                  best={data.best}
                  idleItems={summary.idleItems}
                  periodText={periodText}
                  live={liveDates}
                />
              ) : (
                <ListSkeleton />
              )}
              <MembersCard
                members={summary.members}
                now={now}
                online={online}
                className={booked ? 'md:max-xl:col-span-2' : undefined}
              />
            </div>
            {owner ? <NewsHomeCard now={now} /> : null}
            {data ? (
              <SalesDetails
                data={data}
                periodText={periodText}
                live={liveDates}
                day={oneDay}
                asOf={now}
                cardOn={summary.members.cardOn}
              />
            ) : null}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={words.screens.home.title} />
      <div className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6 md:pt-4">
        <HomeHello name={ownerName} now={now} summary={summary} open={view.open} />
        {owner ? <PlanBanner now={now} /> : null}
        <OfflineHomeRow />
        <PauseNotice slug={shop.slug} open={view.open} online={online} />
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            {W.offline(updated)}
          </Notice>
        ) : null}
        {body}
      </div>
    </div>
  );
}

/** A period card that couldn't load: the picker stays, with Try again. */
function PeriodError({
  id,
  title,
  action,
  onRetry,
  className,
}: {
  id: string;
  title: string;
  action: React.ReactNode;
  onRetry: () => void;
  className: string;
}) {
  return (
    <HomeCard id={id} title={title} action={action} className={className}>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
        <p className="text-sm text-muted-foreground">{W.states.errorCard}</p>
        <Button variant="outline" className="h-11 md:h-9" onClick={onRetry}>
          {W.states.tryAgain}
        </Button>
      </div>
    </HomeCard>
  );
}

const FIRST_DAY_ICONS = [ShieldCheckIcon, BanknoteIcon, TrophyIcon] as const;

/** A new shop's first day: what this page will show, beside an example of it, instead of empty charts. */
function FirstDay() {
  const share = useShareShop();
  return (
    <StartPage
      picture="home"
      page={words.screens.home.title}
      title={W.empty.title}
      body={W.empty.body}
      steps={W.empty.steps}
      icons={FIRST_DAY_ICONS}
      action={
        <Button className="h-11 gap-1.5" onClick={() => share()}>
          <QrCodeIcon aria-hidden="true" />
          {W.hello.shareShop}
        </Button>
      }
    />
  );
}

// The skeleton is built from the same slots and the same fixed heights as the cards (T83), so nothing
// moves when the numbers arrive.
function MoneySkeleton({
  action,
  className,
}: {
  action?: React.ReactNode | undefined;
  className: string;
}) {
  return (
    <div className={cn(CARD, className)} aria-busy="true">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5 pt-1">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-3 w-24" />
        </div>
        {action ?? <Skeleton className="h-11 w-36 rounded-lg md:h-9" />}
      </div>
      <MoneyCardSkeleton />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className={CARD} aria-busy="true" aria-hidden="true">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-3 w-20" />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-10 rounded-lg" />
      ))}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-3 md:gap-4" aria-busy="true" aria-hidden="true">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        <Skeleton className="h-16 rounded-xl md:h-18" />
        <Skeleton className="h-16 rounded-xl md:h-18" />
        <Skeleton className="h-16 rounded-xl md:max-xl:hidden lg:h-18" />
      </div>
      <div className={TOP_ROW}>
        <div className={cn(CARD, 'lg:col-span-5')}>
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-11 rounded-xl" />
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14 rounded-lg" />
          ))}
        </div>
        <MoneySkeleton className="lg:col-span-3" />
      </div>
      <div className={cn(LOWER_ROW, 'xl:grid-cols-3')}>
        <ListSkeleton />
        <ListSkeleton />
        <ListSkeleton />
      </div>
    </div>
  );
}
