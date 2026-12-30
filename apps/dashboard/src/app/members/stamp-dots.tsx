import { useStampCard } from '@smartapp/data';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { useMembersWords } from './use-members-words.js';

/**
 * A member's card in one line: a filled dot per stamp up to the goal (the mint loyalty colour), or with points a bar that
 * fills up to the first prize (T240). Spoken as "7 of 10 stamps" or "40 points"; over the goal it shows full.
 */
export function StampDots({
  balance,
  goal,
  className,
}: {
  balance: number;
  goal: number;
  className?: string | undefined;
}) {
  const label = useMembersWords().stampsLabel(balance, goal);
  const filled = Math.min(balance, goal);
  if (useStampCard().data?.points)
    return (
      <span
        role="img"
        aria-label={label}
        className={cn(
          'block h-2 w-24 max-w-full overflow-hidden rounded-full bg-muted-foreground/20',
          className,
        )}
      >
        <span
          style={cssVars({ '--at': `${(filled / Math.max(1, goal)) * 100}%` })}
          className="block h-full w-(--at) rounded-full bg-member"
        />
      </span>
    );
  return (
    <span
      role="img"
      aria-label={label}
      className={cn('inline-flex flex-wrap items-center gap-0.5', className)}
    >
      {Array.from({ length: goal }, (_, i) => (
        <span
          key={i}
          className={cn(
            'size-2 rounded-full',
            i < filled ? 'bg-member' : 'border border-dashed border-muted-foreground/50',
          )}
        />
      ))}
    </span>
  );
}
