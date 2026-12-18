import * as React from 'react';
import { BatteryFullIcon, SignalIcon, WifiIcon } from 'lucide-react';
import { Iphone } from '@smartapp/ui/components/iphone';
import { cn } from '@smartapp/ui/lib/utils';

const CLOCK = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const DAY = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

/** Manila time the way a phone shows it: "8:12", no AM or PM. */
export function phoneClock(now: Date): string {
  return CLOCK.formatToParts(now)
    .filter((p) => p.type === 'hour' || p.type === 'minute' || p.type === 'literal')
    .map((p) => p.value)
    .join('')
    .trim();
}

/** "Saturday, November 21" in Manila. */
export function phoneDay(now: Date): string {
  return DAY.format(now);
}

/** The phone's clock, ticking each minute. */
export function useManilaNow(): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** The phone's top line: Manila time on the left, signal, Wi-Fi and battery on the right. */
export function StatusBar({ now, className }: { now: Date; className?: string | undefined }) {
  return (
    <div
      className={cn(
        'flex h-13 shrink-0 items-center justify-between px-9 text-sm font-semibold tabular',
        className,
      )}
    >
      <span>{phoneClock(now)}</span>
      <span className="flex items-center gap-1">
        <SignalIcon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
        <WifiIcon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
        <BatteryFullIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
      </span>
    </div>
  );
}

export type PhoneSize = 'sm' | 'lg';

// The box the scaled phone takes, and the scale (433 × 882 drawn, then 55 or 65 percent).
const SIZE: Record<PhoneSize, { box: string; scale: string }> = {
  sm: { box: 'h-121.25 w-59.5', scale: 'scale-55' },
  lg: { box: 'h-143.5 w-70.5', scale: 'scale-65' },
};

// A see-through picture: it makes Magic UI's iPhone cut its screen open, so the live screen behind the
// frame shows through with the frame's own rounded corners.
const OPEN_SCREEN = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/**
 * The tour phone (T184): Magic UI's iPhone frame with its Dynamic Island, drawn at its real 433 × 882 size
 * in its graphite (dark) colours, with a real 390 × 844 screen behind its open screen, so the shop screens
 * inside lay out exactly as on an iPhone 14; the whole phone is then scaled down. The screen is a picture
 * of the tour (role img, inert): the controls sit beside it.
 */
export function ShowcasePhone({
  label,
  size = 'lg',
  children,
  className,
}: {
  label: string;
  size?: PhoneSize | undefined;
  children: React.ReactNode;
  className?: string | undefined;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn('relative shrink-0', SIZE[size].box, className)}
    >
      <div
        className={cn(
          'dark absolute top-0 left-0 h-220.5 w-108.25 origin-top-left',
          SIZE[size].scale,
        )}
      >
        {/* transform-gpu makes the screen the frame for fixed parts, so the storefront's floating dock
            sits inside the phone like on a real one. light keeps the shop screens light. */}
        <div
          inert
          className="light absolute top-4.75 left-5.25 flex h-211 w-97.5 transform-gpu flex-col overflow-hidden bg-background"
        >
          {children}
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 drop-shadow-xl">
          <Iphone src={OPEN_SCREEN} />
        </div>
      </div>
    </div>
  );
}
