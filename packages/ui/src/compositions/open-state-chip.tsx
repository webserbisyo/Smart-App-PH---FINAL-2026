import { closedTodayReason, openState, openStateText, type Storefront } from '@smartapp/core';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Status, StatusIndicator, StatusLabel } from '@smartapp/ui/components/status';
import { cn } from 'cn';

// Token colours, not the installed Status variants (they ship raw green and orange; decision T99). The dot
// takes `!` because the installed variant colours it from the parent.
const TONES = {
  open: { chip: 'border-success/30 bg-success-soft text-success-text', dot: 'bg-success!' },
  busy: { chip: 'border-warning/40 bg-warning-soft text-warning-text', dot: 'bg-warning!' },
  closed: {
    chip: 'border-transparent bg-muted text-muted-foreground',
    dot: 'bg-muted-foreground!',
  },
} as const;

/**
 * "Open until 9 PM", "Closed · Opens 5 AM", "Busy · back 3:40 PM": status dot, word and colour. One chip for
 * the storefront's bar, Home card and Shop info, and the dashboard's Settings previews (T229).
 */
export function OpenStateChip({
  storefront,
  now,
}: {
  storefront: Pick<
    Storefront,
    'hours' | 'closures' | 'pause' | 'prepMinutes' | 'takeOrdersWhileClosed'
  >;
  // The shop's clock; null while it loads.
  now: string | null;
}) {
  if (!now) return <Skeleton className="h-6 w-28 rounded-full" />;
  const state = openState(storefront, now);
  const tone = TONES[state.paused ? 'closed' : state.state];
  return (
    <Status className={cn('max-w-full', tone.chip)}>
      <StatusIndicator className={tone.dot} />
      <StatusLabel className="truncate">
        {openStateText(state, now, closedTodayReason(storefront, now))}
      </StatusLabel>
    </Status>
  );
}
