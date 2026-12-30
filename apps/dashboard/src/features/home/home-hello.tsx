import { cn } from 'cn';
import { CoffeeIcon, PauseCircleIcon } from 'lucide-react';
import {
  errorWords,
  formatClock,
  formatManila,
  homeWords,
  manilaParts,
  openingWhen,
  type HomeSummary,
  type OpenState,
} from '@smartapp/core';
import { errorCodeOf, useSetPause, useStorefront } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { notify } from '@smartapp/ui/compositions/notify';
import { Notice } from '@/app/notice';

const W = homeWords;

/**
 * The line under the greeting: the date and time, or the thing that matters more (a closed day, a brand new
 * shop). Sales and what needs doing have their own cards (T194).
 */
export function helloLine(
  summary: HomeSummary | undefined,
  open: OpenState | null,
  now: Date,
): string {
  if (summary?.setup && summary.daysWithOrders === 0) return W.hello.welcome;
  if (summary && !summary.openToday)
    return W.hello.closed(open?.nextOpening ? openingWhen(open.nextOpening, now) : null);
  return W.hello.now(formatManila(now, 'date'), formatClock(now));
}

/** Good morning, by name. Share and View shop live in the menu (T192), so they are not repeated here. */
export function HomeHello({
  name,
  now,
  summary,
  open,
}: {
  name: string | null;
  now: Date;
  summary: HomeSummary | undefined;
  open: OpenState | null;
}) {
  const line = helloLine(summary, open, now);
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col',
        // The welcome line is a whole sentence: beside the name it cut the name short, so it stays under it.
        line === W.hello.welcome
          ? 'gap-1'
          : 'md:flex-row md:items-baseline md:justify-between md:gap-4',
      )}
    >
      <h2 className="truncate text-lg font-extrabold tracking-tight md:text-2xl">
        {W.hello.greeting(manilaParts(now).hour, name)}
      </h2>
      <p className="text-sm text-muted-foreground tabular-nums">{line}</p>
    </div>
  );
}

/** Busy or paused: one line with the way back to normal (the same switch as Orders). */
export function PauseNotice({
  slug,
  open,
  online,
}: {
  slug: string;
  open: OpenState | null;
  online: boolean;
}) {
  const setPause = useSetPause(slug);
  // The unpaid plan paused the shop (T140): the plan notice above says so, and Resume could not open it.
  const planPaused = useStorefront(slug).data?.storefront.pause.plan === true;
  const busyUntil = open?.busyUntil ?? null;
  if (!open || planPaused || (!open.paused && !busyUntil)) return null;
  const resume = () =>
    setPause
      .mutateAsync({ mode: 'resume' })
      .then(() => notify({ title: W.pause.resumed, tone: 'success' }))
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  return (
    <Notice
      tone="warning"
      icon={
        open.paused ? <PauseCircleIcon className="size-4" /> : <CoffeeIcon className="size-4" />
      }
      action={
        <Button
          variant="outline"
          className="h-11 w-full sm:w-auto md:h-8"
          disabled={!online || setPause.isPending}
          onClick={resume}
        >
          {W.pause.resume}
        </Button>
      }
    >
      {open.paused || !busyUntil ? W.pause.paused : W.pause.busy(formatClock(busyUntil))}
    </Notice>
  );
}
