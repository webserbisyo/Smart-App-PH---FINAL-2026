import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { MoonIcon, QrCodeIcon, TrophyIcon, UserRoundPlusIcon } from 'lucide-react';
import { errorWords, startWords, words, type CustomerFilter } from '@smartapp/core';
import { errorCodeOf, useMembersOverview, useStampCard } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { useNow } from '@/app/orders/use-now';
import { PageError } from '@/app/page-state';
import { PageHead } from '@/app/shell/page-bar';
import { useShareShop } from '@/app/shell/share-shop';
import { StartPage } from '@/app/start-page';
import { useOnlineStatus } from '@/app/use-online-status';
import { RecentStampDialog } from '@/app/members/recent-stamp-dialog';
import { useCounterActions } from '@/app/members/use-counter-actions';
import { useMembersWords } from '@/app/members/use-members-words';
import { ActivityFeed, MemberSalesCard, TopSukiCard, WeekRing } from '../members-insights.js';
import { MembersHello, MembersStats, type StatPick } from '../members-stats.js';
import { NearList } from '../near-list.js';
import { useMembersTabs } from '../tabs.js';

const ICONS = [UserRoundPlusIcon, TrophyIcon, MoonIcon] as const;
// Recharts loads only when the chart shows (T57).
const ProgressChart = React.lazy(() => import('../progress-chart.js'));

/**
 * Members › Insights (T194): what the People page used to carry above its list. The numbers, card progress,
 * member sales, the week against last week, Top suki and the latest at the counter. Every number opens the
 * people behind it.
 */
export function MembersInsightsScreen() {
  const W = useMembersWords();
  const tabs = useMembersTabs();
  const now = useNow(30_000);
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const share = useShareShop();
  const overview = useMembersOverview();
  const card = useStampCard().data;
  const counter = useCounterActions();
  const view = overview.data;
  const status = view?.cardStatus ?? card?.status ?? 'on';
  const goal = view?.goal ?? card?.rule.stampsNeeded ?? 10;
  const smallCard = goal <= 5;

  const openId = (id: string) => void navigate({ to: '/members', search: { member: id } });
  const openGroup = (filter: CustomerFilter) =>
    void navigate({ to: '/members', search: filter === 'all' ? {} : { filter } });
  const pick = (next: StatPick) => {
    if (next === 'sales') {
      document.getElementById('member-sales')?.scrollIntoView({ block: 'start' });
      return;
    }
    openGroup(next);
  };

  let body: React.ReactNode;
  if (overview.isPending) {
    body = (
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-6 w-64" />
        <div className="grid grid-cols-2 gap-2 md:gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl md:h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  } else if (overview.isError || !view) {
    body = (
      <PageError
        title={W.states.errorTitle}
        message={errorWords(errorCodeOf(overview.error))}
        retryLabel={W.states.tryAgain}
        onRetry={() => void overview.refetch()}
      />
    );
  } else if (view.members === 0) {
    body = (
      <StartPage
        picture="insights"
        page={W.tabs.insights}
        title={startWords.insights.title}
        body={startWords.insights.body}
        steps={startWords.insights.steps}
        icons={ICONS}
        action={
          <Button className="h-11 gap-2 font-bold" onClick={() => share('join')}>
            <QrCodeIcon aria-hidden="true" />
            {W.shareJoin}
          </Button>
        }
      />
    );
  } else {
    body = (
      <>
        <MembersHello view={view} smallCard={smallCard} />
        <MembersStats view={view} filter="all" smallCard={smallCard} onPick={pick} />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {status === 'off' ? null : (
            <section
              className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs"
              aria-labelledby="progress-title"
            >
              <div>
                <h2 id="progress-title" className="text-sm font-bold">
                  {W.chart.title}
                </h2>
                <p className="text-xs text-muted-foreground">{W.chart.hint}</p>
              </div>
              <React.Suspense fallback={<Skeleton className="h-40 w-full rounded-lg md:h-44" />}>
                <ProgressChart
                  progress={view.progress}
                  goal={view.progress.length - 1}
                  percent={Boolean(card?.points)}
                  selected={null}
                  onPick={(stamps) =>
                    void navigate({ to: '/members', search: stamps === null ? {} : { stamps } })
                  }
                />
              </React.Suspense>
            </section>
          )}
          <MemberSalesCard pulse={view.pulse} />
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:items-start">
          {status === 'off' || view.near.length === 0 ? null : (
            <NearList
              rows={view.near}
              smallCard={smallCard}
              now={now}
              shown={4}
              canStamp={online && status === 'on'}
              busyId={counter.busyId}
              onStamp={(row, origin) => void counter.stamp(row, false, origin)}
              onOpen={(row) => openId(row.id)}
              onSeeAll={() => openGroup('almost')}
            />
          )}
          <div className="flex flex-col gap-3">
            <WeekRing pulse={view.pulse} />
            <TopSukiCard top={view.pulse.top} onOpen={openId} />
          </div>
          <ActivityFeed activity={view.pulse.activity} now={now} onOpen={openId} />
        </div>
      </>
    );
  }

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={words.screens.members.title} tabs={tabs} />
      <main className="flex flex-1 flex-col gap-3 px-4 pt-3 md:px-6 md:pt-4">{body}</main>
      <RecentStampDialog
        ask={counter.recent}
        now={now}
        busy={counter.busyId !== null}
        onConfirm={(ask) => void counter.stamp({ id: ask.customerId, name: ask.name }, true)}
        onClose={counter.closeRecent}
      />
    </div>
  );
}
