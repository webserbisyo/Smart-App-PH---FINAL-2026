import type * as React from 'react';
import {
  CheckIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CirclePauseIcon,
  ClockIcon,
  GemIcon,
  GiftIcon,
  HourglassIcon,
} from 'lucide-react';
import {
  billingWords,
  formatClock,
  formatManila,
  formatPeso,
  planTimeLeft,
  proWords,
  settingsWords,
  words,
  type Plan,
  type PlanPayment,
  type PlanStatus,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/badge';
import { Card, CardContent } from '@smartapp/ui/components/card';
import { Progress } from '@smartapp/ui/components/progress';
import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
} from '@smartapp/ui/components/reui/stepper';
import { cn } from 'cn';
import { dayLabel } from '../status.js';

const W = settingsWords.plan;

interface Look {
  icon: React.ReactNode;
  chip: string;
  tile: string;
  title: string;
  // The bar's colour when it is not the brand blue.
  bar: string | null;
  card?: string;
}

const CALM = { tile: 'bg-primary-soft text-primary', title: 'text-foreground', bar: null };
const RED = {
  chip: 'bg-destructive/10 text-destructive-text',
  tile: 'bg-destructive/10 text-destructive-text',
  title: 'text-destructive-text',
  bar: '*:*:bg-destructive',
  card: 'ring-destructive/60',
};

const LOOK: Record<PlanStatus, Look> = {
  trial: { ...CALM, icon: <GiftIcon />, chip: 'bg-info-soft text-info-text' },
  active: { ...CALM, icon: <CircleCheckIcon />, chip: 'bg-success-soft text-success-text' },
  due: {
    icon: <ClockIcon />,
    chip: 'bg-warning-soft text-warning-text',
    tile: 'bg-warning-soft text-warning-text',
    title: 'text-foreground',
    bar: '*:*:bg-warning',
    card: 'ring-warning/50',
  },
  overdue: { ...RED, icon: <CircleAlertIcon /> },
  paused: { ...RED, icon: <CirclePauseIcon /> },
};
const CHECKING: Look = {
  ...CALM,
  icon: <HourglassIcon />,
  chip: 'bg-warning-soft text-warning-text',
};

/** The big line and the small one: what is left, and what happens then. */
function headline(plan: Plan, time: ReturnType<typeof planTimeLeft>) {
  const days = time?.days ?? 0;
  const until = time ? dayLabel(time.until) : '';
  switch (plan.status) {
    case 'trial':
      return { title: W.trialLeft(days), line: W.lines.trial(until) };
    case 'active':
      return { title: W.left(days), line: W.lines.active(until) };
    case 'due':
      return { title: W.left(days), line: W.lines.due(until) };
    case 'overdue':
      return { title: W.pausesIn(days), line: W.lines.overdue(until) };
    case 'paused':
      return { title: W.pausedTitle, line: W.lines.paused };
  }
}

/** The price of the plan they are on; `priceMonthly` is what the next payment is for, which may be Starter (T225). */
function priceNow(plan: Plan): number {
  if (plan.name === plan.payFor || plan.name === 'business') return plan.priceMonthly;
  return plan.prices?.[plan.name] ?? plan.priceMonthly;
}

/**
 * The plan, first thing on the page (T203): its name and price, and how many days are left with a bar, or the
 * three steps while we check a payment.
 */
export function PlanCard({ plan, now }: { plan: Plan; now: string }) {
  // T162 (audit S1): while we check a payment the chip says Checking, not Unpaid or Paused.
  const look = plan.pending ? CHECKING : LOOK[plan.status];
  const time = planTimeLeft(plan, now);
  const text = headline(plan, time);
  return (
    <Card className={cn('shrink-0 py-5', look.card)}>
      <CardContent className="flex flex-col gap-4 md:px-5">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5',
              look.tile,
            )}
          >
            <GemIcon aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h3 className="text-base font-extrabold">{W.tier[plan.name]}</h3>
            <p className="text-sm text-muted-foreground tabular-nums">
              {W.perMonth(formatPeso(priceNow(plan)))}
            </p>
          </div>
          <Badge className={cn('h-6.5 gap-1 px-2.5 font-bold [&_svg]:size-3.5', look.chip)}>
            {look.icon}
            {plan.pending ? W.checking : W.state[plan.status]}
          </Badge>
        </div>
        {plan.pending ? (
          <CheckSteps
            payment={plan.pending}
            moves={plan.pending.tier !== plan.name && plan.pending.tier !== 'starter'}
            paused={plan.status === 'paused'}
            now={now}
          />
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <p className={cn('text-2xl font-extrabold tracking-tight tabular-nums', look.title)}>
                {text.title}
              </p>
              <p className="text-sm font-medium text-muted-foreground tabular-nums">
                {plan.next
                  ? `${text.line} · ${proWords.plan.next(W.tier[plan.next.tier], dayLabel(plan.next.from))}`
                  : text.line}
              </p>
            </div>
            {time ? (
              <Progress
                value={time.left * 100}
                aria-label={text.title}
                className={cn('*:h-2.5', look.bar)}
              />
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** "Today, 1:02 PM" or "Mon 21 Dec, 1:02 PM". */
function sentWhen(at: string, now: string): string {
  const day = formatManila(at, 'date');
  return `${day === formatManila(now, 'date') ? billingWords.today : day}, ${formatClock(at)}`;
}

/** A payment on its way (T203): sent, being checked, then paid. */
function CheckSteps({
  payment,
  moves,
  paused,
  now,
}: {
  payment: PlanPayment;
  // It pays for a higher plan than today's: Pro opens once we say yes (T225).
  moves: boolean;
  paused: boolean;
  now: string;
}) {
  const steps = [
    {
      icon: <CheckIcon />,
      look: 'bg-success! text-success-foreground!',
      title: W.sent(formatPeso(payment.amount)),
      line: W.sentLine(
        sentWhen(payment.submittedAt, now),
        words.shop.paymentMethod[payment.method],
        payment.reference,
      ),
    },
    {
      icon: <HourglassIcon />,
      look: 'bg-warning-soft! text-warning-text!',
      title: W.weCheck,
      line: paused ? W.weCheckPaused : W.weCheckOpen,
    },
    {
      icon: <GemIcon />,
      look: 'bg-muted text-muted-foreground',
      title: moves
        ? proWords.plan.movedUntil(W.tier[payment.tier], dayLabel(payment.coversUntil))
        : W.thenPaid(dayLabel(payment.coversUntil)),
      line: W.thenPaidLine,
    },
  ];
  return (
    <Stepper value={2} orientation="vertical" role="group" aria-label={W.checkSteps}>
      <StepperNav>
        {steps.map((step, index) => (
          <StepperItem key={step.title} step={index + 1} className="relative items-start">
            <div className="flex items-start gap-3 pb-4 group-last/step:pb-0">
              <StepperIndicator className={cn('size-7 [&_svg]:size-4', step.look)}>
                {step.icon}
              </StepperIndicator>
              <div className="flex min-w-0 flex-col gap-0.5 pt-0.5">
                <StepperTitle
                  className={cn('text-base font-bold', index === 2 && 'text-muted-foreground')}
                >
                  {step.title}
                </StepperTitle>
                <StepperDescription className="text-sm wrap-break-word text-muted-foreground tabular-nums">
                  {step.line}
                </StepperDescription>
              </div>
            </div>
            {index < steps.length - 1 ? (
              <StepperSeparator className="absolute top-8 left-3.5 m-0 h-full-less-8 w-0.5 -translate-x-1/2 bg-border" />
            ) : null}
          </StepperItem>
        ))}
      </StepperNav>
    </Stepper>
  );
}
