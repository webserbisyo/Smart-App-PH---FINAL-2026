import * as React from 'react';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import {
  BellIcon,
  CircleAlertIcon,
  ClockIcon,
  GiftIcon,
  HardDriveIcon,
  PartyPopperIcon,
  PauseCircleIcon,
  RadioTowerIcon,
  RocketIcon,
  StoreIcon,
  TrendingUpIcon,
  WalletIcon,
  WifiOffIcon,
  Trash2Icon,
  WrenchIcon,
  MailIcon,
  MessageCircleIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminWords,
  emailLevel,
  errorWords,
  formatPeso,
  manilaParts,
  monthName,
  type AdminFunnel,
  type AdminNeed,
  type AdminNeedKind,
  type AdminToday,
} from '@smartapp/core';
import { errorCodeOf, useAdminToday, useSendPlanReminder } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Badge } from '@smartapp/ui/components/reui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@smartapp/ui/components/card';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { Progress } from '@smartapp/ui/components/progress';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PageHeader } from '@smartapp/ui/compositions/page-header';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { useOnlineStatus } from '@/app/use-online-status';
import { failed } from '../failed.js';
import { GoLiveDialog } from '../go-live.js';
import { agoText, ShopFace, yearDay } from '../look.js';
import { StatRow } from '../stat-row.js';

const A = adminWords;
const T = A.today;
const D = adminDeskWords.today;

const NEED_LOOK: Record<AdminNeedKind, { icon: React.ReactNode; tone: string }> = {
  payment: { icon: <WalletIcon />, tone: 'bg-warning-soft text-warning-text' },
  message: { icon: <MessageCircleIcon />, tone: 'bg-info-soft text-info-text' },
  go_live: { icon: <RocketIcon />, tone: 'bg-primary/10 text-primary' },
  tracking_failed: { icon: <RadioTowerIcon />, tone: 'bg-destructive/10 text-destructive-text' },
  overdue: { icon: <CircleAlertIcon />, tone: 'bg-destructive/10 text-destructive-text' },
  paused: { icon: <PauseCircleIcon />, tone: 'bg-destructive/10 text-destructive-text' },
  trial_ending: { icon: <GiftIcon />, tone: 'bg-info-soft text-info-text' },
  due: { icon: <ClockIcon />, tone: 'bg-warning-soft text-warning-text' },
  storage: { icon: <HardDriveIcon />, tone: 'bg-muted text-muted-foreground' },
  stuck: { icon: <WrenchIcon />, tone: 'bg-muted text-muted-foreground' },
  delete_request: { icon: <Trash2Icon />, tone: 'bg-destructive/10 text-destructive-text' },
};

function partOfDay(now: Date): string {
  const { hour } = manilaParts(now);
  if (hour < 12) return T.parts.morning;
  if (hour < 18) return T.parts.afternoon;
  return T.parts.evening;
}

/**
 * Super Admin Today (decision T88): what needs the founder first, then the 4 numbers and the 30-day
 * funnel from the sign-up page to a paying shop. Each row has its one next step.
 */
export function AdminTodayScreen() {
  const today = useAdminToday();
  const online = useOnlineStatus();
  const now = useNow(60_000);
  const name = useRouteContext({ from: '/admin' }).claims.fullName?.trim().split(/\s+/)[0] ?? null;

  let body: React.ReactNode;
  if (today.isPending) {
    body = <TodaySkeleton />;
  } else if (today.isError && !today.data) {
    body = (
      <PageError
        title={A.loadError}
        message={errorWords(errorCodeOf(today.error))}
        retryLabel={A.tryAgain}
        onRetry={() => void today.refetch()}
      />
    );
  } else {
    const data = today.data;
    // T253: on a phone the to-do list comes first and the numbers follow; a laptop has room for both.
    body = (
      <div className="flex flex-col gap-3 md:gap-4">
        <div className="hidden md:block">
          <StatsGrid data={data} now={now} />
        </div>
        <div className="grid gap-3 md:gap-4 lg:grid-cols-5">
          <NeedsCard needs={data.needs} className="min-w-0 lg:col-span-3" />
          <div className="md:hidden">
            <StatsGrid data={data} now={now} />
          </div>
          <div className="flex min-w-0 flex-col gap-3 md:gap-4 lg:col-span-2">
            <EmailsCard emails={data.emails} />
            <MoneyCard months={data.moneyByMonth} />
            <FunnelCard funnel={data.funnel} />
          </div>
        </div>
      </div>
    );
  }

  const counts = today.data ? countNeeds(today.data.needs) : null;
  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHeader title={A.nav.today} />
      <div className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6 md:pt-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-lg font-bold tracking-tight text-balance md:text-xl">
            {name ? `${T.hello(partOfDay(now))}, ${name}` : T.hello(partOfDay(now))}
          </h2>
          {counts ? (
            <p className="text-sm text-muted-foreground">
              {T.summary(counts.payments, counts.goLive, counts.other)}
            </p>
          ) : (
            <Skeleton className="h-4 w-56" />
          )}
        </div>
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

type NeedGroupId = keyof typeof D.groups;

// Who is waiting comes first: a payment, a shop to turn on, a message (T253). Then plans that end or are late.
const NEED_GROUPS = [
  {
    id: 'now',
    kinds: ['payment', 'go_live', 'message', 'delete_request', 'tracking_failed'],
  },
  { id: 'soon', kinds: ['overdue', 'paused', 'trial_ending', 'due'] },
  { id: 'later', kinds: ['storage', 'stuck'] },
] as const satisfies readonly { id: NeedGroupId; kinds: readonly AdminNeedKind[] }[];

// Rows shown before "Show 6 more", so a busy day still fits the screen.
const GROUP_ROWS = 5;

function countNeeds(needs: AdminNeed[]) {
  const payments = needs.filter((n) => n.kind === 'payment').length;
  const goLive = needs.filter((n) => n.kind === 'go_live').length;
  return { payments, goLive, other: needs.length - payments - goLive };
}

// ---------------------------------------------------------------- to do

function NeedsCard({ needs, className }: { needs: AdminNeed[]; className?: string }) {
  const [approving, setApproving] = React.useState<AdminNeed | null>(null);
  return (
    <Card className={cn('gap-0 self-start py-0', className)}>
      <CardHeader className="py-4">
        <CardTitle className="flex items-center gap-2">
          {D.title}
          {needs.length > 0 ? (
            <Badge variant="warning-light" radius="full" className="tabular-nums">
              {needs.length}
            </Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      {needs.length === 0 ? (
        <PageEmpty
          icon={<PartyPopperIcon className="size-8 text-muted-foreground" />}
          title={T.allClear}
          description={T.allClearLine}
          className="py-8 md:py-10"
        />
      ) : (
        NEED_GROUPS.map((group) => {
          const rows = needs.filter((n) => group.kinds.some((k) => k === n.kind));
          if (rows.length === 0) return null;
          return <NeedGroup key={group.id} id={group.id} rows={rows} onApprove={setApproving} />;
        })
      )}
      <GoLiveDialog
        shopId={approving?.shopId ?? ''}
        shopName={approving?.shopName ?? ''}
        open={approving !== null}
        onOpenChange={(open) => {
          if (!open) setApproving(null);
        }}
      />
    </Card>
  );
}

function NeedGroup({
  id,
  rows,
  onApprove,
}: {
  id: NeedGroupId;
  rows: AdminNeed[];
  onApprove: (need: AdminNeed) => void;
}) {
  const [all, setAll] = React.useState(false);
  const shown = all ? rows : rows.slice(0, GROUP_ROWS);
  const more = rows.length - GROUP_ROWS;
  return (
    <section className="border-t border-border" aria-label={D.groups[id]}>
      <h3 className="flex items-baseline gap-2 bg-muted/40 px-4 py-2 text-sm md:px-6">
        <span className="font-bold">{D.groups[id]}</span>
        <span className="min-w-0 truncate text-muted-foreground">{D.groupHints[id]}</span>
        <span className="ml-auto font-semibold text-muted-foreground tabular-nums">
          {rows.length}
        </span>
      </h3>
      <ul className="divide-y divide-border">
        {shown.map((need) => (
          <NeedRow key={`${need.kind}-${need.shopId ?? 'all'}`} need={need} onApprove={onApprove} />
        ))}
      </ul>
      {more > 0 ? (
        <Button
          variant="ghost"
          className="h-11 w-full rounded-none border-x-0 border-t border-b-0 border-border text-primary"
          onClick={() => setAll(!all)}
          aria-expanded={all}
        >
          {all ? D.showLess : D.showAll(more)}
        </Button>
      ) : null}
    </section>
  );
}

function needText(need: AdminNeed): { title: string; line: string } {
  const N = T.need;
  const shop = need.shopName ?? '';
  const until = need.until ? yearDay(need.until) : '';
  switch (need.kind) {
    case 'payment':
      return {
        title: N.payment(shop, formatPeso(need.amount ?? 0)),
        line: N.paymentLine(need.months ?? 1),
      };
    case 'go_live':
      return { title: N.go_live(shop), line: N.go_liveLine(need.campaign) };
    case 'trial_ending':
      return { title: N.trial_ending(shop), line: N.trial_endingLine(need.count ?? 0) };
    case 'due':
      return { title: N.due(shop), line: N.dueLine(until) };
    case 'overdue':
      return { title: N.overdue(shop), line: N.overdueLine(need.count ?? 0, until) };
    case 'paused':
      return { title: N.paused(shop), line: N.pausedLine(need.count ?? 0) };
    case 'storage':
      return { title: N.storage(shop), line: N.storageLine(need.count ?? 0) };
    case 'stuck':
      return { title: N.stuck(shop), line: N.stuckLine(need.count ?? 0) };
    case 'tracking_failed':
      return { title: N.tracking_failed, line: N.tracking_failedLine(need.count ?? 0) };
    case 'message':
      return { title: N.message(shop), line: N.messageLine(need.count ?? 1) };
    case 'delete_request':
      return { title: N.delete_request(shop), line: N.delete_requestLine };
  }
}

function NeedRow({ need, onApprove }: { need: AdminNeed; onApprove: (need: AdminNeed) => void }) {
  const navigate = useNavigate();
  const remind = useSendPlanReminder();
  const action = useAsyncAction();
  const now = useNow(60_000);
  const look = NEED_LOOK[need.kind];
  const text = needText(need);
  const { shopId, shopName } = need;
  const waits = need.kind === 'payment' || need.kind === 'message' || need.kind === 'go_live';

  const open = () => {
    if (need.kind === 'tracking_failed') {
      void navigate({ to: '/admin/tracking', search: { tab: 'meta' } });
      return;
    }
    if (!shopId) return;
    if (need.kind === 'message') {
      void navigate({ to: '/admin/messages/$shopId', params: { shopId } });
      return;
    }
    if (need.kind === 'payment') {
      void navigate({ to: '/admin/payments', search: { shop: shopId, tab: 'billing' } });
      return;
    }
    void navigate({ to: '/admin/shops', search: { shop: shopId, tab: 'overview' } });
  };

  return (
    <Item
      render={<li />}
      className="relative flex-nowrap items-center gap-3 rounded-none border-0 px-4 py-3 focus-within:bg-muted/60 hover:bg-muted/40 md:px-6"
    >
      <span className="relative shrink-0" aria-hidden="true">
        {shopName ? (
          <>
            <ShopFace name={shopName} />
            <span
              className={cn(
                'absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full ring-2 ring-card [&_svg]:size-3',
                look.tone,
              )}
            >
              {look.icon}
            </span>
          </>
        ) : (
          <span
            className={cn(
              'flex size-10 items-center justify-center rounded-full [&_svg]:size-5',
              look.tone,
            )}
          >
            {look.icon}
          </span>
        )}
      </span>
      <ItemContent className="min-w-0 gap-0.5">
        <ItemTitle className="w-full">
          <button
            type="button"
            onClick={open}
            className="line-clamp-2 min-w-0 text-left font-semibold after:absolute after:inset-0 focus-visible:outline-none"
          >
            {text.title}
          </button>
        </ItemTitle>
        <ItemDescription className="line-clamp-2">
          {text.line}
          {waits ? ` · ${agoText(need.at, now.getTime())}` : ''}
        </ItemDescription>
      </ItemContent>
      <ItemActions className="relative z-10 shrink-0">
        {shopId && (need.kind === 'trial_ending' || need.kind === 'due') ? (
          <AsyncButton
            status={action.status}
            busyLabel={T.action[need.kind]}
            doneLabel={A.panel.remind}
            variant="outline"
            className="h-11 gap-1.5 md:h-9"
            onClick={() =>
              void action
                .run(async () => {
                  await remind.mutateAsync({ shopId });
                  notify({ title: A.panel.reminded, tone: 'success' });
                })
                .catch(failed)
            }
          >
            <BellIcon aria-hidden="true" />
            {T.action[need.kind]}
          </AsyncButton>
        ) : (
          <Button
            variant={
              need.kind === 'payment' || need.kind === 'go_live' || need.kind === 'message'
                ? 'default'
                : 'outline'
            }
            className="h-11 md:h-9"
            onClick={need.kind === 'go_live' ? () => onApprove(need) : open}
          >
            {T.action[need.kind]}
          </Button>
        )}
      </ItemActions>
    </Item>
  );
}

// ---------------------------------------------------------------- numbers

function StatsGrid({ data, now }: { data: AdminToday; now: Date }) {
  return (
    <StatRow
      label={A.nav.today}
      items={[
        {
          label: T.stats.live,
          icon: StoreIcon,
          tone: 'bg-primary/10 text-primary',
          value: String(data.liveShops),
          link: { to: '/admin/shops' },
        },
        {
          label: T.stats.paying,
          icon: WalletIcon,
          tone: 'bg-success-soft text-success-text',
          value: String(data.payingShops),
          link: { to: '/admin/shops', search: { filter: 'active' } },
        },
        {
          label: T.stats.collected(monthName(now)),
          icon: PartyPopperIcon,
          tone: 'bg-member-soft text-member-text',
          value: formatPeso(data.collectedThisMonth),
          link: { to: '/admin/payments', search: { view: 'all' } },
        },
        {
          label: T.stats.runRate,
          icon: TrendingUpIcon,
          tone: 'bg-info-soft text-info-text',
          value: formatPeso(data.monthlyRunRate),
          link: { to: '/admin/payments', search: { view: 'coming' } },
        },
      ]}
    />
  );
}

const FUNNEL_STEPS = ['visits', 'leads', 'signedUp', 'live', 'paying'] as const;

function FunnelCard({ funnel }: { funnel: AdminFunnel }) {
  // Bars against the biggest step, never past full (U3): leads can outnumber visits when people sign up
  // from a link the pixel never saw.
  const top = Math.max(1, ...FUNNEL_STEPS.map((step) => funnel[step]));
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>{T.funnel}</CardTitle>
        <CardDescription>{T.funnelHint}</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-2.5">
          {FUNNEL_STEPS.map((step, i) => {
            const value = funnel[step];
            const before = i > 0 ? funnel[FUNNEL_STEPS[i - 1] ?? 'visits'] : 0;
            const pct =
              i > 0 && before > 0 && value <= before ? Math.round((value / before) * 100) : null;
            return (
              <li key={step} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{T.funnelSteps[step]}</span>
                  <span className="flex items-baseline gap-2 tabular-nums">
                    {pct !== null ? (
                      <span className="text-xs text-muted-foreground" title={T.funnelOf(pct)}>
                        {pct}%
                      </span>
                    ) : null}
                    <span className="font-bold">{value.toLocaleString('en-PH')}</span>
                  </span>
                </div>
                <Progress
                  value={Math.round((value / top) * 100)}
                  aria-label={`${T.funnelSteps[step]} ${value}`}
                  className="h-2"
                />
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}

/** Resend's free daily emails (T139): the bar turns amber at 80 and red at the limit, with what to do. */
function EmailsCard({ emails }: { emails: AdminToday['emails'] }) {
  const level = emailLevel(emails.sent);
  const percent = Math.min(100, Math.round((emails.sent / emails.limit) * 100));
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MailIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          {T.emails.title}
          <span className="ml-auto text-base font-bold tabular-nums">
            {T.emails.count(emails.sent, emails.limit)}
          </span>
        </CardTitle>
        <CardDescription>{T.emails.hint}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Progress
          value={percent}
          aria-label={T.emails.bar(emails.sent, emails.limit)}
          className={cn(
            'h-2',
            level === 'warn' && '[&_[data-slot=progress-indicator]]:bg-warning',
            level === 'full' && '[&_[data-slot=progress-indicator]]:bg-destructive',
          )}
        />
        {level === 'ok' ? null : (
          <Notice
            tone={level === 'full' ? 'error' : 'warning'}
            icon={<CircleAlertIcon className="size-4" />}
          >
            {level === 'full'
              ? T.emails.full(emails.limit)
              : T.emails.warn(emails.sent, emails.limit)}
          </Notice>
        )}
      </CardContent>
    </Card>
  );
}

const MoneyChart = React.lazy(() => import('../money-chart.js'));

function MoneyCard({ months }: { months: AdminToday['moneyByMonth'] }) {
  const empty = months.every((m) => m.amount === 0);
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>{T.money}</CardTitle>
        <CardDescription>{T.moneyHint}</CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{T.moneyEmpty}</p>
        ) : (
          <React.Suspense fallback={<Skeleton className="h-40 w-full rounded-xl md:h-44" />}>
            <MoneyChart months={months} />
          </React.Suspense>
        )}
      </CardContent>
    </Card>
  );
}

function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-3 md:gap-4" aria-busy="true" aria-hidden="true">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-3 md:gap-4 lg:grid-cols-5">
        <div className="flex flex-col gap-2 rounded-xl border bg-card p-4 lg:col-span-3">
          <Skeleton className="h-5 w-28" />
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
        <div className="flex flex-col gap-3 lg:col-span-2">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
