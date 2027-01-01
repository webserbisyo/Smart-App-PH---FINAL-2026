import type { Plan } from '../schemas/settings.js';
import { PLAN_GRACE_DAYS, PLAN_TRIAL_DAYS } from './settings.js';
import { manilaDate } from './time.js';

const DAY = 86_400_000;
const MONTH_DAYS = 30;

const daysFrom = (from: string, to: string) =>
  Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY,
  );

export interface PlanTime {
  // The last day this lasts: the free trial, the paid time, or the days of grace after it.
  until: string;
  // Whole days left; 0 on the last day itself.
  days: number;
  // How much of it is left, from 0 to 1.
  left: number;
}

/** What is left of the plan today (T203), or null once the shop is paused. */
export function planTimeLeft(
  plan: Pick<Plan, 'status' | 'trialEndsAt' | 'paidUntil' | 'graceUntil' | 'history'> &
    Partial<Pick<Plan, 'trialStartedAt'>>,
  now: string | Date,
): PlanTime | null {
  const lastPaid = plan.history.find((p) => p.status === 'approved');
  let until: string | null;
  let whole: number;
  switch (plan.status) {
    case 'trial':
      until = plan.trialEndsAt ? manilaDate(plan.trialEndsAt) : null;
      // The shop's own trial length (T261): Setup's days can change after it started.
      whole =
        until && plan.trialStartedAt
          ? Math.max(1, daysFrom(manilaDate(plan.trialStartedAt), until))
          : PLAN_TRIAL_DAYS;
      break;
    case 'active':
    case 'due':
      until = plan.paidUntil ?? (plan.trialEndsAt ? manilaDate(plan.trialEndsAt) : null);
      whole = (lastPaid?.months ?? 1) * MONTH_DAYS;
      break;
    case 'overdue':
      until = plan.graceUntil;
      whole = PLAN_GRACE_DAYS;
      break;
    case 'paused':
      return null;
  }
  if (!until) return null;
  const days = Math.max(0, daysFrom(manilaDate(now), until));
  return { until, days, left: Math.min(1, days / whole) };
}
