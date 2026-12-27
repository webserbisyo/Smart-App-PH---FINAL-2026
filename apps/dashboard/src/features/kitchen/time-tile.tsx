import { formatClock, manilaDate, ticketTime, type BoardOrder } from '@smartapp/core';
import { cn } from 'cn';

/**
 * The minutes that are left on a kitchen ticket, as one solid block: grey, amber in the last 5 minutes, red
 * once it is late. Read from two metres away, so the number is big and the word under it is short.
 */
export function TimeTile({ order, now }: { order: BoardOrder; now: Date }) {
  const time = ticketTime(order, now);
  const left = Math.ceil((new Date(order.dueAt).getTime() - now.getTime()) / 60_000);
  const minutes = time.kind === 'due' ? left : time.minutes;
  const word = time.kind === 'late' ? 'late' : time.kind === 'waiting' ? 'waiting' : 'left';
  // Hours or another day: the clock says more than "137 min".
  const far = minutes > 90 || manilaDate(order.dueAt) !== manilaDate(now);
  return (
    <span className="flex shrink-0 flex-col items-center gap-0.5">
      <span
        className={cn(
          'flex min-w-16 flex-col items-center rounded-xl px-2.5 py-1.5 tabular-nums',
          time.kind === 'late'
            ? 'bg-destructive text-destructive-foreground'
            : time.kind === 'soon'
              ? 'bg-warning text-warning-foreground'
              : 'bg-muted text-foreground',
        )}
      >
        <span className="text-xl leading-none font-extrabold">
          {far ? formatClock(order.dueAt) : minutes}
        </span>
        <span className="text-xs font-semibold">{far ? 'due' : `min ${word}`}</span>
      </span>
    </span>
  );
}
