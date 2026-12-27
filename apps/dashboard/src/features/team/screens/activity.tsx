import * as React from 'react';
import { Navigate } from '@tanstack/react-router';
import {
  ActivityIcon,
  HandCoinsIcon,
  LockIcon,
  ReceiptTextIcon,
  SearchCheckIcon,
  SearchXIcon,
  StampIcon,
  StoreIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  ACTIVITY_GROUPS,
  activityWords,
  addDays,
  errorWords,
  formatManila,
  manilaDate,
  settingsWords,
  vocab,
  words,
  type ActivityGroup,
  type ActivityLine,
} from '@smartapp/core';
import { errorCodeOf, useActivity, useActivityToday } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Scroller } from '@smartapp/ui/components/scroller';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ChoiceChips } from '@/app/choice-chips';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { CATALOG_ICONS } from '@/app/nav';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { StartPage } from '@/app/start-page';
import { useIsPro } from '@/app/use-is-pro';
import { ActivityRow } from '../activity-row.js';
import { useTeamTabs } from '../tabs.js';
import { TodaySide } from '../today-side.js';

const W = activityWords;
const START_ICONS = [StoreIcon, SearchCheckIcon, LockIcon] as const;
const MINUTE = 60_000;

/** Everything done in the shop, newest first, as sentences (T226). Part of Pro. */
export function TeamActivityScreen() {
  const { pro, checking } = useIsPro();
  if (checking)
    return (
      <Page>
        <ListSkeleton />
      </Page>
    );
  // A Starter shop that types the address sees what Pro has instead.
  if (!pro) return <Navigate to="/settings/pro" replace />;
  return <Activity />;
}

function Activity() {
  const tabs = useTeamTabs();
  const [group, setGroup] = React.useState<ActivityGroup>('all');
  const activity = useActivity(group);
  const today = useActivityToday();
  const lines = (activity.data?.pages ?? []).flatMap((p) => p.lines);
  const again = () => {
    void activity.refetch();
    void today.refetch();
  };

  let body: React.ReactNode;
  if (activity.isPending) body = <ListSkeleton />;
  else if (activity.isError && lines.length === 0)
    body = (
      <PageError
        title={W.errorTitle}
        message={errorWords(errorCodeOf(activity.error))}
        retryLabel={settingsWords.tryAgain}
        onRetry={again}
      />
    );
  else if (lines.length === 0)
    body = (
      <div className="rounded-2xl border bg-card shadow-xs">
        <PageEmpty icon={<SearchXIcon />} title={W.none.title} description={W.none.body} />
      </div>
    );
  else
    body = (
      <>
        <Days lines={lines} />
        {activity.hasNextPage ? (
          <Button
            variant="outline"
            className="h-11 self-center md:h-9"
            disabled={activity.isFetchingNextPage}
            onClick={() => void activity.fetchNextPage()}
          >
            {W.older}
          </Button>
        ) : null}
        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
          <LockIcon aria-hidden="true" className="size-3.5 shrink-0" />
          {W.safe}
        </p>
      </>
    );

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={W.title} tabs={tabs} tabsLabel={W.tabsAria} />
      {activity.isSuccess && group === 'all' && lines.length === 0 ? (
        <StartPage
          className="px-4 pt-3 md:px-6"
          picture="activity"
          page={W.tab}
          title={W.start.title}
          body={W.start.body}
          steps={W.start.steps}
          icons={START_ICONS}
        />
      ) : (
        <Page side={<TodaySide today={today.data} />}>
          <Kinds value={group} onChange={setGroup} />
          {body}
        </Page>
      )}
    </div>
  );
}

/** The list on the left and today on the right. */
function Page({ side, children }: { side?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="grid w-full gap-3 px-4 pt-3 md:gap-4 md:px-6 lg:grid-cols-12 lg:items-start">
      <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">{children}</div>
      {side}
    </main>
  );
}

function Kinds({
  value,
  onChange,
}: {
  value: ActivityGroup;
  onChange: (value: ActivityGroup) => void;
}) {
  const { kind } = useShop();
  const icons: Record<ActivityGroup, LucideIcon> = {
    all: ActivityIcon,
    money: HandCoinsIcon,
    orders: ReceiptTextIcon,
    members: StampIcon,
    menu: CATALOG_ICONS[vocab(kind).catalogIcon],
  };
  return (
    // One row that scrolls sideways on a phone, to the screen's edge.
    <Scroller orientation="horizontal" hideScrollbar className="-mx-4 px-4 md:mx-0 md:px-0">
      <ChoiceChips<ActivityGroup>
        label={W.kindAria}
        value={value}
        onChange={onChange}
        className="w-max flex-nowrap"
        choices={ACTIVITY_GROUPS.map((group) => {
          const Icon = icons[group];
          return {
            value: group,
            label: (
              <>
                <Icon aria-hidden="true" />
                {group === 'menu' ? words.nav.catalog(kind) : W.groups[group]}
              </>
            ),
          };
        })}
      />
    </Scroller>
  );
}

/** One card for each day, so yesterday never reads as today. */
function Days({ lines }: { lines: readonly ActivityLine[] }) {
  const now = useNow(MINUTE / 2);
  const today = manilaDate(now);
  const minute = Math.floor(now.getTime() / MINUTE) * MINUTE;
  const days = new Map<string, ActivityLine[]>();
  for (const line of lines) {
    const day = manilaDate(line.at);
    const list = days.get(day);
    if (list) list.push(line);
    else days.set(day, [line]);
  }
  return [...days].map(([day, list]) => (
    <section
      key={day}
      aria-labelledby={`day-${day}`}
      className="overflow-hidden rounded-2xl border bg-card shadow-xs"
    >
      <h2 id={`day-${day}`} className="border-b bg-muted/40 px-3.5 py-2 text-xs font-bold">
        {day === today
          ? W.today
          : day === addDays(today, -1)
            ? W.yesterday
            : formatManila(list[0]?.at ?? now, 'date')}
      </h2>
      <ul className="divide-y">
        {list.map((line) => (
          <ActivityRow
            key={line.id}
            line={line}
            now={day === today ? minute : 0}
            isToday={day === today}
          />
        ))}
      </ul>
    </section>
  ));
}

function ListSkeleton() {
  return (
    <div aria-hidden="true" className="divide-y rounded-2xl border bg-card px-3.5 shadow-xs">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-3">
          <Skeleton className="size-11 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
