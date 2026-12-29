import {
  addDays,
  boardWords,
  formatClock,
  formatManila,
  manilaDate,
  ticketTime,
  type KitchenTicket,
} from '@smartapp/core';
import { cn } from 'cn';

const W = boardWords.time;
// Hours away, the clock says more than "137 min left".
const FAR_MINUTES = 90;

/**
 * The minutes of a kitchen ticket as one solid block: grey, amber in the last 5 minutes, red once it is late. Read
 * from two metres away, so the number is big and the word under it is short.
 */
export function TimeTile({ ticket, now }: { ticket: KitchenTicket; now: Date }) {
  const time = ticketTime(ticket, now);
  const left = Math.ceil((Date.parse(ticket.dueAt) - now.getTime()) / 60_000);
  const minutes = time.kind === 'due' ? left : time.minutes;
  const word = time.kind === 'late' ? W.late : time.kind === 'waiting' ? W.waiting : W.left;
  const day = manilaDate(ticket.dueAt);
  const today = manilaDate(now);
  const far = time.kind === 'due' && (minutes > FAR_MINUTES || day !== today);
  const when =
    day === today
      ? W.due
      : day === addDays(today, 1)
        ? W.tomorrow
        : formatManila(ticket.dueAt, 'date');
  return (
    <span
      className={cn(
        'flex min-w-16 shrink-0 flex-col items-center rounded-xl px-2.5 py-1.5 whitespace-nowrap tabular-nums',
        time.kind === 'late'
          ? 'bg-destructive text-destructive-foreground'
          : time.kind === 'soon'
            ? 'bg-warning text-warning-foreground'
            : 'bg-muted text-foreground',
      )}
    >
      <span className="text-xl leading-none font-extrabold">
        {far ? formatClock(ticket.dueAt) : minutes}
      </span>
      <span className="text-xs font-semibold">{far ? when : word}</span>
    </span>
  );
}
