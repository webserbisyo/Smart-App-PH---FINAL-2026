import { CalendarOffIcon } from 'lucide-react';
import { manilaDate, upcomingClosures, weekHours, words, type Storefront } from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { cn } from 'cn';

const W = words.storefrontShell.info;

// The week's hours, shared by the storefront's Shop info sheet and the dashboard's Settings previews (T229).
// Monday to Sunday, one row each (decision R26, T206): today sits on the soft shop colour with a solid Today
// badge in the button colour (its words always read), a closed day says so in quiet text, a lunch break shows
// two lines, then upcoming closures.
export function HoursList({
  storefront,
  now,
  className,
}: {
  storefront: Pick<Storefront, 'hours' | 'closures'>;
  // The shop's clock; null while it loads, then no day is marked.
  now: string | null;
  className?: string | undefined;
}) {
  const today = now ? manilaDate(now) : null;
  const closures = today ? upcomingClosures(storefront.closures, today) : [];
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <ul className="-mx-3 flex flex-col text-sm">
        {weekHours(storefront, today).map((row) => {
          const closed = row.lines.length === 0 || row.closedFor !== null;
          return (
            <li
              key={row.day}
              aria-current={row.isToday ? 'date' : undefined}
              className={cn(
                'flex min-h-9 items-center gap-3 rounded-lg px-3 py-1.5',
                row.isToday && 'bg-shop-10-soft font-semibold',
              )}
            >
              <span className="flex flex-1 items-center gap-2">
                {row.name}
                {row.isToday ? (
                  <Badge size="xl" radius="full" className="text-xs font-semibold">
                    {W.today}
                  </Badge>
                ) : null}
              </span>
              {closed ? (
                <span className={cn('text-right', !row.isToday && 'text-muted-foreground')}>
                  {row.closedFor ?? W.closedAllDay}
                </span>
              ) : (
                <span className="flex flex-col items-end gap-0.5 tabular">
                  {row.lines.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {closures.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-semibold text-muted-foreground">{W.specialDays}</p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {closures.map((line) => (
              <li key={line} className="flex items-center gap-2">
                <CalendarOffIcon aria-hidden="true" className="size-4 shrink-0 text-warning-text" />
                {line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
