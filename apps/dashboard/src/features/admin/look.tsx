import type * as React from 'react';
import {
  CircleAlertIcon,
  CircleSlashIcon,
  CircleCheckIcon,
  CirclePauseIcon,
  ClockIcon,
  FlaskConicalIcon,
  GiftIcon,
  HardDriveIcon,
  MoonIcon,
  HourglassIcon,
  RocketIcon,
  WrenchIcon,
  XCircleIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminPlanWords,
  adminWords,
  formatManila,
  letterTheme,
  manilaDate,
  offlineWords,
  settingsWords,
  type AdminFlag,
  type OfflineDeviceAlarm,
  type AdminShopRow,
  type PlanPayment,
  type PlanPaymentStatus,
  type PlanStatus,
  type ShopStage,
  type SignupSource,
} from '@smartapp/core';
import { Avatar, AvatarFallback } from '@smartapp/ui/components/avatar';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { AVATAR_BG } from '@smartapp/ui/compositions/avatar-theme';
import { cn } from 'cn';

const S = adminWords.shops;

/** "1 month", or "Pro, 1 month": Starter is what every shop pays for, so only another plan is named (T225). */
export function paidForText(p: { tier: PlanPayment['tier']; months: number }): string {
  const length = adminWords.payments.months(p.months);
  return p.tier === 'starter'
    ? length
    : adminPlanWords.payment(settingsWords.plan.tier[p.tier], length);
}

// ReUI Badge everywhere in Super Admin (T132): one variant per tone, icon + word + colour.
type Tone = NonNullable<React.ComponentProps<typeof Badge>['variant']>;

interface Look {
  icon: React.ReactNode;
  variant: Tone;
  label: string;
}

const STAGE_LOOK: Record<Exclude<ShopStage, 'live'>, Look> = {
  setting_up: {
    icon: <WrenchIcon />,
    variant: 'secondary',
    label: S.stage.setting_up,
  },
  asked: { icon: <RocketIcon />, variant: 'primary-light', label: S.stage.asked },
  closed: {
    icon: <XCircleIcon />,
    variant: 'secondary',
    label: S.stage.closed,
  },
};

const PLAN_LOOK: Record<PlanStatus, Look> = {
  trial: { icon: <GiftIcon />, variant: 'info-light', label: S.plan.trial },
  active: {
    icon: <CircleCheckIcon />,
    variant: 'success-light',
    label: S.plan.active,
  },
  due: { icon: <ClockIcon />, variant: 'warning-light', label: S.plan.due },
  overdue: {
    icon: <CircleAlertIcon />,
    variant: 'destructive-light',
    label: S.plan.overdue,
  },
  paused: {
    icon: <CirclePauseIcon />,
    variant: 'destructive-light',
    label: S.plan.paused,
  },
};

const PAYMENT_LOOK: Record<PlanPaymentStatus, Look> = {
  pending: {
    icon: <HourglassIcon />,
    variant: 'warning-light',
    label: adminWords.payments.status.pending,
  },
  approved: {
    icon: <CircleCheckIcon />,
    variant: 'success-light',
    label: adminWords.payments.status.approved,
  },
  rejected: {
    icon: <XCircleIcon />,
    variant: 'destructive-light',
    label: adminWords.payments.status.rejected,
  },
  voided: {
    icon: <XCircleIcon />,
    variant: 'secondary',
    label: adminWords.payments.status.voided,
  },
};

function LookBadge({ look, className }: { look: Look; className?: string | undefined }) {
  return (
    <Badge variant={look.variant} radius="full" className={cn('[&_svg]:size-3.5', className)}>
      {look.icon}
      {look.label}
    </Badge>
  );
}

/** Where a shop is: its stage before it is live, its plan once it is (icon + word + colour). */
export function ShopStateBadge({
  row,
  className,
}: {
  row: Pick<AdminShopRow, 'stage' | 'planStatus'>;
  className?: string | undefined;
}) {
  if (row.stage !== 'live') return <LookBadge look={STAGE_LOOK[row.stage]} className={className} />;
  return row.planStatus ? (
    <LookBadge look={PLAN_LOOK[row.planStatus]} className={className} />
  ) : null;
}

const FLAG_LOOK: Record<AdminFlag, Look> = {
  stuck_setup: {
    icon: <WrenchIcon />,
    variant: 'warning-light',
    label: S.flags.stuck_setup,
  },
  quiet: { icon: <MoonIcon />, variant: 'secondary', label: S.flags.quiet },
  storage_high: {
    icon: <HardDriveIcon />,
    variant: 'warning-light',
    label: S.flags.storage_high,
  },
};

/** A small warning on a shop (icon + word + colour). */
export function FlagBadge({ flag }: { flag: AdminFlag }) {
  return <LookBadge look={FLAG_LOOK[flag]} />;
}

/** The founder's own test shop (S4, U5): kept out of counts, Needs you and Meta. */
export function TestBadge({ className }: { className?: string | undefined }) {
  return (
    <LookBadge
      look={{ icon: <FlaskConicalIcon />, variant: 'invert-light', label: S.testBadge }}
      className={className}
    />
  );
}

export function PaymentBadge({ status }: { status: PlanPaymentStatus }) {
  return <LookBadge look={PAYMENT_LOOK[status]} />;
}

/** "3 h ago", "2 days ago". */
export function agoText(at: string | null, now: number): string {
  if (!at) return S.never;
  const minutes = Math.max(0, Math.round((now - new Date(at).getTime()) / 60_000));
  if (minutes < 1) return S.ago.now;
  if (minutes < 60) return S.ago.minutes(minutes);
  const hours = Math.round(minutes / 60);
  if (hours < 24) return S.ago.hours(hours);
  return S.ago.days(Math.round(hours / 24));
}

export function sourceText(source: SignupSource): string {
  if (source.channel === 'direct') return S.source.direct;
  return S.source[source.channel](source.campaign);
}

/** A Manila day with its year, "30 Jan 2027": paid months often end next year (T253). */
export function yearDay(day: string): string {
  return formatManila(new Date(`${day}T12:00:00+08:00`), 'full');
}

/** Whole days from today to a Manila day; below zero once it has passed. */
export function daysTo(day: string, now: number): number {
  const at = (d: string) => new Date(`${d}T00:00:00+08:00`).getTime();
  return Math.round((at(day) - at(manilaDate(new Date(now)))) / 86_400_000);
}

export interface PlanEnd {
  day: string;
  left: number;
  trial: boolean;
  tone: 'ok' | 'soon' | 'late';
}

/** When the days a shop has run out, paid or on trial; null before it is live. */
export function planEndOf(
  row: Pick<AdminShopRow, 'stage' | 'paidUntil' | 'trialEndsAt'>,
  now: number,
): PlanEnd | null {
  if (row.stage !== 'live') return null;
  const day = row.paidUntil ?? (row.trialEndsAt ? manilaDate(row.trialEndsAt) : null);
  if (!day) return null;
  const left = daysTo(day, now);
  return {
    day,
    left,
    trial: row.paidUntil === null,
    tone: left < 0 ? 'late' : left <= 7 ? 'soon' : 'ok',
  };
}

const LEFT_TONE = {
  ok: 'text-muted-foreground',
  soon: 'font-semibold text-warning-text',
  late: 'font-semibold text-destructive-text',
} as const;

/** "30 days left", amber in the last week, red once late. */
export function DaysLeft({ end, className }: { end: PlanEnd; className?: string | undefined }) {
  return (
    <span className={cn('text-xs tabular-nums', LEFT_TONE[end.tone], className)}>
      {adminDeskWords.left(end.left)}
    </span>
  );
}

/** A shop's round picture: its two letters on the colour its name always gets. */
export function ShopFace({
  name,
  size = 'lg',
  className,
}: {
  name: string;
  size?: 'default' | 'sm' | 'lg' | undefined;
  className?: string | undefined;
}) {
  return (
    <Avatar
      aria-hidden="true"
      size={size}
      className={cn('shrink-0', AVATAR_BG[letterTheme(name)], className)}
    >
      <AvatarFallback className="bg-transparent text-sm font-bold text-inherit">
        {initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Two letters for a shop or person. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1] ?? '') : '';
  return `${first.charAt(0)}${last.charAt(0) || first.charAt(1)}`.toUpperCase();
}

const O = offlineWords.admin;

/** An offline phone (T182): what needs a look first, else how many sales wait on it (icon + word + colour). */
export function OfflinePhoneBadge({
  alarm,
  queued,
}: {
  alarm: OfflineDeviceAlarm | null;
  queued: number;
}) {
  if (alarm === 'not_seen')
    return (
      <LookBadge
        look={{ icon: <CircleSlashIcon />, variant: 'destructive-light', label: O.alarm.not_seen }}
      />
    );
  if (alarm === 'old_queue')
    return (
      <LookBadge
        look={{ icon: <HourglassIcon />, variant: 'warning-light', label: O.alarm.old_queue }}
      />
    );
  if (queued > 0)
    return (
      <LookBadge look={{ icon: <ClockIcon />, variant: 'secondary', label: O.notSent(queued) }} />
    );
  return (
    <LookBadge look={{ icon: <CircleCheckIcon />, variant: 'success-light', label: O.allSent }} />
  );
}
