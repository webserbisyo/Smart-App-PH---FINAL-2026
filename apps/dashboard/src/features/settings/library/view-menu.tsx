import * as React from 'react';
import { CalendarIcon, ChevronDownIcon, SlidersHorizontalIcon } from 'lucide-react';
import {
  FILE_RANGES,
  FILE_SORTS,
  LIBRARY_FILTERS,
  formatManila,
  settingsWords,
  type FileRange,
  type FileSort,
  type LibraryFilter,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Calendar } from '@smartapp/ui/components/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@smartapp/ui/components/popover';
import { ChoiceChips } from '@/app/choice-chips';

const W = settingsWords.storage.library;

export interface PickedDays {
  from: Date;
  to: Date | undefined;
}

export interface LibraryView {
  filter: LibraryFilter;
  sort: FileSort;
  range: FileRange;
  days: PickedDays | undefined;
}

/** "2026-11-15" from a picked calendar day (the owner's own phone day). */
function dayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const daysOf = (days: PickedDays | undefined) =>
  days ? { from: dayOf(days.from), to: dayOf(days.to ?? days.from) } : null;

function rangeLabel(view: LibraryView): string {
  const days = daysOf(view.days);
  if (view.range !== 'pick' || !days) return W.ranges[view.range];
  const day = (date: string) => formatManila(`${date}T04:00:00Z`, 'date');
  return W.pickedRange(day(days.from), day(days.to));
}

/** Which photos show: all of them, the ones in use, or the ones that can go. */
export function FilterChips({
  value,
  onChange,
}: {
  value: LibraryFilter;
  onChange: (value: LibraryFilter) => void;
}) {
  return (
    <ChoiceChips
      label={W.filterLabel}
      look="segments"
      choices={LIBRARY_FILTERS.map((f) => ({ value: f, label: W.filters[f] }))}
      value={value}
      onChange={onChange}
      className="md:w-auto"
      itemClassName="flex-1 whitespace-nowrap md:flex-none md:px-2.5"
    />
  );
}

/** Newest, oldest or largest first, and the days they were uploaded, behind one button. */
export function ViewMenu({
  view,
  onChange,
  compact = false,
  now,
}: {
  view: LibraryView;
  onChange: (next: LibraryView) => void;
  // A phone: an icon in the top bar that also holds All, In use and Can delete.
  compact?: boolean | undefined;
  now: Date;
}) {
  const plain = view.range === 'all';
  const changed = !plain || (compact && (view.filter !== 'all' || view.sort !== 'newest'));
  return (
    <Popover>
      <PopoverTrigger
        render={
          compact ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="relative size-11"
              aria-label={W.sortLabel}
            />
          ) : (
            <Button type="button" variant="outline" className="h-11 gap-2 font-semibold" />
          )
        }
      >
        {compact ? (
          <>
            <SlidersHorizontalIcon className="size-5" />
            {changed ? (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 size-2 rounded-full bg-primary"
              />
            ) : null}
          </>
        ) : (
          <>
            <ChevronDownIcon />
            {plain ? W.sorts[view.sort] : `${W.sorts[view.sort]} · ${rangeLabel(view)}`}
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-80 flex-col gap-4 p-4">
        {compact ? (
          <Part title={W.filterLabel}>
            <FilterChips value={view.filter} onChange={(filter) => onChange({ ...view, filter })} />
          </Part>
        ) : null}
        <Part title={W.sortLabel}>
          <ChoiceChips
            label={W.sortLabel}
            choices={FILE_SORTS.map((s) => ({ value: s, label: W.sorts[s] }))}
            value={view.sort}
            onChange={(sort) => onChange({ ...view, sort })}
          />
        </Part>
        <Part title={W.datesLabel}>
          <ChoiceChips
            label={W.datesLabel}
            choices={FILE_RANGES.map((r) => ({
              value: r,
              label:
                r === 'pick' ? (
                  <>
                    <CalendarIcon aria-hidden="true" />
                    {view.range === 'pick' ? rangeLabel(view) : W.ranges.pick}
                  </>
                ) : (
                  W.ranges[r]
                ),
            }))}
            value={view.range}
            onChange={(range) => onChange({ ...view, range })}
          />
          {view.range === 'pick' ? (
            <Calendar
              mode="range"
              selected={view.days}
              onSelect={(next) =>
                onChange({
                  ...view,
                  days: next?.from ? { from: next.from, to: next.to } : undefined,
                })
              }
              disabled={{ after: now }}
              defaultMonth={view.days?.from ?? now}
              className="mx-auto p-0"
            />
          ) : null}
        </Part>
      </PopoverContent>
    </Popover>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-bold text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}
