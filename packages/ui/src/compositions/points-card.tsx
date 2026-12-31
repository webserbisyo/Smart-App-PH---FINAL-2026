import type { ReactNode } from 'react';
import { CheckIcon, ClockIcon, CoinsIcon } from 'lucide-react';
import { cn } from 'cn';
import { ShineBorder } from '@smartapp/ui/components/shine-border';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { ladderMarks, placeOn } from '@smartapp/ui/lib/points-ladder';

export interface PointsCardPrize {
  id: string;
  points: number;
}

export interface PointsCardProps {
  points: number;
  // The big number, when it counts up to `points` (T259).
  count?: ReactNode;
  // Points on the way, from orders that are not finished yet.
  pending?: number | undefined;
  pointsLabel: string;
  title: string;
  body?: string | null | undefined;
  pendingLabel?: string | undefined;
  // The ladder, any order. The card draws a mark for each.
  prizes: readonly PointsCardPrize[];
  progressLabel: string;
  ready?: boolean | undefined;
  action?: ReactNode;
  className?: string | undefined;
}

/**
 * The points card: the big number, a bar with a mark for each prize, and the next one in words. It stands where
 * the stamp card stands, because a shop has stamps or points, never both.
 */
export function PointsCard({
  points,
  count,
  pending = 0,
  pointsLabel,
  title,
  body,
  pendingLabel,
  prizes,
  progressLabel,
  ready = false,
  action,
  className,
}: PointsCardProps) {
  const marks = ladderMarks(prizes);
  const at = (n: number) => `${placeOn(marks, n)}%`;
  return (
    <section
      data-slot="points-card"
      aria-label={title}
      className={cn(
        'relative isolate flex flex-col gap-4 overflow-hidden rounded-3xl bg-member p-5 text-member-foreground shadow-xs',
        className,
      )}
    >
      {ready ? (
        <ShineBorder borderWidth={2} shineColor={['var(--shop-10)', 'var(--highlight)']} />
      ) : null}
      <CoinsIcon
        aria-hidden="true"
        className="absolute -top-4 -right-4 -z-10 size-32 opacity-10"
        strokeWidth={1.5}
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-6xl leading-none font-extrabold tabular-nums">
          {count ?? points}
          <span className="pl-2 text-lg font-bold">{pointsLabel}</span>
        </p>
        {pending > 0 && pendingLabel ? (
          <span className="flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-sm font-bold text-card-foreground">
            <ClockIcon aria-hidden="true" className="size-4" />
            {pendingLabel}
          </span>
        ) : null}
      </div>
      <div role="img" aria-label={progressLabel} className="relative pt-1 pb-7">
        <span className="relative block h-3 overflow-hidden rounded-full bg-card/50">
          <span
            style={cssVars({ '--at': at(points + pending) })}
            className="absolute inset-y-0 left-0 w-(--at) rounded-full bg-foreground/30"
          />
          <span
            style={cssVars({ '--at': at(points) })}
            className="absolute inset-y-0 left-0 w-(--at) rounded-full bg-foreground transition-all duration-base motion-reduce:transition-none"
          />
        </span>
        {marks.map((mark) => (
          <span
            key={mark.id}
            style={cssVars({ '--at': `${mark.at}%` })}
            className="absolute top-0 left-(--at) flex -translate-x-full flex-col items-center gap-0.5"
          >
            <span
              className={cn(
                'flex size-5 items-center justify-center rounded-full ring-2 ring-member',
                mark.points <= points ? 'bg-foreground text-background' : 'bg-card',
              )}
            >
              {mark.points <= points ? (
                <CheckIcon aria-hidden="true" className="size-3" strokeWidth={4} />
              ) : null}
            </span>
            <span className="text-xs font-bold tabular-nums">{mark.points}</span>
          </span>
        ))}
      </div>
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg leading-snug font-bold text-balance">{title}</h2>
        {body ? <p className="text-sm">{body}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2 *:flex-1">{action}</div> : null}
    </section>
  );
}
