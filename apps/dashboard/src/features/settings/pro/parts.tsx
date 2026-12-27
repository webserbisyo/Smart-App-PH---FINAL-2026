import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  GemIcon,
  MessageCircleIcon,
  NewspaperIcon,
  ReceiptTextIcon,
  RocketIcon,
  ShoppingBagIcon,
  SparklesIcon,
  StampIcon,
  UtensilsIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatManila, formatPeso, proWords, settingsWords, type Plan } from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { proPicture, type ProFeature } from '@/app/pro/features';
import { dayLabel } from '../status.js';

const W = proWords;

/** One plan: its price, who it is for, and whether it is yours. */
export function PlanTile({
  plan,
  tier,
  price,
  onMove = null,
}: {
  plan: Plan;
  tier: 'starter' | 'pro';
  price: number;
  onMove?: (() => void) | null;
}) {
  const pro = tier === 'pro';
  const yours = plan.name === tier;
  const Icon = pro ? SparklesIcon : GemIcon;
  const until = plan.paidUntil
    ? W.paid(dayLabel(plan.paidUntil))
    : plan.trialEndsAt
      ? W.free(formatManila(plan.trialEndsAt, 'date'))
      : null;
  return (
    <section
      aria-label={settingsWords.plan.tier[tier]}
      className={cn(
        '@container flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs',
        yours && 'border-primary',
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl',
            pro ? 'bg-primary text-primary-foreground' : 'bg-primary-soft text-primary',
          )}
        >
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="text-lg leading-tight font-extrabold">{settingsWords.plan.tier[tier]}</h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {settingsWords.plan.perMonth(formatPeso(price))}
          </p>
        </div>
      </div>
      <p className="text-sm">{W.tiles[tier]}</p>
      {onMove && plan.move ? (
        <MoveButton move={plan.move} onMove={onMove} />
      ) : yours ? (
        <p className="mt-auto flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground tabular-nums">
          <Badge className="h-6.5 gap-1 bg-success-soft px-2.5 font-bold text-success-text">
            <CheckIcon aria-hidden="true" />
            {W.yours}
          </Badge>
          {until}
        </p>
      ) : null}
    </section>
  );
}

/** The way up, with today's amount on it; paid days worth more than 6 months of Pro are settled in our chat. */
function MoveButton({ move, onMove }: { move: NonNullable<Plan['move']>; onMove: () => void }) {
  const first = move.choices[0];
  if (!first)
    return (
      <Button
        nativeButton={false}
        className="mt-auto h-12 gap-2 text-base font-bold"
        render={<Link to="/settings/plan" hash="chat" />}
      >
        <MessageCircleIcon aria-hidden="true" />
        {W.messageUs}
      </Button>
    );
  return (
    <Button
      className="mt-auto h-12 gap-1.5 px-2 text-sm font-bold @2xs:gap-2 @2xs:text-base"
      onClick={onMove}
    >
      {W.move}
      <span className="font-semibold tabular-nums opacity-85">
        · {W.today(formatPeso(first.amount))}
      </span>
    </Button>
  );
}

export function FeatureRow({
  feature,
  pro,
  on,
  onPick,
}: {
  feature: ProFeature;
  pro: boolean;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={cn(
        'flex h-full min-h-20 w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-xs transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring',
        on && 'border-primary bg-primary-soft hover:bg-primary-soft',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl', feature.tone)}
      >
        <feature.icon className="size-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5 text-sm font-bold">
          {feature.name}
          {pro ? null : (
            <span className="rounded-md bg-primary-soft px-1.5 text-xs font-bold text-primary">
              {W.tag}
            </span>
          )}
        </span>
        <span className="text-sm text-muted-foreground">{feature.line}</span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** One part up close: the real page, what it does, and the one button that fits the plan. */
export function FeatureDetail({
  feature,
  pro,
  waiting,
  onMove,
}: {
  feature: ProFeature;
  pro: boolean;
  waiting: boolean;
  onMove: (() => void) | null;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollHint className="p-4">
        <div className="flex flex-col gap-4">
          <div className={cn('overflow-hidden rounded-2xl p-4 pb-0', feature.tone)}>
            <img
              src={proPicture(feature.id)}
              alt={W.pageAlt(feature.name)}
              width={880}
              height={800}
              className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 block h-auto w-full rounded-t-xl border border-b-0 shadow-md"
            />
          </div>
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-xl',
                feature.tone,
              )}
            >
              <feature.icon className="size-5.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-lg leading-tight font-extrabold">{feature.name}</h3>
              <p className="text-sm text-muted-foreground">{feature.where}</p>
            </div>
          </div>
          <ul className="flex flex-col gap-3">
            {feature.points.map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-sm font-medium">
                <span
                  aria-hidden="true"
                  className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-text"
                >
                  <CheckIcon className="size-3.5" strokeWidth={3} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      </ScrollHint>
      {pro ? (
        <DetailFooter>
          <Button
            nativeButton={false}
            className="h-12 w-full gap-2 text-base font-bold"
            render={<Link to={feature.to} />}
          >
            {feature.open}
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        </DetailFooter>
      ) : waiting || onMove ? (
        <DetailFooter>
          <Button
            className="h-12 w-full gap-2 text-base font-bold"
            disabled={waiting || !onMove}
            onClick={() => onMove?.()}
          >
            <SparklesIcon aria-hidden="true" />
            {waiting ? W.waiting : W.move}
          </Button>
        </DetailFooter>
      ) : null}
    </div>
  );
}

function DetailFooter({ children }: { children: React.ReactNode }) {
  return <div className="shrink-0 border-t p-4 max-md:pb-safe">{children}</div>;
}

const BOTH: readonly { icon: LucideIcon; label: string }[] = [
  { icon: RocketIcon, label: W.bothList.app },
  { icon: ShoppingBagIcon, label: W.bothList.ways },
  { icon: ReceiptTextIcon, label: W.bothList.orders },
  { icon: UtensilsIcon, label: W.bothList.menu },
  { icon: MessageCircleIcon, label: W.bothList.messages },
  { icon: StampIcon, label: W.bothList.members },
  { icon: NewspaperIcon, label: W.bothList.news },
];

export function InBoth() {
  return (
    <section aria-labelledby="in-both" className="flex flex-col gap-2">
      <h2 id="in-both" className="text-base font-extrabold">
        {W.both}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {BOTH.map((b) => (
          <li
            key={b.label}
            className="flex items-center gap-2 rounded-xl bg-muted/70 px-3 py-2 text-sm font-semibold"
          >
            <b.icon aria-hidden="true" className="size-4 text-muted-foreground" />
            {b.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
