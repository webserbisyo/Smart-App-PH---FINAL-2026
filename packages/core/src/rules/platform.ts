// Super Admin, sign-up and Meta tracking rules (decisions T88 to T92). Shared by the mock and NestJS, so the
// shapes Meta receives are tested once. Hashing (SHA-256) happens in NestJS; these only normalise.
import type { PlanFeature, PlanTier, ShopStage, SignupChannel } from '../schemas/enums.js';
import type { AdminFlag, TrackEventName, TrackProblem } from '../schemas/owner-enums.js';
import type {
  AdminNeed,
  AdminShopRow,
  OnboardingStep,
  OwnerStep,
  SignupSource,
} from '../schemas/platform.js';
import { PLAN_GRACE_DAYS, planStatus } from './settings.js';
import { addDays, manilaDate } from './time.js';

const DAY = 86_400_000;

// ---------- emails and plans (T139) ----------

export interface PlanTierFacts {
  // The monthly price new shops on this plan start at (centavos). A shop keeps the price it signed up at.
  priceMonthly: number;
  // Only Starter is sold until Pro and Business are built (T136).
  sold: boolean;
  // What the plan adds beyond Starter.
  includes: readonly PlanFeature[];
}

/**
 * The plans (T136, T162). Starter is everything built today; what Pro and Business add is still open, so
 * they list only what is already decided (order emails, T139). A plan is never worked out from a price: a
 * promo or an older price is still Starter.
 */
export const PLAN_CATALOG: Record<PlanTier, PlanTierFacts> = {
  starter: { priceMonthly: 39_900, sold: true, includes: [] },
  pro: { priceMonthly: 99_900, sold: false, includes: ['order_emails'] },
  business: { priceMonthly: 299_900, sold: false, includes: ['order_emails'] },
};

export function planIncludes(tier: PlanTier, feature: PlanFeature): boolean {
  return PLAN_CATALOG[tier].includes.includes(feature);
}

/** Order emails to the owner (new order, payment to check) come with Pro and Business; Starter has push. */
export function orderEmailsIncluded(tier: PlanTier): boolean {
  return planIncludes(tier, 'order_emails');
}

/**
 * Resend's free plan: 100 emails a UTC day (it resets at 8 AM Manila), shared by every email we send, login
 * codes included. Super Admin warns at 80; at 95 the extras (order emails) stop so login codes keep room.
 */
export const EMAIL_DAILY_LIMIT = 100;
export const EMAIL_WARN_AT = 80;
export const EMAIL_EXTRAS_STOP_AT = 95;

export type EmailLevel = 'ok' | 'warn' | 'full';

export function emailLevel(sent: number): EmailLevel {
  if (sent >= EMAIL_DAILY_LIMIT) return 'full';
  return sent >= EMAIL_WARN_AT ? 'warn' : 'ok';
}

/** The UTC day Resend counts against, as YYYY-MM-DD. */
export function emailDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

// ---------- Meta's customer information shapes (developers.facebook.com, read 2026-11-13) ----------

/** em: trimmed and lowercase. */
export function metaEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** ph: digits only with the country code and no leading zero, +639171234567 → 639171234567. */
export function metaPhone(e164: string): string {
  return e164.replace(/\D/g, '').replace(/^0+/, '');
}

/** fn / ln: lowercase letters, no punctuation (accents kept, Meta reads UTF-8). */
export function metaName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** First and last name from one full name: the last word is the last name. */
export function metaNameParts(fullName: string): { fn: string; ln: string | null } {
  const parts = metaName(fullName).split(' ').filter(Boolean);
  if (parts.length <= 1) return { fn: parts[0] ?? '', ln: null };
  return { fn: parts.slice(0, -1).join(' '), ln: parts.at(-1) ?? null };
}

/** ct: lowercase, no punctuation, no spaces ("Las Piñas" → "laspiñas"). */
export function metaCity(city: string): string {
  return city
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}]/gu, '');
}

/** country: always sent, 2-letter lowercase. */
export const META_COUNTRY = 'ph';

/**
 * fbc from an ad's fbclid: fb.1.<the time it was FIRST seen, in ms>.<fbclid as given>. Keeping the first time
 * (not "now" on every event) is what Meta asks for.
 */
export function fbcFromClick(fbclid: string, firstSeenMs: number): string {
  return `fb.1.${Math.floor(firstSeenMs)}.${fbclid}`;
}

/** The click id inside an fbc value (the part after the third dot). */
export function fbclidOf(fbc: string): string | null {
  const parts = fbc.split('.');
  return parts.length >= 4 ? parts.slice(3).join('.') : null;
}

// The event ids the browser and the server share, so Meta counts each step once (T90).
const EVENT_ID_PREFIX: Record<TrackEventName, string> = {
  PageView: 'pv',
  Lead: 'lead',
  CompleteRegistration: 'reg',
  SubmitApplication: 'apply',
  StartTrial: 'trial',
  AddPaymentInfo: 'pay',
  Subscribe: 'sub',
  Purchase: 'buy',
  Contact: 'contact',
};

export function metaEventId(name: TrackEventName, id: string): string {
  return `${EVENT_ID_PREFIX[name]}:${id}`;
}

// Meta refuses a WHOLE request when any event in it is more than 7 days old (Server Event parameters,
// read 2026-11-25). We stop an hour short, and an older event is skipped, never sent with a moved time
// (the RSVP app's mistake F3): its true time stays the owner's action.
export const META_SEND_WINDOW_MS = 7 * DAY - 60 * 60_000;

/** Meta's event_time: the Unix seconds of when it really happened (never later than now). */
export function metaEventTime(at: Date | string, now: Date): number {
  return Math.floor(Math.min(new Date(at).getTime(), now.getTime()) / 1000);
}

/** True when Meta would refuse this event's time (past the 7-day window less an hour). */
export function metaTooOld(at: Date | string, now: Date): boolean {
  return now.getTime() - new Date(at).getTime() > META_SEND_WINDOW_MS;
}

/** Whole days left before an owner's payment is too old for Meta (Super Admin's "Meta counts N more days"). */
export function metaDaysLeft(sentAt: Date | string, now: Date): number {
  const left = new Date(sentAt).getTime() + META_SEND_WINDOW_MS - now.getTime();
  return left <= 0 ? 0 : Math.ceil(left / DAY);
}

// The 10 minutes an approval's Meta events wait, so Undo approval can take it back (T118 Q4).
export const UNDO_APPROVAL_MS = 10 * 60_000;

/**
 * Why an event must not go to Meta (T118 section 4.3), or null. One check for every place that writes an
 * event: the founder's own accounts, help mode, demo shops and shops marked as a test never send.
 */
export function trackingBlock(context: {
  // A Super Admin is the one signed in (the founder testing sign-up, or any admin route).
  adminCaller?: boolean;
  // The request runs in help mode (the founder acting as the owner).
  helpMode?: boolean;
  isDemo?: boolean;
  isTest?: boolean;
}): TrackProblem | null {
  if (context.adminCaller) return 'admin';
  if (context.helpMode) return 'help_mode';
  if (context.isDemo) return 'demo_shop';
  if (context.isTest) return 'test_shop';
  return null;
}

// ---------- plan reminders (T118 Q9) ----------

export const PLAN_REMINDER_STAGES = [
  'trial_3d',
  'trial_last',
  'due_7d',
  'end_day',
  'grace_3d',
  'grace_last',
  'paused',
] as const;
export type PlanReminderStage = (typeof PLAN_REMINDER_STAGES)[number];

/** The stage for a reminder sent by hand on any day (the email names the date, so it stays true). */
export function planManualReminderStage(
  book: { trialEndsAt: string | null; paidUntil: string | null },
  now: Date,
): PlanReminderStage {
  const due = planReminderStage(book, now);
  if (due) return due.stage;
  switch (planStatus(book, now)) {
    case 'trial':
      return 'trial_3d';
    case 'overdue':
      return 'grace_3d';
    case 'paused':
      return 'paused';
    default:
      return 'due_7d';
  }
}

/**
 * A Billing reminder line keeps its stage and end day in its text, "due_7d:2026-12-20" (T162, audit M3), so
 * the chat can say what the email said. A line from before T162 has no text and gets null.
 */
export function planReminderText(stage: PlanReminderStage, end: string | null): string {
  return end ? `${stage}:${end}` : stage;
}

export function planReminderOf(
  text: string | null | undefined,
): { stage: PlanReminderStage; end: string | null } | null {
  const [head, end] = (text ?? '').split(':');
  const stage = PLAN_REMINDER_STAGES.find((s) => s === head);
  if (!stage) return null;
  return { stage, end: end && /^\d{4}-\d{2}-\d{2}$/.test(end) ? end : null };
}

/**
 * The reminder a shop is owed on a Manila day, with the end day it is about (the dedupe key), or null.
 * Trial: 3 days before and on the last day. Paid plan: 7 days before, on the end day. Both: 3 days into the
 * grace, its last day ("pauses tomorrow", T140) and the day it pauses. A missed day is still sent the next day; an older one is not.
 */
export function planReminderStage(
  plan: { trialEndsAt: string | null; paidUntil: string | null },
  now: Date,
): { stage: PlanReminderStage; end: string } | null {
  const end = plan.paidUntil ?? (plan.trialEndsAt ? manilaDate(plan.trialEndsAt) : null);
  if (!end) return null;
  const trial = plan.paidUntil === null;
  const days: [PlanReminderStage, string][] = trial
    ? [
        ['trial_3d', addDays(end, -3)],
        ['trial_last', end],
      ]
    : [
        ['due_7d', addDays(end, -7)],
        ['end_day', end],
      ];
  days.push(
    ['grace_3d', addDays(end, 3)],
    ['grace_last', addDays(end, PLAN_GRACE_DAYS)],
    ['paused', addDays(end, PLAN_GRACE_DAYS + 1)],
  );
  const today = manilaDate(now);
  const yesterday = addDays(today, -1);
  let found: { stage: PlanReminderStage; end: string } | null = null;
  for (const [stage, day] of days) {
    if (day <= today && day >= yesterday) found = { stage, end };
  }
  return found;
}

// ---------- where a sign-up came from ----------

/**
 * The ad from the sign-up link: utm_campaign (or utm_content) names it; fbclid or utm_source=facebook says it
 * came from Meta. A link without either is "link" when it has a campaign, otherwise "direct".
 */
export function signupSourceOf(search: URLSearchParams): SignupSource {
  const campaign =
    (search.get('utm_campaign') ?? search.get('utm_content') ?? '').trim().slice(0, 100) || null;
  const src = (search.get('utm_source') ?? '').toLowerCase();
  const fromMeta =
    search.has('fbclid') || ['facebook', 'fb', 'instagram', 'ig', 'meta'].includes(src);
  const channel: SignupChannel = fromMeta ? 'facebook_ad' : campaign ? 'link' : 'direct';
  return { channel, campaign };
}

/** 0917 555 0142 → "0917 ••• 0142" for the tracking log: enough to tell people apart, not to call them. */
export function maskPhone(e164: string): string {
  const m = /^\+63(9\d{2})\d{3}(\d{4})$/.exec(e164);
  return m ? `0${m[1]} ••• ${m[2]}` : '•••';
}

// ---------- plan money (T92) ----------

/** What a payment of 1, 3 or 6 months costs; with the bonus on, 6 months cost 5. */
export function planAmount(months: number, priceMonthly: number, sixMonthBonus: boolean): number {
  const paid = sixMonthBonus && months === 6 ? 5 : months;
  return paid * priceMonthly;
}

// ---------- shops ----------

export const GO_LIVE_STEPS = ['items', 'look', 'hours', 'payments'] as const;

export function setupDoneCount(steps: readonly OnboardingStep[]): number {
  return steps.filter((s) => s.done).length;
}

/** The shop's 4 steps, and the owner's name, city and password that sign up no longer asks (T249). */
export function canAskToGoLive(
  stage: ShopStage,
  steps: readonly OnboardingStep[],
  ownerSteps: readonly OwnerStep[] = [],
): boolean {
  return stage === 'setting_up' && steps.every((s) => s.done) && ownerSteps.every((s) => s.done);
}

export const STUCK_SETUP_DAYS = 3;
export const SHOP_QUIET_DAYS = 7;
export const STORAGE_HIGH_SHARE = 0.8;

/** Small warnings on a shop row (T88): stuck in setup 3 days, quiet 7 days, storage from 80%. */
export function adminFlags(
  shop: {
    stage: ShopStage;
    createdAt: string;
    lastActiveAt: string | null;
    storageUsedBytes: number;
    storageLimitBytes: number;
  },
  now: Date,
): AdminFlag[] {
  const flags: AdminFlag[] = [];
  const ageDays = (now.getTime() - new Date(shop.createdAt).getTime()) / DAY;
  if (shop.stage === 'setting_up' && ageDays >= STUCK_SETUP_DAYS) flags.push('stuck_setup');
  if (
    shop.stage === 'live' &&
    shop.lastActiveAt !== null &&
    (now.getTime() - new Date(shop.lastActiveAt).getTime()) / DAY >= SHOP_QUIET_DAYS
  )
    flags.push('quiet');
  if (shop.storageUsedBytes >= shop.storageLimitBytes * STORAGE_HIGH_SHARE)
    flags.push('storage_high');
  return flags;
}

/** The day a trial that starts now ends, as an instant. */
export function trialEndsFrom(now: Date, trialDays: number): string {
  return new Date(now.getTime() + trialDays * DAY).toISOString();
}

/** Extra days for a shop (T88): on a trial they move the trial's end; otherwise the paid-until day. */
export function extendPlan(
  plan: { trialEndsAt: string | null; paidUntil: string | null },
  days: number,
  now: Date,
): { trialEndsAt: string | null; paidUntil: string | null } {
  if (plan.paidUntil === null && plan.trialEndsAt !== null) {
    const from = Math.max(new Date(plan.trialEndsAt).getTime(), now.getTime());
    return { trialEndsAt: new Date(from + days * DAY).toISOString(), paidUntil: null };
  }
  const today = manilaDate(now);
  const base = plan.paidUntil && plan.paidUntil >= today ? plan.paidUntil : today;
  return { trialEndsAt: plan.trialEndsAt, paidUntil: addDays(base, days) };
}

// ---------- Today's "Needs you" (T88, one rule since T134) ----------

// Most urgent first; within a kind, the oldest first.
export const ADMIN_NEED_ORDER = [
  'payment',
  'go_live',
  'message',
  'delete_request',
  'tracking_failed',
  'overdue',
  'paused',
  'trial_ending',
  'due',
  'storage',
  'stuck',
] as const;

const dayStart = (date: string) => new Date(`${date}T00:00:00+08:00`).toISOString();
const daysBetween = (from: string, to: string) =>
  Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY,
  );

/**
 * What needs the founder today (T88, audit M1 and F2 in T134). Today's list and the Shops "Needs you" chip
 * both come from here, so they always name the same shops. A plan's last day is its paid-until day, or the
 * trial's last day when it never paid, so a trial that ran out unpaid shows as late, then paused.
 * Test shops never ask for anything; `skipDemo` leaves the sample shops out too (the live API).
 */
export function adminNeeds(
  rows: readonly AdminShopRow[],
  context: {
    now: Date;
    failedEvents: number;
    // Shops whose owner asked to delete them from Settings, with when (newest request).
    deleteRequests: ReadonlyMap<string, string>;
    skipDemo: boolean;
    // Shops whose owner wrote and nobody here has read it yet (T253): how many lines, and the newest.
    unread?: ReadonlyMap<string, { count: number; at: string }> | undefined;
  },
): AdminNeed[] {
  const today = manilaDate(context.now);
  const at = context.now.toISOString();
  const out: AdminNeed[] = [];
  const base = {
    shopId: null,
    shopName: null,
    amount: null,
    months: null,
    count: null,
    until: null,
    campaign: null,
  };
  for (const r of rows) {
    if (r.isTest || (context.skipDemo && r.hasDemoData)) continue;
    const shop = { shopId: r.id, shopName: r.name };
    if (r.pending)
      out.push({
        ...base,
        ...shop,
        kind: 'payment',
        at: r.pending.submittedAt,
        amount: r.pending.amount,
        months: r.pending.months,
      });
    const wrote = context.unread?.get(r.id);
    // The payment itself is already on the list, so its own line is not a message too.
    if (wrote && !r.pending)
      out.push({ ...base, ...shop, kind: 'message', at: wrote.at, count: wrote.count });
    if (r.stage === 'asked')
      out.push({
        ...base,
        ...shop,
        kind: 'go_live',
        at: r.askedAt ?? r.createdAt,
        campaign: r.source.campaign,
      });
    const asked = context.deleteRequests.get(r.id);
    if (asked && r.stage !== 'closed')
      out.push({ ...base, ...shop, kind: 'delete_request', at: asked });
    if (r.stage !== 'live') {
      if (r.flags.includes('stuck_setup'))
        out.push({
          ...base,
          ...shop,
          kind: 'stuck',
          at: r.createdAt,
          count: Math.max(0, daysBetween(manilaDate(r.createdAt), today)),
        });
      continue;
    }
    const end = r.paidUntil ?? (r.trialEndsAt ? manilaDate(r.trialEndsAt) : null);
    // A waiting payment is already on the list as Payment (T162, audit S5).
    if (r.planStatus === 'overdue' && end && !r.pending)
      out.push({
        ...base,
        ...shop,
        kind: 'overdue',
        at: dayStart(end),
        count: Math.max(0, daysBetween(end, today)),
        until: r.graceUntil,
      });
    if (r.planStatus === 'paused' && end && !r.pending)
      out.push({
        ...base,
        ...shop,
        kind: 'paused',
        at: dayStart(end),
        count: Math.max(0, daysBetween(end, today)),
        until: null,
      });
    if (r.planStatus === 'trial' && r.trialEndsAt && !r.pending) {
      const left = daysBetween(today, manilaDate(r.trialEndsAt));
      if (left <= 3)
        out.push({
          ...base,
          ...shop,
          kind: 'trial_ending',
          at: r.trialEndsAt,
          count: Math.max(0, left),
          until: manilaDate(r.trialEndsAt),
        });
    }
    if (r.planStatus === 'due' && r.paidUntil && !r.pending)
      out.push({
        ...base,
        ...shop,
        kind: 'due',
        at: dayStart(r.paidUntil),
        count: Math.max(0, daysBetween(today, r.paidUntil)),
        until: r.paidUntil,
      });
    if (r.flags.includes('storage_high'))
      out.push({
        ...base,
        ...shop,
        kind: 'storage',
        at,
        count: Math.round((r.storageUsedBytes / r.storageLimitBytes) * 100),
      });
  }
  if (context.failedEvents > 0)
    out.push({ ...base, kind: 'tracking_failed', at, count: context.failedEvents });
  return out.sort(
    (a, b) =>
      ADMIN_NEED_ORDER.indexOf(a.kind) - ADMIN_NEED_ORDER.indexOf(b.kind) ||
      a.at.localeCompare(b.at),
  );
}

/** The shops Today names: the Shops list's "Needs you" chip (T134, audit F2). */
export function adminNeedShopIds(needs: readonly AdminNeed[]): Set<string> {
  return new Set(needs.flatMap((n) => (n.shopId ? [n.shopId] : [])));
}

// ---------- Undo and Void (T134, audit M4 and S16) ----------

/**
 * The shop's plan with one payment's days taken off. When nothing changed the dates since the payment,
 * they go back exactly as they were (a trial comes back too). Otherwise (extra days, another payment) only
 * this payment's days come off the paid-until day, and everything given after it stays.
 */
export function planWithoutPayment(
  current: { paidUntil: string | null; trialEndsAt: string | null },
  payment: {
    paidUntilBefore: string | null;
    trialEndsBefore: string | null;
    paidUntilAfter: string;
  },
): { paidUntil: string | null; trialEndsAt: string | null } {
  if (current.paidUntil === payment.paidUntilAfter)
    return { paidUntil: payment.paidUntilBefore, trialEndsAt: payment.trialEndsBefore };
  const from =
    payment.paidUntilBefore ??
    (payment.trialEndsBefore ? manilaDate(payment.trialEndsBefore) : null);
  if (current.paidUntil === null || from === null) return current;
  // A move to Pro can end sooner than the Starter days it used, so this may give days back (T225).
  const added = daysBetween(from, payment.paidUntilAfter);
  return { paidUntil: addDays(current.paidUntil, -added), trialEndsAt: current.trialEndsAt };
}
