import { Input } from '@smartapp/ui/components/input';
import {
  TimePicker,
  TimePickerContent,
  TimePickerHour,
  TimePickerInput,
  TimePickerInputGroup,
  TimePickerLabel,
  TimePickerMinute,
  TimePickerPeriod,
  TimePickerSeparator,
  TimePickerTrigger,
} from '@smartapp/ui/components/time-picker';
import { cn } from 'cn';
import { useCoarsePointer } from '@/app/use-coarse-pointer';

/** 12 MN as a closing time is stored as "24:00"; the pickers show it as 12:00 AM. */
const toPicker = (clock: string): string => (clock === '24:00' ? '00:00' : clock);
const fromPicker = (clock: string, isClose: boolean): string =>
  isClose && clock === '00:00' ? '24:00' : clock;

/**
 * A time: the phone's own wheel on touch screens, DiceUI Time Picker with a keyboard and mouse
 * (decision T64). 5-minute steps.
 */
export function TimeField({
  label,
  value,
  isClose = false,
  invalid,
  wide = false,
  onChange,
}: {
  label: string;
  value: string;
  isClose?: boolean;
  invalid: boolean;
  /** Fills its column, for two side by side in a narrow panel (T208). */
  wide?: boolean;
  onChange: (clock: string) => void;
}) {
  const coarse = useCoarsePointer();
  if (coarse)
    return (
      <Input
        type="time"
        step={300}
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={toPicker(value)}
        className={cn('h-11', wide ? 'w-full' : 'w-36')}
        onChange={(e) => {
          if (e.target.value) onChange(fromPicker(e.target.value, isClose));
        }}
      />
    );
  return (
    <TimePicker
      value={toPicker(value)}
      onValueChange={(next) => {
        if (next) onChange(fromPicker(next.slice(0, 5), isClose));
      }}
      locale="en-PH"
      minuteStep={5}
      invalid={invalid}
      className={wide ? 'w-full' : 'w-34'}
    >
      <TimePickerLabel className="sr-only">{label}</TimePickerLabel>
      <TimePickerInputGroup className={cn(wide ? 'h-11' : 'h-9', invalid && 'border-destructive')}>
        <TimePickerInput segment="hour" />
        <TimePickerSeparator />
        <TimePickerInput segment="minute" />
        <TimePickerInput segment="period" />
        <TimePickerTrigger />
      </TimePickerInputGroup>
      <TimePickerContent>
        <TimePickerHour />
        <TimePickerMinute />
        <TimePickerPeriod />
      </TimePickerContent>
    </TimePicker>
  );
}
