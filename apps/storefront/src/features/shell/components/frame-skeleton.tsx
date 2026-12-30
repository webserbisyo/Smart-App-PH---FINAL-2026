import { Skeleton } from '@smartapp/ui/components/skeleton';

/**
 * The shop's frame before we know whose shop it is (T251): today's top bar, a page of soft blocks and the phone's
 * dock, in plain grey. Only shops that were not built ahead show it, for a moment, so it must match TopBar and
 * StorefrontDock: change it with them.
 */
export function FrameSkeleton() {
  return (
    <div aria-hidden="true" className="flex min-h-dvh flex-col">
      <div className="pt-safe">
        <div className="mx-auto flex h-16 max-w-280 items-center gap-3 px-4 lg:max-w-340 lg:gap-4 2xl:max-w-400">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-36 rounded-sm" />
              <Skeleton className="h-6 w-28 rounded-full" />
            </div>
          </div>
          <Skeleton className="hidden h-11 w-76 rounded-full lg:block" />
          <div className="flex shrink-0 items-center gap-3 lg:flex-1 lg:justify-end">
            <Skeleton className="hidden size-8 rounded-full lg:block" />
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="hidden size-8 rounded-full lg:block" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-280 flex-1 px-4 pt-4">
        <PageSkeleton />
      </div>
      <div className="fixed inset-x-4 bottom-3 mx-auto flex h-16 max-w-md items-center justify-around rounded-full border bg-card shadow-sm lg:hidden">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="size-8 rounded-full" />
        ))}
      </div>
    </div>
  );
}

/** Home's own shape: the banner, then stamp card, search, categories and best sellers beside the info card. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="aspect-21/9 w-full rounded-2xl" />
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <Skeleton className="h-56 w-full rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-full" />
          <div className="flex gap-3 overflow-hidden">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="flex w-20 shrink-0 flex-col items-center gap-2 py-1">
                <Skeleton className="size-16 rounded-full lg:size-18" />
                <Skeleton className="h-3 w-14 rounded-sm" />
              </div>
            ))}
          </div>
          <div className="flex gap-3 overflow-hidden">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-64 w-40 shrink-0 rounded-2xl" />
            ))}
          </div>
        </div>
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    </div>
  );
}
