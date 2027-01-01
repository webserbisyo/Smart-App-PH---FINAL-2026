import { z } from 'zod';
import { ShopKindEnum } from './demo-shop.js';
import {
  CentavosSchema,
  ClockSchema,
  IdSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  LatLngSchema,
  MediaRefSchema,
} from './common.js';
import {
  AnnouncementToneEnum,
  BannerLinkKindEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PhBankEnum,
  FontPairEnum,
  LogoBackgroundEnum,
  LogoShapeEnum,
  OpeningBackgroundEnum,
  OpeningMotionEnum,
  OpeningLoaderEnum,
  OpeningLogoSizeEnum,
  ShopSurfaceEnum,
  SlotLengthSchema,
  StampCardStatusEnum,
  WeekdaySchema,
} from './enums.js';
import { CatalogSchema } from './catalog.js';
import { PointsCardSchema, RewardSchema, StampRuleSchema } from './loyalty.js';

// The maxima mirror the shop_settings CHECKs (X3), so a long value is a field error, not a database error.
export const ShopContactSchema = z.object({
  phone: z.string().min(1).max(20).nullable(),
  messengerUsername: z.string().min(1).max(100).nullable(),
  facebookUrl: z.url().max(200).nullable(),
  googleReviewUrl: z.url().max(300).nullable(),
  address: z.string().min(1).max(200).nullable(),
  showAddress: z.boolean(),
  pin: LatLngSchema.nullable(),
  pickupNote: z.string().max(200).nullable(),
});
export type ShopContact = z.infer<typeof ShopContactSchema>;

export const ShopInfoSchema = z.object({
  name: z.string().min(1).max(60),
  tagline: z.string().max(80).nullable(),
  about: z.string().max(600).nullable(),
  kind: ShopKindEnum,
  isDemo: z.boolean(),
  // The founder's own test shop (T88): kept out of Google like the sample shops (Q4).
  isTest: z.boolean().default(false),
  logo: MediaRefSchema.nullable(),
  contact: ShopContactSchema,
});
export type ShopInfo = z.infer<typeof ShopInfoSchema>;

export const BannerLinkSchema = z.object({
  kind: BannerLinkKindEnum,
  // The item or category id; null for Rewards.
  targetId: IdSchema.nullable(),
});
export type BannerLink = z.infer<typeof BannerLinkSchema>;

// A photo, with optional words and one in-shop button over it (decision R42). Photo-only banners stay valid.
export const BannerSchema = z.object({
  ref: MediaRefSchema,
  alt: z.string().min(1).max(120),
  title: z.string().min(1).max(40).optional(),
  description: z.string().min(1).max(90).optional(),
  link: BannerLinkSchema.optional(),
});
export type Banner = z.infer<typeof BannerSchema>;

// The cover photo on top of Shop info and the Home info card (T206). `y` is which part of the photo shows
// where it is cut: 0 is the top, 100 the bottom.
export const COVER_MIDDLE = 50;
export const CoverPhotoSchema = z.object({
  ref: MediaRefSchema,
  y: z.number().int().min(0).max(100).default(COVER_MIDDLE),
});
export type CoverPhoto = z.infer<typeof CoverPhotoSchema>;

export const AnnouncementSchema = z.object({
  text: z.string().min(1).max(200),
  tone: AnnouncementToneEnum,
  endsAt: IsoDateTimeSchema.nullable(),
});
export type Announcement = z.infer<typeof AnnouncementSchema>;

export const SectionSwitchesSchema = z.object({
  banners: z.boolean(),
  announcement: z.boolean(),
  rewards: z.boolean(),
  favourites: z.boolean(),
  categories: z.boolean(),
  bestSellers: z.boolean(),
  about: z.boolean(),
  hours: z.boolean(),
  contact: z.boolean(),
  membersCount: z.boolean(),
});
export type SectionSwitches = z.infer<typeof SectionSwitchesSchema>;

// A colour as #rrggbb, shared by every colour field (one schema, less code on the customer's phone).
const HexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

// The longest app name (T94); the home screen label still cuts it to about 12 (SHORT_NAME_MAX).
export const OPENING_NAME_MAX = 30;

// The installed app's opening screen (decisions T93, T94): the page colour by default, the brand colour or
// any colour as choices; a short logo motion; the name and tagline under the logo; a loader for slow pages.
export const OpeningScreenSchema = z.object({
  background: OpeningBackgroundEnum,
  // Only for "custom".
  color: HexColorSchema.nullable(),
  motion: OpeningMotionEnum,
  showName: z.boolean(),
  // Shows only when the page takes longer than a second (T94).
  loader: OpeningLoaderEnum.default('dots'),
  logoSize: OpeningLogoSizeEnum.default('medium'),
  // The installed app's name (splash, home screen label, iPhone pictures); null uses the shop name. Receipts,
  // chats and Messenger keep the shop name from Settings (T64).
  appName: z.string().max(OPENING_NAME_MAX).nullable().default(null),
  showTagline: z.boolean().default(false),
});
export type OpeningScreen = z.infer<typeof OpeningScreenSchema>;
export const DEFAULT_OPENING: OpeningScreen = {
  background: 'page',
  color: null,
  motion: 'fade',
  showName: true,
  loader: 'dots',
  logoSize: 'medium',
  appName: null,
  showTagline: false,
};

export const ShopLookSchema = z.object({
  brandColor: HexColorSchema,
  // Light or dark page (decision R2). With a page colour the Editor sets it from that colour (T76 C4).
  surface: ShopSurfaceEnum.default('light'),
  // Optional page colour for the 60 (decisions R52, T76); null keeps the neutral page.
  pageColor: HexColorSchema.nullable().default(null),
  // Optional card colour for the 30 (T76 C3); null lets the cards follow the page.
  cardColor: HexColorSchema.nullable().default(null),
  // The logo's frame (T76 C7).
  logoShape: LogoShapeEnum.default('circle'),
  // Behind a see-through logo (decision T251); a logo with its own background covers it.
  logoBackground: LogoBackgroundEnum.default('soft'),
  // One font pair for the whole shop (decision T79).
  fontPair: FontPairEnum.default('malinaw'),
  banners: z.array(BannerSchema).max(3),
  bannerSeconds: z.number().int().min(3).max(10).default(5),
  // Null shows the first banner instead, or the shop's colour when there is none (T206).
  cover: CoverPhotoSchema.nullable().default(null),
  announcement: AnnouncementSchema.nullable(),
  sections: SectionSwitchesSchema,
  opening: OpeningScreenSchema.default(DEFAULT_OPENING),
});
export type ShopLook = z.infer<typeof ShopLookSchema>;

// One opening range in Manila time; a day may have several. close > open.
export const OpeningRangeSchema = z
  .object({ day: WeekdaySchema, open: ClockSchema, close: ClockSchema })
  .refine((r) => r.close > r.open, { message: 'Closing time must be after opening time' });
export type OpeningRange = z.infer<typeof OpeningRangeSchema>;

export const ClosureSchema = z.object({
  date: IsoDateSchema,
  reason: z.string().max(80).nullable(),
});
export type Closure = z.infer<typeof ClosureSchema>;

// Busy = paused until a time; paused = not taking orders until the owner resumes.
export const ShopPauseSchema = z.object({
  busyUntil: IsoDateTimeSchema.nullable(),
  paused: z.boolean(),
  // The unpaid plan paused it, not the owner (T140): the owner's own Resume cannot open it, paying does.
  plan: z.boolean().optional(),
});
export type ShopPause = z.infer<typeof ShopPauseSchema>;

// A shop may keep up to 3 bank accounts (T84); every other way to pay is one account.
export const BANK_ACCOUNTS_MAX = 3;

export const PaymentAccountSchema = z.object({
  // Stays the same when the account is edited, so orders and Home know which account was paid.
  id: z.string().min(1).max(40),
  method: PaymentMethodEnum,
  // Bank transfers only: which bank (T84). Null for every other way to pay.
  bank: PhBankEnum.nullable(),
  // Transfers: account name and number, optional QR. Cash and COD: both null.
  accountName: z.string().min(1).max(80).nullable(),
  accountNumber: z.string().min(1).max(40).nullable(),
  qr: MediaRefSchema.nullable(),
  // Demo accounts are clearly fake and say so.
  sample: z.boolean(),
});
export type PaymentAccount = z.infer<typeof PaymentAccountSchema>;

/** The shop's ways to pay: ids unique, one account per way except banks (up to 3), each bank named. */
export const PaymentAccountsSchema = z
  .array(PaymentAccountSchema)
  .min(1)
  .superRefine((list, ctx) => {
    const ids = new Set<string>();
    const perMethod = new Map<string, number>();
    list.forEach((a, index) => {
      if (ids.has(a.id))
        ctx.addIssue({ code: 'custom', message: 'duplicate_account', path: [index, 'id'] });
      ids.add(a.id);
      perMethod.set(a.method, (perMethod.get(a.method) ?? 0) + 1);
      if ((a.method === 'bank') !== (a.bank !== null))
        ctx.addIssue({ code: 'custom', message: 'bank_required', path: [index, 'bank'] });
    });
    for (const [method, count] of perMethod) {
      if (count > (method === 'bank' ? BANK_ACCOUNTS_MAX : 1))
        ctx.addIssue({ code: 'custom', message: 'too_many_accounts', path: [] });
    }
  });

export const DistanceRowSchema = z
  .object({
    fromKm: z.number().min(0),
    toKm: z.number().positive(),
    fee: CentavosSchema,
    etaText: z.string().min(1).max(40),
    minOrder: CentavosSchema,
  })
  .refine((r) => r.toKm > r.fromKm, { message: 'toKm must be greater than fromKm' });
export type DistanceRow = z.infer<typeof DistanceRowSchema>;

export const DeliveryZoneSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(60),
  fee: CentavosSchema,
  etaText: z.string().min(1).max(40),
});
export type DeliveryZone = z.infer<typeof DeliveryZoneSchema>;

export const DeliverySettingsSchema = z.object({
  distance: z.array(DistanceRowSchema).max(5),
  zones: z.array(DeliveryZoneSchema).max(20),
  freeDeliveryFrom: CentavosSchema.nullable(),
});
export type DeliverySettings = z.infer<typeof DeliverySettingsSchema>;

// The public part of the stamp card.
export const PublicStampCardSchema = z.object({
  status: StampCardStatusEnum,
  rule: StampRuleSchema,
  reward: RewardSchema,
  // Set when the shop gives points (T240). The rule and reward above then wait for the day it goes back to stamps:
  // read what a member is after with `goalOf`, never straight from the rule.
  points: PointsCardSchema.nullish(),
});
export type PublicStampCard = z.infer<typeof PublicStampCardSchema>;

// T195: how much of a booked order is paid ahead: a share of the total, or a fixed amount in centavos.
export const DOWNPAYMENT_KINDS = ['percent', 'amount'] as const;
export const DownpaymentKindEnum = z.enum(DOWNPAYMENT_KINDS);
export type DownpaymentKind = z.infer<typeof DownpaymentKindEnum>;
export const DOWNPAYMENT_PERCENT = { min: 5, max: 95 } as const;
export const DownpaymentSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('percent'),
    value: z.number().int().min(DOWNPAYMENT_PERCENT.min).max(DOWNPAYMENT_PERCENT.max),
  }),
  z.object({ kind: z.literal('amount'), value: CentavosSchema.min(100) }),
]);
export type Downpayment = z.infer<typeof DownpaymentSchema>;

export const StorefrontSchema = z.object({
  // The link this page was asked with, so every link on it stays on the same address.
  slug: z.string().min(1).max(40),
  // Opened with a link the shop had before (T263): its link now.
  movedTo: z.string().optional(),
  info: ShopInfoSchema,
  look: ShopLookSchema,
  hours: z.array(OpeningRangeSchema),
  closures: z.array(ClosureSchema),
  pause: ShopPauseSchema,
  orderTypes: z.array(OrderTypeEnum).min(1),
  prepMinutes: z.number().int().min(5).max(180).default(20),
  takeOrdersWhileClosed: z.boolean(),
  // New shops take orders up to 3 days ahead (T83); the owner changes it in Booking rules.
  daysAhead: z.number().int().min(1).max(60).default(3),
  slotMinutes: SlotLengthSchema.default(30),
  ordersPerSlot: z.number().int().min(1).max(50).nullable().default(null),
  payments: PaymentAccountsSchema,
  codMaxTotal: CentavosSchema.nullable(),
  // Null = off (T195): every order is paid in full, as before.
  downpayment: DownpaymentSchema.nullable().default(null),
  delivery: DeliverySettingsSchema,
  stampCard: PublicStampCardSchema,
  membersCount: z.number().int().min(0),
  // A voucher is on (T241), so checkout has a place for a code.
  vouchers: z.boolean().default(false),
});
export type Storefront = z.infer<typeof StorefrontSchema>;

// Booking rules that the owner reads and saves (T48).
export const BookingRulesSchema = z.object({
  daysAhead: z.number().int().min(1).max(60),
  slotMinutes: SlotLengthSchema,
  ordersPerSlot: z.number().int().min(1).max(50).nullable(),
  prepMinutes: z.number().int().min(5).max(180),
  takeOrdersWhileClosed: z.boolean(),
});
export type BookingRules = z.infer<typeof BookingRulesSchema>;

// What the storefront reads for one shop: the public shop and what it sells.
export const PublicShopSchema = z.object({
  storefront: StorefrontSchema,
  catalog: CatalogSchema,
});
export type PublicShop = z.infer<typeof PublicShopSchema>;
