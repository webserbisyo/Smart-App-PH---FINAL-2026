import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { hourText } from '@/app/pro/time';

// The day on the bar: 8 AM to 10 PM.
const OPEN = 8;
const CLOSE = 22;
const at = (hour: number) =>
  `${Math.min(100, Math.max(0, ((hour - OPEN) / (CLOSE - OPEN)) * 100))}%`;

/** Someone's hours today on one line, with a mark for now. */
export function ShiftBar({
  from,
  to,
  on,
  nowHour,
  className,
}: {
  from: number;
  to: number;
  on: boolean;
  nowHour: number;
  className?: string | undefined;
}) {
  return (
    <span className={cn('flex flex-col gap-1', className)}>
      <span
        aria-hidden="true"
        style={cssVars({
          '--from': at(from),
          '--wide': `${((to - from) / (CLOSE - OPEN)) * 100}%`,
          '--now': at(nowHour),
        })}
        className="relative h-2.5 w-full rounded-full bg-muted"
      >
        <span
          className={cn(
            'absolute inset-y-0 left-(--from) w-(--wide) rounded-full',
            on ? 'bg-chart-1' : 'bg-chart-1/35',
          )}
        />
        <span className="absolute -inset-y-1 left-(--now) w-0.5 rounded-full bg-foreground" />
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {hourText(from)} to {hourText(to)}
      </span>
    </span>
  );
}
