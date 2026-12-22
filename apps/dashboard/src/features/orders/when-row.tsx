import { ClockIcon } from 'lucide-react';
import {
  canReschedule,
  formatManila,
  isFinal,
  isStillOpenPast,
  manilaDate,
  ordersWords,
  ticketTime,
  type BoardOrder,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { whenAnyDay } from '@/app/orders/calendar-days';
import { TimeChip } from '@/app/orders/time-chip';
import { useNow } from '@/app/orders/use-now';

const W = ordersWords.when;

/**
 * When the order is due, in one line above its steps (T85, T193): the day and time, how long is left or how
 * late it is, and Change where it can move. A walk-in has no promised time, so it says how long the
 * customer has waited at the counter.
 */
export function WhenRow({ order, onChange }: { order: BoardOrder; onChange: () => void }) {
  const now = useNow(30_000);
  const today = manilaDate(now);
  // From an earlier day and never finished (T95): red, and it says what to do.
  const stale = isStillOpenPast(order, today);
  const counter = order.type === 'walk_in' && !isFinal(order.status) && !stale;
  const time = ticketTime(order, now).kind;
  const waited = Math.max(
    1,
    Math.floor((now.getTime() - new Date(order.placedAt).getTime()) / 60_000),
  );
  return (
    <section data-slot="when-row" aria-label={W.label(order.type)} className="px-4 pt-3 pb-1">
      <div className="flex min-h-11 items-center gap-2.5 md:min-h-9">
        <ClockIcon
          aria-hidden="true"
          className={cn(
            'size-5 shrink-0 max-sm:hidden',
            stale ? 'text-destructive' : 'text-muted-foreground',
          )}
        />
        <p
          className={cn(
            'min-w-0 flex-1 truncate text-sm font-bold tabular-nums',
            stale && 'text-destructive',
          )}
        >
          {counter ? ordersWords.panel.atCounter : whenAnyDay(order.dueAt, today)}
        </p>
        {counter && (time === 'due' || time === 'soon') ? (
          <Badge
            variant="secondary"
            size="lg"
            radius="full"
            className="font-semibold text-muted-foreground tabular-nums"
          >
            {ordersWords.time.waited(waited)}
          </Badge>
        ) : stale ? null : (
          <TimeChip order={order} now={now} beside />
        )}
        {canReschedule(order) ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onChange}
            aria-label={W.changeAria}
            className="-mr-2.5 h-11 shrink-0 px-2.5 font-bold text-primary md:h-9"
          >
            {W.change}
          </Button>
        ) : null}
      </div>
      {stale ? (
        <p className="pb-2 pl-7.5 text-sm text-destructive">
          {W.stillOpen(formatManila(order.dueAt, 'date'))}
        </p>
      ) : null}
    </section>
  );
}
