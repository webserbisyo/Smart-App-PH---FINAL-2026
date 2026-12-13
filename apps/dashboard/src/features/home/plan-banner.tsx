import type * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CircleAlertIcon,
  CirclePauseIcon,
  ClockIcon,
  GiftIcon,
  HourglassIcon,
  XCircleIcon,
} from 'lucide-react';
import {
  billingWords,
  formatManila,
  formatPeso,
  manilaToDate,
  planLastRejected,
  settingsWords,
  type Plan,
} from '@smartapp/core';
import { usePlan } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Notice, type NoticeTone } from '@/app/notice';

const W = settingsWords.plan;
// The trial warning shows in its last 3 days (T132, U2).
const TRIAL_WARN_MS = 3 * 24 * 60 * 60 * 1000;

const dayLabel = (date: string) => formatManila(manilaToDate(date, '12:00'), 'date');

function planLine(
  plan: Plan,
  now: Date,
): { tone: NoticeTone; icon: React.ReactNode; text: string; button: string } | null {
  // A payment waiting for our check (T140): say so, so a paused or held shop never looks unexplained.
  if (plan.pending)
    return {
      tone: 'info',
      icon: <HourglassIcon className="size-4" />,
      text: plan.status === 'paused' ? W.checkingPausedNotice : W.checkingNotice,
      button: W.seePlan,
    };
  // T162 (audit M4): the newest payment was not approved; the owner learns it here, not only in Messages.
  const rejected = planLastRejected(plan);
  if (rejected?.rejectReason)
    return {
      tone: 'error',
      icon: <XCircleIcon className="size-4" />,
      text: W.rejectedNotice(
        formatPeso(rejected.amount),
        billingWords.reasons[rejected.rejectReason],
      ),
      button: W.sendAgain,
    };
  const line = stateLine(plan, now);
  return line ? { ...line, button: W.pay } : null;
}

function stateLine(
  plan: Plan,
  now: Date,
): { tone: NoticeTone; icon: React.ReactNode; text: string } | null {
  switch (plan.status) {
    case 'trial': {
      if (!plan.trialEndsAt) return null;
      const left = new Date(plan.trialEndsAt).getTime() - now.getTime();
      return left <= TRIAL_WARN_MS
        ? {
            tone: 'brand',
            icon: <GiftIcon className="size-4" />,
            text: W.trialNotice(formatManila(plan.trialEndsAt, 'date')),
          }
        : null;
    }
    case 'due':
      return plan.paidUntil
        ? {
            tone: 'warning',
            icon: <ClockIcon className="size-4" />,
            text: W.dueNotice(dayLabel(plan.paidUntil)),
          }
        : null;
    case 'overdue':
      return {
        tone: 'error',
        icon: <CircleAlertIcon className="size-4" />,
        text: W.overdueNotice(plan.graceUntil ? dayLabel(plan.graceUntil) : ''),
      };
    case 'paused':
      return { tone: 'error', icon: <CirclePauseIcon className="size-4" />, text: W.pausedNotice };
    case 'active':
      return null;
  }
}

/**
 * The plan on Home (T132, U2): the trial's last 3 days, due, unpaid or paused, with Pay now. The same words
 * as Settings › Plan, so the owner learns before the shop pauses. A payment waiting for our check shows
 * "We're checking" with See plan (T140).
 */
export function PlanBanner({ now }: { now: Date }) {
  const plan = usePlan();
  const line = plan.data ? planLine(plan.data, now) : null;
  if (!line) return null;
  return (
    <Notice
      tone={line.tone}
      icon={line.icon}
      action={
        <Button
          variant={line.tone === 'error' ? 'default' : 'outline'}
          className="h-11 w-full sm:w-auto md:h-8"
          nativeButton={false}
          render={<Link to="/settings/plan" />}
        >
          {line.button}
        </Button>
      }
    >
      {line.text}
    </Notice>
  );
}
