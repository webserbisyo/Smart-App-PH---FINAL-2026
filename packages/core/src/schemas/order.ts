import { z } from 'zod';
import { BasketLineSchema, NOTE_MAX } from './basket.js';
import { VOUCHER_PROBLEMS, VoucherKindEnum } from './voucher-enums.js';
import { ReceiptSettingsSchema } from './receipt.js';
import {
  CentavosSchema,
  IdSchema,
  IsoDateTimeSchema,
  LatLngSchema,
  MediaRefSchema,
} from './common.js';
import {
  LineProblemCodeEnum,
  LoyaltyUnitEnum,
  MessageFromEnum,
  MessageKindEnum,
  MessageViaEnum,
  OpenStateKindEnum,
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  PhBankEnum,
  ProofStatusEnum,
} from './enums.js';

export const CustomerDetailsSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    phone: z.string().trim().min(1).max(20),
    email: z.email().nullable(),
  })
  .strict();
export type CustomerDetails = z.infer<typeof CustomerDetailsSchema>;

export const DeliveryDetailsSchema = z
  .object({
    spot: LatLngSchema.nullable(),
    zoneId: IdSchema.nullable(),
    addressLine: z.string().trim().min(1).max(160),
    houseNo: z.string().max(40).nullable(),
    floor: z.string().max(40).nullable(),
    landmark: z.string().max(120).nullable(),
  })
  .strict();
export type DeliveryDetails = z.infer<typeof DeliveryDetailsSchema>;

// What the phone sends. Strict and price-free: the server works out every amount.
export const OrderPayloadSchema = z
  .object({
    type: OrderTypeEnum,
    scheduledAt: IsoDateTimeSchema.nullable(),
    lines: z.array(BasketLineSchema.strict()).min(1).max(50),
    customer: CustomerDetailsSchema,
    delivery: DeliveryDetailsSchema.nullable(),
    paymentMethod: PaymentMethodEnum,
    // Which of the shop's accounts (T84); left out, the first account for the method is used.
    paymentAccountId: z.string().min(1).max(40).nullable().optional(),
    note: z
      .string()
      .max(NOTE_MAX * 2)
      .nullable(),
    useReward: z.boolean(),
    // Which prize, in a shop that gives points (T240).
    prizeId: IdSchema.nullish(),
    // A voucher's code, as it was typed (T241); it takes the place of a prize.
    voucherCode: z.string().max(40).nullish(),
  })
  .strict();
export type OrderPayload = z.infer<typeof OrderPayloadSchema>;

export const PlaceOrderInputSchema = z
  .object({ payload: OrderPayloadSchema, clientKey: z.string().min(8).max(64) })
  .strict();
export type PlaceOrderInput = z.infer<typeof PlaceOrderInputSchema>;

export const LineProblemSchema = z.object({
  code: LineProblemCodeEnum,
  // The add-on group a problem is about, so the screen can name it.
  groupId: IdSchema.nullable(),
  groupName: z.string().nullable(),
  // `few_left`: how many there still are.
  left: z.number().int().min(1).optional(),
});
export type LineProblem = z.infer<typeof LineProblemSchema>;

export const QuoteLineSchema = z.object({
  identity: z.string().min(1),
  itemId: IdSchema,
  variantId: IdSchema,
  optionIds: z.array(IdSchema),
  qty: z.number().int().min(1),
  name: z.string(),
  variantLabel: z.string().nullable(),
  optionLabels: z.array(z.string()),
  note: z.string(),
  unitPrice: CentavosSchema,
  lineTotal: CentavosSchema,
  photo: MediaRefSchema.nullable(),
  // A line with problems is flagged and left out of the total.
  problems: z.array(LineProblemSchema),
});
export type QuoteLine = z.infer<typeof QuoteLineSchema>;

export const QUOTE_PROBLEMS = [
  'shop_closed',
  'shop_paused',
  'shop_busy',
  'fulfillment_unavailable',
  'payment_unavailable',
  'cod_limit',
  'zone_required',
  'out_of_range',
  'below_min_order',
  'slot_unavailable',
  // The booked time is full (T129); before, a full time made the price check fail outright.
  'slot_full',
  'reward_unavailable',
  'empty_basket',
  ...VOUCHER_PROBLEMS,
] as const;
export const QuoteProblemCodeEnum = z.enum(QUOTE_PROBLEMS);
export type QuoteProblemCode = z.infer<typeof QuoteProblemCodeEnum>;

export const QuoteProblemSchema = z.object({
  code: QuoteProblemCodeEnum,
  // Numbers the words need: the COD limit, the max km, the minimum order, what a voucher still needs.
  amount: CentavosSchema.nullable(),
  km: z.number().nullable(),
  // The day a voucher ended.
  day: z.string().optional(),
  // The free item that is not in the order yet.
  item: z.object({ itemId: IdSchema, variantId: IdSchema }).optional(),
});
export type QuoteProblem = z.infer<typeof QuoteProblemSchema>;

export const OpenStateSchema = z.object({
  state: OpenStateKindEnum,
  // When open: closing time. When closed: next opening (null = none in the next 7 days).
  closesAt: IsoDateTimeSchema.nullable(),
  nextOpening: IsoDateTimeSchema.nullable(),
  busyUntil: IsoDateTimeSchema.nullable(),
  paused: z.boolean(),
});
export type OpenState = z.infer<typeof OpenStateSchema>;

export const TotalsSchema = z.object({
  subtotal: CentavosSchema,
  discount: CentavosSchema,
  deliveryFee: CentavosSchema,
  total: CentavosSchema,
});
export type Totals = z.infer<typeof TotalsSchema>;

/** The voucher on an order (T241). */
export const UsedVoucherSchema = z.object({
  code: z.string().min(1),
  kind: VoucherKindEnum,
  title: z.string(),
  amount: CentavosSchema,
});
export type UsedVoucher = z.infer<typeof UsedVoucherSchema>;

export const QuoteSchema = TotalsSchema.extend({
  lines: z.array(QuoteLineSchema),
  // The member's prize on this order and the stamps or points it takes (T240). `id` only for a points prize.
  prize: z
    .object({
      id: IdSchema.nullable(),
      uses: z.number().int().min(1),
      title: z.string(),
    })
    .nullable()
    .default(null),
  // T241: `amount` is a part of `discount`, or the delivery fee nobody pays.
  voucher: UsedVoucherSchema.extend({ id: IdSchema }).nullable().default(null),
  distanceM: z.number().int().min(0).nullable(),
  slots: z.array(IsoDateTimeSchema),
  openState: OpenStateSchema,
  readyEstimate: IsoDateTimeSchema.nullable(),
  // What to send now on an order paid ahead (T195); null = the whole total, as usual.
  downpayment: CentavosSchema.nullable().default(null),
  problems: z.array(QuoteProblemSchema),
});
export type Quote = z.infer<typeof QuoteSchema>;

export const OrderEventSchema = z.object({
  status: OrderStatusEnum,
  at: IsoDateTimeSchema,
});
export type OrderEvent = z.infer<typeof OrderEventSchema>;

export const ProofSchema = z.object({
  id: IdSchema,
  status: ProofStatusEnum,
  referenceNo: z.string().min(1).max(40),
  path: z.string().min(1),
  uploadedAt: IsoDateTimeSchema,
  rejectReason: z.string().max(200).nullable(),
});
export type Proof = z.infer<typeof ProofSchema>;

// The order thread: proof first, then system lines. No chat posts in A (S7).
export const OrderMessageSchema = z.object({
  id: IdSchema,
  kind: MessageKindEnum,
  at: IsoDateTimeSchema,
  status: OrderStatusEnum.nullable(),
  proof: ProofSchema.nullable(),
  text: z.string().max(300).nullable(),
  // T87: who wrote it, where it was sent, and when the other side saw it. Defaults keep older saved
  // receipts readable.
  from: MessageFromEnum.default('system'),
  via: MessageViaEnum.default('app'),
  seenAt: IsoDateTimeSchema.nullable().default(null),
});
export type OrderMessage = z.infer<typeof OrderMessageSchema>;

export const ReceiptLineSchema = z.object({
  name: z.string(),
  variantLabel: z.string().nullable(),
  optionLabels: z.array(z.string()),
  note: z.string(),
  qty: z.number().int().min(1),
  unitPrice: CentavosSchema,
  lineTotal: CentavosSchema,
  itemId: IdSchema,
  variantId: IdSchema,
  optionIds: z.array(IdSchema),
});
export type ReceiptLine = z.infer<typeof ReceiptLineSchema>;

export const PaymentInstructionsSchema = z.object({
  method: PaymentMethodEnum,
  // The shop's account the customer pays (T84), so Home can show each bank and wallet on its own.
  accountId: z.string().min(1).max(40).nullable(),
  bank: PhBankEnum.nullable(),
  accountName: z.string().nullable(),
  accountNumber: z.string().nullable(),
  qr: MediaRefSchema.nullable(),
  // What to send now: the downpayment when there is one, else what is left (T195).
  amount: CentavosSchema,
});
export type PaymentInstructions = z.infer<typeof PaymentInstructionsSchema>;

export const RiderSchema = z.object({
  name: z.string().min(1).max(60),
  phone: z.string().min(1).max(20).nullable(),
  provider: z.string().max(40).nullable(),
});
export type Rider = z.infer<typeof RiderSchema>;

export const RefundSchema = z.object({
  amount: CentavosSchema,
  reason: z.string().min(1).max(200),
  at: IsoDateTimeSchema,
});
export type Refund = z.infer<typeof RefundSchema>;

export const OrderRatingSchema = z.object({
  stars: z.number().int().min(1).max(5),
  comment: z.string().max(300).nullable(),
  at: IsoDateTimeSchema,
});
export type OrderRating = z.infer<typeof OrderRatingSchema>;

// T256: moved here from owner-orders.ts so the customer's receipt can carry it.
// How far a member is: stamps toward the prize, or the points they have (T240, with what a first prize needs).
export const MemberStampsSchema = z.object({
  have: z.number().int().nonnegative(),
  goal: z.number().int().positive(),
  unit: LoyaltyUnitEnum.optional(),
});
export type MemberStamps = z.infer<typeof MemberStampsSchema>;

export const OrderReceiptSchema = z.object({
  slug: z.string().min(1),
  orderNo: z.number().int().min(1),
  token: z.string().min(8),
  type: OrderTypeEnum,
  status: OrderStatusEnum,
  paymentStatus: PaymentStatusEnum,
  paymentMethod: PaymentMethodEnum,
  placedAt: IsoDateTimeSchema,
  scheduledAt: IsoDateTimeSchema.nullable(),
  customerName: z.string().min(1),
  deliveryAddress: z.string().nullable(),
  events: z.array(OrderEventSchema),
  messages: z.array(OrderMessageSchema),
  lines: z.array(ReceiptLineSchema).min(1),
  totals: TotalsSchema,
  // T195: paid so far, the part asked ahead (null = the whole total at once) and how the rest was paid.
  // Defaults keep older saved receipts readable.
  paidAmount: CentavosSchema.default(0),
  downpayment: CentavosSchema.nullable().default(null),
  balanceMethod: PaymentMethodEnum.nullable().default(null),
  // T230: money that went back for items after the order was finished.
  returnedAmount: CentavosSchema.default(0),
  rewardTitle: z.string().nullable(),
  // T231: what the discount row says when it is more than "Discount": "Senior discount".
  discountLabel: z.string().nullable().default(null),
  // T241: 0 off while an edited order is too small for it.
  voucher: UsedVoucherSchema.nullable().default(null),
  payment: PaymentInstructionsSchema.nullable(),
  rider: RiderSchema.nullable(),
  trackingUrl: z.url().nullable(),
  refund: RefundSchema.nullable(),
  rating: OrderRatingSchema.nullable(),
  cancelReason: z.string().nullable(),
  // Unpaid transfers only: pay before this time or the order expires.
  expiresAt: IsoDateTimeSchema.nullable(),
  note: z.string().nullable(),
  dueAt: IsoDateTimeSchema,
  startBy: IsoDateTimeSchema,
  pickupCode: z.string().length(4),
  // T256: the shop's own receipt look (Settings › Receipt), so the customer's slip is the paper that prints, and the
  // member's card on it. Null on older saved receipts and sample shops: the slip then uses the look every shop starts with.
  paper: ReceiptSettingsSchema.nullable().default(null),
  memberStamps: MemberStampsSchema.nullable().default(null),
});
export type OrderReceipt = z.infer<typeof OrderReceiptSchema>;

// One row on My orders.
export const OrderRowSchema = z.object({
  slug: z.string().min(1),
  token: z.string().min(8),
  orderNo: z.number().int().min(1),
  type: OrderTypeEnum,
  status: OrderStatusEnum,
  paymentStatus: PaymentStatusEnum,
  total: CentavosSchema,
  placedAt: IsoDateTimeSchema,
  scheduledAt: IsoDateTimeSchema.nullable(),
  itemCount: z.number().int().min(1),
  summary: z.string(),
  // Photos of the first items (up to 3), for the thumbnails on My orders.
  photos: z.array(MediaRefSchema).max(3),
  paymentMethod: PaymentMethodEnum,
  // Unpaid transfers only: pay before this time or the order expires.
  expiresAt: IsoDateTimeSchema.nullable(),
  // Stars the customer gave, once rated.
  ratingStars: z.number().int().min(1).max(5).nullable(),
  // T195: money in so far; a downpayment counts, so the order no longer waits for a photo.
  paidAmount: CentavosSchema.default(0),
});
export type OrderRow = z.infer<typeof OrderRowSchema>;
