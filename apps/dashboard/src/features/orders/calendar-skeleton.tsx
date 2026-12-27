import { Skeleton } from '@smartapp/ui/components/skeleton';

const DAYS = [0, 1, 2, 3, 4] as const;
const PARTS = [0, 1, 2, 3] as const;

/** The calendar's shape while it loads: its bar, then days with boxes. One big grey slab looked broken. */
export function CalendarSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-11 w-full rounded-xl md:h-9 md:w-56" />
        <span className="flex-1 max-md:hidden" />
        <Skeleton className="h-9 w-56 rounded-xl max-md:hidden" />
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        {DAYS.map((day) => (
          <div
            key={day}
            className="flex gap-4 border-b p-4 last:border-b-0 max-md:flex-col max-md:gap-3"
          >
            <div className="flex shrink-0 flex-col gap-2 md:w-36">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-32" />
            </div>
            {PARTS.map((part) => (
              <Skeleton
                key={part}
                className={
                  part > 0
                    ? 'h-20 flex-1 rounded-lg max-md:hidden'
                    : 'h-20 flex-1 rounded-lg max-md:w-full max-md:flex-none'
                }
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
