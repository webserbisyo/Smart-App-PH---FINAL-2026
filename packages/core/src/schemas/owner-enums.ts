// Closed lists only the owner's dashboard, Super Admin and the API read. They live apart from enums.ts so a
// customer's phone never downloads them (the storefront's JS budget, T31).
import { z } from 'zod';

// What the shop's log keeps because no other table does (T226).
export const SHOP_LOG_ACTIONS = [
  'order_changed',
  'price_changed',
  'item_sold_out',
  'item_back',
  'account_added',
  'account_changed',
  'account_removed',
  // The team (T227): the tables only know how things are now.
  'person_added',
  'job_changed',
  'person_off',
  'person_on',
  'pin_new',
  'device_added',
  'device_off',
  'limit_changed',
  // Whoever stopped or slowed the orders.
  'shop_busy',
  'shop_paused',
  'shop_opened',
  // Vouchers (T241): money the owner lets go of.
  'voucher_added',
  'voucher_changed',
  'voucher_off',
  'voucher_on',
  'voucher_removed',
  // The shop's link (T263).
  'link_changed',
] as const;
export const ShopLogActionEnum = z.enum(SHOP_LOG_ACTIONS);
export type ShopLogAction = z.infer<typeof ShopLogActionEnum>;

// The kinds of the Activity page's filter (T226).
export const ACTIVITY_GROUPS = ['all', 'money', 'orders', 'members', 'menu', 'team'] as const;
export const ActivityGroupEnum = z.enum(ACTIVITY_GROUPS);
export type ActivityGroup = z.infer<typeof ActivityGroupEnum>;

// The emails waiting to go to an owner (the outbox). The first four follow the owner's switches in
// NotificationPrefs; "your shop is live", plan reminders and payment answers always go out (T88).
export const EMAIL_KINDS = [
  'new_order',
  'payment_to_check',
  'storage',
  'plan_payment',
  'shop_live',
  'plan_reminder',
  'plan_answer',
  'help_started',
  // T134: "Not yet" on going live, and a voided payment.
  'go_live_not_yet',
  'plan_voided',
] as const;
export const EmailKindEnum = z.enum(EMAIL_KINDS);
export type EmailKind = z.infer<typeof EmailKindEnum>;

export const EMAIL_STATUSES = ['queued', 'sent', 'failed'] as const;
export const EmailStatusEnum = z.enum(EMAIL_STATUSES);
export type EmailStatus = z.infer<typeof EmailStatusEnum>;

// Owner Settings (decisions T64 to T68).

// Where a shop's 500 MB goes (T66). Customer payment proofs are never blocked, even when full.
export const STORAGE_KINDS = ['menu', 'proofs', 'look', 'qr', 'profile'] as const;
export const StorageKindEnum = z.enum(STORAGE_KINDS);
export type StorageKind = z.infer<typeof StorageKindEnum>;

// The photo library's groups (T93, T202): the kinds above, plus uploads never attached to anything.
export const STORAGE_FOLDERS = ['menu', 'proofs', 'look', 'qr', 'profile', 'unused'] as const;
export const StorageFolderEnum = z.enum(STORAGE_FOLDERS);
export type StorageFolder = z.infer<typeof StorageFolderEnum>;

// Why a photo can't be deleted from the library: something on the shop uses it, its order is still open,
// or the payment photo is under 7 days old (the cleanup rule, unchanged).
export const FILE_LOCKS = ['in_use', 'open_order', 'recent'] as const;
export const FileLockEnum = z.enum(FILE_LOCKS);
export type FileLock = z.infer<typeof FileLockEnum>;

// What uses a file, so its lock links there.
export const FILE_USES = [
  'item',
  'logo',
  'banner',
  // The Shop info cover (T206).
  'cover',
  'category',
  'qr',
  'avatar',
  'order',
  'news',
  'prize',
  'member',
] as const;
export const FileUseEnum = z.enum(FILE_USES);
export type FileUse = z.infer<typeof FileUseEnum>;

// The library's upload dates; "pick" uses the owner's own dates.
export const FILE_RANGES = ['all', 'this_month', 'last_month', 'older_30', 'pick'] as const;
export const FileRangeEnum = z.enum(FILE_RANGES);
export type FileRange = z.infer<typeof FileRangeEnum>;

export const FILE_SORTS = ['newest', 'oldest', 'largest'] as const;
export const FileSortEnum = z.enum(FILE_SORTS);
export type FileSort = z.infer<typeof FileSortEnum>;

// The cleanups the owner runs by hand; unconfirmed uploads clear by themselves every night. Exported proofs
// are the proofs in a copy the owner just saved (early delete only after an export, P7).
export const CLEANUP_KINDS = ['old_proofs', 'archived_photos', 'exported_proofs'] as const;
export const CleanupKindEnum = z.enum(CLEANUP_KINDS);
export type CleanupKind = z.infer<typeof CleanupKindEnum>;

// 80 % amber, 95 % red, 100 % full: new menu and look photos wait, proofs still come in.
export const STORAGE_LEVELS = ['ok', 'high', 'almost', 'full'] as const;
export const StorageLevelEnum = z.enum(STORAGE_LEVELS);
export type StorageLevel = z.infer<typeof StorageLevelEnum>;

export const EXPORT_RANGES = ['this_month', 'last_month', 'everything'] as const;
export const ExportRangeEnum = z.enum(EXPORT_RANGES);
export type ExportRange = z.infer<typeof ExportRangeEnum>;

export const EXPORT_STATUSES = ['preparing', 'ready', 'failed', 'expired'] as const;
export const ExportStatusEnum = z.enum(EXPORT_STATUSES);
export type ExportStatus = z.infer<typeof ExportStatusEnum>;

// The trend window at the bottom of Home (it replaces the Insights page for launch, T69).
export const HOME_RANGES = ['7d', '30d'] as const;
export const HomeRangeEnum = z.enum(HOME_RANGES);
export type HomeRange = z.infer<typeof HomeRangeEnum>;

// Home's period picker (decision T83): quick picks, or any dates the owner picks in the calendar.
export const HOME_PERIODS = ['today', 'yesterday', '7d', '30d', 'month', 'custom'] as const;
export const HomePeriodEnum = z.enum(HOME_PERIODS);
export type HomePeriod = z.infer<typeof HomePeriodEnum>;

// One bar per hour for a single day, one per day for longer periods (T83).
export const HOME_STEPS = ['hour', 'day'] as const;
export const HomeStepEnum = z.enum(HOME_STEPS);
export type HomeStep = z.infer<typeof HomeStepEnum>;

// Who bought, for the money donut's Members tab (T83).
// Where an order's money is on Home (T84): paid, a photo sent for the owner to check, or nothing yet
// (cash and COD not collected, or a transfer with no photo).
export const HOME_PAY_STATES = ['paid', 'to_check', 'not_paid'] as const;
export const HomePayStateEnum = z.enum(HOME_PAY_STATES);
export type HomePayState = z.infer<typeof HomePayStateEnum>;

// The places money lands (T84): the drawer (cash and COD) or one of the shop's accounts; "other" holds
// accounts past the fifth and accounts the shop has since removed.
export const HOME_PLACE_KINDS = ['drawer', 'gcash', 'maya', 'bank', 'qr_ph', 'other'] as const;
export const HomePlaceKindEnum = z.enum(HOME_PLACE_KINDS);
export type HomePlaceKind = z.infer<typeof HomePlaceKindEnum>;

export const HOME_BUYERS = ['member', 'guest'] as const;
export const HomeBuyerEnum = z.enum(HOME_BUYERS);
export type HomeBuyer = z.infer<typeof HomeBuyerEnum>;

// The new-shop checklist on Home, in order.
export const SETUP_STEPS = [
  'items',
  'look',
  'hours',
  'payments',
  'stamp_card',
  // Order alerts on an owner's phone or computer (T153).
  'alerts',
  'first_order',
] as const;
export const SetupStepEnum = z.enum(SETUP_STEPS);
export type SetupStep = z.infer<typeof SetupStepEnum>;

// "Needs you" rows, worst first (H8). Each is hidden at 0.
export const HOME_NEED_KINDS = [
  'to_check',
  'late',
  // Orders from an earlier day nobody finished (T194).
  'old',
  'unseen',
  'waiting',
  'prizes',
  'sold_out',
  'bookings',
  'plan',
  // No owner device has order alerts on (T139): order emails are a Pro extra, so push is how orders arrive.
  'alerts',
  'storage',
] as const;
export const HomeNeedKindEnum = z.enum(HOME_NEED_KINDS);
export type HomeNeedKind = z.infer<typeof HomeNeedKindEnum>;

// ---------- Super Admin, sign-up and Meta tracking (decisions T88 to T92) ----------

// Why the founder closes a shop (T88).
export const CLOSE_REASONS = [
  'not_paying',
  'owner_asked',
  'duplicate',
  'not_real',
  'other',
] as const;
export const CloseReasonEnum = z.enum(CLOSE_REASONS);
export type CloseReason = z.infer<typeof CloseReasonEnum>;

export const CLOSE_WHEN = ['now', 'period_end'] as const;
export const CloseWhenEnum = z.enum(CLOSE_WHEN);
export type CloseWhen = z.infer<typeof CloseWhenEnum>;

// Why a plan payment is not approved: picked, never typed (T88).
export const PLAN_REJECT_REASONS = [
  'amount_short',
  'unreadable',
  'reference_not_found',
  'wrong_account',
] as const;
export const PlanRejectReasonEnum = z.enum(PLAN_REJECT_REASONS);
export type PlanRejectReason = z.infer<typeof PlanRejectReasonEnum>;

// The Billing chat between a shop and Smart App PH (T88): who wrote a line and what it is.
export const BILLING_FROM = ['owner', 'admin', 'system'] as const;
export const BillingFromEnum = z.enum(BILLING_FROM);
export type BillingFrom = z.infer<typeof BillingFromEnum>;

export const BILLING_KINDS = [
  'payment',
  'approved',
  'rejected',
  'note',
  // An owner's photo (payment proof or a reference screenshot) with an optional reference (T107).
  'photo',
  'reminder',
  'extra_days',
  'support',
  'live',
  // The founder's "Not yet" on going live, with what to fix (T134).
  'not_yet',
  // An approved payment taken back (T134).
  'voided',
] as const;
export const BillingKindEnum = z.enum(BILLING_KINDS);
export type BillingKind = z.infer<typeof BillingKindEnum>;

// Help mode: why the founder opens a shop as its owner (T91).
export const SUPPORT_REASONS = ['set_up', 'fix_problem', 'owner_asked'] as const;
export const SupportReasonEnum = z.enum(SUPPORT_REASONS);
export type SupportReason = z.infer<typeof SupportReasonEnum>;

// What help mode changed, by area (Part E): the end of a help session lists these on the shop's Activity tab.
export const SUPPORT_CHANGE_AREAS = [
  'menu',
  'page',
  'orders',
  'members',
  'news',
  'settings',
  'plan',
  'files',
] as const;
export const SupportChangeAreaEnum = z.enum(SUPPORT_CHANGE_AREAS);
export type SupportChangeArea = z.infer<typeof SupportChangeAreaEnum>;

// One line on a shop's Activity tab (T88).
export const SHOP_ACTIVITY_KINDS = [
  'signed_up',
  'asked',
  'approved',
  'payment_sent',
  'payment_approved',
  'payment_rejected',
  'payment_recorded',
  // The founder took an approval back within its 10 minutes (T118 Q4).
  'payment_undone',
  'reminder',
  'extra_days',
  'support',
  'closed',
  'reopened',
  'created_by_admin',
  // T134: going live sent back with what to fix, a payment voided, a planned close called off.
  'not_yet',
  'payment_voided',
  'close_cancelled',
  // T225: moved to Pro, planned to go back, called that off, back on Starter.
  'moved_to_pro',
  'starter_planned',
  'kept_pro',
  'back_to_starter',
  // T263: the shop's link, by the owner or by Super Admin. The note says from which to which.
  'link_changed',
] as const;
export const ShopActivityKindEnum = z.enum(SHOP_ACTIVITY_KINDS);
export type ShopActivityKind = z.infer<typeof ShopActivityKindEnum>;

// The Shops list's chips (T88), in order.
export const ADMIN_SHOP_FILTERS = [
  'needs_you',
  'leads',
  'setting_up',
  'trial',
  'active',
  'due',
  'overdue',
  'paused',
  // Due, overdue and paused together (T253): the shops whose money is close or late.
  'late',
  'closed',
  'all',
] as const;
export const AdminShopFilterEnum = z.enum(ADMIN_SHOP_FILTERS);
export type AdminShopFilter = z.infer<typeof AdminShopFilterEnum>;

// Small warnings on a shop row (T88).
export const ADMIN_FLAGS = ['stuck_setup', 'quiet', 'storage_high'] as const;
export const AdminFlagEnum = z.enum(ADMIN_FLAGS);
export type AdminFlag = z.infer<typeof AdminFlagEnum>;

// The founder's "Needs you" rows, most urgent first (T88).
export const ADMIN_NEED_KINDS = [
  'payment',
  'go_live',
  'tracking_failed',
  'overdue',
  'paused',
  'trial_ending',
  'due',
  'storage',
  'stuck',
  // The owner asked to delete their shop from Settings (T134, audit S15).
  'delete_request',
  // The owner wrote in their Billing chat and nobody has read it (T253).
  'message',
] as const;
export const AdminNeedKindEnum = z.enum(ADMIN_NEED_KINDS);
export type AdminNeedKind = z.infer<typeof AdminNeedKindEnum>;

// The Payments page tabs (T88).
export const ADMIN_PAYMENT_VIEWS = ['to_check', 'all'] as const;
export const AdminPaymentViewEnum = z.enum(ADMIN_PAYMENT_VIEWS);
export type AdminPaymentView = z.infer<typeof AdminPaymentViewEnum>;

// Meta events from first visit to paying shop (T90). Names are Meta's own standard events.
export const TRACK_EVENT_NAMES = [
  'PageView',
  'Lead',
  'CompleteRegistration',
  'SubmitApplication',
  'StartTrial',
  'AddPaymentInfo',
  'Subscribe',
  'Purchase',
  'Contact',
] as const;
export const TrackEventNameEnum = z.enum(TRACK_EVENT_NAMES);
export type TrackEventName = z.infer<typeof TrackEventNameEnum>;

// The events a browser may report; the rest only ever start on the server (T90).
export const BROWSER_TRACK_EVENTS = [
  'PageView',
  'Lead',
  'CompleteRegistration',
  'Contact',
] as const;
export const BrowserTrackEventEnum = z.enum(BROWSER_TRACK_EVENTS);
export type BrowserTrackEvent = z.infer<typeof BrowserTrackEventEnum>;

// waiting: a Purchase or Subscribe written when the owner sends a payment, until the founder decides (T118).
export const TRACK_STATUSES = ['waiting', 'queued', 'sent', 'failed', 'skipped'] as const;
export const TrackStatusEnum = z.enum(TRACK_STATUSES);
export type TrackStatus = z.infer<typeof TrackStatusEnum>;

// Why an event failed (Meta's answer) or was skipped (our rules, T118 section 4.3). Mirrors the CHECK.
export const TRACK_PROBLEMS = [
  'token_expired',
  'rejected',
  'timeout',
  'no_match_data',
  'off',
  'too_old',
  'not_approved',
  'demo_shop',
  'test_shop',
  'help_mode',
  'admin',
  // A test event with no test code on the server: never sent to the live dataset (T134, audit S3).
  'no_test_code',
  // Its payment was voided before it went (T134).
  'voided',
] as const;
export const TrackProblemEnum = z.enum(TRACK_PROBLEMS);
export type TrackProblem = z.infer<typeof TrackProblemEnum>;

// Where the event really happened (Meta's action_source, which must be true): an owner's step on our site,
// the founder's approval starting a trial, or money recorded by hand.
export const TRACK_ACTION_SOURCES = ['website', 'system_generated', 'other'] as const;
export const TrackActionSourceEnum = z.enum(TRACK_ACTION_SOURCES);
export type TrackActionSource = z.infer<typeof TrackActionSourceEnum>;

// Who caused an event (rule 1 of section 4.1): only visitors and owners carry an IP address and browser.
export const TRACK_CAUSED_BY = ['visitor', 'owner', 'admin', 'job'] as const;
export const TrackCausedByEnum = z.enum(TRACK_CAUSED_BY);
export type TrackCausedBy = z.infer<typeof TrackCausedByEnum>;

export const TRACK_VIA = ['browser_server', 'server', 'browser'] as const;
export const TrackViaEnum = z.enum(TRACK_VIA);
export type TrackVia = z.infer<typeof TrackViaEnum>;
