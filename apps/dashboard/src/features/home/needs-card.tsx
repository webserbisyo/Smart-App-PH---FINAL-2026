import * as React from 'react';
import {
  BellOffIcon,
  BellRingIcon,
  CakeSliceIcon,
  CircleAlertIcon,
  ClockIcon,
  CreditCardIcon,
  GiftIcon,
  HardDriveIcon,
  HourglassIcon,
  PackageXIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';
import { Link } from '@tanstack/react-router';
import {
  amountDueNow,
  balanceOf,
  formatClock,
  formatManila,
  formatPeso,
  homeWords,
  manilaDate,
  newsWords,
  ownerAppWords,
  ticketTime,
  words,
  type BoardOrder,
  type HomeNeed,
  type HomeNeedKind,
  type HomeSoldOut,
  type OwnerNews,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { IconTile } from '@smartapp/ui/components/reui/icon-tile';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';

const W = homeWords.needs;

type CardKind = HomeNeedKind | 'news';

// The tile and the button share one tone: amber is money, red is late, grey can wait.
const AMBER = 'bg-warning-soft text-warning-text';
const RED = 'bg-destructive-soft text-destructive-text';
const GREY = 'bg-muted text-muted-foreground';
const LOOK: Readonly<Record<CardKind, { icon: LucideIcon; tone: string }>> = {
  to_check: { icon: ShieldCheckIcon, tone: AMBER },
  late: { icon: TriangleAlertIcon, tone: RED },
  old: { icon: ClockIcon, tone: GREY },
  unseen: { icon: BellRingIcon, tone: 'bg-stage-new-soft text-stage-new-text' },
  waiting: { icon: HourglassIcon, tone: 'bg-stage-ready-soft text-stage-ready-text' },
  prizes: { icon: GiftIcon, tone: 'bg-member-soft text-member-text' },
  sold_out: { icon: PackageXIcon, tone: GREY },
  bookings: { icon: CakeSliceIcon, tone: 'bg-stage-new-soft text-stage-new-text' },
  plan: { icon: CreditCardIcon, tone: AMBER },
  alerts: { icon: BellOffIcon, tone: AMBER },
  storage: { icon: HardDriveIcon, tone: AMBER },
  news: { icon: CircleAlertIcon, tone: RED },
};

const SHOWN = 3;
const COLUMNS: Readonly<Record<number, string>> = {
  1: '',
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-2 xl:grid-cols-3',
};

type LinkProps = Pick<React.ComponentProps<'a'>, 'className' | 'children'>;

function NeedLink({ need, ...props }: { need: HomeNeed } & LinkProps) {
  // A payment photo is checked in Messages, on its chat (T192).
  if (need.kind === 'to_check') {
    return need.orderId ? (
      <Link {...props} to="/messages/$orderId" params={{ orderId: need.orderId }} />
    ) : (
      <Link {...props} to="/messages" />
    );
  }
  if (need.orderId) return <Link {...props} to="/orders" search={{ order: need.orderId }} />;
  switch (need.kind) {
    case 'late':
      return <Link {...props} to="/orders" />;
    case 'old':
      // The List opens on the old orders, with Mark all done (T193).
      return <Link {...props} to="/orders" search={{ view: 'list' }} />;
    case 'unseen':
      return <Link {...props} to="/orders" search={{ stage: 'new' }} />;
    case 'waiting':
      return <Link {...props} to="/orders" search={{ stage: 'ready' }} />;
    case 'prizes':
      return <Link {...props} to="/members/claims" />;
    case 'sold_out':
      return <Link {...props} to="/catalog" search={{ filter: 'sold_out' }} />;
    case 'bookings':
      return <Link {...props} to="/orders" search={{ view: 'list', day: 'upcoming' }} />;
    case 'plan':
      return <Link {...props} to="/settings/plan" />;
    case 'alerts':
      return <Link {...props} to="/settings/notifications" />;
    case 'storage':
      return <Link {...props} to="/settings/storage" />;
  }
}

const NAMES_SHOWN = 2;

function names(list: readonly string[]): string {
  return W.more(list.slice(0, NAMES_SHOWN).join(', '), Math.max(0, list.length - NAMES_SHOWN));
}

/** "Fri 18 Dec and Sat 19 Dec · all paid": which days old orders are from, and what they still owe. */
export function oldLine(orders: readonly BoardOrder[]): string {
  const days = [...new Set(orders.map((o) => manilaDate(o.dueAt)))].sort();
  const label = (day: string | undefined) =>
    day ? formatManila(new Date(`${day}T12:00:00+08:00`), 'date') : '';
  const owed = orders.reduce(
    (sum, o) =>
      o.paymentStatus === 'paid'
        ? sum
        : sum + balanceOf({ total: o.total, paidAmount: o.paidAmount }).due,
    0,
  );
  return W.oldMoney(
    W.oldDays(label(days[0]), days.length === 2 ? label(days[1]) : null, days.length > 2),
    owed > 0 ? formatPeso(owed) : null,
  );
}

function detail(
  need: HomeNeed,
  orders: ReadonlyMap<string, BoardOrder>,
  soldOut: readonly HomeSoldOut[],
  storagePercent: number,
  now: Date,
): string {
  const list = need.orderIds.flatMap((id) => {
    const o = orders.get(id);
    return o ? [o] : [];
  });
  const one = list.length === 1 ? list[0] : undefined;
  switch (need.kind) {
    case 'to_check': {
      if (one)
        return W.checkOne(
          one.customerName,
          words.shop.paymentMethod[one.paymentMethod],
          formatPeso(amountDueNow(one)),
        );
      const oldest = Math.min(...list.map((o) => new Date(o.lastStepAt).getTime()));
      return W.checkMany(
        formatPeso(list.reduce((sum, o) => sum + amountDueNow(o), 0)),
        Math.max(1, Math.floor((now.getTime() - oldest) / 60_000)),
      );
    }
    case 'late':
      return one
        ? W.wasDue(one.customerName, formatClock(one.dueAt))
        : names(list.map((o) => o.customerName));
    case 'old':
      return oldLine(list);
    case 'unseen':
      return names(list.map((o) => o.customerName));
    case 'waiting':
      return one
        ? W.readyFor(one.customerName, ticketTime(one, now).minutes)
        : names(list.map((o) => o.customerName));
    case 'prizes':
      return W.prizes;
    case 'sold_out':
      return names(soldOut.map((s) => s.name));
    case 'bookings':
      return W.bookings;
    case 'plan':
      return W.plan;
    case 'alerts':
      return W.alerts;
    case 'storage':
      return W.storage(storagePercent);
  }
}

/** One thing to do: its icon, what it is, one line about it and what a tap does. */
function NeedBody({ kind, title, line }: { kind: CardKind; title: string; line: string | null }) {
  const look = LOOK[kind];
  const Icon = look.icon;
  return (
    <>
      <IconTile variant="soft" size="lg" className={cn('shrink-0', look.tone)}>
        <Icon aria-hidden="true" />
      </IconTile>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-bold">{title}</span>
        {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'flex h-10 shrink-0 items-center rounded-lg px-3.5 text-sm font-bold',
          look.tone,
        )}
      >
        {W.action[kind]}
      </span>
    </>
  );
}

const CARD =
  'flex min-h-16 items-center gap-3 rounded-lg py-2 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:rounded-xl md:border md:bg-card md:p-3 md:shadow-xs md:hover:bg-muted/40';

/**
 * Needs you (H8, T194): the first three things to do, worst first. One card with rows on a phone, three
 * cards across the top on a laptop; the rest behind "Show N more". Left out when there is nothing to do.
 */
export function NeedsCard({
  needs,
  news,
  live,
  soldOut,
  storagePercent,
  now,
  alertsHereOnly = false,
}: {
  needs: readonly HomeNeed[];
  // News that waits for the owner: its link broke, or the shop is paused (T106).
  news: OwnerNews | null;
  live: readonly BoardOrder[];
  soldOut: readonly HomeSoldOut[];
  storagePercent: number;
  now: Date;
  // Another device has alerts, this phone doesn't (T153).
  alertsHereOnly?: boolean;
}) {
  const [all, setAll] = React.useState(false);
  const orders = React.useMemo(() => new Map(live.map((o) => [o.id, o])), [live]);
  const cards: { key: CardKind; node: React.ReactNode }[] = needs.map((need) => ({
    key: need.kind,
    node: (
      <NeedLink need={need} className={CARD}>
        <NeedBody
          kind={need.kind}
          title={
            need.kind === 'alerts' && alertsHereOnly
              ? ownerAppWords.homeHere
              : W.rows[need.kind](need.count)
          }
          line={detail(need, orders, soldOut, storagePercent, now)}
        />
      </NeedLink>
    ),
  }));
  if (news) {
    // After the money and the late orders, before what can wait.
    const at = cards.findIndex((c) => c.key !== 'to_check' && c.key !== 'late');
    cards.splice(at === -1 ? cards.length : at, 0, {
      key: 'news',
      node: (
        <Link to="/members/news/$newsId" params={{ newsId: news.id }} className={CARD}>
          <NeedBody
            kind="news"
            title={newsWords.entry.homeWaiting(news.title)}
            line={news.waitReason ? newsWords.waitReason[news.waitReason] : null}
          />
        </Link>
      ),
    });
  }
  if (cards.length === 0) return null;
  const rows = all ? cards : cards.slice(0, SHOWN);
  const hidden = cards.length - rows.length;
  return (
    <section
      id="needs"
      aria-labelledby="needs-title"
      className="flex flex-col rounded-xl border bg-card px-4 pt-3 pb-1 shadow-xs md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none"
    >
      <h2 id="needs-title" className="pb-1.5 text-base font-bold md:sr-only">
        {W.title}
      </h2>
      <ul
        className={cn(
          'flex flex-col divide-y md:grid md:gap-3 md:divide-y-0 lg:gap-4',
          COLUMNS[Math.min(SHOWN, cards.length)],
        )}
      >
        {rows.map((c, index) => (
          // Fades in once with the cards after it (T110); "Show more" cards show at once.
          <li key={c.key} className={index < SHOWN ? staggerIn(index) : undefined}>
            {c.node}
          </li>
        ))}
      </ul>
      {cards.length > SHOWN ? (
        <Button
          variant="ghost"
          className="h-11 self-center text-primary md:mt-1 md:h-8 md:self-end"
          onClick={() => setAll((v) => !v)}
        >
          {all ? W.showLess : W.showMore(hidden)}
        </Button>
      ) : null}
    </section>
  );
}
