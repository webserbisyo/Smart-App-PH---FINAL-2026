import * as React from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  boardColumn,
  formatClock,
  formatManila,
  formatPeso,
  homeWords,
  isFinal,
  isStillOpenPast,
  manilaDate,
  needsProofCheck,
  ordersWords,
  salesTotal,
  statusStage,
  type BoardOrder,
  type OrderStage,
  type ShopKind,
} from '@smartapp/core';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { CustomerAvatar, OrderMeta, customerTitle } from '@/app/orders/customer-avatar';
import { CustomerChip, ItemPhotos, orderNoLabel } from '@/app/orders/order-card';
import { STAGE_LOOK, stageLabel } from '@/app/orders/stage';
import { OrderStepButton, type StepHandlers } from '@/app/orders/step-button';
import { TimeChip } from '@/app/orders/time-chip';
import { useStepChange } from '@/app/orders/use-step-change';

const W = homeWords.board;
const LIVE_STAGES = ['new', 'preparing', 'ready', 'out'] as const satisfies readonly OrderStage[];

/** Open orders per stage (T194), each part as wide as its share; a tap opens that stage on the Board. */
function StageBar({
  counts,
  stages,
  kind,
}: {
  counts: Readonly<Record<string, number>>;
  stages: readonly OrderStage[];
  kind: ShopKind;
}) {
  return (
    <ul className="flex gap-0.5 overflow-hidden rounded-xl">
      {stages.map((s) => {
        const n = counts[s] ?? 0;
        return (
          <li
            key={s}
            style={cssVars({ '--part': `${Math.max(n, 0.6)}` })}
            className="shrink-0 grow-(--part) basis-auto"
          >
            <Link
              to="/orders"
              search={{ stage: s }}
              aria-label={W.stageAria(stageLabel(s, kind), n)}
              className={cn(
                'flex h-14 flex-col items-center justify-center px-2.5 text-xs font-bold whitespace-nowrap transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset md:h-11 md:flex-row md:gap-1.5 md:px-4 md:text-sm',
                n > 0
                  ? cn(STAGE_LOOK[s].soft, STAGE_LOOK[s].text)
                  : 'bg-muted text-muted-foreground',
              )}
            >
              <span className="text-lg leading-tight font-extrabold tabular-nums">{n}</span>
              {stageLabel(s, kind)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NowRow({
  order,
  kind,
  now,
  disabled,
  ...handlers
}: StepHandlers & { order: BoardOrder; kind: ShopKind; now: Date; disabled: boolean }) {
  const today = manilaDate(now);
  const when = isStillOpenPast(order, today)
    ? `${formatManila(order.dueAt, 'date')}, ${formatClock(order.dueAt)}`
    : formatClock(order.dueAt);
  const acts = manilaDate(order.dueAt) <= today || needsProofCheck(order);
  return (
    <li className="relative flex min-h-16 items-center gap-3 border-t py-1.5 transition-colors hover:bg-muted/40">
      {/* The whole row opens the order; the step button sits on top of it. */}
      <button
        type="button"
        onClick={() => handlers.onOpen(order)}
        aria-label={ordersWords.ticket.open(orderNoLabel(order.orderNo), customerTitle(order))}
        className="absolute inset-0 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      />
      <CustomerAvatar order={order} size="lg" withType className="pointer-events-none relative" />
      <span className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-sm font-bold">{customerTitle(order)}</span>
          <CustomerChip order={order} short className="@max-md:hidden" />
        </span>
        <OrderMeta order={order} when={when} />
      </span>
      <span className="pointer-events-none relative hidden shrink-0 @xl:block">
        <ItemPhotos order={order} />
      </span>
      <span className="pointer-events-none relative hidden w-21 shrink-0 text-right text-sm font-extrabold tabular-nums @md:block">
        {formatPeso(order.total)}
      </span>
      <span className="pointer-events-none relative hidden w-28 shrink-0 justify-end @lg:flex">
        <TimeChip order={order} now={now} beside />
      </span>
      {acts ? (
        <span className="relative w-26 shrink-0 @md:w-28">
          <OrderStepButton
            order={order}
            kind={kind}
            disabled={disabled}
            icon={false}
            className="w-full px-2"
            {...handlers}
          />
        </span>
      ) : null}
    </li>
  );
}

/**
 * Now (T194, was On the board): how many orders sit in each stage, then the next ones by due time with their
 * next step as a button, so a quiet hour never needs the Orders page. What is done today closes the card.
 */
export function NowCard({
  live,
  todays,
  slug,
  kind,
  delivers,
  now,
  online,
  shown,
  className,
}: {
  live: readonly BoardOrder[];
  todays: readonly BoardOrder[];
  slug: string;
  kind: ShopKind;
  delivers: boolean;
  now: Date;
  online: boolean;
  shown: number;
  className?: string | undefined;
}) {
  const navigate = useNavigate();
  const step = useStepChange({ slug, kind });
  const open = React.useMemo(() => live.filter((o) => isOpenOnBoard(o, now)), [live, now]);
  const counts = Object.fromEntries(
    LIVE_STAGES.map((s) => [s, open.filter((o) => statusStage(o.status) === s).length]),
  );
  const stages = LIVE_STAGES.filter((s) => s !== 'out' || delivers);
  const next = nextUp(open, now).slice(0, shown);
  const done = todays.filter((o) => o.status === 'completed');
  return (
    <HomeCard
      id="board"
      title={W.title}
      hint={W.open(open.length)}
      className={cn('@container', className)}
      action={
        <Link
          to="/orders"
          className="-my-1 inline-flex h-11 items-center rounded-md text-sm font-bold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-9"
        >
          <span className="md:hidden">{W.openBoardShort}</span>
          <span className="max-md:hidden">{W.openBoard}</span>
        </Link>
      }
    >
      <StageBar counts={counts} stages={stages} kind={kind} />
      {next.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-sm text-muted-foreground">
          {W.empty}
        </p>
      ) : (
        <ul className="flex flex-col">
          {next.map((o) => (
            <NowRow
              key={o.id}
              order={o}
              kind={kind}
              now={now}
              disabled={!online}
              onOpen={(order) => void navigate({ to: '/orders', search: { order: order.id } })}
              onAdvance={step.advance}
              onPayAndComplete={step.payAndComplete}
            />
          ))}
        </ul>
      )}
      <div className="mt-auto flex items-center justify-between border-t pt-3 text-sm">
        <span className="text-muted-foreground">{W.doneToday}</span>
        <span className="font-semibold tabular-nums">
          {W.doneLine(done.length, formatPeso(salesTotal(done, now)))}
        </span>
      </div>
    </HomeCard>
  );
}

/** Today's open orders by due time; ones left from earlier days come last, they have their own card above. */
export function nextUp(open: readonly BoardOrder[], now: Date): BoardOrder[] {
  const today = manilaDate(now);
  const old = (o: BoardOrder) => (isStillOpenPast(o, today) ? 1 : 0);
  return [...open].sort((a, b) => old(a) - old(b) || a.dueAt.localeCompare(b.dueAt));
}

export function isOpenOnBoard(o: BoardOrder, now: Date): boolean {
  const col = boardColumn(o, now);
  return col !== null && col !== 'scheduled' && col !== 'done' && !isFinal(o.status);
}
