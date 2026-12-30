import {
  BadgePercentIcon,
  BanknoteArrowUpIcon,
  CircleXIcon,
  HandCoinsIcon,
  HashIcon,
  KeyRoundIcon,
  MoonStarIcon,
  ShieldCheckIcon,
  StampIcon,
} from 'lucide-react';
import {
  activityWords,
  actorKey,
  formatPeso,
  type ActivityPerson,
  type ActivityToday,
  pointsWords,
} from '@smartapp/core';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { ActorFace, useActorName } from '@/app/activity/activity-row';
import { MEMBER, MONEY } from '@/app/activity/line-look';
import { useStampCard } from '@smartapp/data';

const W = activityWords;
const RULE_ICONS = [KeyRoundIcon, HashIcon, ShieldCheckIcon, MoonStarIcon] as const;
const CARD = 'flex flex-col rounded-2xl border bg-card p-4 shadow-xs';

/**
 * Beside the list (T226): what left the shop today and the stamps nobody bought, the two places where money
 * quietly goes missing. A phone keeps the total on top; the rest is for a wider screen.
 */
export function TodaySide({ today }: { today: ActivityToday | undefined }) {
  const points = Boolean(useStampCard().data?.points);
  return (
    <aside className="order-first flex flex-col gap-3 md:gap-4 lg:order-none lg:col-span-4">
      <section aria-labelledby="out-title" className={cn(CARD, 'gap-4')}>
        <div>
          <h2 id="out-title" className="text-sm font-bold text-muted-foreground">
            {W.out.title}
          </h2>
          {today ? (
            <p className="text-3xl font-extrabold tabular-nums">
              {formatPeso(today.gaveBack + today.cancelled + today.discounts + today.cashOut)}
            </p>
          ) : (
            <Skeleton className="mt-1 h-8 w-32" />
          )}
        </div>
        <ul className="flex flex-col gap-2 max-lg:hidden">
          <OutRow
            icon={HandCoinsIcon}
            label={W.out.giveBack}
            amount={today?.gaveBack ?? 0}
            times={today?.gaveBackTimes ?? 0}
          />
          <OutRow
            icon={CircleXIcon}
            label={W.out.cancelled}
            amount={today?.cancelled ?? 0}
            times={today?.cancelledTimes ?? 0}
          />
          <OutRow
            icon={BadgePercentIcon}
            label={W.out.discounts}
            amount={today?.discounts ?? 0}
            times={today?.discountsTimes ?? 0}
          />
          <OutRow
            icon={BanknoteArrowUpIcon}
            label={W.out.cashOut}
            amount={today?.cashOut ?? 0}
            times={today?.cashOutTimes ?? 0}
          />
        </ul>
        <ByPerson
          people={(today?.people ?? []).filter((p) => p.out > 0).sort((a, b) => b.out - a.out)}
          note={(p) => W.out.times(p.outTimes)}
          value={(p) => formatPeso(p.out)}
        />
      </section>
      <section aria-labelledby="stamps-title" className={cn(CARD, 'gap-3 max-lg:hidden')}>
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={cn('flex size-9 items-center justify-center rounded-lg', MEMBER)}
          >
            <StampIcon className="size-4.5" />
          </span>
          <h2 id="stamps-title" className="flex-1 text-sm font-bold">
            {points ? pointsWords.byHand : W.byHand.title}
          </h2>
          <span className="text-xl font-extrabold tabular-nums">{today?.stampsByHand ?? 0}</span>
        </div>
        <ByPerson
          people={(today?.people ?? [])
            .filter((p) => p.stamps > 0)
            .sort((a, b) => b.stamps - a.stamps)}
          value={(p) => String(p.stamps)}
        />
        <p className="border-t pt-3 text-xs text-muted-foreground">{W.byHand.line}</p>
      </section>
      <section aria-labelledby="rules-title" className={cn(CARD, 'gap-3 max-lg:hidden')}>
        <h2 id="rules-title" className="text-sm font-bold">
          {W.rules.title}
        </h2>
        <ol className="flex flex-col gap-3">
          {W.rules.list.map((rule, i) => {
            const Icon = RULE_ICONS[i];
            return (
              <li key={rule.title} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
                >
                  {Icon ? <Icon className="size-4.5" /> : null}
                </span>
                <span className="flex flex-col text-sm">
                  <span className="font-bold">{rule.title}</span>
                  <span className="text-muted-foreground">{rule.line}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </aside>
  );
}

/** The same number for each person, biggest first: who let the money out. */
function ByPerson({
  people,
  note,
  value,
}: {
  people: readonly ActivityPerson[];
  note?: (person: ActivityPerson) => string;
  value: (person: ActivityPerson) => string;
}) {
  const nameOf = useActorName();
  if (people.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2 border-t pt-3 max-lg:hidden">
      {people.map((p) => (
        <li key={actorKey(p.by)} className="flex items-center gap-3">
          <ActorFace actor={p.by} className="size-8" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold">{nameOf(p.by)}</span>
            {note ? (
              <span className="text-xs text-muted-foreground tabular-nums">{note(p)}</span>
            ) : null}
          </span>
          <span className="min-w-16 text-right text-sm font-extrabold tabular-nums">
            {value(p)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function OutRow({
  icon: Icon,
  label,
  amount,
  times,
}: {
  icon: typeof HandCoinsIcon;
  label: string;
  amount: number;
  times: number;
}) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-muted/50 p-2.5">
      <span
        aria-hidden="true"
        className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', MONEY)}
      >
        <Icon className="size-4.5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold">{label}</span>
        {times > 0 ? (
          <span className="text-xs text-muted-foreground tabular-nums">{W.out.times(times)}</span>
        ) : null}
      </span>
      <span className="shrink-0 text-sm font-extrabold tabular-nums">
        {times === 0 ? W.out.none : formatPeso(amount)}
      </span>
    </li>
  );
}
