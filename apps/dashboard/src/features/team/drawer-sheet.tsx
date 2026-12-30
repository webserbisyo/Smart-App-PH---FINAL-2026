import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftRightIcon,
  BanknoteArrowDownIcon,
  BanknoteArrowUpIcon,
  CalculatorIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  PrinterIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  activityWords,
  actorKey,
  cashInFor,
  cashOutFor,
  daySlipWords,
  drawerGap,
  errorWords,
  formatClock,
  formatPeso,
  leftOpen,
  settingsWords,
  teamDrawerWords,
  type DrawerDetail,
  type DrawerMove,
} from '@smartapp/core';
import { errorCodeOf, useDrawer, useSkipDrawer } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { ActorFace, useActorName } from '@/app/activity/activity-row';
import { DaySlip } from '@/app/drawers/day-slip';
import { DrawerResult } from '@/app/drawers/drawer-result';
import { dayInText, dayText, whoseDrawer } from '@/app/drawers/drawer-text';
import { LookButton, useMayLook } from '@/app/drawers/look-button';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { useSupport } from '@/app/support';
import { Confirm, type Question } from './confirm.js';

const W = teamDrawerWords;

/** One drawer: how it adds up, what was taken out and put in, and who looked at it. */
export function DrawerSheet({
  id,
  open,
  now,
  onClose,
}: {
  id: string | null;
  open: boolean;
  now: Date;
  onClose: () => void;
}) {
  const query = useDrawer(id);
  const nameOf = useActorName();
  const mayLook = useMayLook();
  const helped = useSupport() !== null;
  const skip = useSkipDrawer();
  const [ask, setAsk] = React.useState<Question | null>(null);
  const [slip, setSlip] = React.useState(false);
  const drawer = query.data;
  const askSkip = (one: DrawerDetail) =>
    setAsk({
      title: W.skip.title,
      line: W.skip.line,
      button: W.skip.yes,
      destructive: true,
      run: async () => {
        await skip.mutateAsync({ id: one.id });
        notify({ title: W.skip.done, tone: 'success' });
      },
    });
  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={(next) => (next ? undefined : onClose())}
        title={drawer ? whoseDrawer(nameOf(drawer.by)) : W.tab}
        description={drawer ? whenText(drawer, now) : undefined}
        scroll
      >
        {drawer ? (
          <div className="flex flex-col gap-5">
            <Head drawer={drawer} now={now} />
            <Sums drawer={drawer} />
            {drawer.late ? (
              <Notice tone="info" icon={<WifiOffIcon className="size-4" />}>
                {W.late(formatPeso(drawer.late.amount), drawer.late.times)}
              </Notice>
            ) : null}
            <Before drawer={drawer} />
            <Moves drawer={drawer} />
            {drawer.looked ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <EyeIcon aria-hidden="true" className="size-4 shrink-0" />
                {lookedText(nameOf, drawer.looked, now)}
              </p>
            ) : null}
            {drawer.closedAt === null && !helped ? (
              <ResponsiveDialogFooter>
                <div className="flex flex-col gap-2 sm:flex-row-reverse">
                  <Button
                    className="h-11 gap-1.5 font-bold sm:flex-1"
                    nativeButton={false}
                    render={<Link to="/drawer" />}
                  >
                    <CalculatorIcon aria-hidden="true" />
                    {W.countIt}
                  </Button>
                  <Button
                    variant="outline"
                    className="h-11 sm:flex-1"
                    onClick={() => askSkip(drawer)}
                  >
                    {W.skip.button}
                  </Button>
                </div>
              </ResponsiveDialogFooter>
            ) : drawer.closedAt ? (
              <ResponsiveDialogFooter>
                <div className="flex flex-col gap-2 sm:flex-row-reverse">
                  {mayLook(drawer) ? (
                    <LookButton drawer={drawer} className="sm:flex-1 md:h-11" onDone={onClose} />
                  ) : null}
                  <Button
                    variant="outline"
                    className="h-11 gap-1.5 font-bold sm:flex-1"
                    onClick={() => setSlip(true)}
                  >
                    <PrinterIcon aria-hidden="true" />
                    {daySlipWords.print}
                  </Button>
                </div>
              </ResponsiveDialogFooter>
            ) : null}
          </div>
        ) : query.isError ? (
          <PageError
            title={W.errorTitle}
            message={errorWords(errorCodeOf(query.error))}
            retryLabel={settingsWords.tryAgain}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <SheetSkeleton />
        )}
      </ResponsiveDialog>
      {drawer ? <DaySlip id={drawer.id} open={slip} onClose={() => setSlip(false)} /> : null}
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function whenText(drawer: DrawerDetail, now: Date): string {
  const from = formatClock(drawer.openedAt);
  const day = dayText(drawer.openedAt, now);
  return drawer.closedAt
    ? `${day} · ${W.between(from, formatClock(drawer.closedAt))}`
    : W.openSince(`${dayInText(drawer.openedAt, now)}, ${from}`);
}

function lookedText(
  nameOf: ReturnType<typeof useActorName>,
  looked: NonNullable<DrawerDetail['looked']>,
  now: Date,
): string {
  const day = dayInText(looked.at, now);
  const name = nameOf(looked.by);
  return name === activityWords.you ? W.youLooked(day) : W.lookedBy(name, day);
}

function Head({ drawer, now }: { drawer: DrawerDetail; now: Date }) {
  const nameOf = useActorName();
  const others = drawer.closedBy && actorKey(drawer.closedBy) !== actorKey(drawer.by);
  return (
    <div className="flex items-center gap-3.5">
      <ActorFace actor={drawer.by} className="size-14" />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        {drawer.closedAt ? (
          <>
            <DrawerResult gap={drawerGap(drawer)} />
            {drawer.counted === null ? (
              <p className="text-sm text-muted-foreground">{W.skipped}</p>
            ) : others && drawer.closedBy ? (
              <p className="text-sm text-muted-foreground">
                {W.countedBy(nameOf(drawer.closedBy))}
              </p>
            ) : null}
            {drawer.firstCount === null ? null : (
              <p className="text-sm text-muted-foreground tabular-nums">
                {drawer.firstCount === drawer.counted
                  ? W.twice
                  : W.firstTry(formatPeso(drawer.firstCount))}
              </p>
            )}
          </>
        ) : drawer.shouldBe === null ? (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <EyeOffIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {W.hiddenOpen}
          </p>
        ) : (
          <>
            <p className="text-2xl font-extrabold tabular-nums">{formatPeso(drawer.shouldBe)}</p>
            <p className="text-sm text-muted-foreground">
              {leftOpen(drawer.openedAt, now) ? W.forgot : W.should}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Sums({ drawer }: { drawer: DrawerDetail }) {
  const { sums, shouldBe, counted } = drawer;
  if (!sums || shouldBe === null) return null;
  const gap = drawerGap(drawer);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-bold">{W.sums}</h3>
      <dl className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-3.5 text-sm tabular-nums">
        <Sum label={W.opening} amount={formatPeso(drawer.opening)} />
        <Sum label={W.cashIn(sums.cashInTimes)} amount={`+ ${formatPeso(sums.cashIn)}`} />
        {sums.cashBack > 0 ? (
          <Sum label={W.cashBack} amount={`− ${formatPeso(sums.cashBack)}`} />
        ) : null}
        {sums.movedIn > 0 ? (
          <Sum label={W.movedIn} amount={`+ ${formatPeso(sums.movedIn)}`} />
        ) : null}
        {sums.movedOut > 0 ? (
          <Sum label={W.movedOut} amount={`− ${formatPeso(sums.movedOut)}`} />
        ) : null}
        <Sum
          label={W.should}
          amount={formatPeso(shouldBe)}
          className="border-t pt-2 text-base font-extrabold"
        />
        {counted === null ? null : (
          <Sum label={W.wasCounted} amount={formatPeso(counted)} className="font-semibold" />
        )}
        {gap === null || gap === 0 ? null : (
          <Sum
            label={W.difference}
            amount={`${gap < 0 ? '−' : '+'} ${formatPeso(Math.abs(gap))}`}
            className={cn(
              'font-extrabold',
              gap < 0 ? 'text-destructive-text' : 'text-warning-text',
            )}
          />
        )}
      </dl>
    </section>
  );
}

function Sum({ label, amount, className }: { label: string; amount: string; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3', className)}>
      <dt className="min-w-0">{label}</dt>
      <dd className="shrink-0">{amount}</dd>
    </div>
  );
}

/**
 * Only when the box did not keep its cash between two people. Taking the day's cash home is normal, so it is said and
 * not warned about: the owner knows whether it was them.
 */
function Before({ drawer }: { drawer: DrawerDetail }) {
  const nameOf = useActorName();
  const { before, opening } = drawer;
  if (!before || before.counted === opening) return null;
  const gap = opening - before.counted;
  const amount = formatPeso(before.counted);
  const name = nameOf(before.by);
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground tabular-nums">
      <ArrowLeftRightIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>
        {name === activityWords.you ? W.beforeMine(amount) : W.before(name, amount)}{' '}
        <span className="font-semibold text-foreground">
          {(gap < 0 ? W.gapBefore.less : W.gapBefore.more)(formatPeso(Math.abs(gap)))}
        </span>
      </span>
    </p>
  );
}

function Moves({ drawer }: { drawer: DrawerDetail }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-bold">{W.moves}</h3>
      {drawer.moves.length === 0 ? (
        <p className="flex items-center gap-2 py-1 text-sm text-muted-foreground">
          <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
          {W.noMoves}
        </p>
      ) : (
        <ul className="divide-y">
          {drawer.moves.map((move) => (
            <MoveRow key={move.id} move={move} />
          ))}
        </ul>
      )}
    </section>
  );
}

function MoveRow({ move }: { move: DrawerMove }) {
  const nameOf = useActorName();
  const out = move.kind === 'out';
  const Icon = out ? BanknoteArrowUpIcon : BanknoteArrowDownIcon;
  const why =
    move.kind === 'out' ? cashOutFor(move.why, move.note) : cashInFor(move.why, move.note);
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span
        aria-hidden="true"
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-xl',
          out ? 'bg-warning-soft text-warning-text' : 'bg-success-soft text-success-text',
        )}
      >
        <Icon className="size-4.5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold wrap-anywhere">{why}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {nameOf(move.by)} · {formatClock(move.at)}
          {move.kind === 'out' && move.yes ? ` · ${W.saidYes(nameOf(move.yes))}` : ''}
        </span>
      </span>
      <span className="shrink-0 text-sm font-bold tabular-nums">
        {out ? '−' : '+'} {formatPeso(move.amount)}
      </span>
    </li>
  );
}

function SheetSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5">
      <div className="flex items-center gap-3.5">
        <Skeleton className="size-14 rounded-full" />
        <Skeleton className="h-7 w-28 rounded-full" />
      </div>
      <Skeleton className="h-44 rounded-2xl" />
      <Skeleton className="h-24 rounded-2xl" />
    </div>
  );
}
