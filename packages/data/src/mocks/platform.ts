// The mock back end for Super Admin, sign-up and going live (decisions T88 to T92): same names, inputs,
// outputs and error codes as docs/api.md "Super Admin" and "Sign-up and going live". Loaded on first use, so
// the storefront never carries it. The 5 demo shops share their plan book with owner Settings, so an approval
// here shows on the owner's Plan at once; 15 lighter shops and 6 leads fill the lists.
import {
  AdminLeadSchema,
  EMAIL_DAILY_LIMIT,
  AdminPaymentListSchema,
  AdminShopDetailSchema,
  AdminShopListSchema,
  AdminTodaySchema,
  ChangeShopLinkInputSchema,
  CloseShopInputSchema,
  CreateClientInputSchema,
  DEMO_SHOPS,
  DeleteShopInputSchema,
  ExtendDaysInputSchema,
  NotYetInputSchema,
  OwnerOnboardingSchema,
  PlatformSetupSchema,
  SetupQrConfirmInputSchema,
  SetupQrUploadInputSchema,
  UploadResultSchema,
  ConfirmUploadResultSchema,
  STARTER_STORAGE_BYTES,
  RecordPlanPaymentInputSchema,
  RegisterShopInputSchema,
  ReviewPlanPaymentInputSchema,
  SetOfflineSalesInputSchema,
  SetShopLinkInputSchema,
  SetShopPlanInputSchema,
  SHOP_LINK_WAIT_DAYS,
  SHOP_OLD_LINKS_MAX,
  isShopSlug,
  isReservedShopSlug,
  type ShopLink,
  SetTestShopInputSchema,
  TestPlanInputSchema,
  SetTrackingInputSchema,
  SignupLeadInputSchema,
  StartSupportInputSchema,
  SUPPORT_MINUTES,
  SupportSessionSchema,
  TrackingSummarySchema,
  TrackInputSchema,
  UNDO_APPROVAL_MS,
  UndoApprovalInputSchema,
  VoidPlanPaymentInputSchema,
  addDays,
  adminFlags,
  adminNeedShopIds,
  adminNeeds,
  canAskToGoLive,
  extendPlan,
  lastMonths,
  manilaDate,
  manilaToDate,
  maskPhone,
  metaEventId,
  noOwnerName,
  planCoversUntil,
  planGraceUntil,
  planManualReminderStage,
  planReminderText,
  planStatus,
  planWithoutPayment,
  setupDoneCount,
  trialEndsFrom,
  type AdminFlag,
  AdminInboxSchema,
  type AdminInbox,
  type AdminInboxRow,
  type AdminLead,
  type AdminNeed,
  type AdminPayment,
  type AdminShopDetail,
  type AdminShopFilter,
  type AdminShopRow,
  type CloseReason,
  type ErrorCode,
  type OnboardingStep,
  type OwnerOnboarding,
  type PlanMove,
  type OwnerStep,
  type PlanPayment,
  type PlanStatus,
  type ShopActivity,
  type ShopKind,
  type ShopStage,
  type SignupSource,
  type SupportSession,
  type TrackEvent,
  type TrackEventName,
  type TrackStatus,
  type TrackVia,
  AdminOfflineDevicesSchema,
  offlineDeviceAlarm,
  type AdminOfflineDevice,
} from '@smartapp/core';
import type { OnboardingAdapter, PlatformAdapter } from '../adapters/types';
import {
  approvedDays,
  isProState,
  moveBill,
  newShopPlan,
  paymentFacts,
  planView,
  setDates,
  setTier,
  showProState,
  type BillingLine,
  type ShopPlan,
} from './plan-book';
import type { MockScenario } from './scenario-state';
import { mulberry32 } from './rng';
import { setMockOwnerPassword } from './owner-auth';
import type { PlatformSetupState } from './platform-setup';

const DAY = 86_400_000;
const SAMPLE_EMAILS_TODAY = 14;
const HOUR = 3_600_000;
const MB = 1024 * 1024;

export interface ShopFacts {
  steps: OnboardingStep[];
  orders7d: number;
  members: number;
  lastActiveAt: string | null;
}

export interface OwnerFacts {
  name: string | null;
  city: string;
  hasPassword: boolean;
  facebook: boolean;
}

export interface PlatformMockDeps {
  run: <T>(area: 'platform', fn: () => T) => Promise<T>;
  fail: (code: ErrorCode, status?: number, fieldErrors?: Record<string, string[]>) => never;
  now: () => Date;
  seed: number;
  scenario: () => MockScenario;
  setup: PlatformSetupState;
  ownerShop: () => Promise<string>;
  ownerClaims: () => Promise<{
    email: string;
    fullName?: string | undefined;
    demoShop?: string | undefined;
  } | null>;
  book: (slug: string) => Promise<ShopPlan>;
  billingLine: BillingLine;
  storageUsed: (slug: string) => Promise<number>;
  shopFacts: (slug: string) => ShopFacts;
  // What the signed-in owner has given since sign up (T249).
  ownerFacts: (slug: string) => Promise<OwnerFacts>;
  support: { get: () => SupportSession | null; set: (s: SupportSession | null) => void };
}

interface PShop {
  id: string;
  slug: string;
  name: string;
  kind: ShopKind;
  city: string;
  // null until the owner types it (T249).
  ownerName: string | null;
  hasPassword: boolean;
  ownerEmail: string;
  ownerPhone: string;
  stage: ShopStage;
  priceMonthly: number;
  createdAt: string;
  askedAt: string | null;
  liveAt: string | null;
  closedAt: string | null;
  closesOn: string | null;
  closeReason: CloseReason | null;
  source: SignupSource;
  facebookPage: string | null;
  // Saved in Settings since; it wins over the one from sign up, as in the API.
  hasFacebook?: boolean;
  // The colour picked at sign-up (T108); the Editor starts from it.
  brandColor?: string | null;
  storageUsedBytes: number;
  orders7d: number;
  members: number;
  lastActiveAt: string | null;
  steps: OnboardingStep[];
  activity: ShopActivity[];
  remindedAt: string | null;
  demo: boolean;
  // A shop the founder marks as a test: nothing goes to Meta and it stays out of Today (T118 Q7).
  isTest: boolean;
  // Offline New order (T177): only a test or sample shop, like the database CHECK.
  offlineSales: boolean;
  // The links it had before, newest first, and when the owner last changed it while live (T263).
  oldSlugs: string[];
  linkChangedAt: string | null;
  book: ShopPlan;
}

// What one approval changed, so Undo approval can put it back within 10 minutes (T118 Q4).
interface UndoState {
  paymentId: string;
  until: string;
  amount: number;
  note: string | null;
  paidUntil: string | null;
  trialEndsAt: string | null;
  lineId: string;
  eventIds: string[];
}

interface PaymentMeta {
  reviewedAt: string | null;
  recorded: boolean;
  note: string | null;
}

// ---------- the lighter shops (owners, cities and ads are made up) ----------

interface LightStory {
  name: string;
  kind: ShopKind;
  city: string;
  owner: string;
  // Signed up with only a shop name and type (T249): no owner name, city or password yet.
  bare?: boolean;
  stage: ShopStage;
  // Days since sign-up.
  age: number;
  // Go-live steps done (setting up only).
  done?: number;
  // live: 'trial' days left, or paid until in days (negative = late).
  trialLeft?: number;
  paidDays?: number;
  months?: number;
  pending?: { months: 1 | 3 | 6; method: 'gcash' | 'maya'; hoursAgo: number };
  campaign: string | null;
  channel: SignupSource['channel'];
  storageMb: number;
  orders7d: number;
  members: number;
  quietDays?: number;
  fb?: string;
}

const LIGHT: LightStory[] = [
  {
    name: 'Bahay Kubo Silog',
    kind: 'food',
    city: 'Quezon City',
    owner: 'Maricel Santos',
    stage: 'setting_up',
    age: 4,
    done: 2,
    campaign: 'nov-launch-food',
    channel: 'facebook_ad',
    storageMb: 3,
    orders7d: 0,
    members: 0,
  },
  {
    name: 'Lutong Bahay ni Aling Nena',
    kind: 'food',
    city: 'Pasig',
    owner: 'Nena Cruz',
    bare: true,
    stage: 'setting_up',
    age: 1,
    done: 1,
    campaign: 'nov-launch-food',
    channel: 'facebook_ad',
    storageMb: 1,
    orders7d: 0,
    members: 0,
  },
  {
    name: 'Ukay Finds PH',
    kind: 'retail',
    city: 'Baguio',
    owner: 'Jerome Abad',
    stage: 'setting_up',
    age: 2,
    done: 4,
    campaign: null,
    channel: 'direct',
    storageMb: 22,
    orders7d: 0,
    members: 0,
  },
  {
    name: 'Mang Tomas Lechon',
    kind: 'food',
    city: 'Marikina',
    owner: 'Tomas Garcia',
    stage: 'asked',
    age: 3,
    done: 4,
    campaign: 'nov-launch-food',
    channel: 'facebook_ad',
    storageMb: 18,
    orders7d: 0,
    members: 0,
    fb: 'facebook.com/mangtomaslechon',
  },
  {
    name: 'Pinoy Pet Supplies',
    kind: 'retail',
    city: 'Antipolo',
    owner: 'Liza Mendoza',
    stage: 'asked',
    age: 2,
    done: 4,
    campaign: 'retail-oct',
    channel: 'facebook_ad',
    storageMb: 31,
    orders7d: 0,
    members: 0,
  },
  {
    name: 'Sizzling Kanto',
    kind: 'food',
    city: 'Caloocan',
    owner: 'Ryan dela Cruz',
    stage: 'live',
    age: 15,
    trialLeft: 2,
    campaign: 'nov-launch-food',
    channel: 'facebook_ad',
    storageMb: 44,
    orders7d: 38,
    members: 21,
  },
  {
    name: 'Kakanin ni Lola',
    kind: 'food',
    city: 'Bulacan',
    owner: 'Rosa Bautista',
    stage: 'live',
    age: 8,
    trialLeft: 9,
    campaign: 'stamp-card-video',
    channel: 'facebook_ad',
    storageMb: 12,
    orders7d: 14,
    members: 9,
    pending: { months: 6, method: 'gcash', hoursAgo: 5 },
  },
  {
    name: 'Mga Halaman Co.',
    kind: 'retail',
    city: 'Tagaytay',
    owner: 'Carlo Ramos',
    stage: 'live',
    age: 6,
    trialLeft: 11,
    campaign: null,
    channel: 'link',
    storageMb: 64,
    orders7d: 6,
    members: 3,
  },
  {
    name: 'Brew Brothers Coffee',
    kind: 'food',
    city: 'Makati',
    owner: 'Miguel Tan',
    stage: 'live',
    age: 70,
    paidDays: 21,
    months: 2,
    campaign: 'stamp-card-video',
    channel: 'facebook_ad',
    storageMb: 151,
    orders7d: 112,
    members: 86,
  },
  {
    name: 'Tindahan ni Aling Baby',
    kind: 'retail',
    city: 'Cavite',
    owner: 'Baby Navarro',
    stage: 'live',
    age: 48,
    paidDays: 12,
    months: 1,
    campaign: null,
    channel: 'direct',
    storageMb: 47,
    orders7d: 29,
    members: 18,
  },
  {
    name: 'Island Grill',
    kind: 'food',
    city: 'Iloilo',
    owner: 'Jun Villareal',
    stage: 'live',
    age: 105,
    paidDays: 75,
    months: 1,
    campaign: 'retail-oct',
    channel: 'facebook_ad',
    storageMb: 412,
    orders7d: 64,
    members: 140,
  },
  {
    name: 'Sari-Sari Express',
    kind: 'retail',
    city: 'Davao',
    owner: 'Grace Lim',
    stage: 'live',
    age: 40,
    paidDays: 3,
    months: 1,
    campaign: 'retail-oct',
    channel: 'facebook_ad',
    storageMb: 39,
    orders7d: 22,
    members: 12,
    pending: { months: 1, method: 'maya', hoursAgo: 2 },
  },
  {
    name: 'Hotdog sa Kanto',
    kind: 'food',
    city: 'Manila',
    owner: 'Ed Pascual',
    stage: 'live',
    age: 52,
    paidDays: -4,
    months: 1,
    campaign: 'nov-launch-food',
    channel: 'facebook_ad',
    storageMb: 28,
    orders7d: 9,
    members: 7,
    quietDays: 2,
  },
  {
    name: 'Ate Joy Bakeshop',
    kind: 'food',
    city: 'Laguna',
    owner: 'Joy Aquino',
    stage: 'live',
    age: 60,
    paidDays: -12,
    months: 1,
    campaign: null,
    channel: 'link',
    storageMb: 33,
    orders7d: 0,
    members: 25,
    quietDays: 9,
  },
  {
    name: 'Retro Threads',
    kind: 'retail',
    city: 'Cebu City',
    owner: 'Paul Lim',
    stage: 'closed',
    age: 90,
    paidDays: -40,
    months: 1,
    campaign: null,
    channel: 'direct',
    storageMb: 20,
    orders7d: 0,
    members: 4,
    quietDays: 41,
  },
];

const LEADS: {
  name: string;
  phone: string;
  hoursAgo: number;
  campaign: string | null;
  channel: SignupSource['channel'];
  contacted?: boolean;
  // Since T249 a lead names the shop and not the owner; the older ones below have the owner's name only.
  shop?: { name: string; kind: ShopKind };
}[] = [
  {
    name: 'Arnel Domingo',
    shop: { name: 'Lugaw Republik', kind: 'food' },
    phone: '+639171234501',
    hoursAgo: 3,
    campaign: 'nov-launch-food',
    channel: 'facebook_ad',
  },
  {
    name: 'Cherry Velasco',
    shop: { name: 'Cherry Blooms Garden and Gifts', kind: 'retail' },
    phone: '+639181234502',
    hoursAgo: 20,
    campaign: 'stamp-card-video',
    channel: 'facebook_ad',
  },
  { name: 'Dennis Uy', phone: '+639201234503', hoursAgo: 30, campaign: null, channel: 'direct' },
  {
    name: 'Faye Robles',
    phone: '+639271234504',
    hoursAgo: 52,
    campaign: 'retail-oct',
    channel: 'facebook_ad',
    contacted: true,
  },
  {
    name: 'Gilbert Castro',
    phone: '+639391234505',
    hoursAgo: 75,
    campaign: 'nov-launch-food',
    channel: 'facebook_ad',
  },
  {
    name: 'Hazel Ocampo',
    phone: '+639451234506',
    hoursAgo: 140,
    campaign: null,
    channel: 'link',
    contacted: true,
  },
];

// What owners and Smart App PH wrote to each other: who, how many hours ago, the words, read or not.
const TALKS: { shop: string; lines: ['owner' | 'admin', number, string, boolean][] }[] = [
  {
    shop: 'Kakanin ni Lola',
    lines: [
      ['owner', 51, 'Hello po. If I pay 6 months today, until when is it?', true],
      ['admin', 50, 'Hi po! 6 months is ₱1,995 and you pay for 5 only. It adds 180 days.', true],
      ['owner', 26, 'Ok po, I will send it by GCash.', true],
    ],
  },
  {
    shop: 'Pinoy Pet Supplies',
    lines: [
      ['owner', 40, 'We finished all the steps po. Please check our shop.', true],
      ['owner', 3, 'Good morning po, can we go live today? We post at 10 AM.', false],
      ['owner', 2.9, 'Thank you po!', false],
    ],
  },
  {
    shop: 'Sizzling Kanto',
    lines: [
      ['admin', 30, 'Hi po! Your free trial ends in 2 days. Any question about the plan?', true],
      ['owner', 6, 'How do I pay po? Can I use Maya?', false],
    ],
  },
  {
    shop: 'Ukay Finds PH',
    lines: [
      ['owner', 28, 'How do I add sizes to my dresses?', true],
      ['admin', 27.5, 'Open Menu, then the dress, then Variants. Add Size with S, M and L.', true],
      ['owner', 27, 'It works now. Salamat po!', true],
    ],
  },
];

const STEP_NAMES = ['items', 'look', 'hours', 'payments'] as const;

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

const emailOf = (name: string) => `${slugOf(name).replace(/-/g, '.')}@example.com`;

export function createPlatformMock(deps: PlatformMockDeps) {
  const { run, now, setup } = deps;
  const fail: PlatformMockDeps['fail'] = deps.fail;
  const rng = mulberry32(deps.seed + 88);
  let seq = 0;
  const id = (prefix: string) => {
    seq += 1;
    return `${prefix}_${seq.toString(36)}${Math.floor(rng() * 1e6).toString(36)}`;
  };
  const ago = (ms: number) => new Date(now().getTime() - ms).toISOString();
  const ref = () => String(1_000_000_000_000 + Math.floor(rng() * 8_999_999_999_999));

  const shops = new Map<string, PShop>();
  const leads: (AdminLead & { convertedAt: string | null })[] = [];
  const meta = new Map<string, PaymentMeta>();
  const events: TrackEvent[] = [];
  const undos = new Map<string, UndoState>();
  // The dates each approval changed, for Undo and Void (T134, audit M4 and S16).
  const changed = new Map<
    string,
    { paidUntilBefore: string | null; trialEndsBefore: string | null; paidUntilAfter: string }
  >();
  // Money from shops deleted forever stays in Payments and the totals (T134, audit M2).
  const keptPayments: AdminPayment[] = [];
  let receipts = 0;
  const receiptNo = () => {
    receipts += 1;
    return `SA-${manilaDate(now()).slice(0, 4)}-${String(receipts).padStart(4, '0')}`;
  };
  // A payment calls off a planned close: the owner paid to keep the shop (T134, audit S4).
  const keepOpen = (s: PShop, at: string) => {
    if (s.closesOn === null || s.stage === 'closed') return;
    s.closesOn = null;
    s.closeReason = null;
    activity(s, 'close_cancelled', 'system', at);
  };
  const tracking = { sending: true, testMode: false };
  // Visits to the sign-up page in the last 30 days (from the PageView events the server sent).
  let visits = 412;
  // New accounts made in this browser, by email: the shop each one registered.
  const byEmail = new Map<string, string>();

  // T162 (audit M3): a reminder line names its stage and day, like the API's.
  function reminderOf(s: PShop, at: Date): string {
    const stage = planManualReminderStage(s.book, at);
    const end = s.book.paidUntil ?? (s.book.trialEndsAt ? manilaDate(s.book.trialEndsAt) : null);
    return planReminderText(stage, end);
  }

  function activity(
    s: PShop,
    kind: ShopActivity['kind'],
    by: ShopActivity['by'],
    at: string,
    extra: Partial<Omit<ShopActivity, 'id' | 'kind' | 'by' | 'at'>> = {},
  ): void {
    s.activity.push({
      id: id('act'),
      at,
      kind,
      by,
      amount: null,
      days: null,
      minutes: null,
      reason: null,
      note: null,
      events: [],
      ...extra,
    });
  }

  function track(
    name: TrackEventName,
    base: string,
    subject: string,
    at: string,
    via: TrackVia,
    value: number | null = null,
    shop: PShop | null = null,
    status: TrackStatus = 'sent',
  ): TrackEventName {
    // Same order as the API: test shop, then tracking off (T118 section 4.3).
    const problem = shop?.isTest ? 'test_shop' : !tracking.sending ? 'off' : null;
    events.push({
      id: id('ev'),
      name,
      eventId: metaEventId(name, base),
      at,
      via,
      status: problem ? 'skipped' : status,
      subject,
      value,
      problem,
      test: tracking.testMode,
    });
    return name;
  }

  function steps(done: number): OnboardingStep[] {
    return STEP_NAMES.map((step, i) => ({ step, done: i < done }));
  }

  // ---------- seed ----------

  async function seedDemo(): Promise<void> {
    const ownerSlug = await deps.ownerShop().catch(() => null);
    for (const [i, d] of DEMO_SHOPS.entries()) {
      const book = await deps.book(d.slug);
      const { plan } = deps.scenario();
      const shown = d.slug === ownerSlug && isProState(plan);
      if (shown)
        showProState(
          book,
          plan,
          { slug: d.slug, priceMonthly: setup.priceMonthly, bonus: setup.sixMonthBonus },
          now(),
          deps.billingLine,
        );
      const facts = deps.shopFacts(d.slug);
      const firstPay = [...book.history].sort((a, b) =>
        a.submittedAt.localeCompare(b.submittedAt),
      )[0];
      const liveAt = firstPay
        ? ago(now().getTime() - new Date(firstPay.submittedAt).getTime() + 14 * DAY)
        : ago(5 * DAY);
      const s: PShop = {
        id: `shop_${d.slug}`,
        slug: d.slug,
        name: d.name,
        kind: d.kind,
        city: d.city,
        ownerName: d.ownerName,
        hasPassword: true,
        ownerEmail: emailOf(d.ownerName),
        ownerPhone: `+63917555${String(1000 + i * 37).slice(0, 4)}`,
        stage: 'live',
        priceMonthly: setup.priceMonthly,
        createdAt: ago(new Date(now()).getTime() - new Date(liveAt).getTime() + 2 * DAY),
        askedAt: ago(new Date(now()).getTime() - new Date(liveAt).getTime() + 6 * HOUR),
        liveAt,
        closedAt: null,
        closesOn: null,
        closeReason: null,
        source: {
          channel: i % 2 === 0 ? 'facebook_ad' : 'direct',
          campaign: i % 2 === 0 ? 'nov-launch-food' : null,
        },
        facebookPage: null,
        storageUsedBytes: await deps.storageUsed(d.slug),
        orders7d: facts.orders7d,
        members: facts.members,
        lastActiveAt: facts.lastActiveAt ?? ago(2 * HOUR),
        steps: facts.steps,
        activity: [],
        remindedAt: null,
        demo: true,
        // Pro is open to test shops only until it is sold (T225).
        isTest: shown,
        // The first sample shop sells offline (T182), so Super Admin's Offline phones has rows to show.
        offlineSales: i === 0,
        oldSlugs: [],
        linkChangedAt: null,
        book,
      };
      activity(s, 'signed_up', 'owner', s.createdAt, { events: ['CompleteRegistration'] });
      activity(s, 'asked', 'owner', s.askedAt ?? s.createdAt, { events: ['SubmitApplication'] });
      activity(s, 'approved', 'admin', liveAt, { events: ['StartTrial'] });
      for (const p of book.history) {
        if (p.status === 'pending') {
          meta.set(p.id, { reviewedAt: null, recorded: false, note: null });
          activity(s, 'payment_sent', 'owner', p.submittedAt, { amount: p.amount });
          continue;
        }
        meta.set(p.id, {
          reviewedAt: new Date(new Date(p.submittedAt).getTime() + 3 * HOUR).toISOString(),
          recorded: false,
          note: null,
        });
        activity(s, 'payment_approved', 'admin', new Date(p.submittedAt).toISOString(), {
          amount: p.amount,
          events: ['Purchase'],
        });
      }
      // The dev switch ?mock=stage-setting-up or stage-asked puts the owner's own shop back before going live.
      const stage = deps.scenario().stage;
      if (d.slug === ownerSlug && stage !== 'live') {
        s.stage = stage;
        s.liveAt = null;
        s.askedAt = stage === 'asked' ? ago(3 * HOUR) : null;
        s.createdAt = ago(DAY);
        s.activity = s.activity.filter(
          (a) => a.kind === 'signed_up' || (stage === 'asked' && a.kind === 'asked'),
        );
      }
      shops.set(s.id, s);
    }
  }

  function seedLight(): void {
    const t = now().getTime();
    const today = manilaDate(now());
    for (const [i, l] of LIGHT.entries()) {
      const createdAt = ago(l.age * DAY + (i % 5) * HOUR);
      const liveAt = l.stage === 'live' || l.stage === 'closed' ? ago((l.age - 1) * DAY) : null;
      const book = newShopPlan();
      if (l.trialLeft !== undefined)
        book.trialEndsAt = new Date(t + l.trialLeft * DAY).toISOString();
      if (l.paidDays !== undefined) {
        book.paidUntil = addDays(today, l.paidDays);
        for (let m = 0; m < (l.months ?? 1); m++) {
          // Paid a day before the month it covers began, never later than yesterday.
          const at = new Date(
            Math.min(t - (30 * (m + 1) - l.paidDays + 1) * DAY, t - (m + 1) * DAY),
          ).toISOString();
          // A shop paid far ahead paid for 3 months at once.
          const span = l.paidDays > 30 && m === 0 ? 3 : 1;
          const p: PlanPayment = {
            id: `pay_${i}_${m}`,
            months: span,
            amount: setup.priceMonthly * span,
            method: m % 2 === 0 ? 'gcash' : 'maya',
            reference: ref(),
            status: 'approved',
            submittedAt: at,
            coversUntil: addDays(book.paidUntil, -30 * m),
            rejectReason: null,
            proofUrl: null,
            receiptNo: receiptNo(),
            voidReason: null,
            tier: 'starter',
            credit: 0,
            coversFrom: addDays(book.paidUntil, -30 * m - 30 * span),
          };
          book.history.push(p);
          // The dates its approval changed (T134), so a sample payment can be voided like a real one.
          changed.set(p.id, {
            paidUntilBefore: addDays(p.coversUntil, -30 * span),
            trialEndsBefore: null,
            paidUntilAfter: p.coversUntil,
          });
          meta.set(p.id, {
            reviewedAt: new Date(new Date(at).getTime() + 2 * HOUR).toISOString(),
            recorded: false,
            note: null,
          });
        }
      }
      if (liveAt) book.thread.push(deps.billingLine('system', 'live', liveAt));
      for (const p of [...book.history].reverse()) {
        book.thread.push(
          deps.billingLine('owner', 'payment', p.submittedAt, { paymentId: p.id }),
          deps.billingLine('admin', 'approved', meta.get(p.id)?.reviewedAt ?? p.submittedAt, {
            paymentId: p.id,
          }),
        );
      }
      if (l.pending) {
        const amount =
          (l.pending.months === 6 && setup.sixMonthBonus ? 5 : l.pending.months) *
          setup.priceMonthly;
        const at = ago(l.pending.hoursAgo * HOUR);
        const p: PlanPayment = {
          id: `pay_${i}_p`,
          months: l.pending.months,
          amount,
          method: l.pending.method,
          reference: ref(),
          status: 'pending',
          submittedAt: at,
          coversUntil: planCoversUntil(book.paidUntil, l.pending.months, now(), book.trialEndsAt),
          rejectReason: null,
          proofUrl: null,
          receiptNo: null,
          voidReason: null,
          tier: 'starter',
          credit: 0,
          coversFrom: null,
        };
        book.history.push(p);
        meta.set(p.id, { reviewedAt: null, recorded: false, note: null });
        book.thread.push(deps.billingLine('owner', 'payment', at, { paymentId: p.id }));
      }
      if (l.paidDays !== undefined && l.paidDays < 0 && l.stage === 'live') {
        book.thread.push(deps.billingLine('admin', 'reminder', ago(2 * DAY)));
      }
      const s: PShop = {
        id: `shop_l${i}`,
        slug: slugOf(l.name),
        name: l.name,
        kind: l.kind,
        city: l.bare ? '' : l.city,
        ownerName: l.bare ? null : l.owner,
        hasPassword: !l.bare,
        ownerEmail: emailOf(l.owner),
        ownerPhone: `+639${String(170_000_000 + i * 7_654_321).slice(0, 9)}`,
        stage: l.stage,
        priceMonthly: setup.priceMonthly,
        createdAt,
        askedAt: l.stage === 'setting_up' ? null : ago((l.age - 0.5) * DAY),
        liveAt,
        closedAt: l.stage === 'closed' ? ago(30 * DAY) : null,
        closesOn: null,
        closeReason: l.stage === 'closed' ? 'not_paying' : null,
        source: { channel: l.channel, campaign: l.campaign },
        facebookPage: l.fb ?? null,
        storageUsedBytes: l.storageMb * MB,
        orders7d: l.orders7d,
        members: l.members,
        lastActiveAt: ago(((l.quietDays ?? 0) + rng() * 0.5) * DAY),
        steps: steps(l.done ?? 4),
        activity: [],
        remindedAt: l.paidDays !== undefined && l.paidDays < 0 ? ago(2 * DAY) : null,
        demo: false,
        isTest: false,
        offlineSales: false,
        oldSlugs: [],
        linkChangedAt: null,
        book,
      };
      activity(s, 'signed_up', 'owner', createdAt, {
        events: l.channel === 'facebook_ad' ? ['CompleteRegistration'] : [],
      });
      if (s.askedAt) activity(s, 'asked', 'owner', s.askedAt, { events: ['SubmitApplication'] });
      if (liveAt) activity(s, 'approved', 'admin', liveAt, { events: ['StartTrial'] });
      for (const p of book.history) {
        if (p.status === 'approved')
          activity(s, 'payment_approved', 'admin', meta.get(p.id)?.reviewedAt ?? p.submittedAt, {
            amount: p.amount,
            events: ['Purchase'],
          });
        else
          activity(s, 'payment_sent', 'owner', p.submittedAt, {
            amount: p.amount,
            events: ['AddPaymentInfo'],
          });
      }
      if (s.remindedAt) activity(s, 'reminder', 'admin', s.remindedAt);
      if (s.closedAt) activity(s, 'closed', 'admin', s.closedAt, { reason: 'not_paying' });
      shops.set(s.id, s);
    }
  }

  /** A few talks about the plan, so Messages has something to read; everything older is already read. */
  function seedTalks(): void {
    for (const s of shops.values()) {
      const pending = pendingOf(s)?.id;
      for (const m of s.book.thread)
        if (m.from === 'owner' && m.paymentId !== pending) m.seenAt ??= m.at;
      const talk = TALKS.find((t) => t.shop === s.name);
      if (!talk) continue;
      for (const [from, hoursAgo, text, read] of talk.lines) {
        const at = ago(hoursAgo * HOUR);
        s.book.thread.push(deps.billingLine(from, 'note', at, { text, seenAt: read ? at : null }));
      }
      s.book.thread.sort((a, b) => a.at.localeCompare(b.at));
    }
  }

  function seedLeads(): void {
    for (const [i, l] of LEADS.entries()) {
      leads.push({
        id: `lead_${i}`,
        fullName: l.shop ? noOwnerName : l.name,
        named: !l.shop,
        shopName: l.shop?.name ?? null,
        shopKind: l.shop?.kind ?? null,
        email: emailOf(l.name),
        phone: l.phone,
        createdAt: ago(l.hoursAgo * HOUR),
        source: { channel: l.channel, campaign: l.campaign },
        contactedAt: l.contacted ? ago((l.hoursAgo - 4) * HOUR) : null,
        convertedAt: null,
      });
    }
  }

  // The event log: what each lead and shop sent to Meta in the last 7 days, newest first on the screen.
  function seedEvents(): void {
    const weekAgo = now().getTime() - 7 * DAY;
    const within = (at: string) => new Date(at).getTime() >= weekAgo;
    for (let i = 0; i < 18; i++) {
      const at = ago((i * 9 + rng() * 6) * HOUR);
      track('PageView', `seed${i}`, maskPhone(''), at, i % 3 === 0 ? 'browser' : 'browser_server');
    }
    for (const l of leads) {
      if (within(l.createdAt))
        track('Lead', l.id, maskPhone(l.phone), l.createdAt, 'browser_server');
    }
    for (const s of shops.values()) {
      if (s.demo) continue;
      for (const a of s.activity) {
        if (!within(a.at)) continue;
        for (const name of a.events) {
          const via: TrackVia = name === 'CompleteRegistration' ? 'browser_server' : 'server';
          track(name, `${s.id}:${a.id}`, s.name, a.at, via, a.amount);
        }
      }
    }
    // Two that Meta did not take (a timeout), so Retry has something to do.
    const failed = events
      .filter((e) => e.name === 'Purchase' || e.name === 'StartTrial')
      .slice(0, 2);
    for (const e of failed) {
      e.status = 'failed';
      e.problem = 'timeout';
    }
  }

  let ready: Promise<void> | null = null;
  const init = () =>
    (ready ??= (async () => {
      await seedDemo();
      seedLight();
      seedTalks();
      seedLeads();
      seedEvents();
    })());

  // ---------- reading ----------

  function statusOf(s: PShop): PlanStatus | null {
    if (s.stage !== 'live') return null;
    return planStatus(
      {
        trialEndsAt: s.book.trialEndsAt,
        paidUntil: s.book.paidUntil,
        pendingSentAt: pendingOf(s)?.submittedAt ?? null,
      },
      now(),
    );
  }

  function pendingOf(s: PShop): PlanPayment | null {
    return s.book.history.find((p) => p.status === 'pending') ?? null;
  }

  function ownerStepsOf(s: PShop): OwnerStep[] {
    return [
      { step: 'name', done: s.ownerName !== null },
      { step: 'city', done: s.city !== '' },
      { step: 'password', done: s.hasPassword },
    ];
  }

  function lastPaymentOf(s: PShop): AdminShopRow['lastPayment'] {
    const [last] = s.book.history
      .filter((p) => p.status === 'approved')
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    return last
      ? { amount: last.amount, months: last.months, at: last.submittedAt, tier: last.tier }
      : null;
  }

  const unseenOf = (s: PShop) =>
    s.book.thread.filter((m) => m.from === 'owner' && m.seenAt === null).length;

  /** Shops whose owner wrote and nobody here has read it (T253), like the API's. */
  function unreadChats(): Map<string, { count: number; at: string }> {
    const out = new Map<string, { count: number; at: string }>();
    for (const s of shops.values()) {
      const count = unseenOf(s);
      const last = s.book.thread.at(-1);
      if (count > 0 && last) out.set(s.id, { count, at: last.at });
    }
    return out;
  }

  function inbox(): AdminInbox {
    const rows = [...shops.values()].flatMap((s): AdminInboxRow[] => {
      const thread = [...s.book.thread].sort((a, b) => a.at.localeCompare(b.at));
      const last = thread.at(-1);
      if (!last || !thread.some((m) => m.from !== 'system')) return [];
      return [
        {
          shopId: s.id,
          shopName: s.name,
          ownerName: s.ownerName ?? noOwnerName,
          isTest: s.isTest,
          last,
          payment: s.book.history.find((p) => p.id === last.paymentId) ?? null,
          unseen: unseenOf(s),
          waitingSince: pendingOf(s)?.submittedAt ?? null,
        },
      ];
    });
    return AdminInboxSchema.parse({
      rows: rows.sort((a, b) => b.last.at.localeCompare(a.last.at)),
      unread: rows.filter((r) => r.unseen > 0).length,
    });
  }

  function rowOf(s: PShop): AdminShopRow {
    if (s.demo) {
      const facts = deps.shopFacts(s.slug);
      s.steps = facts.steps;
      s.orders7d = facts.orders7d;
      s.members = facts.members;
    }
    const view = planView(s.book, s.priceMonthly, now());
    const end = s.book.paidUntil ?? (s.book.trialEndsAt ? manilaDate(s.book.trialEndsAt) : null);
    const flags: AdminFlag[] = adminFlags(
      {
        stage: s.stage,
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt,
        storageUsedBytes: s.storageUsedBytes,
        storageLimitBytes: STARTER_STORAGE_BYTES,
      },
      now(),
    );
    return {
      id: s.id,
      slug: s.slug,
      name: s.name,
      kind: s.kind,
      city: s.city,
      ownerName: s.ownerName ?? noOwnerName,
      ownerEmail: s.ownerEmail,
      ownerPhone: s.ownerPhone,
      stage: s.stage,
      planStatus: statusOf(s),
      trialEndsAt: s.book.trialEndsAt,
      paidUntil: s.book.paidUntil,
      graceUntil: planGraceUntil(end, pendingOf(s)?.submittedAt ?? null),
      planTier: view.tier,
      planNext: view.next,
      payFor: view.payFor,
      priceMonthly: view.priceMonthly,
      storageUsedBytes: s.storageUsedBytes,
      storageLimitBytes: STARTER_STORAGE_BYTES,
      orders7d: s.orders7d,
      members: s.members,
      lastActiveAt: s.lastActiveAt,
      createdAt: s.createdAt,
      askedAt: s.askedAt,
      liveAt: s.liveAt,
      closedAt: s.closedAt,
      closesOn: s.closesOn,
      source: s.source,
      flags,
      pending: pendingOf(s),
      setupDone: setupDoneCount(s.steps),
      ownerSetupDone: ownerStepsOf(s).filter((o) => o.done).length,
      hasDemoData: s.demo,
      lastPayment: lastPaymentOf(s),
      isTest: s.isTest,
    };
  }

  /** What moving this Starter shop to Pro costs today, or null when it can't move (T225). */
  function moveOf(s: PShop): PlanMove | null {
    const { tier } = planView(s.book, s.priceMonthly, now());
    if (s.stage !== 'live' || tier !== 'starter' || pendingOf(s)) return null;
    return moveBill(s.book, s.priceMonthly, setup.sixMonthBonus, now());
  }

  /** A waiting payment for the move to Pro, or any waiting payment (T225): both count the same unused days. */
  function waitingFor(s: PShop, what: 'any' | 'move'): boolean {
    const p = pendingOf(s);
    if (!p) return false;
    const { tier } = planView(s.book, s.priceMonthly, now());
    return what === 'any' || (p.tier !== 'starter' && tier === 'starter');
  }

  function detailOf(s: PShop): AdminShopDetail {
    return AdminShopDetailSchema.parse({
      ...rowOf(s),
      facebookPage: s.facebookPage,
      steps: s.steps,
      ownerSteps: ownerStepsOf(s),
      closeReason: s.closeReason,
      payments: [...s.book.history].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
      thread: s.book.thread,
      activity: [...s.activity].sort((a, b) => b.at.localeCompare(a.at)),
      remindedAt: s.remindedAt,
      undo: undoOf(s),
      move: moveOf(s),
      // Sample data is never live money: the Test tools card shows on any live test shop (T140).
      testTools: s.isTest && s.stage === 'live',
      offlineSales: s.offlineSales,
      oldSlugs: [...s.oldSlugs],
    });
  }

  // Phones a sample shop turned on (T182). Turning the shop's switch off turns its phones off for good.
  const phonesOff = new Set<string>();
  function samplePhones(s: PShop): AdminOfflineDevice[] {
    const t = now().getTime();
    const at = (ms: number) => new Date(t - ms).toISOString();
    const base = {
      shopId: s.id,
      shopName: s.name,
      isTest: s.isTest,
      installed: true,
      build: 'sample',
    };
    return [
      {
        ...base,
        id: '7e57da7a-0000-4000-8000-00000000000a',
        label: 'A',
        name: 'Counter phone',
        persisted: true,
        armedAt: at(9 * DAY),
        lastSeenAt: at(12 * 60_000),
        lastQueued: 0,
        lastNeedsCheck: 1,
        lastQuarantined: 0,
        lastOldestAt: null,
      },
      {
        ...base,
        id: '7e57da7a-0000-4000-8000-00000000000b',
        label: 'B',
        name: 'Kitchen tablet',
        persisted: false,
        armedAt: at(6 * DAY),
        lastSeenAt: at(30 * HOUR),
        lastQueued: 3,
        lastNeedsCheck: 0,
        lastQuarantined: 0,
        lastOldestAt: at(31 * HOUR),
      },
    ];
  }

  function undoOf(s: PShop): { paymentId: string; until: string } | null {
    const u = undos.get(s.id);
    if (!u || new Date(u.until).getTime() <= now().getTime()) return null;
    return { paymentId: u.paymentId, until: u.until };
  }

  function matches(
    r: AdminShopRow,
    filter: AdminShopFilter,
    needing: ReadonlySet<string>,
  ): boolean {
    switch (filter) {
      case 'needs_you':
        return needing.has(r.id);
      case 'leads':
        return false;
      case 'setting_up':
        return r.stage === 'setting_up' || r.stage === 'asked';
      case 'trial':
      case 'active':
      case 'due':
      case 'overdue':
      case 'paused':
        return r.stage === 'live' && r.planStatus === filter;
      case 'late':
        return (
          r.stage === 'live' &&
          (r.planStatus === 'due' || r.planStatus === 'overdue' || r.planStatus === 'paused')
        );
      case 'closed':
        return r.stage === 'closed';
      case 'all':
        return true;
    }
  }

  function shopById(shopId: string): PShop {
    const s = shops.get(shopId);
    if (!s) fail('not_found', 404);
    return s;
  }

  function openLeads() {
    return leads.filter((l) => l.convertedAt === null);
  }

  function adminPayments(includeTest = true): AdminPayment[] {
    const out: AdminPayment[] = [];
    for (const s of shops.values()) {
      if (s.isTest && !includeTest) continue;
      for (const p of s.book.history) {
        const m = meta.get(p.id) ?? { reviewedAt: null, recorded: false, note: null };
        out.push({ ...p, shopId: s.id, shopName: s.name, ...m, isTest: s.isTest });
      }
    }
    out.push(...keptPayments);
    return out.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  function monthTotal(): number {
    const month = manilaDate(now()).slice(0, 7);
    return adminPayments(false)
      .filter(
        (p) =>
          p.status === 'approved' && p.reviewedAt && manilaDate(p.reviewedAt).slice(0, 7) === month,
      )
      .reduce((sum, p) => sum + p.amount, 0);
  }

  function isPaying(r: AdminShopRow): boolean {
    return !r.isTest && r.stage === 'live' && r.paidUntil !== null && r.planStatus !== 'paused';
  }

  // One rule with the API (core adminNeeds). The mock's sample shops stay in, because their owner Settings
  // shares the plan book (a payment sent there shows here).
  function needs(rows: AdminShopRow[]): AdminNeed[] {
    return adminNeeds(rows, {
      now: now(),
      failedEvents: events.filter((e) => e.status === 'failed').length,
      deleteRequests: new Map(),
      skipDemo: false,
      unread: unreadChats(),
    });
  }

  function byAd() {
    const map = new Map<
      string | null,
      { leads: number; signedUp: number; live: number; paying: number; money: number }
    >();
    const get = (c: string | null) => {
      let v = map.get(c);
      if (!v) {
        v = { leads: 0, signedUp: 0, live: 0, paying: 0, money: 0 };
        map.set(c, v);
      }
      return v;
    };
    for (const l of leads) get(l.source.campaign).leads += 1;
    for (const s of shops.values()) {
      if (s.demo || s.isTest) continue;
      const r = rowOf(s);
      const v = get(s.source.campaign);
      v.leads += 1;
      v.signedUp += 1;
      if (r.liveAt) v.live += 1;
      if (s.book.history.some((p) => p.status === 'approved')) v.paying += 1;
      v.money += s.book.history
        .filter((p) => p.status === 'approved')
        .reduce((sum, p) => sum + p.amount, 0);
    }
    return [...map.entries()]
      .map(([campaign, v]) => ({ campaign, ...v }))
      .sort((a, b) => (a.campaign === null ? 1 : b.campaign === null ? -1 : b.leads - a.leads));
  }

  // Leads, sign-ups and first approved payments per Manila day, the last 30 days (Tracking B).
  function daily() {
    const today = manilaDate(now());
    return Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)).map((day) => {
      const real = [...shops.values()].filter((s) => !s.demo && !s.isTest);
      const signedUp = real.filter((s) => manilaDate(s.createdAt) === day).length;
      return {
        day,
        leads: Math.max(leads.filter((l) => manilaDate(l.createdAt) === day).length, signedUp),
        signedUp,
        paying: real.filter((s) => {
          const first = adminPayments()
            .filter((p) => p.shopId === s.id && p.status === 'approved' && p.reviewedAt)
            .map((p) => p.reviewedAt ?? '')
            .sort()[0];
          return first !== undefined && manilaDate(first) === day;
        }).length,
      };
    });
  }

  function trackingSummary() {
    const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
    return TrackingSummarySchema.parse({
      connected: true,
      sending: tracking.sending,
      testMode: tracking.testMode,
      testCodeSet: true,
      lastEventAt: sorted.find((e) => e.status === 'sent')?.at ?? null,
      byAd: byAd(),
      daily: daily(),
      events: sorted.slice(0, 60),
      failed: events.filter((e) => e.status === 'failed').length,
    });
  }

  // ---------- the owner's own shop ----------

  /** The owner's shop with what they saved in Settings since (their name, city and password). */
  async function ownersShop(): Promise<PShop> {
    const s = await findOwnersShop();
    const facts = await deps.ownerFacts(await deps.ownerShop());
    s.ownerName = facts.name ?? s.ownerName;
    s.city = facts.city || s.city;
    s.hasPassword = s.hasPassword || facts.hasPassword;
    s.hasFacebook = facts.facebook;
    return s;
  }

  async function findOwnersShop(): Promise<PShop> {
    await init();
    const claims = await deps.ownerClaims().catch(() => null);
    const made = claims ? byEmail.get(claims.email) : undefined;
    if (made) {
      const s = shops.get(made);
      if (s) return s;
    }
    const slug = await deps.ownerShop();
    const s = [...shops.values()].find((x) => x.slug === slug);
    if (!s) fail('not_found', 404);
    return s;
  }

  // The shop's link (T263), by the same rules as private.change_shop_link.
  function slugFree(slug: string): boolean {
    return (
      isShopSlug(slug) &&
      !isReservedShopSlug(slug) &&
      ![...shops.values()].some((s) => s.slug === slug || s.oldSlugs.includes(slug))
    );
  }

  function linkOf(s: PShop): ShopLink {
    const from = s.linkChangedAt
      ? new Date(new Date(s.linkChangedAt).getTime() + SHOP_LINK_WAIT_DAYS * DAY)
      : null;
    return {
      slug: s.slug,
      oldSlugs: [...s.oldSlugs],
      changeFrom: s.liveAt && from && from > now() ? from.toISOString() : null,
      wentLive: s.liveAt !== null,
      fixed: s.demo,
    };
  }

  function changeLink(s: PShop, slug: string, by: 'owner' | 'admin'): void {
    if (s.slug === slug) return;
    if (s.demo) fail('not_allowed', 409);
    const ownOld = s.oldSlugs.includes(slug);
    if (!ownOld && !slugFree(slug)) fail('slug_taken', 409);
    if (by === 'owner') {
      if (linkOf(s).changeFrom) fail('link_wait', 409);
      if (!ownOld && s.oldSlugs.length >= SHOP_OLD_LINKS_MAX) fail('link_full', 409);
    }
    const at = now().toISOString();
    activity(s, 'link_changed', by, at, { note: `${s.slug} → ${slug}` });
    s.oldSlugs = [s.slug, ...s.oldSlugs.filter((old) => old !== slug)];
    s.slug = slug;
    if (by === 'owner' && s.liveAt) s.linkChangedAt = at;
  }

  function onboardingOf(s: PShop): OwnerOnboarding {
    if (s.demo) s.steps = deps.shopFacts(s.slug).steps;
    return OwnerOnboardingSchema.parse({
      stage: s.stage,
      askedAt: s.askedAt,
      liveAt: s.liveAt,
      steps: s.steps,
      ownerSteps: ownerStepsOf(s),
      facebook: s.hasFacebook === true || s.facebookPage !== null,
      helpedNow: deps.support.get()?.shopId === s.id,
    });
  }

  const onboarding: OnboardingAdapter = {
    getPlanOffer: async () => {
      await init();
      return { trialDays: setup.trialDays };
    },
    saveSignupLead: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = SignupLeadInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        if ([...shops.values()].some((s) => s.ownerEmail === d.email))
          fail('email_taken', 409, { email: ['taken'] });
        const at = now().toISOString();
        const existing = leads.find((l) => l.email === d.email && l.convertedAt === null);
        const lead = existing ?? {
          id: id('lead'),
          fullName: d.fullName ?? noOwnerName,
          named: d.fullName !== null,
          shopName: d.shopName,
          shopKind: d.shopKind,
          email: d.email,
          phone: d.phone,
          createdAt: at,
          source: d.source,
          contactedAt: null,
          convertedAt: null,
        };
        // An empty try never wipes a name or shop we have (T249).
        if (d.fullName) Object.assign(lead, { fullName: d.fullName, named: true });
        lead.shopName = d.shopName ?? lead.shopName;
        lead.shopKind = d.shopKind ?? lead.shopKind;
        lead.phone = d.phone;
        // Next again, or starting over: the same lead, and no second Lead for Meta (T132).
        if (existing) return { leadId: lead.id, isNew: false };
        leads.push(lead);
        // A corrected email: saved, but this sign up's Lead already went (T249).
        if (d.leadSent) return { leadId: lead.id, isNew: false };
        // The browser sent its Lead with the same id; Meta keeps one (T90).
        events.push({
          id: id('ev'),
          name: 'Lead',
          eventId: d.eventId,
          at,
          via: 'browser_server',
          status: tracking.sending ? 'sent' : 'skipped',
          subject: maskPhone(d.phone),
          value: null,
          problem: tracking.sending ? null : 'off',
          test: tracking.testMode,
        });
        return { leadId: lead.id, isNew: true };
      });
    },

    registerShop: async (input) => {
      await init();
      const claims = await deps.ownerClaims().catch(() => null);
      return run('platform', () => {
        if (!claims) fail('not_signed_in', 401);
        const parsed = RegisterShopInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        if (d.password) setMockOwnerPassword(claims.email, d.password);
        // The owner's open lead by email too, as the API does (T132).
        const lead =
          leads.find((l) => l.id === d.leadId) ??
          leads.find((l) => l.email === claims.email && l.convertedAt === null) ??
          null;
        const at = now().toISOString();
        if (lead) lead.convertedAt = at;
        const s: PShop = {
          id: id('shop'),
          slug: slugOf(d.shop.shopName) || id('shop'),
          name: d.shop.shopName,
          kind: d.shop.kind,
          city: d.shop.city,
          ownerName: (lead?.named ? lead.fullName : claims.fullName) ?? null,
          hasPassword: d.password !== null,
          ownerEmail: claims.email,
          ownerPhone: lead?.phone ?? '+639170000000',
          stage: 'setting_up',
          priceMonthly: setup.priceMonthly,
          createdAt: at,
          askedAt: null,
          liveAt: null,
          closedAt: null,
          closesOn: null,
          closeReason: null,
          source: lead?.source ?? { channel: 'direct', campaign: null },
          facebookPage: d.shop.facebookPage,
          brandColor: d.shop.brandColor,
          storageUsedBytes: 0,
          orders7d: 0,
          members: 0,
          lastActiveAt: at,
          steps: steps(0),
          activity: [],
          remindedAt: null,
          demo: false,
          isTest: false,
          offlineSales: false,
          oldSlugs: [],
          linkChangedAt: null,
          book: newShopPlan(),
        };
        events.push({
          id: id('ev'),
          name: 'CompleteRegistration',
          eventId: d.eventId,
          at,
          via: 'browser_server',
          status: tracking.sending ? 'sent' : 'skipped',
          subject: s.name,
          value: null,
          problem: tracking.sending ? null : 'off',
          test: tracking.testMode,
        });
        activity(s, 'signed_up', 'owner', at, { events: ['CompleteRegistration'] });
        shops.set(s.id, s);
        byEmail.set(claims.email, s.id);
        return onboardingOf(s);
      });
    },

    trackEvent: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = TrackInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        if (parsed.data.name === 'PageView') visits += 1;
        events.push({
          id: id('ev'),
          name: parsed.data.name,
          eventId: parsed.data.eventId,
          at: now().toISOString(),
          via: 'browser_server',
          status: tracking.sending ? 'sent' : 'skipped',
          subject: maskPhone(''),
          value: null,
          problem: tracking.sending ? null : 'off',
          test: tracking.testMode,
        });
        return { ok: true as const };
      });
    },

    getMyShop: async () => {
      await init();
      // Signed up here and no shop made yet: none, as the API says (T249). A sample owner has their sample shop.
      const claims = await deps.ownerClaims().catch(() => null);
      if (claims && !claims.demoShop && !byEmail.has(claims.email)) return null;
      const s = await ownersShop();
      return run('platform', () => ({
        id: s.id,
        slug: s.slug,
        name: s.name,
        kind: s.kind,
        stage: s.stage,
        isDemo: s.demo,
        plan: planView(s.book, s.priceMonthly, now()).tier,
      }));
    },

    getOnboarding: async () => {
      const s = await ownersShop();
      return run('platform', () => onboardingOf(s));
    },

    askToGoLive: async () => {
      const s = await ownersShop();
      return run('platform', () => {
        if (s.demo) s.steps = deps.shopFacts(s.slug).steps;
        if (!canAskToGoLive(s.stage, s.steps, ownerStepsOf(s))) fail('setup_incomplete', 409);
        const at = now().toISOString();
        s.stage = 'asked';
        s.askedAt = at;
        activity(s, 'asked', 'owner', at, {
          events: [track('SubmitApplication', s.id, s.name, at, 'server')],
        });
        return onboardingOf(s);
      });
    },

    getShopLink: async () => {
      const s = await ownersShop();
      return run('platform', () => linkOf(s));
    },

    isSlugFree: async ({ slug }) => {
      await init();
      return run('platform', () => slugFree(slug));
    },

    changeShopLink: async (input) => {
      const s = await ownersShop();
      return run('platform', () => {
        const parsed = ChangeShopLinkInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        changeLink(s, parsed.data.slug, 'owner');
        return linkOf(s);
      });
    },
  };

  // ---------- Super Admin ----------

  const platform: PlatformAdapter = {
    getAdminToday: async () => {
      await init();
      return run('platform', () => {
        const rows = [...shops.values()].map(rowOf);
        const since = now().getTime() - 30 * DAY;
        const recent = rows.filter(
          (r) => new Date(r.createdAt).getTime() >= since && !shops.get(r.id)?.demo && !r.isTest,
        );
        const recentLeads = leads.filter((l) => new Date(l.createdAt).getTime() >= since);
        return AdminTodaySchema.parse({
          needs: needs(rows),
          liveShops: rows.filter((r) => r.stage === 'live' && !r.isTest).length,
          payingShops: rows.filter(isPaying).length,
          collectedThisMonth: monthTotal(),
          moneyByMonth: lastMonths(now(), 6).map((month) => ({
            month,
            amount: adminPayments(false)
              .filter(
                (p) =>
                  p.status === 'approved' &&
                  p.reviewedAt &&
                  manilaDate(p.reviewedAt).slice(0, 7) === month,
              )
              .reduce((sum, p) => sum + p.amount, 0),
          })),
          monthlyRunRate: rows.filter(isPaying).reduce((sum, r) => sum + r.priceMonthly, 0),
          // A quiet sample day of login codes and plan emails (T139).
          emails: { sent: SAMPLE_EMAILS_TODAY, limit: EMAIL_DAILY_LIMIT },
          funnel: {
            visits,
            leads: recentLeads.length + recent.length,
            signedUp: recent.length,
            live: recent.filter((r) => r.liveAt !== null).length,
            paying: recent.filter((r) =>
              shops.get(r.id)?.book.history.some((p) => p.status === 'approved'),
            ).length,
          },
        });
      });
    },

    listAdminShops: async (input) => {
      await init();
      return run('platform', () => {
        const filter = input.filter;
        const q = (input.q ?? '').trim().toLowerCase();
        const every = [...shops.values()].map(rowOf);
        const rows = every.filter((r) => input.test === true || !r.isTest);
        const needing = adminNeedShopIds(needs(every));
        const counts = Object.fromEntries(
          (
            [
              'needs_you',
              'leads',
              'setting_up',
              'trial',
              'active',
              'due',
              'overdue',
              'paused',
              'late',
              'closed',
              'all',
            ] as const
          ).map((f) => [
            f,
            f === 'leads' ? openLeads().length : rows.filter((r) => matches(r, f, needing)).length,
          ]),
        );
        const digits = q.replace(/\D/g, '');
        const found = rows
          .filter((r) => matches(r, filter, needing))
          .filter(
            (r) =>
              q === '' ||
              r.name.toLowerCase().includes(q) ||
              r.ownerName.toLowerCase().includes(q) ||
              r.ownerEmail.includes(q) ||
              r.city.toLowerCase().includes(q) ||
              (digits.length >= 4 && (r.ownerPhone ?? '').replace(/^\+63/, '0').includes(digits)),
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return AdminShopListSchema.parse({ rows: found, counts });
      });
    },

    getAdminShop: async ({ shopId }) => {
      await init();
      return run('platform', () => detailOf(shopById(shopId)));
    },

    getAdminInbox: async () => {
      await init();
      return run('platform', () => inbox());
    },

    markBillingSeen: async ({ shopId }) => {
      await init();
      return run('platform', () => {
        const at = now().toISOString();
        for (const m of shopById(shopId).book.thread)
          if (m.from === 'owner' && m.seenAt === null) m.seenAt = at;
        return { ok: true as const };
      });
    },

    listLeads: async () => {
      await init();
      return run('platform', () =>
        openLeads()
          .map((l) => AdminLeadSchema.parse(l))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },

    markLeadContacted: async ({ leadId }) => {
      await init();
      return run('platform', () => {
        const lead = leads.find((l) => l.id === leadId);
        if (!lead) fail('not_found', 404);
        lead.contactedAt = now().toISOString();
        return AdminLeadSchema.parse(lead);
      });
    },

    approveGoLive: async ({ shopId }) => {
      await init();
      return run('platform', () => {
        const s = shopById(shopId);
        if (s.stage !== 'asked' && s.stage !== 'setting_up') fail('invalid_transition', 409);
        const at = now().toISOString();
        s.stage = 'live';
        s.liveAt = at;
        s.askedAt ??= at;
        // The trial starts now, not at sign-up (T89).
        if (!s.book.paidUntil) s.book.trialEndsAt = trialEndsFrom(now(), setup.trialDays);
        s.book.thread.push(deps.billingLine('system', 'live', at));
        activity(s, 'approved', 'admin', at, {
          events: [track('StartTrial', s.id, s.name, at, 'server', null, s)],
        });
        return detailOf(s);
      });
    },

    notYetGoLive: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = NotYetInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const s = shopById(parsed.data.shopId);
        if (s.stage !== 'asked') fail('invalid_transition', 409);
        const at = now().toISOString();
        s.stage = 'setting_up';
        s.book.thread.push(deps.billingLine('admin', 'not_yet', at, { text: parsed.data.text }));
        activity(s, 'not_yet', 'admin', at, { note: parsed.data.text });
        return detailOf(s);
      });
    },

    reviewPlanPayment: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = ReviewPlanPaymentInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        const s = shopById(d.shopId);
        const p = s.book.history.find((x) => x.id === d.paymentId);
        if (!p) fail('not_found', 404);
        if (p.status !== 'pending') fail('payment_not_pending', 409);
        const at = now().toISOString();
        const m = meta.get(p.id) ?? { reviewedAt: null, recorded: false, note: null };
        m.reviewedAt = at;
        meta.set(p.id, m);
        if (d.verdict === 'reject') {
          p.status = 'rejected';
          p.rejectReason = d.reason;
          s.book.thread.push(
            deps.billingLine('admin', 'rejected', at, { paymentId: p.id, reason: d.reason }),
          );
          activity(s, 'payment_rejected', 'admin', at, { amount: p.amount, reason: d.reason });
          return detailOf(s);
        }
        const first = !s.book.history.some((x) => x.status === 'approved');
        const undo: UndoState = {
          paymentId: p.id,
          until: new Date(now().getTime() + UNDO_APPROVAL_MS).toISOString(),
          amount: p.amount,
          note: m.note,
          paidUntil: s.book.paidUntil,
          trialEndsAt: s.book.trialEndsAt,
          lineId: '',
          eventIds: [],
        };
        if (d.amount !== null && d.amount !== p.amount) {
          if (!d.amountReason) fail('invalid_input', 400, { amountReason: ['required'] });
          p.amount = d.amount;
          m.note = d.amountReason;
        }
        p.status = 'approved';
        // T162 (audit M1): counts from the send day when it was sent before the pause, like the API.
        // Paying for Pro while on Starter is what moves the shop up (T225).
        const { moves, days } = approvedDays(s.book, p, now());
        p.coversFrom = days.from;
        p.coversUntil = days.until;
        p.receiptNo = receiptNo();
        changed.set(p.id, {
          paidUntilBefore: s.book.paidUntil,
          trialEndsBefore: s.book.trialEndsAt,
          paidUntilAfter: p.coversUntil,
        });
        s.book.paidUntil = p.coversUntil;
        s.book.trialEndsAt = null;
        if (moves) {
          s.book.tierBefore[p.id] = 'starter';
          setTier(s.book, p.tier);
        }
        keepOpen(s, at);
        const line = deps.billingLine('admin', 'approved', at, { paymentId: p.id, text: m.note });
        s.book.thread.push(line);
        undo.lineId = line.id;
        // The events carry the owner's send time and wait 10 minutes for Undo (T118 Q1, Q4).
        const before = events.length;
        const sent: TrackEventName[] = [];
        if (first)
          sent.push(
            track('Subscribe', p.id, s.name, p.submittedAt, 'server', p.amount, s, 'queued'),
          );
        sent.push(track('Purchase', p.id, s.name, p.submittedAt, 'server', p.amount, s, 'queued'));
        undo.eventIds = events.slice(before).map((e) => e.id);
        undos.set(s.id, undo);
        activity(s, 'payment_approved', 'admin', at, {
          amount: p.amount,
          note: m.note,
          events: sent,
        });
        if (moves) activity(s, 'moved_to_pro', 'admin', at);
        return detailOf(s);
      });
    },

    undoPlanApproval: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = UndoApprovalInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        const s = shopById(d.shopId);
        const u = undos.get(s.id);
        const p = s.book.history.find((x) => x.id === d.paymentId);
        if (!p) fail('not_found', 404);
        if (!u || u.paymentId !== p.id || new Date(u.until).getTime() <= now().getTime())
          fail('approval_undo_expired', 409);
        undos.delete(s.id);
        // Only this payment's days come off: extra days or another payment since stay (audit M4).
        const dates = changed.get(p.id);
        const next = dates
          ? planWithoutPayment(s.book, dates)
          : { paidUntil: u.paidUntil, trialEndsAt: u.trialEndsAt };
        changed.delete(p.id);
        p.status = 'pending';
        p.amount = u.amount;
        p.receiptNo = null;
        const before = s.book.tierBefore[p.id];
        setDates(s.book, next, p.tier === 'starter' ? 'starter' : 'pro', now());
        if (before) setTier(s.book, before);
        delete s.book.tierBefore[p.id];
        const { days } = approvedDays(s.book, p, now());
        p.coversFrom = days.from;
        p.coversUntil = days.until;
        s.book.thread = s.book.thread.filter((l) => l.id !== u.lineId);
        const m = meta.get(p.id);
        if (m) {
          m.reviewedAt = null;
          m.note = u.note;
        }
        // The waiting events go back to waiting: nothing reached Meta (T118 Q4).
        for (const e of events)
          if (u.eventIds.includes(e.id) && e.status === 'queued') e.status = 'waiting';
        activity(s, 'payment_undone', 'admin', now().toISOString(), { amount: p.amount });
        return detailOf(s);
      });
    },

    voidPlanPayment: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = VoidPlanPaymentInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        const s = shopById(d.shopId);
        const p = s.book.history.find((x) => x.id === d.paymentId);
        if (!p) fail('not_found', 404);
        const dates = changed.get(p.id);
        if (p.status !== 'approved' || !dates) fail('invalid_transition', 409);
        // Its unused days already came off a later move to Pro: that payment is voided first (T225).
        if (
          s.book.history.some(
            (x) =>
              x.id !== p.id &&
              x.status === 'approved' &&
              x.credit > 0 &&
              x.submittedAt >= p.submittedAt,
          )
        )
          fail('plan_void_newer', 409);
        const next = planWithoutPayment(s.book, dates);
        setDates(s.book, next, p.tier === 'starter' ? 'starter' : 'pro', now());
        p.status = 'voided';
        p.voidReason = d.reason;
        // The move goes back too, unless the shop paid for Pro again since.
        const before = s.book.tierBefore[p.id];
        if (
          before &&
          !s.book.history.some((x) => x.status === 'approved' && x.tier !== 'starter')
        ) {
          setTier(s.book, before);
          activity(s, 'back_to_starter', 'admin', now().toISOString(), {
            reason: 'payment_voided',
          });
        }
        undos.delete(s.id);
        for (const e of events)
          if (
            e.eventId.endsWith(p.id) &&
            (e.status === 'waiting' || e.status === 'queued' || e.status === 'failed')
          ) {
            e.status = 'skipped';
            e.problem = 'voided';
          }
        const at = now().toISOString();
        s.book.thread.push(
          deps.billingLine('admin', 'voided', at, { paymentId: p.id, text: d.reason }),
        );
        activity(s, 'payment_voided', 'admin', at, { amount: p.amount, note: d.reason });
        return detailOf(s);
      });
    },

    setTestShop: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = SetTestShopInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const s = shopById(parsed.data.shopId);
        s.isTest = parsed.data.isTest;
        s.book.proOpen = s.isTest;
        s.offlineSales = s.offlineSales && (s.isTest || s.demo);
        return detailOf(s);
      });
    },

    setOfflineSales: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = SetOfflineSalesInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const s = shopById(parsed.data.shopId);
        if (parsed.data.on && !s.isTest && !s.demo) fail('not_allowed', 409);
        s.offlineSales = parsed.data.on;
        if (!parsed.data.on) phonesOff.add(s.id);
        return detailOf(s);
      });
    },

    setShopLink: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = SetShopLinkInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const s = shopById(parsed.data.shopId);
        changeLink(s, parsed.data.slug, 'admin');
        return detailOf(s);
      });
    },

    testPlan: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = TestPlanInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const s = shopById(parsed.data.shopId);
        if (!s.isTest || s.stage !== 'live') fail('invalid_transition', 409);
        const t = now();
        const today = manilaDate(t);
        const setPlan = (trialEndsAt: string | null, paidUntil: string | null) => {
          s.book.trialEndsAt = trialEndsAt;
          s.book.paidUntil = paidUntil;
        };
        const addPayment = (at: Date) => {
          if (pendingOf(s)) fail('payment_not_pending', 409);
          const id = `${s.slug}-test-${s.book.history.length + 1}`;
          s.book.history.push({
            id,
            months: 1,
            amount: planView(s.book, s.priceMonthly, now()).priceMonthly,
            method: 'gcash',
            reference: `TEST${String(s.book.history.length + 1).padStart(6, '0')}`,
            status: 'pending',
            submittedAt: at.toISOString(),
            rejectReason: null,
            proofUrl: null,
            receiptNo: null,
            voidReason: null,
            ...paymentFacts(s.book, s.priceMonthly, 1, at, null),
          });
          s.book.thread.push(
            deps.billingLine('owner', 'payment', at.toISOString(), { paymentId: id }),
          );
        };
        switch (parsed.data.action) {
          case 'trial_ending':
            setPlan(new Date(t.getTime() + 2 * DAY).toISOString(), null);
            break;
          case 'due':
            setPlan(null, addDays(today, 3));
            break;
          case 'overdue':
            setPlan(null, addDays(today, -2));
            break;
          case 'grace_last':
            setPlan(null, addDays(today, -7));
            break;
          case 'paused':
            setPlan(null, addDays(today, -10));
            break;
          case 'held': {
            setPlan(null, addDays(today, -9));
            const sent = manilaToDate(addDays(today, -2), '12:00');
            const waiting = pendingOf(s);
            if (waiting) waiting.submittedAt = sent.toISOString();
            else addPayment(sent);
            break;
          }
          case 'paid':
            setPlan(null, addDays(today, 30));
            break;
          case 'payment':
            addPayment(t);
            break;
          case 'reminders':
            s.remindedAt = t.toISOString();
            s.book.thread.push(
              deps.billingLine('system', 'reminder', t.toISOString(), { text: reminderOf(s, t) }),
            );
            activity(s, 'reminder', 'system', t.toISOString(), { reason: reminderOf(s, t) });
            break;
        }
        return detailOf(s);
      });
    },

    recordPlanPayment: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = RecordPlanPaymentInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        const s = shopById(d.shopId);
        const clean = (r: string | null) => (r ?? '').replace(/[\s-]/g, '').toUpperCase();
        // Only a GCash or Maya number must be new; cash and bank may repeat a word (T134, audit S5).
        if (
          (d.method === 'gcash' || d.method === 'maya') &&
          [...shops.values()].some((x) =>
            x.book.history.some(
              (p) =>
                (p.method === 'gcash' || p.method === 'maya') &&
                clean(p.reference) === clean(d.reference) &&
                (p.status === 'pending' || p.status === 'approved'),
            ),
          )
        )
          fail('duplicate_reference', 409);
        const moves = d.move === true;
        if (moves && planView(s.book, s.priceMonthly, now()).tier !== 'starter')
          fail('plan_changed', 409);
        if (waitingFor(s, moves ? 'any' : 'move')) fail('plan_payment_waiting', 409);
        const move = moves ? moveBill(s.book, s.priceMonthly, setup.sixMonthBonus, now()) : null;
        const at = now().toISOString();
        const first = !s.book.history.some((x) => x.status === 'approved');
        const p: PlanPayment = {
          id: id('pay'),
          months: d.months,
          amount: d.amount,
          method: d.method,
          reference: d.reference,
          status: 'approved',
          submittedAt: at,
          rejectReason: null,
          proofUrl: null,
          receiptNo: receiptNo(),
          voidReason: null,
          ...paymentFacts(s.book, s.priceMonthly, d.months, now(), move),
        };
        s.book.history.push(p);
        meta.set(p.id, { reviewedAt: at, recorded: true, note: d.note });
        changed.set(p.id, {
          paidUntilBefore: s.book.paidUntil,
          trialEndsBefore: s.book.trialEndsAt,
          paidUntilAfter: p.coversUntil,
        });
        s.book.paidUntil = p.coversUntil;
        s.book.trialEndsAt = null;
        if (moves) {
          s.book.tierBefore[p.id] = 'starter';
          setTier(s.book, p.tier);
        }
        keepOpen(s, at);
        s.book.thread.push(
          deps.billingLine('admin', 'approved', at, { paymentId: p.id, text: d.note }),
        );
        // Money taken outside the app goes to Meta as "other", not as a website event (T90).
        const sent: TrackEventName[] = [];
        if (first) sent.push(track('Subscribe', p.id, s.name, at, 'server', p.amount, s));
        sent.push(track('Purchase', p.id, s.name, at, 'server', p.amount, s));
        activity(s, 'payment_recorded', 'admin', at, {
          amount: p.amount,
          note: d.note,
          events: sent,
        });
        if (moves) activity(s, 'moved_to_pro', 'admin', at);
        return detailOf(s);
      });
    },

    setShopPlan: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = SetShopPlanInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const s = shopById(parsed.data.shopId);
        const { tier } = parsed.data;
        if (s.stage === 'closed') fail('invalid_transition', 409);
        if (waitingFor(s, 'any')) fail('plan_payment_waiting', 409);
        const view = planView(s.book, s.priceMonthly, now());
        // Pro for a shop that planned to leave calls the plan off.
        if (view.tier !== tier || (tier === 'pro' && view.next)) {
          setTier(s.book, tier);
          activity(
            s,
            tier === 'starter' ? 'back_to_starter' : view.next ? 'kept_pro' : 'moved_to_pro',
            'admin',
            now().toISOString(),
          );
        }
        return detailOf(s);
      });
    },

    extendPlan: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = ExtendDaysInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        const s = shopById(d.shopId);
        if (s.stage !== 'live') fail('invalid_transition', 409);
        const next = extendPlan(s.book, d.days, now());
        setDates(s.book, next, 'extra', now());
        // A planned close moves with the extra days (audit S4).
        if (s.closesOn !== null)
          s.closesOn =
            next.paidUntil ?? (next.trialEndsAt ? manilaDate(next.trialEndsAt) : s.closesOn);
        const at = now().toISOString();
        s.book.thread.push(deps.billingLine('admin', 'extra_days', at, { days: d.days }));
        activity(s, 'extra_days', 'admin', at, { days: d.days, note: d.reason });
        return detailOf(s);
      });
    },

    sendPlanReminder: async ({ shopId }) => {
      await init();
      return run('platform', () => {
        const s = shopById(shopId);
        const at = now().toISOString();
        s.remindedAt = at;
        s.book.thread.push(
          deps.billingLine('admin', 'reminder', at, { text: reminderOf(s, now()) }),
        );
        activity(s, 'reminder', 'admin', at, { reason: reminderOf(s, now()) });
        return detailOf(s);
      });
    },

    sendOwnerCode: async ({ shopId }) => {
      await init();
      return run('platform', () => detailOf(shopById(shopId)));
    },

    sendBillingNote: async ({ shopId, text }) => {
      await init();
      return run('platform', () => {
        const s = shopById(shopId);
        const clean = text.trim();
        if (clean.length === 0 || clean.length > 300)
          fail('invalid_input', 400, { text: ['invalid'] });
        s.book.thread.push(deps.billingLine('admin', 'note', now().toISOString(), { text: clean }));
        return detailOf(s);
      });
    },

    closeShop: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = CloseShopInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        const s = shopById(d.shopId);
        if (s.stage === 'closed') fail('invalid_transition', 409);
        const at = now().toISOString();
        s.closeReason = d.reason;
        if (d.when === 'period_end' && s.book.paidUntil && s.book.paidUntil >= manilaDate(now())) {
          s.closesOn = s.book.paidUntil;
        } else {
          s.stage = 'closed';
          s.closedAt = at;
          s.closesOn = null;
        }
        activity(s, 'closed', 'admin', at, { reason: d.reason, note: d.note });
        return detailOf(s);
      });
    },

    reopenShop: async ({ shopId }) => {
      await init();
      return run('platform', () => {
        const s = shopById(shopId);
        const at = now().toISOString();
        // Only a closed shop, or one closing at period end (Cancel closing, audit S4 and S8).
        if (s.stage !== 'closed') {
          if (s.closesOn === null) fail('invalid_transition', 409);
          s.closesOn = null;
          s.closeReason = null;
          activity(s, 'close_cancelled', 'admin', at);
          return detailOf(s);
        }
        s.stage = s.liveAt ? 'live' : 'setting_up';
        s.closedAt = null;
        s.closesOn = null;
        s.closeReason = null;
        activity(s, 'reopened', 'admin', at);
        return detailOf(s);
      });
    },

    deleteShop: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = DeleteShopInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const s = shopById(parsed.data.shopId);
        if (s.stage !== 'closed' || s.demo) fail('invalid_transition', 409);
        if (parsed.data.confirmName.trim().toLowerCase() !== s.name.toLowerCase())
          fail('name_mismatch', 400, { confirmName: ['mismatch'] });
        // The money it paid stays, under its name (audit M2); a test shop leaves nothing.
        if (!s.isTest)
          for (const p of s.book.history)
            if (p.status === 'approved' || p.status === 'voided') {
              const m = meta.get(p.id) ?? { reviewedAt: null, recorded: false, note: null };
              keptPayments.push({
                ...p,
                proofUrl: null,
                shopId: null,
                shopName: s.name,
                ...m,
                isTest: false,
              });
            }
        shops.delete(s.id);
        return { ok: true as const };
      });
    },

    createClientShop: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = CreateClientInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const d = parsed.data;
        if ([...shops.values()].some((s) => s.ownerEmail === d.email))
          fail('email_taken', 409, { email: ['taken'] });
        const at = now().toISOString();
        const s: PShop = {
          id: id('shop'),
          slug: slugOf(d.shopName),
          name: d.shopName,
          kind: d.kind,
          city: d.city,
          ownerName: d.fullName,
          // The owner sets one with the emailed code.
          hasPassword: false,
          ownerEmail: d.email,
          ownerPhone: d.phone,
          stage: 'setting_up',
          priceMonthly: setup.priceMonthly,
          createdAt: at,
          askedAt: null,
          liveAt: null,
          closedAt: null,
          closesOn: null,
          closeReason: null,
          source: { channel: 'direct', campaign: null },
          facebookPage: null,
          storageUsedBytes: 0,
          orders7d: 0,
          members: 0,
          lastActiveAt: null,
          steps: steps(0),
          activity: [],
          remindedAt: null,
          demo: false,
          isTest: false,
          offlineSales: false,
          oldSlugs: [],
          linkChangedAt: null,
          book: newShopPlan(),
        };
        activity(s, 'created_by_admin', 'admin', at);
        shops.set(s.id, s);
        return detailOf(s);
      });
    },

    startSupport: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = StartSupportInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const s = shopById(parsed.data.shopId);
        // The mock can only open the 5 demo shops (the others have no menu or orders to show).
        if (!s.demo || s.stage === 'closed') fail('not_found', 404);
        const t = now();
        const session = SupportSessionSchema.parse({
          id: id('sup'),
          shopId: s.id,
          slug: s.slug,
          shopName: s.name,
          reason: parsed.data.reason,
          startedAt: t.toISOString(),
          endsAt: new Date(t.getTime() + SUPPORT_MINUTES * 60_000).toISOString(),
        });
        deps.support.set(session);
        s.book.thread.push(deps.billingLine('system', 'support', session.startedAt));
        activity(s, 'support', 'admin', session.startedAt, {
          minutes: SUPPORT_MINUTES,
          reason: parsed.data.reason,
        });
        return session;
      });
    },

    endSupport: async () => {
      await init();
      return run('platform', () => {
        const session = deps.support.get();
        if (session) {
          // The end line on the Activity tab (Part E); the mock does not track what changed.
          const t = now();
          const minutes = Math.max(
            1,
            Math.ceil((t.getTime() - new Date(session.startedAt).getTime()) / 60_000),
          );
          const s = shops.get(session.shopId);
          if (s)
            activity(s, 'support', 'admin', t.toISOString(), {
              minutes,
              reason: session.reason,
              note: '',
            });
        }
        deps.support.set(null);
        return { ok: true as const, changes: 0 };
      });
    },

    listAdminPayments: async ({ view }) => {
      await init();
      return run('platform', () => {
        const all = adminPayments();
        const toCheck = all.filter((p) => p.status === 'pending');
        return AdminPaymentListSchema.parse({
          rows: view === 'to_check' ? toCheck.reverse() : all,
          toCheck: toCheck.length,
          monthTotal: monthTotal(),
        });
      });
    },

    listOfflineDevices: async () => {
      await init();
      return run('platform', () => {
        const now0 = now();
        const rows = [...shops.values()]
          .filter((s) => s.offlineSales && !phonesOff.has(s.id))
          .flatMap(samplePhones);
        const rank = (d: AdminOfflineDevice) => {
          const alarm = offlineDeviceAlarm(d, now0);
          return alarm === 'not_seen' ? 0 : alarm === 'old_queue' ? 1 : 2;
        };
        rows.sort(
          (a, b) =>
            rank(a) - rank(b) ||
            (a.lastOldestAt ?? '9999').localeCompare(b.lastOldestAt ?? '9999') ||
            a.shopName.localeCompare(b.shopName) ||
            a.label.localeCompare(b.label),
        );
        return AdminOfflineDevicesSchema.parse({ rows });
      });
    },

    getTracking: async () => {
      await init();
      return run('platform', () => trackingSummary());
    },

    setTracking: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = SetTrackingInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        tracking.sending = parsed.data.sending;
        tracking.testMode = parsed.data.testMode;
        return trackingSummary();
      });
    },

    retryTrackEvents: async () => {
      await init();
      return run('platform', () => {
        for (const e of events) {
          if (e.status !== 'failed') continue;
          e.status = 'sent';
          e.problem = null;
        }
        return trackingSummary();
      });
    },

    sendTestEvent: async () => {
      await init();
      return run('platform', () => {
        const at = now().toISOString();
        events.push({
          id: id('ev'),
          name: 'PageView',
          eventId: metaEventId('PageView', id('test')),
          at,
          via: 'server',
          status: 'sent',
          subject: maskPhone(''),
          value: null,
          problem: null,
          test: true,
        });
        return trackingSummary();
      });
    },

    getPlatformSetup: async () => {
      await init();
      return run('platform', () => PlatformSetupSchema.parse(setup));
    },

    savePlatformSetup: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = PlatformSetupSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        // New shops sign up at the new price; shops already signed up keep theirs (T92).
        Object.assign(setup, parsed.data);
        return PlatformSetupSchema.parse(setup);
      });
    },

    // Sample data (T156): nothing leaves the phone; the Setup page shows its own copy of the photo.
    createSetupQrUpload: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = SetupQrUploadInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const path = `platform/qr/${parsed.data.method}-${crypto.randomUUID()}`;
        return UploadResultSchema.parse({ id: path, uploadUrl: `mock://upload/${path}`, path });
      });
    },

    confirmSetupQr: async (input) => {
      await init();
      return run('platform', () => {
        const parsed = SetupQrConfirmInputSchema.safeParse(input);
        if (!parsed.success) fail('not_found', 404);
        return ConfirmUploadResultSchema.parse({ ref: `mock://${parsed.data.path}`, bytes: 0 });
      });
    },
  };

  return { onboarding, platform };
}

export type PlatformMock = ReturnType<typeof createPlatformMock>;
