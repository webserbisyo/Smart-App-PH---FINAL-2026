import * as React from 'react';
import { TrophyIcon } from 'lucide-react';
import { homeWords, salesWords, type SalesSlot } from '@smartapp/core';
import { Scroller } from '@smartapp/ui/components/scroller';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { METRIC_LOOK } from './metric-look.js';
import { dayText, metricOf, slotKey, slotText, type Metric } from './numbers.js';

const W = salesWords;

// Under a bar: "6 PM"; "Sat" over "14"; in a month only "14" over "S", with the month's name on its first day.
function under(slot: SalesSlot, today: string, many: boolean): { top: string; low: string | null } {
  if (slot.hour !== null) return { top: homeWords.hours.hourShort(slot.hour), low: null };
  const [weekday = '', day = '', month = ''] = dayText(slot.date).split(' ');
  if (many) return { top: day, low: day === '1' ? month : weekday.slice(0, 1) };
  return { top: slot.date === today ? W.day.today : weekday, low: day };
}

/**
 * The days (or hours) as bars you can tap, on the installed Toggle Group: the picked one is solid, the rest are
 * soft, and the outline behind each is the day it is measured against. A month swipes sideways on a phone, a
 * quarter on a laptop too.
 */
export function DayBars({
  slots,
  before,
  metric,
  today,
  picked,
  onPick,
}: {
  slots: readonly SalesSlot[];
  before: readonly SalesSlot[];
  metric: Metric;
  today: string;
  picked: string | null;
  onPick: (key: string) => void;
}) {
  const look = METRIC_LOOK[metric];
  const phone = useFormFactor() === 'phone';
  const values = slots.map((s) => metricOf(metric, s));
  const was = slots.map((_, i) => {
    const slot = before[i];
    return slot ? metricOf(metric, slot) : 0;
  });
  const peak = Math.max(1, ...values, ...was);
  const best = values.indexOf(Math.max(...values));
  const many = slots.length > 12;
  const quarter = slots.length > 31;
  const scroller = React.useRef<HTMLDivElement>(null);
  // A month opens on its latest days.
  React.useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [slots.length]);
  const part = (n: number) => `${Math.max(0, Math.round((n / peak) * 100))}%`;

  return (
    <Scroller ref={scroller} orientation="horizontal" hideScrollbar className="-mx-1 px-1">
      <ToggleGroup
        value={picked ? [picked] : []}
        onValueChange={(next) => {
          if (next[0]) onPick(next[0]);
        }}
        aria-label={(slots[0]?.hour === null ? W.overview.byDay : W.overview.byHour)(look.label)}
        className={cn(
          'h-60 w-full items-stretch gap-1 md:h-68',
          many ? 'max-md:w-max' : 'md:gap-2',
          quarter && 'w-max',
        )}
      >
        {slots.map((slot, i) => {
          const key = slotKey(slot);
          const value = values[i] ?? 0;
          const label = under(slot, today, many);
          const pressed = key === picked;
          return (
            <ToggleGroupItem
              key={key}
              value={key}
              aria-label={`${slotText(slot)}, ${look.full(value)}`}
              className={cn(
                'group/bar h-full min-w-0 flex-1 flex-col justify-end gap-1.5 rounded-xl px-0.5 pt-1.5 pb-2 hover:bg-muted/60 aria-pressed:bg-muted/70',
                many && 'max-md:w-9 max-md:flex-none',
                quarter && 'w-9 flex-none',
              )}
            >
              <span
                className={cn(
                  'flex h-9 flex-col items-center justify-end text-xs leading-tight font-bold tabular-nums',
                  many && !pressed && i !== best && 'invisible',
                )}
              >
                {i === best && value > 0 ? (
                  <TrophyIcon aria-hidden="true" className={cn('mb-0.5 size-4', look.text)} />
                ) : null}
                <span className={cn('whitespace-nowrap', !pressed && 'text-muted-foreground')}>
                  {/* Seven amounts share one phone line: the picked one carries the peso sign. */}
                  {phone && !pressed ? look.short(value).replace('₱', '') : look.short(value)}
                </span>
              </span>
              <span className="relative flex w-full flex-1 items-end justify-center">
                {(was[i] ?? 0) > 0 ? (
                  <span
                    aria-hidden="true"
                    style={cssVars({ '--was': part(was[i] ?? 0) })}
                    className={cn(
                      'absolute bottom-0 h-(--was) rounded-t-lg border border-b-0 border-dashed border-border-strong bg-muted/40',
                      many ? 'w-full' : 'w-4/5 max-w-18',
                    )}
                  />
                ) : null}
                <span
                  aria-hidden="true"
                  style={cssVars({ '--bar': part(value) })}
                  className={cn(
                    'relative h-(--bar) min-h-1 rounded-t-lg opacity-55 transition-all duration-base group-hover/bar:opacity-80 group-aria-pressed/bar:opacity-100',
                    many ? 'w-3/4' : 'w-3/5 max-w-14',
                    look.bar,
                  )}
                />
              </span>
              <span className="flex flex-col items-center leading-tight">
                <span
                  className={cn(
                    'text-xs font-bold whitespace-nowrap',
                    !pressed && 'text-muted-foreground',
                  )}
                >
                  {label.top}
                </span>
                {label.low ? (
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    {label.low}
                  </span>
                ) : null}
              </span>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </Scroller>
  );
}
