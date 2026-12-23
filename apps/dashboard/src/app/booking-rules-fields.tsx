import * as React from 'react';
import { SLOT_LENGTHS, ordersWords, type BookingRules } from '@smartapp/core';
import { Switch } from '@smartapp/ui/components/switch';
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@smartapp/ui/components/reui/number-field';
import { ChoiceChips } from './choice-chips.js';

const W = ordersWords.bookingRules;

export const BOOKING_RULE_FIELDS = [
  'daysAhead',
  'slotMinutes',
  'ordersPerSlot',
  'prepMinutes',
] as const;
export type BookingRuleField = (typeof BOOKING_RULE_FIELDS)[number];

// The answers most shops give; Other opens the number itself.
const DAYS = [1, 3, 7, 14] as const;
const PREP = [10, 15, 20, 30, 60] as const;
const LIMITS = [3, 5, 10] as const;
const NO_LIMIT = 'none';
const OTHER = 'other';

/**
 * The booking rules fields (days ahead, slot length, prep time, orders per slot, take orders while closed),
 * controlled. Shared by the Orders page's Order times sheet and Settings › Ordering (T64), so both edit the
 * same rules the same way. Since T204 the usual answers are one tap, side by side with the question when
 * there is room.
 */
export function BookingRulesFields({
  value,
  onChange,
  errors = {},
}: {
  value: BookingRules;
  onChange: (value: BookingRules) => void;
  errors?: Partial<Record<BookingRuleField, string>>;
}) {
  const set = (patch: Partial<BookingRules>) => onChange({ ...value, ...patch });

  return (
    <div className="@container">
      <div className="flex flex-col divide-y divide-border">
        <Rule label={W.daysAheadLabel} hint={W.daysAheadHint} error={errors.daysAhead}>
          <NumberChips
            label={W.daysAheadLabel}
            picks={DAYS}
            pickLabel={W.days}
            value={value.daysAhead}
            onChange={(daysAhead) => set({ daysAhead })}
            min={1}
            max={60}
            unit={W.daysAheadUnit}
          />
        </Rule>
        <Rule label={W.slotMinutesLabel} hint={W.slotMinutesHint} error={errors.slotMinutes}>
          <ChoiceChips
            label={W.slotMinutesLabel}
            choices={SLOT_LENGTHS.map((n) => ({
              value: String(n),
              label: W.slotMinutesOption(n),
            }))}
            value={String(value.slotMinutes)}
            onChange={(next) => {
              const slotMinutes = SLOT_LENGTHS.find((n) => String(n) === next);
              if (slotMinutes) set({ slotMinutes });
            }}
          />
        </Rule>
        <Rule label={W.prepMinutesLabel} hint={W.prepMinutesHint} error={errors.prepMinutes}>
          <NumberChips
            label={W.prepMinutesLabel}
            picks={PREP}
            pickLabel={W.slotMinutesOption}
            value={value.prepMinutes}
            onChange={(prepMinutes) => set({ prepMinutes })}
            min={5}
            max={180}
            step={5}
            unit={W.prepMinutesUnit}
          />
        </Rule>
        <Rule label={W.ordersPerSlotLabel} hint={W.ordersPerSlotHint} error={errors.ordersPerSlot}>
          <NumberChips
            label={W.ordersPerSlotLabel}
            picks={LIMITS}
            pickLabel={String}
            value={value.ordersPerSlot}
            onChange={(ordersPerSlot) => set({ ordersPerSlot })}
            onNone={() => set({ ordersPerSlot: null })}
            min={1}
            max={50}
            unit={W.ordersPerSlotUnit}
          />
        </Rule>
        <div className="flex min-h-14 items-center gap-3 py-3.5">
          <label htmlFor="take-while-closed" className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold text-foreground">
              {W.takeOrdersWhileClosedLabel}
            </span>
            <span className="text-sm text-muted-foreground">{W.takeOrdersWhileClosedHint}</span>
          </label>
          <Switch
            id="take-while-closed"
            checked={value.takeOrdersWhileClosed}
            onCheckedChange={(takeOrdersWhileClosed) => set({ takeOrdersWhileClosed })}
          />
        </div>
      </div>
    </div>
  );
}

/** A question with its answers: under it on a phone, beside it where there is room. */
function Rule({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint: string;
  error: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5 py-3.5 @2xl:flex-row @2xl:items-center @2xl:gap-4">
      <div className="flex flex-col gap-0.5 @2xl:w-52 @2xl:shrink-0">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {children}
        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive-text">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** The usual numbers as chips, and Other for any number in between. `onNone` adds "No limit". */
function NumberChips({
  label,
  picks,
  pickLabel,
  value,
  onChange,
  onNone,
  min,
  max,
  step = 1,
  unit,
}: {
  label: string;
  picks: readonly number[];
  pickLabel: (n: number) => string;
  value: number | null;
  onChange: (n: number) => void;
  onNone?: (() => void) | undefined;
  min: number;
  max: number;
  step?: number | undefined;
  unit: string;
}) {
  const usual = value === null || picks.includes(value);
  const [other, setOther] = React.useState(!usual);
  const typing = other || !usual;
  // Other starts from the last number, also after No limit.
  const last = React.useRef(value ?? picks[0] ?? min);
  React.useEffect(() => {
    if (value !== null) last.current = value;
  }, [value]);

  return (
    <>
      <ChoiceChips
        label={label}
        choices={[
          ...(onNone ? [{ value: NO_LIMIT, label: W.ordersPerSlotUnlimited }] : []),
          ...picks.map((n) => ({ value: String(n), label: pickLabel(n) })),
          { value: OTHER, label: W.other },
        ]}
        value={typing ? OTHER : value === null ? NO_LIMIT : String(value)}
        onChange={(next) => {
          setOther(next === OTHER);
          if (next === NO_LIMIT) onNone?.();
          else onChange(next === OTHER ? last.current : Number(next));
        }}
      />
      {typing && value !== null ? (
        <div className="flex items-center gap-3">
          <NumberField
            value={value}
            onValueChange={(next) => {
              if (next !== null && !Number.isNaN(next)) {
                setOther(true);
                onChange(Math.min(max, Math.max(min, next)));
              }
            }}
            min={min}
            max={max}
            step={step}
            className="w-40"
          >
            <NumberFieldGroup className="h-11">
              <NumberFieldDecrement />
              <NumberFieldInput
                aria-label={W.otherNumber(label)}
                className="text-base font-semibold tabular-nums"
              />
              <NumberFieldIncrement />
            </NumberFieldGroup>
          </NumberField>
          <span className="text-sm text-muted-foreground">{unit}</span>
        </div>
      ) : null}
    </>
  );
}
