import * as React from 'react';
import { Link, useSearch } from '@tanstack/react-router';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleSlashIcon,
  FlaskConicalIcon,
  PlugZapIcon,
  RadioTowerIcon,
  RotateCcwIcon,
  SendIcon,
  StoreIcon,
  TrophyIcon,
  UserRoundSearchIcon,
  WalletIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminWords,
  formatClock,
  formatManila,
  formatPeso,
  type TrackEvent,
  type TrackStatus,
  type TrackingSummary,
} from '@smartapp/core';
import { useRetryTrackEvents, useSendTestEvent, useSetTracking, useTracking } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@smartapp/ui/components/card';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Switch } from '@smartapp/ui/components/switch';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { Tabs, TabsContent } from '@smartapp/ui/compositions/tab-bar';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { PageHead } from '@/app/shell/page-bar';
import { useOnlineStatus } from '@/app/use-online-status';
import { AdminGrid, sortHeader, type AdminColumn } from '@/app/admin-grid';
import { failed } from '../failed.js';
import { agoText } from '../look.js';
import { TRACKING_TABS } from '../search.js';
import { StatRow } from '../stat-row.js';

const A = adminWords;
const T = A.tracking;
const D = adminDeskWords.tracking;

type Tone = NonNullable<React.ComponentProps<typeof Badge>['variant']>;

const STATUS_LOOK: Record<TrackStatus, { icon: React.ReactNode; variant: Tone }> = {
  waiting: { icon: <CircleDashedIcon />, variant: 'warning-light' },
  queued: { icon: <CircleDashedIcon />, variant: 'secondary' },
  sent: { icon: <CircleCheckIcon />, variant: 'success-light' },
  failed: { icon: <CircleAlertIcon />, variant: 'destructive-light' },
  skipped: { icon: <CircleSlashIcon />, variant: 'secondary' },
};

const WeeksChart = React.lazy(() => import('../weeks-chart.js'));

/**
 * Tracking (decision T90): whether Meta hears us, the sending and test switches, which ad brings paying
 * shops, and every event with its status. Failed events can be sent again. The pixel ID and the token live
 * on the server, never on this page.
 */
export function AdminTrackingScreen() {
  const tracking = useTracking();
  const online = useOnlineStatus();
  const isPhone = useFormFactor() === 'phone';
  const tab = useSearch({ from: '/admin/tracking' }).tab ?? 'results';

  let body: React.ReactNode;
  if (tracking.isPending) {
    body = (
      <div className="flex flex-col gap-3" aria-busy="true" aria-hidden="true">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    );
  } else if (tracking.isError && !tracking.data) {
    body = (
      <PageError
        title={T.loadError}
        message={T.loadErrorLine}
        retryLabel={A.tryAgain}
        onRetry={() => void tracking.refetch()}
      />
    );
  } else {
    const data = tracking.data;
    // Tracking B (T132): "Results by ad" for marketing, "Sent to Meta" for checking Meta hears us.
    body = (
      <Tabs value={tab} className="gap-3 md:gap-4">
        <TabsContent value="results" className="flex flex-col gap-3 md:gap-4">
          <Totals data={data} />
          <div className="grid gap-3 md:gap-4 2xl:grid-cols-5">
            <ByAdCard data={data} className="2xl:col-span-3" />
            <WeeksCard data={data} className="2xl:col-span-2" />
          </div>
        </TabsContent>
        <TabsContent value="meta" className="grid gap-3 md:gap-4 lg:grid-cols-5">
          <div className="min-w-0 lg:col-span-2">
            <StatusCard data={data} />
          </div>
          <EventsCard data={data} className="min-w-0 lg:col-span-3" />
        </TabsContent>
      </Tabs>
    );
  }

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead
        title={T.title}
        tabs={TRACKING_TABS.map((t) => ({
          id: t,
          label: D.tabs[t],
          count: t === 'meta' && tracking.data?.failed ? tracking.data.failed : undefined,
          active: tab === t,
          link: <Link to="/admin/tracking" search={t === 'meta' ? { tab: t } : {}} replace />,
        }))}
        tabsLabel={T.title}
        fillTabs={isPhone}
      />
      <div className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6 md:pt-4">
        {tab === 'meta' ? <p className="text-sm text-muted-foreground">{T.line}</p> : null}
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            {A.loadError}
          </Notice>
        ) : null}
        {body}
      </div>
    </div>
  );
}

function StatusCard({ data }: { data: TrackingSummary }) {
  const now = useNow(60_000).getTime();
  const set = useSetTracking();
  const test = useSendTestEvent();
  const testAction = useAsyncAction();

  const flip = (patch: Partial<{ sending: boolean; testMode: boolean }>) => {
    set.mutate({ sending: data.sending, testMode: data.testMode, ...patch }, { onError: failed });
  };

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <RadioTowerIcon className="size-5 text-muted-foreground" aria-hidden="true" />
          {T.meta}
          {data.connected ? (
            <Badge variant="success-light" radius="full" className="[&_svg]:size-3.5">
              <CircleCheckIcon />
              {T.connected}
            </Badge>
          ) : (
            <Badge variant="warning-light" radius="full" className="[&_svg]:size-3.5">
              <PlugZapIcon />
              {T.notConnected}
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          {data.lastEventAt ? T.lastEvent(agoText(data.lastEventAt, now)) : T.noEvents}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!data.connected ? (
          <Notice tone="warning" icon={<PlugZapIcon className="size-4" />}>
            {T.notConnectedLine}
          </Notice>
        ) : null}
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="tracking-sending">
              {data.sending ? T.sending : T.paused}
            </FieldLabel>
          </FieldContent>
          <Switch
            id="tracking-sending"
            checked={data.sending}
            disabled={set.isPending}
            onCheckedChange={(sending) => flip({ sending })}
          />
        </Field>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="tracking-test">{T.testMode}</FieldLabel>
            <FieldDescription>{T.testModeLine}</FieldDescription>
          </FieldContent>
          <Switch
            id="tracking-test"
            checked={data.testMode}
            disabled={set.isPending}
            onCheckedChange={(testMode) => flip({ testMode })}
          />
        </Field>
        {data.testMode && !data.testCodeSet ? (
          <Notice tone="warning" icon={<FlaskConicalIcon className="size-4" />}>
            {T.noTestCode}
          </Notice>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <AsyncButton
            status={testAction.status}
            busyLabel={T.testing}
            doneLabel={T.testSent}
            variant="outline"
            className="h-11 gap-1.5 md:h-9"
            onClick={() => {
              void testAction
                .run(() => test.mutateAsync())
                .then(() =>
                  notify({ title: T.testSent, description: T.testSentLine, tone: 'success' }),
                )
                .catch(failed);
            }}
          >
            <FlaskConicalIcon aria-hidden="true" />
            {T.sendTest}
          </AsyncButton>
          {data.failed > 0 ? <RetryButton failedCount={data.failed} /> : null}
        </div>
      </CardContent>
    </Card>
  );
}

function RetryButton({ failedCount }: { failedCount: number }) {
  const retry = useRetryTrackEvents();
  const action = useAsyncAction();
  return (
    <AsyncButton
      status={action.status}
      busyLabel={T.retrying}
      doneLabel={T.retried}
      className="h-11 gap-1.5 md:h-9"
      onClick={() => {
        void action
          .run(() => retry.mutateAsync())
          .then(() => notify({ title: T.retried, tone: 'success' }))
          .catch(failed);
      }}
    >
      <RotateCcwIcon aria-hidden="true" />
      {T.retry} ({T.failed(failedCount)})
    </AsyncButton>
  );
}

function BestBadge() {
  return (
    <Badge variant="success-light" size="sm" radius="full" className="shrink-0">
      <TrophyIcon aria-hidden="true" />
      {D.best}
    </Badge>
  );
}

type AdRow = TrackingSummary['byAd'][number] & { id: string };

const adRows = (byAd: TrackingSummary['byAd']): AdRow[] =>
  byAd
    .map((r) => ({ ...r, id: r.campaign ?? 'none' }))
    .sort((a, b) => b.money - a.money || b.paying - a.paying);

/** The ad that brought the most money, once one did. */
const bestAdOf = (byAd: TrackingSummary['byAd']): string | undefined =>
  adRows(byAd).find((r) => r.campaign !== null && r.money > 0)?.id;

function ByAdCard({ data, className }: { data: TrackingSummary; className?: string }) {
  const C = T.columns;
  const isPhone = useFormFactor() === 'phone';
  const rows = adRows(data.byAd);
  const best = bestAdOf(data.byAd);
  const columns = React.useMemo<AdminColumn<AdRow>[]>(
    () => [
      {
        accessorKey: 'campaign',
        header: sortHeader<AdRow>(C.ad),
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-medium">{row.original.campaign ?? T.noAd}</span>
            {row.original.id === best ? <BestBadge /> : null}
          </span>
        ),
        size: 220,
      },
      ...(['leads', 'signedUp', 'live', 'paying'] as const).map((key): AdminColumn<AdRow> => ({
        accessorKey: key,
        header: sortHeader<AdRow>(C[key], true),
        cell: ({ row }) => (
          <span className={cn('block text-right tabular-nums', key === 'paying' && 'font-bold')}>
            {row.original[key]}
          </span>
        ),
        size: 100,
      })),
      {
        accessorKey: 'money',
        header: sortHeader<AdRow>(C.money, true),
        cell: ({ row }) => (
          <span className="block text-right font-semibold tabular-nums">
            {formatPeso(row.original.money)}
          </span>
        ),
        size: 120,
      },
    ],
    [C, best],
  );
  return (
    <Card className={cn('min-w-0 gap-3', className)}>
      <CardHeader>
        <CardTitle>{D.byAd}</CardTitle>
        <CardDescription>{D.byAdHint}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{T.noEvents}</p>
        ) : isPhone ? (
          <ItemGroup className="gap-2">
            {rows.map((r) => (
              <Item key={r.id} variant="outline" size="sm" className="rounded-xl">
                <ItemContent className="min-w-0">
                  <ItemTitle className="w-full justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate">{r.campaign ?? T.noAd}</span>
                      {r.id === best ? <BestBadge /> : null}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatPeso(r.money)}</span>
                  </ItemTitle>
                  <ItemDescription className="tabular-nums">
                    {C.leads} {r.leads} · {C.signedUp} {r.signedUp} · {C.live} {r.live} · {C.paying}{' '}
                    <span className="font-bold text-foreground">{r.paying}</span>
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <AdminGrid rows={rows} columns={columns} sort={[{ id: 'money', desc: true }]} />
        )}
      </CardContent>
    </Card>
  );
}

const total = (data: TrackingSummary, key: 'leads' | 'signedUp' | 'paying') =>
  data.daily.reduce((sum, d) => sum + d[key], 0);

/** The last 30 days in four numbers (T253), each step with how many went on from the one before. */
function Totals({ data }: { data: TrackingSummary }) {
  const leads = total(data, 'leads');
  const signedUp = total(data, 'signedUp');
  const paying = total(data, 'paying');
  const of = (value: number, before: number) =>
    before > 0 && value <= before ? D.of(Math.round((value / before) * 100)) : undefined;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-bold">{D.totals}</span>
        <span className="text-sm text-muted-foreground">{D.totalsHint}</span>
      </h2>
      <StatRow
        label={D.totals}
        items={[
          {
            label: T.columns.leads,
            value: String(leads),
            icon: UserRoundSearchIcon,
            tone: 'bg-info-soft text-info-text',
          },
          {
            label: T.columns.signedUp,
            value: String(signedUp),
            note: of(signedUp, leads),
            icon: StoreIcon,
            tone: 'bg-primary/10 text-primary',
          },
          {
            label: T.columns.paying,
            value: String(paying),
            note: of(paying, signedUp),
            icon: CircleCheckIcon,
            tone: 'bg-success-soft text-success-text',
          },
          {
            label: D.moneyTile,
            value: formatPeso(
              data.byAd.reduce((sum, r) => sum + (r.campaign === null ? 0 : r.money), 0),
            ),
            note: D.moneyNote,
            icon: WalletIcon,
            tone: 'bg-member-soft text-member-text',
          },
        ]}
      />
    </section>
  );
}

function WeeksCard({ data, className }: { data: TrackingSummary; className?: string }) {
  const empty = data.daily.every((d) => d.leads + d.signedUp + d.paying === 0);
  return (
    <Card className={cn('min-w-0 gap-3', className)}>
      <CardHeader>
        <CardTitle>{D.weeks}</CardTitle>
        <CardDescription>{D.weeksHint}</CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{T.noEvents}</p>
        ) : (
          <React.Suspense fallback={<Skeleton className="h-56 w-full rounded-xl" />}>
            <WeeksChart days={data.daily} />
          </React.Suspense>
        )}
      </CardContent>
    </Card>
  );
}

const EVENTS_PAGE = 15;

function EventsCard({ data, className }: { data: TrackingSummary; className?: string }) {
  const [shown, setShown] = React.useState(EVENTS_PAGE);
  return (
    <Card className={cn('gap-3', className)}>
      <CardHeader>
        <CardTitle>{T.events}</CardTitle>
        <CardDescription>{T.eventsHint}</CardDescription>
      </CardHeader>
      <CardContent>
        {data.events.length === 0 ? (
          <PageEmpty
            icon={<SendIcon className="size-8 text-muted-foreground" />}
            title={T.noEvents}
            className="py-8 md:py-10"
          />
        ) : (
          <>
            <ul className="flex flex-col divide-y">
              {data.events.slice(0, shown).map((event) => (
                <EventRow key={event.id} event={event} />
              ))}
            </ul>
            {data.events.length > shown ? (
              <Button
                variant="outline"
                className="mt-2 h-11 w-full md:h-9"
                onClick={() => setShown((n) => n + EVENTS_PAGE)}
              >
                {T.showMore(Math.min(EVENTS_PAGE, data.events.length - shown))}
              </Button>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function EventRow({ event }: { event: TrackEvent }) {
  const look = STATUS_LOOK[event.status];
  return (
    <li className="flex min-w-0 items-start gap-3 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{T.names[event.name]}</span>
          <span className="font-mono text-xs text-muted-foreground">{event.name}</span>
          {event.test ? (
            <Badge variant="info-light" radius="full" className="[&_svg]:size-3.5">
              <FlaskConicalIcon />
              {T.test}
            </Badge>
          ) : null}
        </span>
        <span className="truncate text-sm text-muted-foreground">
          {event.subject}
          {event.value !== null ? ` · ${T.value(formatPeso(event.value))}` : ''}
          {` · ${T.via[event.via]}`}
        </span>
        {event.problem ? (
          <span className="text-xs text-destructive-text">{T.problem[event.problem]}</span>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Badge variant={look.variant} radius="full" className="[&_svg]:size-3.5">
          {look.icon}
          {T.status[event.status]}
        </Badge>
        <span className="text-xs text-muted-foreground">{`${formatManila(event.at, 'full')}, ${formatClock(event.at)}`}</span>
      </div>
    </li>
  );
}
