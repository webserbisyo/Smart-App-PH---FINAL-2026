import { CheckIcon } from 'lucide-react';
import { cn } from '@smartapp/ui/lib/utils';

const LAYOUTS = {
  /** Side by side from a tablet up, with a thin line between them. */
  row: {
    list: 'md:grid-cols-3',
    item: 'border-current/30 py-3 not-first:border-t-2 md:min-h-11 md:px-4 md:py-0.5 md:not-first:border-t-0 md:not-first:border-l-2 md:first:pl-0',
  },
  /** One under the other, with a line above each. */
  column: { list: '', item: 'border-t-2 border-land-ink py-3' },
  /** Titles only, in two or four columns. */
  small: { list: 'grid-cols-2 gap-x-3 gap-y-3.5 md:grid-cols-4 md:gap-x-5.5', item: '' },
} as const;

const CHECKS = {
  ink: 'bg-land-ink text-land-white',
  blue: 'bg-land-blue text-land-white',
  yellow: 'bg-land-yellow text-land-ink',
} as const;

/** The page's one highlight list (T214): a round check, a bold title and at most one line under it. */
export function CheckList({
  points,
  layout = 'row',
  check = 'ink',
  className,
}: {
  points: ReadonlyArray<{ title: string; line?: string }>;
  layout?: keyof typeof LAYOUTS;
  check?: keyof typeof CHECKS;
  className?: string;
}) {
  const small = layout === 'small';
  return (
    <ul className={cn('grid w-full', LAYOUTS[layout].list, className)}>
      {points.map(({ title, line }) => (
        <li key={title} className={cn('flex gap-3', LAYOUTS[layout].item)}>
          <span
            aria-hidden="true"
            className={cn(
              'grid flex-none place-items-center rounded-full',
              small ? 'size-6.75' : 'size-8.5',
              CHECKS[check],
            )}
          >
            <CheckIcon className={cn('stroke-4', small ? 'size-4' : 'size-5')} />
          </span>
          {line ? (
            <span>
              <b className="block land-head land-size-1">{title}</b>
              <span className="mt-0.75 block text-base/snug font-semibold">{line}</span>
            </span>
          ) : (
            <span className="pt-0.75 leading-tight font-bold md:text-lg/tight">{title}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
