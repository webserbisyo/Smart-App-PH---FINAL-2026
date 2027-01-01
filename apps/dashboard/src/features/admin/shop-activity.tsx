import {
  adminPlanWords,
  adminWords,
  billingWords,
  formatManila,
  formatPeso,
  PLAN_REJECT_REASONS,
  planReminderOf,
  SupportChangeAreaEnum,
  shopLinkWords,
  supportWords,
  type PlanRejectReason,
  type ShopActivity,
} from '@smartapp/core';
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
} from '@smartapp/ui/components/reui/timeline';
import { cn } from 'cn';
import { yearDay } from './look.js';

const A = adminWords;
const P = A.panel;
const T = adminPlanWords;
const L_AREAS = A.activity.areas;

function activityLine(a: ShopActivity): string {
  const L = A.activity;
  const amount = a.amount !== null ? formatPeso(a.amount) : '';
  switch (a.kind) {
    case 'signed_up':
      return L.signed_up;
    case 'asked':
      return L.asked;
    case 'approved':
      return L.approved;
    case 'payment_sent':
      return L.payment_sent(amount);
    case 'payment_approved':
      return L.payment_approved(amount);
    case 'payment_rejected':
      return L.payment_rejected(
        a.reason && isRejectReason(a.reason) ? billingWords.reasons[a.reason] : '',
      );
    case 'payment_recorded':
      return L.payment_recorded(amount);
    case 'payment_undone':
      return L.payment_undone(amount);
    case 'reminder': {
      // T162 (audit M3): which reminder went out, the same words as the Billing line.
      const r = planReminderOf(a.reason);
      return r ? billingWords.reminders[r.stage](r.end ? yearDay(r.end) : '') : L.reminder;
    }
    case 'extra_days':
      return L.extra_days(a.days ?? 0, a.note ?? '');
    case 'support':
      // The start line has no note; the end line lists the changed areas (Part E).
      return a.note === null
        ? L.support(a.minutes ?? 0, supportReason(a.reason))
        : L.supportEnd(a.minutes ?? 0, supportAreas(a.note));
    case 'closed':
      return L.closed(closeReason(a.reason));
    case 'reopened':
      return L.reopened;
    case 'created_by_admin':
      return L.created_by_admin;
    case 'not_yet':
      return L.not_yet(a.note ?? '');
    case 'payment_voided':
      return L.payment_voided(amount, a.note ?? '');
    case 'close_cancelled':
      return L.close_cancelled;
    case 'link_changed':
      return shopLinkWords.activity(a.note ?? '');
    case 'moved_to_pro':
      return T.activity.moved_to_pro;
    case 'starter_planned':
      return T.activity.starter_planned(a.note ? yearDay(a.note) : '');
    case 'kept_pro':
      return T.activity.kept_pro;
    case 'back_to_starter':
      return a.reason === 'payment_voided'
        ? T.activity.back_to_starter_voided
        : T.activity.back_to_starter;
  }
}

function isRejectReason(value: string): value is PlanRejectReason {
  return PLAN_REJECT_REASONS.some((r) => r === value);
}

function supportReason(value: string | null): string {
  if (value === 'set_up' || value === 'fix_problem' || value === 'owner_asked')
    return supportWords.reasons[value];
  return '';
}

function supportAreas(note: string): string {
  return note
    .split(',')
    .map((key) => SupportChangeAreaEnum.safeParse(key))
    .flatMap((parsed) => (parsed.success ? [L_AREAS[parsed.data]] : []))
    .join(', ');
}

function closeReason(value: string | null): string {
  switch (value) {
    case 'not_paying':
    case 'owner_asked':
    case 'duplicate':
    case 'not_real':
    case 'other':
      return A.close.reasons[value];
    default:
      return '';
  }
}

export function Activity({ entries }: { entries: readonly ShopActivity[] }) {
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">{P.noActivity}</p>;
  // Shops A (T132): the ReUI Timeline the member history uses, newest first, one dot colour per actor.
  return (
    <Timeline defaultValue={entries.length} className="gap-0">
      {entries.map((a, index) => (
        <TimelineItem
          key={a.id}
          step={index + 1}
          className="group-orientation-vertical/timeline:not-last:pb-4"
        >
          <TimelineHeader className="flex items-center gap-2.5">
            <TimelineSeparator />
            <TimelineIndicator
              aria-hidden="true"
              className={cn(
                'size-3 border-none',
                a.by === 'admin'
                  ? 'bg-primary'
                  : a.by === 'owner'
                    ? 'bg-success'
                    : 'bg-muted-foreground',
              )}
            />
            <TimelineDate className="mb-0 text-xs text-muted-foreground tabular-nums">
              {A.activity.by[a.by]} · {formatManila(a.at, 'long')}
            </TimelineDate>
          </TimelineHeader>
          <TimelineContent className="flex flex-col gap-0.5 text-sm">
            <span className="font-medium text-wrap text-foreground">{activityLine(a)}</span>
            {a.events.length > 0 ? (
              <span className="text-xs text-muted-foreground">
                {A.activity.meta(a.events.map((e) => A.tracking.names[e]).join(', '))}
              </span>
            ) : null}
          </TimelineContent>
        </TimelineItem>
      ))}
    </Timeline>
  );
}
