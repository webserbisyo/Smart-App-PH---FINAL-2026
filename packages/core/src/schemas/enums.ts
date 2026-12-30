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

// What sits behind a see-through logo (decision T251): nothing, white, or a soft shade of the shop colour.
export const LOGO_BACKGROUNDS = ['none', 'white', 'soft'] as const;
export const LogoBackgroundEnum = z.enum(LOGO_BACKGROUNDS);
export type LogoBackground = z.infer<typeof LogoBackgroundEnum>;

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

export const ORDER_PAYMENT_BY = ['staff', 'support', 'copied'] as const;
export const OrderPaymentByEnum = z.enum(ORDER_PAYMENT_BY);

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
  // The shop changed over from stamps to points or back (T240).
  'converted',
] as const;
export const LedgerKindEnum = z.enum(LEDGER_KINDS);
export type LedgerKind = z.infer<typeof LedgerKindEnum>;

// What a shop's card counts (T240): stamps or points, never both.
export const LOYALTY_UNITS = ['stamp', 'point'] as const;
export const LoyaltyUnitEnum = z.enum(LOYALTY_UNITS);
export type LoyaltyUnit = z.infer<typeof LoyaltyUnitEnum>;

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
  // More than the shop has left of a size it counts (T235).
  'few_left',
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

// Where a shop is with Smart App PH. The owner sets up at once; the founder's approval turns the public
// link on and starts the trial (T89). The plan's own states stay in PLAN_STATUSES.
export const SHOP_STAGES = ['setting_up', 'asked', 'live', 'closed'] as const;
export const ShopStageEnum = z.enum(SHOP_STAGES);
export type ShopStage = z.infer<typeof ShopStageEnum>;

// Where a sign-up came from, read from the ad link (T90).
export const SIGNUP_CHANNELS = ['facebook_ad', 'link', 'direct'] as const;
export const SignupChannelEnum = z.enum(SIGNUP_CHANNELS);
export type SignupChannel = z.infer<typeof SignupChannelEnum>;

// The plans (T136): Starter ₱399, Pro ₱999 and Business ₱2,999 a month. Every shop is on Starter (its price lives
// in platform_settings and on the shop); Pro and Business come with MVP B's modules. Not stored yet, so no CHECK.
export const PLAN_TIERS = ['starter', 'pro', 'business'] as const;
export const PlanTierEnum = z.enum(PLAN_TIERS);
export type PlanTier = z.infer<typeof PlanTierEnum>;

// What a plan can include beyond Starter (T162). Code reads `planIncludes(tier, feature)`, never a tier name.
export const PLAN_FEATURES = ['order_emails'] as const;
export const PlanFeatureEnum = z.enum(PLAN_FEATURES);
export type PlanFeature = z.infer<typeof PlanFeatureEnum>;
