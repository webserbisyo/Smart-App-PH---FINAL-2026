import {
  formatManila,
  formatStorage,
  manilaDate,
  manilaToDate,
  maxDistanceKm,
  offlineWords,
  proWords,
  receiptWords,
  settingsWords,
  storageLevel,
  todayHoursText,
  type NotificationPrefs,
  type OwnerProfile,
  type OwnerSettings,
  type Plan,
  type StorageLevel,
  type StorageSummary,
} from '@smartapp/core';
import type { Appearance } from '@smartapp/core';
import type { SettingsSectionId } from './sections.js';

const S = settingsWords.status;

export type StatusTone = 'ok' | 'warning' | 'danger';
export interface SectionStatus {
  line: string;
  tone: StatusTone;
}

export interface StatusInputs {
  settings: OwnerSettings | undefined;
  profile: OwnerProfile | undefined;
  prefs: NotificationPrefs | undefined;
  plan: Plan | undefined;
  storage: StorageSummary | undefined;
  appearance: Appearance;
  shopLink: string;
  now: string;
}

/** "Sat 25 Oct" for a Manila calendar date. */
export function dayLabel(date: string): string {
  return formatManila(manilaToDate(date, '12:00'), 'date');
}

const LEVEL_TONE: Record<StorageLevel, StatusTone> = {
  ok: 'ok',
  high: 'ok',
  almost: 'warning',
  full: 'danger',
};

// T162: the plan's name comes first, so the line reads "Starter · paid until …".
const tierOf = (plan: Plan) => settingsWords.plan.tier[plan.name];

export function planStatusLine(plan: Plan): SectionStatus {
  // A payment we are still checking says so, like the Plan page's own badge (T195).
  if (plan.pending) return { line: S.plan.checking, tone: 'warning' };
  switch (plan.status) {
    case 'trial':
      return {
        line: S.plan.trial(
          tierOf(plan),
          plan.trialEndsAt ? formatManila(plan.trialEndsAt, 'date') : '',
        ),
        tone: 'ok',
      };
    case 'active':
      return {
        line: S.plan.active(tierOf(plan), plan.paidUntil ? dayLabel(plan.paidUntil) : ''),
        tone: 'ok',
      };
    case 'due':
      return {
        line: S.plan.due(tierOf(plan), plan.paidUntil ? dayLabel(plan.paidUntil) : ''),
        tone: 'warning',
      };
    case 'overdue':
      return {
        line: S.plan.overdue(plan.graceUntil ? dayLabel(plan.graceUntil) : ''),
        tone: 'danger',
      };
    case 'paused':
      return { line: S.plan.paused, tone: 'danger' };
  }
}

/** The one line under each section in the Settings list, from what is set now (decision T64). */
export function sectionStatus(id: SettingsSectionId, input: StatusInputs): SectionStatus | null {
  const { settings, profile, prefs, plan, storage } = input;
  switch (id) {
    case 'shop':
      return settings ? { line: S.shop(input.shopLink), tone: 'ok' } : null;
    case 'hours': {
      if (!settings) return null;
      const today = manilaDate(input.now);
      const text = todayHoursText(settings.hours, today);
      return { line: S.hoursOpen(`${settingsWords.hours.today} · ${text}`), tone: 'ok' };
    }
    case 'ordering': {
      if (!settings) return null;
      return { line: S.ordering(settings.ordering.rules.daysAhead), tone: 'ok' };
    }
    case 'delivery': {
      if (!settings) return null;
      if (!settings.ordering.orderTypes.includes('delivery'))
        return { line: S.deliveryOff, tone: 'ok' };
      const d = settings.delivery;
      return {
        line: S.delivery(d.distance.length > 0 ? String(maxDistanceKm(d)) : null, d.zones.length),
        tone: d.distance.length + d.zones.length === 0 ? 'warning' : 'ok',
      };
    }
    case 'payments': {
      if (!settings) return null;
      const list = settings.payments.payments;
      // Each way once: two banks are still Bank transfer.
      const ways = S.payments(new Set(list.map((p) => p.method)).size);
      const sample = list.some((p) => p.sample);
      return {
        line: sample ? `${S.sample} · ${ways}` : ways,
        tone: sample ? 'warning' : 'ok',
      };
    }
    case 'receipt':
      return { line: receiptWords.line, tone: 'ok' };
    case 'account':
      return profile
        ? {
            line: S.account(profile.name, settingsWords.account.appearance[input.appearance]),
            tone: 'ok',
          }
        : null;
    case 'notifications': {
      if (!prefs) return null;
      const on = [prefs.newOrder, prefs.paymentToCheck, prefs.storage, prefs.planPayment].filter(
        Boolean,
      ).length;
      return { line: S.notificationsOn(on), tone: 'ok' };
    }
    case 'devices':
      return { line: offlineWords.devices.sectionLine, tone: 'ok' };
    case 'app':
      return { line: S.app, tone: 'ok' };
    case 'plan':
      return plan ? planStatusLine(plan) : null;
    case 'pro':
      return plan
        ? {
            line: plan.next
              ? proWords.leaving.title(dayLabel(plan.next.from))
              : proWords.status[plan.name],
            tone: 'ok',
          }
        : null;
    case 'storage':
      return storage
        ? {
            line: S.storage(formatStorage(storage.usedBytes), formatStorage(storage.limitBytes)),
            tone: LEVEL_TONE[storageLevel(storage.usedBytes, storage.limitBytes)],
          }
        : null;
  }
}
