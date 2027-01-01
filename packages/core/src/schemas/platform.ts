// Super Admin, sign-up and Meta tracking (decisions T88 to T92). The founder's own area: every shop, lead,
// plan payment and tracking event in one place, so nothing needs SQL. Shops and payments here come from
// NestJS for the platform admin only; another person gets Not found (rule 12).
import { z } from 'zod';
import { ShopSlugSchema } from '../rules/slug.js';
import { NewPasswordSchema } from './auth.js';
import { ShopKindEnum } from './demo-shop.js';
import { CentavosSchema, IdSchema, IsoDateSchema, IsoDateTimeSchema } from './common.js';
import {
  PlanMonthsSchema,
  PlanPaidViaEnum,
  PlanPayMethodEnum,
  PlanStatusEnum,
  PlanTierEnum,
  ShopStageEnum,
  SignupChannelEnum,
} from './enums.js';
import {
  AdminFlagEnum,
  AdminNeedKindEnum,
  AdminPaymentViewEnum,
  AdminShopFilterEnum,
  BrowserTrackEventEnum,
  CloseReasonEnum,
  CloseWhenEnum,
  PlanRejectReasonEnum,
  ShopActivityKindEnum,
  SupportReasonEnum,
  TrackEventNameEnum,
  TrackProblemEnum,
  TrackStatusEnum,
  TrackViaEnum,
} from './owner-enums.js';
import {
  BillingMessageSchema,
  PlanMoveSchema,
  PlanNextSchema,
  PlanPaymentSchema,
  PlanPayToSchema,
} from './settings.js';

const NameSchema = z.string().trim().min(2).max(80);
const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
// A Philippine mobile, stored as +639XXXXXXXXX (rules/phone.ts makes it).
export const PhMobileSchema = z.string().regex(/^\+639\d{9}$/);
// Meta's browser and click ids, never hashed (T90): fb.<n>.<ms>.<value>.
const FbIdSchema = z
  .string()
  .regex(/^fb\.\d\.\d{10,14}\.[\w-]{1,500}$/)
  .nullable();

// ---------- where a sign-up came from ----------

export const SignupSourceSchema = z.object({
  channel: SignupChannelEnum,
  // utm_campaign, then utm_content: the ad's name as the founder typed it in Ads Manager.
  campaign: z.string().max(100).nullable(),
});
export type SignupSource = z.infer<typeof SignupSourceSchema>;

// ---------- sign-up (public) ----------

// "Where do we reach you?" (T89, T249). Saved as a lead the moment the person asks for the code, before any
// account exists. The owner's name comes later, so the shop says who this is.
export const SignupLeadInputSchema = z.object({
  fullName: NameSchema.nullable().default(null),
  email: EmailSchema,
  phone: PhMobileSchema,
  shopName: z.string().trim().min(2).max(60).nullable().default(null),
  shopKind: ShopKindEnum.nullable().default(null),
  // This sign-up already told Meta its Lead (T249): a corrected email is saved, never counted again.
  leadSent: z.boolean().default(false),
  // The terms and privacy notice were shown and accepted (version kept for the record).
  termsVersion: z.string().min(1).max(20),
  source: SignupSourceSchema,
  // The same id the browser pixel used, so Meta counts the Lead once (T90).
  eventId: z.string().min(8).max(80),
  fbp: FbIdSchema,
  fbc: FbIdSchema,
  pageUrl: z.url().max(500),
});
// What a page sends (what has a default may be left out), and what the API works with.
export type SignupLeadInput = z.input<typeof SignupLeadInputSchema>;
export type SignupLeadData = z.output<typeof SignupLeadInputSchema>;

export const SignupLeadResultSchema = z.object({
  leadId: IdSchema,
  // False when this person already had an open lead (Next again, or starting over): no second Meta Lead.
  isNew: z.boolean().default(true),
});
export type SignupLeadResult = z.infer<typeof SignupLeadResultSchema>;

// A city, or '' for a shop that has not said yet (T249): the database column is never null.
export const CitySchema = z
  .string()
  .trim()
  .max(60)
  .refine((v) => v === '' || v.length >= 2);

// The shop itself. Its city and Facebook page may come later, in Settings (T249).
export const SignupShopInputSchema = z.object({
  shopName: z.string().trim().min(2).max(60),
  kind: ShopKindEnum,
  city: CitySchema.default(''),
  // Optional: the shop's Facebook page, so the founder can look it up before approving.
  facebookPage: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  // The colour picked on step 2 (T108); it becomes the shop's brand colour. null keeps the default.
  brandColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable()
    .default(null),
});
export type SignupShopInput = z.infer<typeof SignupShopInputSchema>;

// After the email code: the shop is made for the new account (owner's login, T34) and Meta hears
// CompleteRegistration with the same id as the browser.
export const RegisterShopInputSchema = z.object({
  leadId: IdSchema.nullable(),
  shop: SignupShopInputSchema,
  // A password chosen at sign up (T135). Since T249 the page sends none: it comes from the setup checklist.
  password: NewPasswordSchema.nullable().default(null),
  eventId: z.string().min(8).max(80),
  fbp: FbIdSchema,
  fbc: FbIdSchema,
  pageUrl: z.url().max(500),
});
export type RegisterShopInput = z.input<typeof RegisterShopInputSchema>;
export type RegisterShopData = z.output<typeof RegisterShopInputSchema>;

// A browser event the sign-up page reports to the server, so the server can send it too (T90).
export const TrackInputSchema = z.object({
  name: BrowserTrackEventEnum,
  eventId: z.string().min(8).max(80),
  fbp: FbIdSchema,
  fbc: FbIdSchema,
  pageUrl: z.url().max(500),
  source: SignupSourceSchema,
});
export type TrackInput = z.infer<typeof TrackInputSchema>;

// ---------- the owner's shop (getMyShop, decision T116) ----------

// The signed-in owner's shop, or null when sign-up stopped before step 2 (the dashboard sends them back there).
export const MyShopSchema = z.object({
  id: IdSchema,
  slug: z.string().min(3).max(40),
  name: z.string().min(1).max(60),
  kind: ShopKindEnum,
  stage: ShopStageEnum,
  isDemo: z.boolean(),
  // The plan it is on, so the menu shows Pro's pages at once (T226).
  plan: PlanTierEnum.default('starter'),
});
export type MyShop = z.infer<typeof MyShopSchema>;

// ---------- the shop's link (T263) ----------

export const ShopLinkSchema = z.object({
  // The link now: <slug>.webserbisyo.com.
  slug: z.string().min(1).max(64),
  // Links it had before, newest first. They still open the shop, and the owner may take one back.
  oldSlugs: z.array(z.string()),
  // When the owner may change it again; null = now.
  changeFrom: IsoDateTimeSchema.nullable(),
  // The shop has gone live, so its next change starts the 30-day wait.
  wentLive: z.boolean(),
  // A sample shop: its link never changes.
  fixed: z.boolean(),
});
export type ShopLink = z.infer<typeof ShopLinkSchema>;

export const ChangeShopLinkInputSchema = z.object({ slug: ShopSlugSchema });
export type ChangeShopLinkInput = z.infer<typeof ChangeShopLinkInputSchema>;

export const SetShopLinkInputSchema = ChangeShopLinkInputSchema.extend({ shopId: IdSchema });
export type SetShopLinkInput = z.infer<typeof SetShopLinkInputSchema>;

// ---------- the owner's side of going live ----------

export const OnboardingStepSchema = z.object({
  step: z.enum(['items', 'look', 'hours', 'payments']),
  done: z.boolean(),
});
export type OnboardingStep = z.infer<typeof OnboardingStepSchema>;

// What sign up no longer asks (T249). Its own list, never extra rows in `steps`: a dashboard opened before
// this change refuses a step it does not know, and skips a field it does not know.
export const OWNER_STEPS = ['name', 'city', 'password'] as const;
export const OwnerStepSchema = z.object({ step: z.enum(OWNER_STEPS), done: z.boolean() });
export type OwnerStep = z.infer<typeof OwnerStepSchema>;

export const OwnerOnboardingSchema = z.object({
  stage: ShopStageEnum,
  askedAt: IsoDateTimeSchema.nullable(),
  liveAt: IsoDateTimeSchema.nullable(),
  // The four things a shop needs before the founder looks at it, then the owner's three (T249).
  steps: z.array(OnboardingStepSchema),
  ownerSteps: z.array(OwnerStepSchema).default([]),
  // The shop has a Facebook page saved: on the checklist, never required.
  facebook: z.boolean().default(false),
  // The founder is helping (help mode) right now.
  helpedNow: z.boolean(),
});
export type OwnerOnboarding = z.infer<typeof OwnerOnboardingSchema>;

// ---------- Super Admin: shops ----------

export const AdminShopRowSchema = z.object({
  id: IdSchema,
  slug: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  kind: ShopKindEnum,
  city: z.string().max(60),
  ownerName: z.string().min(1).max(80),
  ownerEmail: z.email(),
  // Null when the owner never gave one (a shop made before sign-up kept the mobile).
  ownerPhone: PhMobileSchema.nullable(),
  stage: ShopStageEnum,
  // null until the shop is live (the trial starts at approval, T89).
  planStatus: PlanStatusEnum.nullable(),
  trialEndsAt: IsoDateTimeSchema.nullable(),
  paidUntil: IsoDateSchema.nullable(),
  graceUntil: IsoDateSchema.nullable(),
  // The plan the shop is on today, and a planned move back to Starter (T162, T225).
  planTier: PlanTierEnum.default('starter'),
  planNext: PlanNextSchema.nullable().default(null),
  // What its next payment pays for, and the price it was promised; a later price change never touches it (T92).
  payFor: PlanTierEnum.default('starter'),
  priceMonthly: CentavosSchema,
  storageUsedBytes: z.number().int().min(0),
  storageLimitBytes: z.number().int().positive(),
  orders7d: z.number().int().min(0),
  members: z.number().int().min(0),
  lastActiveAt: IsoDateTimeSchema.nullable(),
  createdAt: IsoDateTimeSchema,
  askedAt: IsoDateTimeSchema.nullable(),
  liveAt: IsoDateTimeSchema.nullable(),
  closedAt: IsoDateTimeSchema.nullable(),
  // Closing at the end of the paid days (T88): the day the link turns off.
  closesOn: IsoDateSchema.nullable(),
  source: SignupSourceSchema,
  flags: z.array(AdminFlagEnum),
  // A plan payment waiting for the founder.
  pending: PlanPaymentSchema.nullable(),
  // How many of the 4 go-live steps are done.
  setupDone: z.number().int().min(0).max(4),
  // And of the owner's 3 (T249). Apart, because a Super Admin tab from before refuses more than 4 above.
  ownerSetupDone: z.number().int().min(0).max(3).default(0),
  // The 5 demo shops have full demo data; help mode can open them (mock only).
  hasDemoData: z.boolean(),
  // The newest approved payment (T253): the list says how long it paid for, and up to which year.
  lastPayment: z
    .object({
      amount: CentavosSchema,
      months: z.number().int().positive(),
      at: IsoDateTimeSchema,
      tier: PlanTierEnum.default('starter'),
    })
    .nullable()
    .default(null),
  // Marked as a test by the founder: nothing goes to Meta and it stays out of Today's money (T118 Q7).
  isTest: z.boolean().default(false),
});
export type AdminShopRow = z.infer<typeof AdminShopRowSchema>;

export const ShopActivitySchema = z.object({
  id: IdSchema,
  at: IsoDateTimeSchema,
  kind: ShopActivityKindEnum,
  by: z.enum(['owner', 'admin', 'system']),
  amount: CentavosSchema.nullable(),
  days: z.number().int().positive().nullable(),
  minutes: z.number().int().positive().nullable(),
  reason: z.string().max(40).nullable(),
  note: z.string().max(300).nullable(),
  // The Meta events this step sent (T90).
  events: z.array(TrackEventNameEnum),
});
export type ShopActivity = z.infer<typeof ShopActivitySchema>;

export const AdminShopDetailSchema = AdminShopRowSchema.extend({
  facebookPage: z.string().max(200).nullable(),
  steps: z.array(OnboardingStepSchema),
  ownerSteps: z.array(OwnerStepSchema).default([]),
  closeReason: CloseReasonEnum.nullable(),
  payments: z.array(PlanPaymentSchema),
  thread: z.array(BillingMessageSchema),
  activity: z.array(ShopActivitySchema),
  remindedAt: IsoDateTimeSchema.nullable(),
  // The last approval can be taken back until `until` (10 minutes, T118 Q4).
  undo: z.object({ paymentId: IdSchema, until: IsoDateTimeSchema }).nullable().default(null),
  // Staging and sample data only, on a test shop (T140): the billing Test tools card. Never on the live API.
  testTools: z.boolean().default(false),
  // Selling without internet (decision 14A, T177): only a test or sample shop may have it on until the pilot.
  offlineSales: z.boolean().default(false),
  // The links it had before, newest first (T263): they still open the shop.
  oldSlugs: z.array(z.string()).default([]),
  // The bill for moving this shop to Pro today, or null (already on Pro, a payment is waiting, not live).
  move: PlanMoveSchema.nullable().default(null),
});
export type AdminShopDetail = z.infer<typeof AdminShopDetailSchema>;

export const ListAdminShopsInputSchema = z.object({
  filter: AdminShopFilterEnum,
  q: z.string().trim().max(60).default(''),
  // Test shops stay out of the rows and chips unless the founder turns on "Show test shops" (S4).
  test: z.boolean().default(false),
});
export type ListAdminShopsInput = z.input<typeof ListAdminShopsInputSchema>;

export const AdminShopListSchema = z.object({
  rows: z.array(AdminShopRowSchema),
  // How many shops each chip holds (before the search).
  counts: z.record(AdminShopFilterEnum, z.number().int().min(0)),
});
export type AdminShopList = z.infer<typeof AdminShopListSchema>;

// ---------- messages: every shop's Billing chat in one inbox (T253) ----------

export const AdminInboxRowSchema = z.object({
  shopId: IdSchema,
  shopName: z.string().min(1).max(60),
  ownerName: z.string().min(1).max(80),
  isTest: z.boolean().default(false),
  // The newest line, and the payment it is about, so the list says it in the chat's own words.
  last: BillingMessageSchema,
  payment: PlanPaymentSchema.nullable().default(null),
  // The owner's lines nobody here has read.
  unseen: z.number().int().min(0),
  // A payment waits to be checked, since when.
  waitingSince: IsoDateTimeSchema.nullable().default(null),
});
export type AdminInboxRow = z.infer<typeof AdminInboxRowSchema>;

export const AdminInboxSchema = z.object({
  rows: z.array(AdminInboxRowSchema),
  // Shops with something unread.
  unread: z.number().int().min(0),
});
export type AdminInbox = z.infer<typeof AdminInboxSchema>;

// ---------- leads: people who stopped after step 1 ----------

export const AdminLeadSchema = z.object({
  id: IdSchema,
  // Never empty: "No name yet" stands in, and `named` says so (T249).
  fullName: z.string().min(1).max(80),
  named: z.boolean().default(true),
  shopName: z.string().max(60).nullable().default(null),
  shopKind: ShopKindEnum.nullable().default(null),
  email: z.email(),
  phone: PhMobileSchema,
  createdAt: IsoDateTimeSchema,
  source: SignupSourceSchema,
  contactedAt: IsoDateTimeSchema.nullable(),
});
export type AdminLead = z.infer<typeof AdminLeadSchema>;

// ---------- actions ----------

export const ShopIdInputSchema = z.object({ shopId: IdSchema });
export type ShopIdInput = z.infer<typeof ShopIdInputSchema>;

export const ReviewPlanPaymentInputSchema = z.discriminatedUnion('verdict', [
  z.object({
    shopId: IdSchema,
    paymentId: IdSchema,
    verdict: z.literal('approve'),
    // A different amount than sent needs a reason (T88).
    amount: CentavosSchema.nullable(),
    amountReason: z.string().trim().max(120).nullable(),
  }),
  z.object({
    shopId: IdSchema,
    paymentId: IdSchema,
    verdict: z.literal('reject'),
    reason: PlanRejectReasonEnum,
  }),
]);
export type ReviewPlanPaymentInput = z.infer<typeof ReviewPlanPaymentInputSchema>;

// Undo approval (T118 Q4): only the newest approval, within its 10 minutes.
export const UndoApprovalInputSchema = z.object({ shopId: IdSchema, paymentId: IdSchema });
export type UndoApprovalInput = z.infer<typeof UndoApprovalInputSchema>;

// Billing Test tools (T140): jump a test shop's plan to a state, add a waiting payment, or run today's
// reminder now. Staging and sample data only; the live API has no such route.
export const TEST_PLAN_ACTIONS = [
  'trial_ending',
  'due',
  'overdue',
  'grace_last',
  'paused',
  'held',
  'paid',
  'payment',
  'reminders',
] as const;
export const TestPlanActionEnum = z.enum(TEST_PLAN_ACTIONS);
export type TestPlanAction = z.infer<typeof TestPlanActionEnum>;
export const TestPlanInputSchema = z.object({ shopId: IdSchema, action: TestPlanActionEnum });
export type TestPlanInput = z.infer<typeof TestPlanInputSchema>;

// Mark a shop as a test (T118 Q7): no Meta events, left out of Today's money and funnel.
export const SetTestShopInputSchema = z.object({ shopId: IdSchema, isTest: z.boolean() });
export type SetTestShopInput = z.infer<typeof SetTestShopInputSchema>;

// Move a shop to Pro or back now, without a payment (T225): its paid days stay as they are. For a pilot shop.
export const SetShopPlanInputSchema = z.object({
  shopId: IdSchema,
  tier: z.enum(['starter', 'pro']),
});
export type SetShopPlanInput = z.infer<typeof SetShopPlanInputSchema>;

// Offline New order for a test or sample shop only (T177): real shops are refused.
export const SetOfflineSalesInputSchema = z.object({ shopId: IdSchema, on: z.boolean() });
export type SetOfflineSalesInput = z.infer<typeof SetOfflineSalesInputSchema>;

// Money received outside the app (cash, a bank transfer to the founder): same path as Approve (T88).
export const RecordPlanPaymentInputSchema = z.object({
  shopId: IdSchema,
  months: PlanMonthsSchema,
  method: PlanPaidViaEnum,
  reference: z.string().trim().min(4).max(40),
  amount: CentavosSchema,
  note: z.string().trim().max(120).nullable(),
  // True when the money moves the shop to Pro (T225), else it pays for `payFor`.
  move: z.boolean().default(false),
});
export type RecordPlanPaymentInput = z.input<typeof RecordPlanPaymentInputSchema>;

// Void a payment (T134, audit S16): an approved payment that should not count (a mistake, money sent back).
// Its days come off the shop's plan; the receipt number stays, marked voided.
export const VoidPlanPaymentInputSchema = z.object({
  shopId: IdSchema,
  paymentId: IdSchema,
  reason: z.string().trim().min(2).max(120),
});
export type VoidPlanPaymentInput = z.infer<typeof VoidPlanPaymentInputSchema>;

// "Not yet" on going live (T134, audit S14): the shop goes back to setting up and the owner reads what to fix.
export const NotYetInputSchema = z.object({
  shopId: IdSchema,
  text: z.string().trim().min(2).max(300),
});
export type NotYetInput = z.infer<typeof NotYetInputSchema>;

export const ExtendDaysInputSchema = z.object({
  shopId: IdSchema,
  days: z.number().int().min(1).max(30),
  reason: z.string().trim().min(2).max(120),
});
export type ExtendDaysInput = z.infer<typeof ExtendDaysInputSchema>;

export const CloseShopInputSchema = z.object({
  shopId: IdSchema,
  reason: CloseReasonEnum,
  when: CloseWhenEnum,
  note: z.string().trim().max(120).nullable(),
});
export type CloseShopInput = z.infer<typeof CloseShopInputSchema>;

// Delete forever: only a closed shop, and the founder types its name (T88).
export const DeleteShopInputSchema = z.object({
  shopId: IdSchema,
  confirmName: z.string().trim().min(1).max(60),
});
export type DeleteShopInput = z.infer<typeof DeleteShopInputSchema>;

export const BillingNoteInputSchema = z.object({
  shopId: IdSchema,
  text: z.string().trim().min(1).max(300),
});
export type BillingNoteInput = z.infer<typeof BillingNoteInputSchema>;

// "Create a shop for a client" (T91): for owners who close with the founder on Messenger.
export const CreateClientInputSchema = z.object({
  fullName: NameSchema,
  email: EmailSchema,
  phone: PhMobileSchema,
  shopName: z.string().trim().min(2).max(60),
  kind: ShopKindEnum,
  city: z.string().trim().min(2).max(60),
});
export type CreateClientInput = z.infer<typeof CreateClientInputSchema>;

// ---------- help mode (T91) ----------

export const SUPPORT_MINUTES = 60;

export const StartSupportInputSchema = z.object({ shopId: IdSchema, reason: SupportReasonEnum });
export type StartSupportInput = z.infer<typeof StartSupportInputSchema>;

// Help mode A (T132): how many changes the founder made while helping, read from the audit log.
export const SupportEndSchema = z.object({
  ok: z.literal(true),
  changes: z.number().int().min(0).default(0),
});
export type SupportEnd = z.infer<typeof SupportEndSchema>;

export const SupportSessionSchema = z.object({
  id: IdSchema,
  shopId: IdSchema,
  slug: z.string().min(1).max(64),
  shopName: z.string().min(1).max(60),
  reason: SupportReasonEnum,
  startedAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
});
export type SupportSession = z.infer<typeof SupportSessionSchema>;

// ---------- payments ----------

export const AdminPaymentSchema = PlanPaymentSchema.extend({
  // Null once the shop was deleted forever: its money stays in the list and the totals (T134, audit M2).
  shopId: IdSchema.nullable(),
  shopName: z.string().min(1).max(60),
  reviewedAt: IsoDateTimeSchema.nullable(),
  // Entered by the founder (Record a payment), not sent by the owner.
  recorded: z.boolean(),
  note: z.string().max(120).nullable(),
  // From the founder's own test shop (U5): marked in the list, left out of the month's money.
  isTest: z.boolean().default(false),
});
export type AdminPayment = z.infer<typeof AdminPaymentSchema>;

export const AdminPaymentListSchema = z.object({
  rows: z.array(AdminPaymentSchema),
  toCheck: z.number().int().min(0),
  // Approved money this Manila month.
  monthTotal: CentavosSchema,
});
export type AdminPaymentList = z.infer<typeof AdminPaymentListSchema>;

export const ListAdminPaymentsInputSchema = z.object({ view: AdminPaymentViewEnum });
export type ListAdminPaymentsInput = z.infer<typeof ListAdminPaymentsInputSchema>;

// ---------- Today ----------

export const AdminNeedSchema = z.object({
  kind: AdminNeedKindEnum,
  shopId: IdSchema.nullable(),
  shopName: z.string().max(60).nullable(),
  at: IsoDateTimeSchema,
  amount: CentavosSchema.nullable(),
  months: z.number().int().positive().nullable(),
  // trial_ending / due: days left; overdue: days late; storage: percent used; tracking_failed: how many.
  count: z.number().int().min(0).nullable(),
  // The day it ends (trial, paid until, grace).
  until: IsoDateSchema.nullable(),
  campaign: z.string().max(100).nullable(),
});
export type AdminNeed = z.infer<typeof AdminNeedSchema>;

export const AdminFunnelSchema = z.object({
  visits: z.number().int().min(0),
  leads: z.number().int().min(0),
  signedUp: z.number().int().min(0),
  live: z.number().int().min(0),
  paying: z.number().int().min(0),
});
export type AdminFunnel = z.infer<typeof AdminFunnelSchema>;

export const AdminTodaySchema = z.object({
  needs: z.array(AdminNeedSchema),
  liveShops: z.number().int().min(0),
  payingShops: z.number().int().min(0),
  // Approved plan money this Manila month.
  collectedThisMonth: CentavosSchema,
  // What paying shops bring in a month at their own prices.
  monthlyRunRate: CentavosSchema,
  // The last 30 days.
  funnel: AdminFunnelSchema,
  // Approved plan money per Manila month, the last 6 months, oldest first (Today A, T132).
  moneyByMonth: z
    .array(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), amount: CentavosSchema }))
    .max(12),
  // Emails sent since Resend's day began (midnight UTC, 8 AM Manila), against its free daily limit (T139).
  emails: z
    .object({ sent: z.number().int().min(0), limit: z.number().int().positive() })
    .default({ sent: 0, limit: 100 }),
});
export type AdminToday = z.infer<typeof AdminTodaySchema>;

// ---------- tracking (T90) ----------

export const TrackEventSchema = z.object({
  id: IdSchema,
  name: TrackEventNameEnum,
  eventId: z.string().min(1).max(80),
  at: IsoDateTimeSchema,
  via: TrackViaEnum,
  status: TrackStatusEnum,
  // Who it is about, never in full: a shop's name or a masked mobile (0917 ••• 0142).
  subject: z.string().max(80),
  value: CentavosSchema.nullable(),
  // Meta's own error code or our reason for skipping, never a token or a customer's data.
  problem: TrackProblemEnum.nullable(),
  test: z.boolean(),
});
export type TrackEvent = z.infer<typeof TrackEventSchema>;

export const TrackingByAdSchema = z.object({
  campaign: z.string().max(100).nullable(),
  leads: z.number().int().min(0),
  signedUp: z.number().int().min(0),
  live: z.number().int().min(0),
  paying: z.number().int().min(0),
  // Approved plan money from this ad's shops, test shops left out (Tracking B, T132).
  money: CentavosSchema.default(0),
});
export type TrackingByAd = z.infer<typeof TrackingByAdSchema>;

export const TrackingSummarySchema = z.object({
  // The pixel id and the access token are set on the server (env), never typed in a screen.
  connected: z.boolean(),
  sending: z.boolean(),
  testMode: z.boolean(),
  // The server has Meta's test code (META_TEST_EVENT_CODE). Without it test events wait (T134, audit S3).
  testCodeSet: z.boolean().default(true),
  lastEventAt: IsoDateTimeSchema.nullable(),
  byAd: z.array(TrackingByAdSchema),
  events: z.array(TrackEventSchema),
  failed: z.number().int().min(0),
  // Tracking B (T132): the last 30 Manila days, oldest first, for the daily line chart.
  daily: z
    .array(
      z.object({
        day: IsoDateSchema,
        leads: z.number().int().min(0),
        signedUp: z.number().int().min(0),
        paying: z.number().int().min(0),
      }),
    )
    .max(31)
    .default([]),
});
export type TrackingSummary = z.infer<typeof TrackingSummarySchema>;

// ---------- Setup ----------

export const PlatformSetupSchema = z.object({
  priceMonthly: CentavosSchema.min(100),
  trialDays: z.number().int().min(0).max(60),
  sixMonthBonus: z.boolean(),
  payTo: PlanPayToSchema,
  // m.me link of the founder's Page, shown on the sign-up page.
  messengerUrl: z.url().max(200),
});
export type PlatformSetup = z.infer<typeof PlatformSetupSchema>;

// T261: the public part of Setup that sign-up, the landing page, Plans and Terms show, so a change in Super
// Admin reaches every page (before, they showed PLAN_TRIAL_DAYS typed in code).
export const PlanOfferSchema = PlatformSetupSchema.pick({ trialDays: true });
export type PlanOffer = z.infer<typeof PlanOfferSchema>;

// T156: the founder's GCash or Maya QR for Setup. Step 1 asks for a place in the public qr bucket under
// platform/qr/, step 2 confirms the file that arrived by its path.
export const SETUP_QR_PATH = /^platform\/qr\/(gcash|maya)-[0-9a-f-]{36}$/;
export const SetupQrUploadInputSchema = z.object({
  method: PlanPayMethodEnum,
  bytes: z.number().int().min(0).optional(),
});
export type SetupQrUploadInput = z.infer<typeof SetupQrUploadInputSchema>;
export const SetupQrConfirmInputSchema = z.object({ path: z.string().regex(SETUP_QR_PATH) });
export type SetupQrConfirmInput = z.infer<typeof SetupQrConfirmInputSchema>;

export const LeadIdInputSchema = z.object({ leadId: IdSchema });
export type LeadIdInput = z.infer<typeof LeadIdInputSchema>;

// The two switches on the Tracking page (T90): send to Meta at all, and send as test events.
export const SetTrackingInputSchema = z.object({ sending: z.boolean(), testMode: z.boolean() });
export type SetTrackingInput = z.infer<typeof SetTrackingInputSchema>;
