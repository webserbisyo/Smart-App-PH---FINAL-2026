import { z } from 'zod';

// Closed lists: an `as const` array plus a Zod enum, mirrored by a database CHECK later (AGENTS rule 5).

export const ORDER_TYPES = ['walk_in', 'pickup', 'delivery'] as const;
export const OrderTypeEnum = z.enum(ORDER_TYPES);
export type OrderType = z.infer<typeof OrderTypeEnum>;

// Who made the order (T111): the customer on the storefront, or the owner with New order (walk-in,
// Messenger, phone). Owner-made orders never send a Meta Purchase event.
export const ORDER_SOURCES = ['storefront', 'owner'] as const;
export const OrderSourceEnum = z.enum(ORDER_SOURCES);
export type OrderSource = z.infer<typeof OrderSourceEnum>;

// How much the customer paid when the owner makes the order (T111, P4): all of it, nothing yet, or part.
export const PAID_KINDS = ['paid', 'unpaid', 'part'] as const;
export const PaidKindEnum = z.enum(PAID_KINDS);
export type PaidKind = z.infer<typeof PaidKindEnum>;

export const ORDER_STATUSES = [
  'placed',
  'preparing',
  'ready',
  'out_for_delivery',
  'completed',
  'cancelled',
  'expired',
] as const;
export const OrderStatusEnum = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof OrderStatusEnum>;

// A shop's page surface: light (most shops) or dark (night brands such as a burger stand).
export const SHOP_SURFACES = ['light', 'dark'] as const;
export const ShopSurfaceEnum = z.enum(SHOP_SURFACES);
export type ShopSurface = z.infer<typeof ShopSurfaceEnum>;

// The logo's frame on the storefront (decision T76 C7).
export const LOGO_SHAPES = ['circle', 'rounded'] as const;
export const LogoShapeEnum = z.enum(LOGO_SHAPES);
export type LogoShape = z.infer<typeof LogoShapeEnum>;

// The opening screen of the installed shop app (decision T93): its background and the logo's motion.
export const OPENING_BACKGROUNDS = ['page', 'brand', 'custom'] as const;
export const OpeningBackgroundEnum = z.enum(OPENING_BACKGROUNDS);
export type OpeningBackground = z.infer<typeof OpeningBackgroundEnum>;
export const OPENING_MOTIONS = ['fade', 'pop', 'rise', 'pulse', 'none'] as const;
export const OpeningMotionEnum = z.enum(OPENING_MOTIONS);
export type OpeningMotion = z.infer<typeof OpeningMotionEnum>;
// What shows under the logo while a slow page gets ready (decision T94).
export const OPENING_LOADERS = ['dots', 'bar', 'ring', 'none'] as const;
export const OpeningLoaderEnum = z.enum(OPENING_LOADERS);
export type OpeningLoader = z.infer<typeof OpeningLoaderEnum>;
export const OPENING_LOGO_SIZES = ['small', 'medium', 'large'] as const;
export const OpeningLogoSizeEnum = z.enum(OPENING_LOGO_SIZES);
export type OpeningLogoSize = z.infer<typeof OpeningLogoSizeEnum>;

// The shop's font pair, one heading and one body font for every page (decision T79).
export const FONT_PAIRS = [
  'malinaw',
  'friendly',
  'street',
  'cafe',
  'elegant',
  'bakery',
  'playful',
  'modern',
] as const;
export const FontPairEnum = z.enum(FONT_PAIRS);
export type FontPair = z.infer<typeof FontPairEnum>;

export const PAYMENT_STATUSES = ['unpaid', 'pending', 'paid', 'refunded'] as const;
export const PaymentStatusEnum = z.enum(PAYMENT_STATUSES);
export type PaymentStatus = z.infer<typeof PaymentStatusEnum>;

export const PAYMENT_METHODS = ['cash', 'cod', 'gcash', 'maya', 'bank', 'qr_ph'] as const;
export const PaymentMethodEnum = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof PaymentMethodEnum>;

// One amount on an order (T226): money that came in, or went back and why. `copied` rows were made from the
// order's own numbers, for money taken before every payment had its own row.
export const ORDER_PAYMENT_KINDS = ['payment', 'give_back'] as const;
export const OrderPaymentKindEnum = z.enum(ORDER_PAYMENT_KINDS);
export type OrderPaymentKind = z.infer<typeof OrderPaymentKindEnum>;

// Why money went back: change after the order got smaller, a cancelled order, or items that came back later (T230).
export const GIVE_BACK_CAUSES = ['smaller_order', 'cancelled', 'returned'] as const;
export const GiveBackCauseEnum = z.enum(GIVE_BACK_CAUSES);
export type GiveBackCause = z.infer<typeof GiveBackCauseEnum>;

export const RETURN_REASONS = ['wrong', 'bad', 'mind', 'long'] as const;
export const ReturnReasonEnum = z.enum(RETURN_REASONS);
export type ReturnReason = z.infer<typeof ReturnReasonEnum>;

// A cashier's question about money over their limit (T230). `ended`: nobody answered, and the order was asked
// about again. What a screen shows is AskStatus, worked out in rules/asks.ts.
export const ASK_STATES = ['waiting', 'yes', 'no', 'stopped', 'ended'] as const;
export const AskStateEnum = z.enum(ASK_STATES);
export type AskState = z.infer<typeof AskStateEnum>;

export const ASK_STATUSES = [...ASK_STATES, 'used', 'promised', 'sent', 'refused'] as const;
export const AskStatusEnum = z.enum(ASK_STATUSES);
export type AskStatus = z.infer<typeof AskStatusEnum>;

// What to do instead, sent with a no.
export const ASK_REPLIES = ['change_item', 'check_item', 'was_used', 'call_me'] as const;
export const AskReplyEnum = z.enum(ASK_REPLIES);
export type AskReply = z.infer<typeof AskReplyEnum>;

// login: on their own phone or screen. pin: typed on the device of the person who asked.
export const ASK_WAYS = ['login', 'pin'] as const;
export const AskWayEnum = z.enum(ASK_WAYS);

export const ORDER_PAYMENT_BY = ['staff', 'support', 'copied'] as const;
export const OrderPaymentByEnum = z.enum(ORDER_PAYMENT_BY);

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
] as const;
export const ShopLogActionEnum = z.enum(SHOP_LOG_ACTIONS);
export type ShopLogAction = z.infer<typeof ShopLogActionEnum>;

// The people of a shop (T227). The owner logs in with an email; everyone else with their face and a PIN.
export const STAFF_ROLES = ['owner', 'manager', 'cashier', 'kitchen'] as const;
export const StaffRoleEnum = z.enum(STAFF_ROLES);
export type StaffRole = z.infer<typeof StaffRoleEnum>;

// The jobs an owner can give. `kitchen` is the cook of a food shop and the packer of a retail shop (T228).
export const STAFF_JOBS = ['cashier', 'kitchen', 'manager'] as const satisfies readonly StaffRole[];
export const StaffJobEnum = z.enum(STAFF_JOBS);
export type StaffJob = z.infer<typeof StaffJobEnum>;

// A tablet or laptop the team shares, or one person's own phone (T227).
export const SHOP_DEVICE_KINDS = ['shared', 'own'] as const;
export const ShopDeviceKindEnum = z.enum(SHOP_DEVICE_KINDS);
export type ShopDeviceKind = z.infer<typeof ShopDeviceKindEnum>;

// How much money a cashier may give back alone (T227); the amounts are in rules/team.ts.
export const CASHIER_LIMITS = ['ask', 'small', 'big', 'open'] as const;
export const CashierLimitEnum = z.enum(CASHIER_LIMITS);
export type CashierLimit = z.infer<typeof CashierLimitEnum>;

// The kinds of the Activity page's filter (T226).
export const ACTIVITY_GROUPS = ['all', 'money', 'orders', 'members', 'menu', 'team'] as const;
export const ActivityGroupEnum = z.enum(ACTIVITY_GROUPS);
export type ActivityGroup = z.infer<typeof ActivityGroupEnum>;

// Methods paid by sending money first; only these expire unpaid (P3).
export const TRANSFER_METHODS = ['gcash', 'maya', 'bank', 'qr_ph'] as const;

// The bank behind a bank transfer account (T84), so each bank is its own place on Home. "other" is any bank
// not listed; its account name tells it apart.
export const PH_BANKS = [
  'bdo',
  'bpi',
  'metrobank',
  'landbank',
  'pnb',
  'security_bank',
  'unionbank',
  'rcbc',
  'chinabank',
  'eastwest',
  'gotyme',
  'seabank',
  'other',
] as const;
export const PhBankEnum = z.enum(PH_BANKS);
export type PhBank = z.infer<typeof PhBankEnum>;

export const PROOF_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const ProofStatusEnum = z.enum(PROOF_STATUSES);
export type ProofStatus = z.infer<typeof ProofStatusEnum>;

export const AVAILABILITY = ['available', 'sold_out_today', 'sold_out'] as const;
export const AvailabilityEnum = z.enum(AVAILABILITY);
export type Availability = z.infer<typeof AvailabilityEnum>;

export const ITEM_STATUSES = ['active', 'hidden', 'archived'] as const;
export const ItemStatusEnum = z.enum(ITEM_STATUSES);
export type ItemStatus = z.infer<typeof ItemStatusEnum>;

export const STAMP_CARD_STATUSES = ['off', 'on', 'paused'] as const;
export const StampCardStatusEnum = z.enum(STAMP_CARD_STATUSES);
export type StampCardStatus = z.infer<typeof StampCardStatusEnum>;

export const STAMP_PERIODS = ['day', 'week', 'month'] as const;
export const StampPeriodEnum = z.enum(STAMP_PERIODS);
export type StampPeriod = z.infer<typeof StampPeriodEnum>;

export const REWARD_KINDS = ['discount', 'free_item', 'custom'] as const;
export const RewardKindEnum = z.enum(REWARD_KINDS);
export type RewardKind = z.infer<typeof RewardKindEnum>;

// Stamp history kinds (decision T57, rule M4). `pending` is shown to the member only and never stored:
// it is counted from open orders. `used` = a reward on an order or at the counter, `claimed` = a prize
// claim, `returned` = stamps given back (cancelled order or claim), `reversed` = an earned stamp taken
// back, `undone` = a counter change undone within 10 seconds (T58).
export const LEDGER_KINDS = [
  'welcome',
  'pending',
  'earned',
  'used',
  'claimed',
  'returned',
  'reversed',
  'given',
  'removed',
  'undone',
] as const;
export const LedgerKindEnum = z.enum(LEDGER_KINDS);
export type LedgerKind = z.infer<typeof LedgerKindEnum>;

// What the "Latest at the counter" feed on Members shows (T63). Worked out from the stamp history and
// claims, never stored, so there is no database CHECK to mirror.
export const MEMBER_ACTIVITY_KINDS = ['joined', 'stamp', 'reward', 'prize'] as const;
export const MemberActivityKindEnum = z.enum(MEMBER_ACTIVITY_KINDS);
export type MemberActivityKind = z.infer<typeof MemberActivityKindEnum>;

// Reason categories a member may see for a manual change (never the owner's private note).
export const MANUAL_REASONS = ['counter_purchase', 'correction', 'goodwill', 'other'] as const;
export const ManualReasonEnum = z.enum(MANUAL_REASONS);
export type ManualReason = z.infer<typeof ManualReasonEnum>;

export const CLAIM_STATUSES = ['pending', 'given', 'cancelled'] as const;
export const ClaimStatusEnum = z.enum(CLAIM_STATUSES);
export type ClaimStatus = z.infer<typeof ClaimStatusEnum>;

// Owner member groups (decision T57, rule M11); one person can be in several. Guests are a separate list.
export const MEMBER_SEGMENTS = ['ready', 'almost', 'regulars', 'quiet', 'new'] as const;
export const MemberSegmentEnum = z.enum(MEMBER_SEGMENTS);
export type MemberSegment = z.infer<typeof MemberSegmentEnum>;

// The chips on the Members list: everyone who joined, one group, or guests (never merged by phone, M12).
export const COUNTED_FILTERS = ['all', ...MEMBER_SEGMENTS, 'guests'] as const;
export const CountedFilterEnum = z.enum(COUNTED_FILTERS);
// `waiting`: added by the shop and not logged in yet (T218). Its number is `MembersOverview.waiting`, not in
// `counts`, so a dashboard left open from before still reads the overview.
export const CUSTOMER_FILTERS = [...COUNTED_FILTERS, 'waiting'] as const;
export const CustomerFilterEnum = z.enum(CUSTOMER_FILTERS);
export type CustomerFilter = z.infer<typeof CustomerFilterEnum>;

export const MEMBER_SORTS = ['last_order', 'stamps', 'spent', 'name'] as const;
export const MemberSortEnum = z.enum(MEMBER_SORTS);
export type MemberSort = z.infer<typeof MemberSortEnum>;

// Why the owner cancelled a prize claim (stamps and the piece go back, rule M7).
export const CLAIM_CANCEL_REASONS = ['no_show', 'out_of_stock', 'other'] as const;
export const ClaimCancelReasonEnum = z.enum(CLAIM_CANCEL_REASONS);
export type ClaimCancelReason = z.infer<typeof ClaimCancelReasonEnum>;

// How a member can use a PIN at this shop (T216). `starter` waits for the member to set their own; `expired` is
// a starter PIN past its 14 days; `off` had too many wrong tries.
export const MEMBER_PIN_STATES = ['none', 'starter', 'expired', 'own', 'off'] as const;
export const MemberPinStateEnum = z.enum(MEMBER_PIN_STATES);
export type MemberPinState = z.infer<typeof MemberPinStateEnum>;

// What changed on a member's card, and who did it (T216, `member_changes`).
export const MEMBER_CHANGES = [
  'added',
  'name',
  'phone',
  'email',
  'starter_pin',
  'own_pin',
] as const;
export const MemberChangeEnum = z.enum(MEMBER_CHANGES);
export type MemberChange = z.infer<typeof MemberChangeEnum>;
export const MEMBER_CHANGE_BY = ['shop', 'member'] as const;
export const MemberChangeByEnum = z.enum(MEMBER_CHANGE_BY);
export type MemberChangeBy = z.infer<typeof MemberChangeByEnum>;

// `changed`: the shop edited the order (T111), so the customer sees what changed and the new total.
export const MESSAGE_KINDS = [
  'proof',
  'status',
  'rider',
  'tracking',
  'schedule',
  'changed',
] as const;
export const MessageKindEnum = z.enum(MESSAGE_KINDS);
export type MessageKind = z.infer<typeof MessageKindEnum>;

// Who wrote an order chat line (T87): the customer, the shop (a person) or the system (a status line).
export const MESSAGE_FROM = ['customer', 'shop', 'system'] as const;
export const MessageFromEnum = z.enum(MESSAGE_FROM);
export type MessageFrom = z.infer<typeof MessageFromEnum>;

// Where a chat line was sent (T87): in the app now; Messenger once live chat arrives (MVP B).
export const MESSAGE_VIA = ['app', 'messenger'] as const;
export const MessageViaEnum = z.enum(MESSAGE_VIA);
export type MessageVia = z.infer<typeof MessageViaEnum>;

// Why the chat's typing box is locked (T87): photos and the shop's answers only for now; later the
// Messenger reply window, and orders that are closed.
export const CHAT_LOCKS = ['photos_only', 'window_closed', 'order_closed'] as const;
export const ChatLockEnum = z.enum(CHAT_LOCKS);
export type ChatLock = z.infer<typeof ChatLockEnum>;

// Time slot lengths for advance orders and pickup scheduling (T48).
export const SLOT_LENGTHS = [15, 30, 60] as const;
export const SlotLengthSchema = z.union([z.literal(15), z.literal(30), z.literal(60)]);
export type SlotLength = (typeof SLOT_LENGTHS)[number];

export const SCHEDULE_SLOT_STATES = ['open', 'full'] as const;
export const ScheduleSlotStateEnum = z.enum(SCHEDULE_SLOT_STATES);
export type ScheduleSlotState = z.infer<typeof ScheduleSlotStateEnum>;

// no_times: the shop opens that day but every time has passed (today after the last order time, T128).
export const SCHEDULE_DAY_STATES = ['open', 'closed', 'full', 'too_soon', 'no_times'] as const;
export const ScheduleDayStateEnum = z.enum(SCHEDULE_DAY_STATES);
export type ScheduleDayState = z.infer<typeof ScheduleDayStateEnum>;

export const PAUSE_MODES = ['busy_15', 'busy_30', 'pause', 'resume'] as const;
export const PauseModeEnum = z.enum(PAUSE_MODES);
export type PauseMode = z.infer<typeof PauseModeEnum>;

export const ORDER_TIMING_PHASES = ['scheduled', 'upcoming', 'active', 'done'] as const;
export const OrderTimingPhaseEnum = z.enum(ORDER_TIMING_PHASES);
export type OrderTimingPhase = z.infer<typeof OrderTimingPhaseEnum>;

export const AGE_TONES = ['calm', 'amber', 'red'] as const;
export const AgeToneEnum = z.enum(AGE_TONES);
export type AgeTone = z.infer<typeof AgeToneEnum>;

export const ANNOUNCEMENT_TONES = ['info', 'warning', 'success'] as const;
export const AnnouncementToneEnum = z.enum(ANNOUNCEMENT_TONES);
export type AnnouncementTone = z.infer<typeof AnnouncementToneEnum>;

// The customer avatar picker's face sets (decisions R23, T80): DiceBear Toon Head, Big Smile, Thumbs (a blob
// on the shop's colour) and Adventurer, none of them the owner's faces.
export const AVATAR_SETS = ['toon', 'smile', 'blob', 'adventure'] as const;
export const AvatarSetEnum = z.enum(AVATAR_SETS);
export type AvatarSet = z.infer<typeof AvatarSetEnum>;

// Where a banner's button goes (decision R42): an item's sheet, a category on the menu, or Rewards.
export const BANNER_LINK_KINDS = ['item', 'category', 'rewards'] as const;
export const BannerLinkKindEnum = z.enum(BANNER_LINK_KINDS);
export type BannerLinkKind = z.infer<typeof BannerLinkKindEnum>;

export const OPEN_STATES = ['open', 'closed', 'busy'] as const;
export const OpenStateKindEnum = z.enum(OPEN_STATES);
export type OpenStateKind = z.infer<typeof OpenStateKindEnum>;

export const STOREFRONT_SECTIONS = [
  'banners',
  'announcement',
  'rewards',
  'favourites',
  'categories',
  'bestSellers',
  'about',
  'hours',
  'contact',
  'membersCount',
] as const;
export const StorefrontSectionEnum = z.enum(STOREFRONT_SECTIONS);
export type StorefrontSection = z.infer<typeof StorefrontSectionEnum>;

export const REWARD_STATES = [
  'ready',
  'pending',
  'paused',
  'all_claimed',
  'free_item_sold_out',
  'not_ready',
] as const;
export const RewardStateEnum = z.enum(REWARD_STATES);
export type RewardState = z.infer<typeof RewardStateEnum>;

// Why a basket line can't be ordered as it is.
export const LINE_PROBLEMS = [
  'item_missing',
  'variant_missing',
  'sold_out',
  'sold_out_today',
  'option_missing',
  'option_sold_out',
  'required_missing',
  'too_few',
  'too_many',
  'price_changed',
  'note_too_long',
] as const;
export const LineProblemCodeEnum = z.enum(LINE_PROBLEMS);
export type LineProblemCode = z.infer<typeof LineProblemCodeEnum>;

export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const; // 0 = Sunday, Manila time
export const WeekdaySchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);
export type Weekday = z.infer<typeof WeekdaySchema>;

export const SORT_KINDS = ['category', 'item', 'option'] as const;
export const SortKindEnum = z.enum(SORT_KINDS);
export type SortKind = z.infer<typeof SortKindEnum>;

// What an owner upload is for. Avatar is the owner's own photo; plan_proof is the receipt for the plan,
// which never counts against the shop's storage (decision T66).
export const UPLOAD_KINDS = [
  'logo',
  'banner',
  'item',
  'category',
  'qr',
  'avatar',
  'plan_proof',
  // A photo on a push News (T106), 2:1.
  'news_photo',
] as const;
export const UploadKindEnum = z.enum(UPLOAD_KINDS);
export type UploadKind = z.infer<typeof UploadKindEnum>;

// Every stored file's kind in `media_files` (database step 2, T96): the owner's uploads plus the two a
// customer sends, a payment proof and a member's own photo (T95).
export const MEDIA_KINDS = [...UPLOAD_KINDS, 'proof', 'member_photo'] as const;
export const MediaKindEnum = z.enum(MEDIA_KINDS);
export type MediaKind = z.infer<typeof MediaKindEnum>;

// The Storage buckets: public to read through the CDN, or private behind short signed links.
export const MEDIA_BUCKETS = ['menu', 'look', 'qr', 'profile', 'proofs', 'plan-proofs'] as const;
export const MediaBucketEnum = z.enum(MEDIA_BUCKETS);
export type MediaBucket = z.infer<typeof MediaBucketEnum>;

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

// The owner's picture (T68, T93): seven DiceBear styles, each face made once as a file, our names for them.
export const OWNER_AVATAR_STYLES = [
  'sketch',
  'soft',
  'bright',
  'people',
  'pixel',
  'fun',
  'adventure',
] as const;
export const OwnerAvatarStyleEnum = z.enum(OWNER_AVATAR_STYLES);
export type OwnerAvatarStyle = z.infer<typeof OwnerAvatarStyleEnum>;

// The colour behind a face or initials: one token each, with a dark version (docs/design-tokens.md).
export const AVATAR_THEMES = [
  'sky',
  'mint',
  'sun',
  'blush',
  'lilac',
  'sand',
  'navy',
  'brand',
] as const;
export const AvatarThemeEnum = z.enum(AVATAR_THEMES);
export type AvatarTheme = z.infer<typeof AvatarThemeEnum>;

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

// The plan (T67): trial, paid and due soon, unpaid within the 7-day grace, then paused.
export const PLAN_STATUSES = ['trial', 'active', 'due', 'overdue', 'paused'] as const;
export const PlanStatusEnum = z.enum(PLAN_STATUSES);
export type PlanStatus = z.infer<typeof PlanStatusEnum>;

export const PLAN_PAY_METHODS = ['gcash', 'maya'] as const;
export const PlanPayMethodEnum = z.enum(PLAN_PAY_METHODS);
// How a plan payment arrived: the owner sends GCash or Maya; the founder may record a bank transfer or cash (T88).
export const PLAN_PAID_VIA = ['gcash', 'maya', 'bank', 'cash'] as const;
export const PlanPaidViaEnum = z.enum(PLAN_PAID_VIA);
export type PlanPaidVia = z.infer<typeof PlanPaidViaEnum>;
export type PlanPayMethod = z.infer<typeof PlanPayMethodEnum>;

// voided: an approved payment the founder took back later (a mistake, a bounced transfer; T134).
export const PLAN_PAYMENT_STATUSES = ['pending', 'approved', 'rejected', 'voided'] as const;
export const PlanPaymentStatusEnum = z.enum(PLAN_PAYMENT_STATUSES);
export type PlanPaymentStatus = z.infer<typeof PlanPaymentStatusEnum>;

// How many months one plan payment covers.
export const PLAN_MONTH_CHOICES = [1, 3, 6] as const;
export const PlanMonthsSchema = z.union([z.literal(1), z.literal(3), z.literal(6)]);
export type PlanMonths = z.infer<typeof PlanMonthsSchema>;

// The dashboard's look, kept on the device (decisions T64, T211), in the order the pickers show them. `light`
// is Creamy white and `dark` is Smart App on screen: the saved values stay, so nobody has to pick again.
export const APPEARANCES = ['light', 'dark', 'black', 'system'] as const;
export const AppearanceEnum = z.enum(APPEARANCES);
export type Appearance = z.infer<typeof AppearanceEnum>;

// Owner Home (T69, T70): how today compares with a usual day of the same weekday (words, never a %).
export const PACE_VERDICTS = ['ahead', 'about', 'behind'] as const;
export const PaceVerdictEnum = z.enum(PACE_VERDICTS);
export type PaceVerdict = z.infer<typeof PaceVerdictEnum>;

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

// Where a shop is with Smart App PH. The owner sets up at once; the founder's approval turns the public
// link on and starts the trial (T89). The plan's own states stay in PLAN_STATUSES.
export const SHOP_STAGES = ['setting_up', 'asked', 'live', 'closed'] as const;
export const ShopStageEnum = z.enum(SHOP_STAGES);
export type ShopStage = z.infer<typeof ShopStageEnum>;

// Where a sign-up came from, read from the ad link (T90).
export const SIGNUP_CHANNELS = ['facebook_ad', 'link', 'direct'] as const;
export const SignupChannelEnum = z.enum(SIGNUP_CHANNELS);
export type SignupChannel = z.infer<typeof SignupChannelEnum>;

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

// The plans (T136): Starter ₱399, Pro ₱999 and Business ₱2,999 a month. Every shop is on Starter (its price lives
// in platform_settings and on the shop); Pro and Business come with MVP B's modules. Not stored yet, so no CHECK.
export const PLAN_TIERS = ['starter', 'pro', 'business'] as const;
export const PlanTierEnum = z.enum(PLAN_TIERS);
export type PlanTier = z.infer<typeof PlanTierEnum>;

// What a plan can include beyond Starter (T162). Code reads `planIncludes(tier, feature)`, never a tier name.
export const PLAN_FEATURES = ['order_emails'] as const;
export const PlanFeatureEnum = z.enum(PLAN_FEATURES);
export type PlanFeature = z.infer<typeof PlanFeatureEnum>;
