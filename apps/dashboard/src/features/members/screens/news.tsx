import * as React from 'react';
import { BellIcon, MegaphoneIcon, WifiOffIcon } from 'lucide-react';
import {
  NEWS_WEEK_LIMIT,
  errorWords,
  formatManila,
  formatPeso,
  membersWords,
  newsWords,
  pushWords,
  words,
  type NewsOverview,
  type OwnerNews,
  pointsWords,
} from '@smartapp/core';
import { errorCodeOf, useNewsOverview, useSavePushSettings, useStampCard } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Scroller } from '@smartapp/ui/components/scroller';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { BigSwitch } from '@smartapp/ui/compositions/big-switch';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { env } from '@/app/env';
import { Notice } from '@/app/notice';
import { PageEmpty, PageError } from '@/app/page-state';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { useOnlineStatus } from '@/app/use-online-status';
import { NewsRow } from '../news-bits.js';
import { PushSample } from '../news-preview.js';
import { StarterCard } from '../news-starters.js';
import { useMembersTabs } from '../tabs.js';

const W = newsWords;
const FILTERS = ['all', 'sent', 'scheduled', 'draft'] as const;
type Filter = (typeof FILTERS)[number];

function inFilter(news: OwnerNews, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'scheduled')
    return news.status === 'scheduled' || news.status === 'waiting' || news.status === 'sending';
  if (filter === 'draft') return news.status === 'draft' || news.status === 'canceled';
  return news.status === 'sent';
}

/**
 * Members › News (decision T106, T200): it opens on what the owner wants to say, six answers that each start
 * a news with its words filled in. Then every news with its results, how many phones get it, this week's
 * limit, and the two messages that go by themselves, drawn the way a phone shows them.
 */
export function NewsScreen() {
  const tabs = useMembersTabs();
  const online = useOnlineStatus();
  const overview = useNewsOverview();
  const data = overview.data;

  let body: React.ReactNode;
  if (overview.isPending) body = <NewsSkeleton />;
  else if (overview.isError || !data)
    body = (
      <PageError
        title={W.empty.errorTitle}
        message={errorWords(errorCodeOf(overview.error))}
        retryLabel={membersWords.states.tryAgain}
        onRetry={() => void overview.refetch()}
      />
    );
  else body = <NewsBody data={data} online={online} />;

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={words.screens.members.title} tabs={tabs} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-3 md:px-6 md:pt-4">
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />} className="mb-3">
            {membersWords.states.offline}
          </Notice>
        ) : null}
        {body}
      </main>
    </div>
  );
}

function NewsBody({ data, online }: { data: NewsOverview; online: boolean }) {
  const { kind } = useShop();
  const desktop = useFormFactor() === 'desktop';
  // Staging runs News with no hours and no limits (T146).
  const testing = data.mode === 'testing';
  const reach = data.phones === 0 ? <NoPhones /> : <ReachCard data={data} testing={testing} />;
  const limits = <p className="text-xs text-muted-foreground">{testing ? W.testing : W.limits}</p>;
  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:items-start lg:gap-5 xl:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-3 xl:col-span-2">
        <StarterCard kind={kind} />
        {desktop ? null : reach}
        <NewsList news={data.news} />
        {desktop ? limits : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2 xl:col-span-1">
        {desktop ? reach : null}
        <SentForYou data={data} online={online} />
        {desktop ? null : limits}
      </div>
    </div>
  );
}

function NewsList({ news }: { news: readonly OwnerNews[] }) {
  const [filter, setFilter] = React.useState<Filter>('all');
  const shown = news.filter((n) => inFilter(n, filter));
  return (
    <section
      className="@container overflow-hidden rounded-2xl border bg-card"
      aria-labelledby="news-list-heading"
    >
      <div className="flex flex-col gap-3 border-b px-4 py-3.5 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <h2 id="news-list-heading" className="shrink-0 text-lg font-bold">
          {W.list.heading}
        </h2>
        {news.length > 0 ? (
          <Scroller
            orientation="horizontal"
            hideScrollbar
            className="-mx-4 min-w-0 px-4 @2xl:mx-0 @2xl:px-0"
          >
            <ChoiceChips
              label={W.list.filtersLabel}
              value={filter}
              onChange={setFilter}
              choices={FILTERS.map((f) => ({
                value: f,
                label: (
                  <>
                    {W.list.filters[f]}
                    <span className="font-medium tabular-nums opacity-70">
                      {news.filter((n) => inFilter(n, f)).length}
                    </span>
                  </>
                ),
              }))}
              className="w-max flex-nowrap"
            />
          </Scroller>
        ) : null}
      </div>
      {news.length === 0 ? (
        <PageEmpty
          icon={<MegaphoneIcon className="size-8 text-muted-foreground" />}
          title={W.empty.noNewsTitle}
          description={W.empty.noNewsBody}
        />
      ) : shown.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">{W.list.empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {shown.map((n) => (
            <NewsRow key={n.id} news={n} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Nobody turned news on yet: how they do, and where. */
function NoPhones() {
  const shop = useShop();
  return (
    <PageEmpty
      variant="box"
      className="py-8 md:py-10"
      icon={<BellIcon className="size-8 text-muted-foreground" />}
      title={W.empty.noPhonesTitle}
      description={W.empty.noPhonesBody}
      action={
        <Button
          variant="outline"
          className="h-11"
          nativeButton={false}
          render={
            <a href={`${env.VITE_STOREFRONT_URL}/${shop.slug}`} target="_blank" rel="noreferrer" />
          }
        >
          {W.empty.noPhonesAction}
        </Button>
      }
    />
  );
}

/** Phones that get news, what it sold, and the week's limit as five steps. */
function ReachCard({ data, testing }: { data: NewsOverview; testing: boolean }) {
  const S = W.stats;
  const used = Math.min(NEWS_WEEK_LIMIT, data.weekUsed);
  return (
    <section
      className="flex flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5"
      aria-label={S.heading}
    >
      <dl className="grid grid-cols-2 gap-4">
        <div className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="text-sm text-muted-foreground">
            {S.phones(data.phones)}
            <span className="mt-1 block text-xs">
              {S.phonesLine(data.memberPhones, data.guestPhones, data.newThisWeek)}
            </span>
          </dt>
          <dd className="text-2xl font-extrabold tabular-nums">
            {data.phones.toLocaleString('en-PH')}
          </dd>
        </div>
        <div className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="text-sm text-muted-foreground">
            {S.sales}
            <span className="mt-1 block text-xs">
              {S.salesLine(data.last30.ordered, data.last30.news)}
            </span>
          </dt>
          <dd className="text-2xl font-extrabold break-words tabular-nums">
            {formatPeso(data.last30.sales)}
          </dd>
        </div>
      </dl>
      {testing ? (
        <p className="border-t pt-3 text-sm">
          <b>{S.weekTesting}</b>
          <span className="text-muted-foreground"> · {S.weekTestingLine}</span>
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <b>{S.weekUsed(used, NEWS_WEEK_LIMIT)}</b>
            <span className="text-muted-foreground">
              {data.nextFreeAt ? S.weekFree(formatManila(data.nextFreeAt)) : S.weekOk}
            </span>
          </div>
          <div className="flex gap-1.5" aria-hidden="true">
            {Array.from({ length: NEWS_WEEK_LIMIT }, (_, i) => (
              <span
                key={i}
                className={cn('h-2 flex-1 rounded-full', i < used ? 'bg-primary' : 'bg-muted')}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** The two messages that go by themselves, as the customer's phone shows them, each with its switch. */
function SentForYou({ data, online }: { data: NewsOverview; online: boolean }) {
  const card = useStampCard().data;
  const save = useSavePushSettings();
  const goal = card?.rule.stampsNeeded ?? 8;
  const points = Boolean(card?.points);
  const N = pointsWords.news;
  const reward = card?.points?.prizes[0]?.title ?? card?.reward.title ?? membersWords.tabs.prizes;
  const A = W.auto;

  const toggle = (key: 'stampAdded' | 'rewardReady', on: boolean) => {
    save.mutate(
      { ...data.auto, [key]: on },
      {
        onSuccess: () => notify({ title: on ? A.on : A.off, tone: 'success' }),
        onError: (err) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
      },
    );
  };

  const rows = [
    {
      key: 'stampAdded',
      title: points ? N.added : A.stampAdded,
      when: points ? N.addedWhen : A.stampAddedWhen,
      body: points
        ? pushWords.status.donePoints(A.sampleOrder, 7, 24)
        : pushWords.status.doneStamp(A.sampleOrder, Math.min(4, goal - 1), goal),
    },
    {
      key: 'rewardReady',
      title: points ? N.ready : A.rewardReady,
      when: points ? N.readyWhen : A.rewardReadyWhen,
      body: points
        ? pushWords.status.donePrize(A.sampleOrder, reward)
        : pushWords.status.doneReward(A.sampleOrder, reward),
    },
  ] as const;

  return (
    <section
      className="flex flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5"
      aria-labelledby="news-auto-heading"
    >
      <div>
        <h2 id="news-auto-heading" className="text-lg font-bold">
          {A.heading}
        </h2>
        <p className="text-sm text-muted-foreground">{A.line}</p>
      </div>
      <ul className="flex flex-col gap-4">
        {rows.map((row) => {
          const id = `news-auto-${row.key}`;
          return (
            <li key={row.key} className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <label htmlFor={id} className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base font-bold">{row.title}</span>
                  <span className="text-sm text-muted-foreground">{row.when}</span>
                </label>
                <BigSwitch
                  id={id}
                  checked={data.auto[row.key]}
                  disabled={!online || save.isPending}
                  onCheckedChange={(on) => toggle(row.key, on)}
                />
              </div>
              <PushSample body={row.body} off={!data.auto[row.key]} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function NewsSkeleton() {
  return (
    <div
      className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:gap-5 xl:grid-cols-3"
      aria-hidden="true"
    >
      <div className="flex flex-col gap-4 lg:col-span-3 xl:col-span-2">
        <Skeleton className="h-60 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
      <div className="flex flex-col gap-4 lg:col-span-2 xl:col-span-1">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
