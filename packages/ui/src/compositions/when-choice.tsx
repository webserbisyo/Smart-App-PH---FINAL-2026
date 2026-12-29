'use client';

import type { ComponentType } from 'react';
import {
  BanIcon,
  CalendarIcon,
  CircleSlashIcon,
  HourglassIcon,
  TimerOffIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  asapDetail,
  asapReasonLine,
  asapUnavailableDetail,
  closedShopWords,
  dayChipLabel,
  dayLongLabel,
  formatClock,
  manilaDate,
  noticeLine,
  whenSummary,
  words,
  type AsapReason,
  type BookableType,
  type Schedule,
  type ScheduleDayState,
  type Storefront,
  type WhenMode,
} from '@smartapp/core';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from '@smartapp/ui/components/field';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import type { SlotChip } from './slot-chips';
import type { SlotMonthProps } from './slot-month';
import { SlotTimeColumns, columnSlotsFromChips } from './slot-time-columns';

// The two halves of the customer's When picker (O6), shared by the storefront and the dashboard's Settings ›
// Ordering preview (T229). They only draw: the storefront keeps its basket, its schedule read and what
// happens when a time fills up; Settings works the days out from the rules on the page before they are saved.

const L = words.location;

/** The places a rule in Settings changes; `data-preview-part` marks them, so a preview can go there. */
export type WhenPart = 'when' | 'day' | 'time';

/** ASAP or Schedule, with what ASAP means right now, and why it can't be picked when it can't. */
export function WhenCards({
  storefront: sf,
  type,
  now,
  asap,
  noticeItemName,
  mode,
  onModeChange,
  idPrefix = 'when',
}: {
  storefront: Pick<
    Storefront,
    'hours' | 'closures' | 'pause' | 'prepMinutes' | 'takeOrdersWhileClosed'
  >;
  type: BookableType;
  now: string;
  // From core asapChoice; the line under the cards waits for the schedule (`undefined` while it loads).
  asap: { available: boolean; reason: AsapReason | null };
  noticeItemName: string | null | undefined;
  mode: WhenMode;
  onModeChange: (mode: WhenMode) => void;
  // Two pickers on one page need their own ids.
  idPrefix?: string | undefined;
}) {
  const reason =
    noticeItemName === undefined ? null : asapReasonLine(sf, asap.reason, noticeItemName, now);
  return (
    <>
      <RadioGroup
        value={mode}
        onValueChange={(next) => {
          if (next === 'asap' || next === 'schedule') onModeChange(next);
        }}
        className="grid grid-cols-2 gap-2"
      >
        <FieldLabel htmlFor={`${idPrefix}-asap`} className="rounded-2xl">
          <Field
            orientation="horizontal"
            data-disabled={asap.available ? undefined : 'true'}
            className="min-h-16 items-start gap-2.5"
          >
            <RadioGroupItem value="asap" id={`${idPrefix}-asap`} disabled={!asap.available} />
            <FieldContent>
              <FieldTitle>{L.asap}</FieldTitle>
              <FieldDescription>
                {asapUnavailableDetail(sf, asap.reason, now) ?? asapDetail(sf, type, now)}
              </FieldDescription>
            </FieldContent>
          </Field>
        </FieldLabel>
        <FieldLabel htmlFor={`${idPrefix}-schedule`} className="rounded-2xl">
          <Field orientation="horizontal" className="min-h-16 items-start gap-2.5">
            <RadioGroupItem value="schedule" id={`${idPrefix}-schedule`} />
            <FieldContent>
              <FieldTitle>{L.scheduleOption}</FieldTitle>
              <FieldDescription>{L.scheduleDetail}</FieldDescription>
            </FieldContent>
          </Field>
        </FieldLabel>
      </RadioGroup>
      {reason ? <p className="text-sm text-muted-foreground">{reason}</p> : null}
    </>
  );
}

const DAY_STATE_ICON: Record<Exclude<ScheduleDayState, 'open'>, LucideIcon> = {
  closed: CircleSlashIcon,
  full: BanIcon,
  too_soon: HourglassIcon,
  no_times: TimerOffIcon,
};

// The shared day and time chips (T85) in the shop's own colour.
const PRESSED = 'aria-pressed:bg-shop-10 aria-pressed:text-shop-10-foreground';
// A time says how many are left once only this many remain.
const FEW_LEFT = 2;

/**
 * The month (T128), then the day's times as Hour, Minute and AM or PM columns built only from the shop's
 * real times (T129), then the picked time in words.
 */
export function WhenTimes({
  schedule,
  type,
  now,
  day,
  at,
  moved = false,
  onDayChange,
  onTimeChange,
  month: Month,
}: {
  schedule: Schedule;
  type: BookableType;
  now: string;
  day: string | null;
  at: string | null;
  // The picker replaced a time that was no longer open: say so.
  moved?: boolean | undefined;
  onDayChange: (date: string) => void;
  onTimeChange: (at: string) => void;
  // SlotMonth, or the storefront's lazy one, so react-day-picker stays out of its first JavaScript (T128).
  month: ComponentType<SlotMonthProps>;
}) {
  const today = manilaDate(now);
  const activeDay = schedule.days.find((d) => d.date === day);
  const notice = noticeLine(schedule, type);

  // Closed, full and too-soon days say so with an icon and a word, and can't be picked.
  const dayChips = schedule.days.map((d): SlotChip => {
    const label = dayChipLabel(d.date, now);
    if (d.state === 'open') return { value: d.date, label };
    const StateIcon = DAY_STATE_ICON[d.state];
    const stateWord = L.dayState[d.state];
    return {
      value: d.date,
      label,
      detail: stateWord,
      icon: <StateIcon aria-hidden="true" className="size-3" />,
      disabled: true,
      ariaLabel: L.dayDisabled(label, stateWord),
    };
  });

  // Today stays on screen and says why it can't be booked ("Today, No times left", T128).
  const todayChip = dayChips.find((chip) => chip.value === today);

  // The picked day's times as Hour, Minute and AM or PM columns (T129, after time.rdsx.dev).
  const timeSlots = columnSlotsFromChips(
    (activeDay?.state === 'open' ? activeDay.slots : []).map((slot): SlotChip => {
      const full = slot.state === 'full';
      const left = slot.left ?? null;
      const few = !full && left !== null && left <= FEW_LEFT;
      const time = formatClock(slot.at);
      return {
        value: slot.at,
        label: time,
        detail: full ? L.slotFull : few ? L.slotLeft(left) : undefined,
        tone: few ? 'warning' : 'muted',
        disabled: full,
        struck: full,
        ariaLabel: full
          ? closedShopWords.timeFull(time)
          : few
            ? closedShopWords.timeLeft(time, left)
            : time,
      };
    }),
  );

  return (
    <>
      {/* Month, then day, then time (T128): the same month calendar as the dashboard. */}
      <div data-preview-part={'day' satisfies WhenPart} className="flex min-w-0 flex-col gap-2">
        <span className="text-sm font-medium">{L.dayLabel}</span>
        <Month
          days={dayChips.map((chip) => ({
            date: chip.value,
            disabled: chip.disabled,
            ariaLabel: chip.disabled ? chip.ariaLabel : dayLongLabel(chip.value),
          }))}
          value={day}
          onValueChange={onDayChange}
          today={today}
        />
        <p className="text-xs text-muted-foreground">
          {todayChip?.disabled && todayChip.ariaLabel
            ? `${todayChip.ariaLabel}. ${L.moreDatesLegend}`
            : L.moreDatesLegend}
        </p>
      </div>

      {notice ? (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <HourglassIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {notice}
        </p>
      ) : null}

      {timeSlots.length > 0 ? (
        <div data-preview-part={'time' satisfies WhenPart} className="flex flex-col gap-3">
          <span className="text-sm font-medium">{L.timeLabel(type)}</span>
          <SlotTimeColumns
            slots={timeSlots}
            value={at}
            onValueChange={onTimeChange}
            labels={{
              hour: closedShopWords.hour,
              minute: closedShopWords.minute,
              period: closedShopWords.amPm,
            }}
            pressedClassName={PRESSED}
          />
        </div>
      ) : null}

      {at && moved ? (
        <p role="status" className="text-sm text-warning-text">
          {L.slotMoved(whenSummary(type, at, now))}
        </p>
      ) : null}

      {at ? (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl bg-shop-10-soft px-3.5 py-3 text-shop-10-soft-foreground"
        >
          <CalendarIcon aria-hidden="true" className="size-5 shrink-0" />
          <span className="text-sm font-semibold tabular">{whenSummary(type, at, now)}</span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{L.pickTime}</p>
      )}
    </>
  );
}
