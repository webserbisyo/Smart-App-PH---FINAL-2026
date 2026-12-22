import { homeWords, formatManila, manilaToDate, type HomePeriodData } from '@smartapp/core';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';

const W = homeWords.money;
const H = homeWords.hours;
// Past this many bars only some carry a label, so the numbers never touch.
const LABELS = 12;

/**
 * How many orders each hour of the day, or each day of a longer period (T194): small bars under the sales,
 * the busiest one in full blue and named in words.
 */
export function OrderBars({ data }: { data: HomePeriodData }) {
  const slots = data.slots;
  if (slots.length === 0) return null;
  const hourly = data.step === 'hour';
  const top = Math.max(1, ...slots.map((s) => s.orders));
  const busiest = slots.reduce<number>(
    (best, s, i) => (s.orders > (slots[best]?.orders ?? 0) ? i : best),
    0,
  );
  const nameOf = (s: (typeof slots)[number]): string =>
    s.hour !== null ? H.hour(s.hour) : formatManila(manilaToDate(s.date, '12:00'), 'date');
  const shortOf = (s: (typeof slots)[number]): string =>
    s.hour !== null
      ? String(s.hour % 12 === 0 ? 12 : s.hour % 12)
      : String(Number(s.date.slice(8)));
  const every = Math.ceil(slots.length / LABELS);
  const peak = slots[busiest];
  return (
    <div className="mt-auto flex flex-col gap-2 border-t pt-3">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <h3 className="text-sm font-bold">{hourly ? W.ordersByHour : W.ordersByDay}</h3>
        {peak && peak.orders > 0 ? (
          <span className="font-semibold text-muted-foreground">
            {hourly ? W.busiestAt(nameOf(peak)) : W.busiestOn(nameOf(peak))}
          </span>
        ) : null}
      </div>
      <ol
        role="img"
        aria-label={W.barsAria(
          slots
            .filter((s) => s.orders > 0)
            .map((s) => W.barAria(nameOf(s), s.orders))
            .join(', '),
        )}
        className="flex h-18 items-end gap-1"
      >
        {slots.map((s, i) => (
          <li
            key={`${s.date}-${s.hour ?? ''}`}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
          >
            <span className="flex w-full flex-1 items-end justify-center">
              <span
                style={cssVars({ '--bar': `${Math.round((s.orders / top) * 100)}%` })}
                className={cn(
                  'min-h-0.5 w-full max-w-4.5 rounded-sm',
                  s.orders === 0
                    ? 'h-0.5 bg-muted'
                    : cn('h-(--bar)', i === busiest ? 'bg-primary' : 'bg-primary/45'),
                )}
              />
            </span>
            <span className="h-4 text-xs leading-4 font-semibold whitespace-nowrap text-muted-foreground tabular-nums">
              {i % every === 0 ? shortOf(s) : ''}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
