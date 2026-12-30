import { z } from 'zod';
import {
  CentavosSchema,
  IdSchema,
  IsoDateTimeSchema,
  LatLngSchema,
  MediaRefSchema,
} from './common.js';
import { OwnerAvatarSchema } from './owner-avatar.js';
import {
  ClaimStatusEnum,
  LedgerKindEnum,
  LoyaltyUnitEnum,
  ManualReasonEnum,
  RewardKindEnum,
  StampPeriodEnum,
} from './enums.js';

export const StampRuleSchema = z
  .object({
    // Subtotal before the reward discount.
    minOrderTotal: CentavosSchema,
    stampsNeeded: z.number().int().min(4).max(20),
    welcomeStamps: z.union([z.literal(0), z.literal(1)]),
    // At most this many earned stamps per member per period (default 1 per day, S24); null = no cap.
    maxEarned: z.number().int().min(1).max(10).nullable(),
    period: StampPeriodEnum.nullable(),
  })
  .refine((r) => (r.maxEarned === null) === (r.period === null), {
    message: 'maxEarned and period go together',
  });
export type StampRule = z.infer<typeof StampRuleSchema>;

export const RewardSchema = z
  .object({
    kind: RewardKindEnum,
    // Discount amount in centavos (discount only).
    amount: CentavosSchema.nullable(),
    // The free item and its variant (free_item only).
    itemId: IdSchema.nullable(),
    variantId: IdSchema.nullable(),
    title: z.string().min(1).max(60),
    description: z.string().max(200).nullable(),
    image: MediaRefSchema.nullable(),
    // Limited prizes (S26): null = unlimited.
    quantityTotal: z.number().int().min(1).nullable(),
    quantityLeft: z.number().int().min(0).nullable(),
    onePerCustomer: z.boolean(),
  })
  .refine((r) => r.kind !== 'discount' || (r.amount !== null && r.amount > 0), {
    message: 'A discount needs an amount',
  })
  .refine((r) => r.kind !== 'free_item' || (r.itemId !== null && r.variantId !== null), {
    message: 'A free item needs an item and a variant',
  })
  .refine((r) => (r.quantityTotal === null) === (r.quantityLeft === null), {
    message: 'quantityTotal and quantityLeft go together',
  })
  .refine((r) => r.quantityTotal === null || (r.quantityLeft ?? 0) <= r.quantityTotal, {
    message: 'quantityLeft cannot be more than quantityTotal',
  });
export type Reward = z.infer<typeof RewardSchema>;

// Points (T240): a shop that gives points instead of stamps. Up to 6 prizes, lowest points first.
export const POINT_PRIZES_MAX = 6;

export const PointPrizeSchema = z.object({
  id: IdSchema,
  points: z.number().int().min(1).max(5000),
  kind: z.enum(['discount', 'free_item']),
  // Centavos off (discount only).
  amount: CentavosSchema.nullable(),
  itemId: IdSchema.nullable(),
  variantId: IdSchema.nullable(),
  title: z.string().min(1).max(60),
  image: MediaRefSchema.nullable(),
});
export type PointPrize = z.infer<typeof PointPrizeSchema>;

export const PointsCardSchema = z.object({
  // 1 point for every so many whole pesos really paid for the items.
  pesosPerPoint: z.number().int().min(1).max(1000),
  // What one stamp was worth when the shop changed over. The welcome stamp and one tap at the counter give this.
  perStamp: z.number().int().min(1).max(100),
  prizes: z.array(PointPrizeSchema),
});
export type PointsCard = z.infer<typeof PointsCardSchema>;

export const LedgerEntrySchema = z.object({
  kind: LedgerKindEnum,
  delta: z.number().int(),
  // Manual changes show the category only, never the owner's private note.
  reasonCategory: ManualReasonEnum.nullable(),
  orderNo: z.number().int().min(1).nullable(),
  at: IsoDateTimeSchema,
  // What it was counted in; left out means a stamp.
  unit: LoyaltyUnitEnum.optional(),
});
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

export const RewardClaimSchema = z.object({
  code: z.string().min(4).max(16),
  status: ClaimStatusEnum,
  qrUrl: z.url(),
  title: z.string().min(1),
  createdAt: IsoDateTimeSchema,
});
export type RewardClaim = z.infer<typeof RewardClaimSchema>;

// Saved addresses per member.
export const MEMBER_ADDRESSES_MAX = 10;

export const CustomerAddressSchema = z.object({
  id: IdSchema,
  label: z.string().min(1).max(30),
  addressLine: z.string().min(1).max(160),
  houseNo: z.string().max(40).nullable(),
  floor: z.string().max(40).nullable(),
  landmark: z.string().max(120).nullable(),
  spot: LatLngSchema.nullable(),
  zoneId: IdSchema.nullable(),
  // Checkout starts with this one (T217); at most one per member.
  isDefault: z.boolean().default(false),
});
export type CustomerAddress = z.infer<typeof CustomerAddressSchema>;

export const MemberAccountSchema = z.object({
  name: z.string().min(1).max(80),
  phone: z.string().min(1),
  // Null for a member the shop added by mobile number only (T216).
  email: z.email().nullable(),
  balance: z.number().int().min(0),
  pendingStamps: z.number().int().min(0),
  rewardReady: z.boolean(),
  // A code the shop scans or types to find this member (N6).
  memberCode: z.string().min(4).max(16),
  joinedAt: IsoDateTimeSchema,
  history: z.array(LedgerEntrySchema),
  // Prize claims (custom prizes), newest first: the code and QR the counter checks.
  claims: z.array(RewardClaimSchema),
  // The member's picture (T95), the same shape as the owner's; null until they pick one (the shop then
  // shows defaultMemberPicture, the first letter of their name).
  avatar: OwnerAvatarSchema.nullable().default(null),
  // The welcome stamp waits until this member turns on notifications on a phone (T141): true while the card
  // is On, gives a welcome stamp and this member has not had one.
  welcomeWaiting: z.boolean().default(false),
  // Delivery addresses kept on the account (T215), oldest first, so checkout fills in on a new phone.
  addresses: z.array(CustomerAddressSchema).default([]),
});
export type MemberAccount = z.infer<typeof MemberAccountSchema>;

// The email a customer joins with (the code goes here).
export const CustomerEmailSchema = z.email().max(120);

export const SendCodeResultSchema = z.object({
  sentAt: IsoDateTimeSchema,
  resendAt: IsoDateTimeSchema,
  // Mock mode in a dev build only: the code to type (always 123456). Never set in production.
  devCode: z.string().nullable(),
});
export type SendCodeResult = z.infer<typeof SendCodeResultSchema>;

export const CustomerSessionSchema = z.object({
  email: z.email(),
  verifiedAt: IsoDateTimeSchema,
});
export type CustomerSession = z.infer<typeof CustomerSessionSchema>;
