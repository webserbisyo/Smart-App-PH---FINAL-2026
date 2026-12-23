import type * as React from 'react';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';

/** The look of one pickable answer on the dashboard: outlined, and blue once it is the picked one. */
export const CHOICE_CHIP =
  'h-11 shrink-0 gap-2 rounded-xl border border-border bg-card px-3.5 text-sm font-semibold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary';

// Two to four answers side by side in one grey bar, like the page tabs.
const SEGMENT =
  'h-11 min-w-0 flex-1 gap-1.5 rounded-lg px-3 text-sm font-semibold text-muted-foreground hover:bg-card/60 hover:text-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-xs md:h-9 dark:aria-pressed:bg-accent';

export interface Choice<Value extends string> {
  value: Value;
  label: React.ReactNode;
  // For screen readers, when the label is a bare number or a picture.
  ariaLabel?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

export interface ChoiceChipsProps<Value extends string> {
  label: string;
  // The id of a heading that names the group, instead of `label`.
  labelledBy?: string | undefined;
  choices: readonly Choice<Value>[];
  // null when nothing is picked yet.
  value: Value | null;
  onChange: (value: Value) => void;
  disabled?: boolean | undefined;
  // chips: outlined answers that wrap; segments: one grey bar that shares the row.
  look?: 'chips' | 'segments' | undefined;
  className?: string | undefined;
  itemClassName?: string | undefined;
}

/**
 * One answer out of a few, all in view (T200): the installed Toggle Group with one look, so an owner taps
 * the common answer instead of opening a list. Tapping the picked one again keeps it.
 */
export function ChoiceChips<Value extends string>({
  label,
  labelledBy,
  choices,
  value,
  onChange,
  disabled = false,
  look = 'chips',
  className,
  itemClassName,
}: ChoiceChipsProps<Value>) {
  return (
    <ToggleGroup
      value={value === null ? [] : [value]}
      onValueChange={(next) => {
        const picked = choices.find((choice) => choice.value === next[0]);
        if (picked && picked.value !== value) onChange(picked.value);
      }}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      disabled={disabled}
      spacing={look === 'segments' ? 1 : 2}
      className={cn(
        'w-full',
        look === 'segments' ? 'rounded-xl border border-border/60 bg-muted/60 p-1' : 'flex-wrap',
        className,
      )}
    >
      {choices.map((choice) => (
        <ToggleGroupItem
          key={choice.value}
          value={choice.value}
          aria-label={choice.ariaLabel}
          disabled={choice.disabled}
          className={cn(
            look === 'segments' ? SEGMENT : CHOICE_CHIP,
            itemClassName,
            choice.className,
          )}
        >
          {choice.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
