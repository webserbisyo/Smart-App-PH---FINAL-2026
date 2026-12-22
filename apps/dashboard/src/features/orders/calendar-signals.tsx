import { ClockIcon, ReceiptTextIcon } from 'lucide-react';
import { isStillOpenPast, ordersWords, type BoardOrder } from '@smartapp/core';
import { cn } from 'cn';
import type { BusyLevel } from './calendar-facts.js';

// The Calendar's day signals (T159), the same on the month, the Day chips and the Week rows so they are
// learned once: the order count (receipt icon and number), how busy (a 3-step bar, red at Full) and the
// orders still open from a past day (an amber clock). Today and the picked day only use the brand blue.

const W = ordersWords.bookings;
const STEPS = [1, 2, 3] as const;

/** Orders from an earlier day that are not done yet. */
export function stillOpenCount(orders: readonly BoardOrder[], today: string): number {
  return orders.filter((o) => isStillOpenPast(o, today)).length;
}

/** The receipt icon and the count; with `words`, "4 orders". */
export function OrderCount({
  count,
  words = false,
  chip,
  className,
}: {
  count: number;
  words?: boolean | undefined;
  // The phone month's look (T190, the approved board): the number alone on a blue chip, red when full.
  chip?: 'count' | 'full' | undefined;
  className?: string | undefined;
}) {
  return (
    <span
      data-slot="order-count"
      className={cn(
        'inline-flex w-fit max-w-full items-center gap-0.5 rounded-md bg-muted px-1 text-xs font-bold whitespace-nowrap text-foreground tabular-nums',
        chip === 'count' && 'bg-primary/10 px-1.5 text-primary',
        chip === 'full' && 'bg-destructive px-1.5 text-destructive-foreground',
        className,
      )}
    >
      <ReceiptTextIcon aria-hidden="true" className="size-3 shrink-0" />
      {chip && words ? (
        `${count} ${W.orderWord(count)}`
      ) : words ? (
        <>
          {count}
          <span className="truncate font-medium text-muted-foreground">{W.orderWord(count)}</span>
        </>
      ) : (
        count
      )}
    </span>
  );
}

/** Three steps: 1 Quiet, 2 Steady, 3 Busy; all red when the day is full. */
export function BusyBar({
  level,
  full = false,
  className,
}: {
  level: BusyLevel;
  full?: boolean | undefined;
  className?: string | undefined;
}) {
  const filled = full ? 3 : level;
  return (
    <span
      data-slot="busy-bar"
      aria-hidden="true"
      className={cn('grid grid-cols-3 gap-0.5', className)}
    >
      {STEPS.map((step) => (
        <span
          key={step}
          className={cn(
            'h-1 rounded-full',
            step <= filled ? (full ? 'bg-destructive' : 'bg-busy') : 'bg-muted-foreground/20',
            // White steps on the picked day, which is solid blue in the Day view (T198).
            step <= filled
              ? 'group-aria-pressed/chip:bg-primary-foreground'
              : 'group-aria-pressed/chip:bg-primary-foreground/30',
          )}
        />
      ))}
    </span>
  );
}

/** "▮▮▯ Steady" (or red "Full") beside a day's count. */
export function BusyLine({ level, full }: { level: BusyLevel; full: boolean }) {
  return (
    <span
      className={cn(
        'flex items-center gap-1 text-xs font-semibold',
        full ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      <BusyBar level={level} full={full} className="w-6" />
      {full ? W.full : W.busyLevels[level]}
    </span>
  );
}

/** The amber clock for orders still open from that day; with `count`, how many. */
export function StillOpenMark({
  count,
  showCount = false,
  className,
}: {
  count: number;
  showCount?: boolean | undefined;
  className?: string | undefined;
}) {
  return (
    <span
      data-slot="still-open"
      aria-hidden="true"
      className={cn(
        'inline-flex h-4 shrink-0 items-center justify-center gap-0.5 rounded-full bg-destructive-soft text-xs font-bold text-destructive-soft-foreground tabular-nums ring-1 ring-destructive/40',
        showCount ? 'px-1' : 'w-4',
        className,
      )}
    >
      <ClockIcon className="size-2.5" />
      {showCount ? count : null}
    </span>
  );
}

/** The key (T159): what each mark means, with the same icons, at the top of the calendar. */
export function CalendarKey({ className }: { className?: string | undefined }) {
  // T190: the same marks as the day boxes (the approved board's look, every T159 signal kept).
  return (
    <ul
      data-slot="calendar-key"
      aria-label={W.keyLabel}
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-muted-foreground',
        className,
      )}
    >
      <li className="flex items-center gap-1">
        <OrderCount count={8} chip="count" />
        {W.keyOrders}
      </li>
      {STEPS.map((level) => (
        <li key={level} className="flex items-center gap-1">
          <BusyBar level={level} className="w-5" />
          {W.busyLevels[level]}
        </li>
      ))}
      <li className="flex items-center gap-1">
        <OrderCount count={12} chip="full" />
        {W.full}
      </li>
      <li className="flex items-center gap-1">
        <span
          aria-hidden="true"
          className="rounded bg-muted px-1 font-bold tabular-nums line-through"
        >
          25
        </span>
        {W.closed}
      </li>
      <li className="flex items-center gap-1">
        <StillOpenMark count={1} />
        {W.stillOpen}
      </li>
    </ul>
  );
}
