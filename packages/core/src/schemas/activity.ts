import { z } from 'zod';
import { CentavosSchema, IdSchema, IsoDateTimeSchema } from './common.js';
import {
  AskCauseEnum,
  AskReplyEnum,
  AskStatusEnum,
  CardKindEnum,
  CashInWhyEnum,
  CashOutWhyEnum,
  DiscountWhyEnum,
  ReturnReasonEnum,
} from './ask-enums.js';
import {
  CashierLimitEnum,
  GiveBackCauseEnum,
  LoyaltyUnitEnum,
  ManualReasonEnum,
  OrderPaymentKindEnum,
  PaymentMethodEnum,
} from './enums.js';
import { ReturnedItemSchema } from './returns.js';
import { StaffFaceSchema } from './team.js';

// Who did something in the shop (T226). `support` is Smart App PH in help mode; `staff` is one of the team (T227),
// with their name and face as they are now.
export const ActorSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('owner') }),
  z.object({ kind: z.literal('support') }),
  z.object({ kind: z.literal('staff'), person: StaffFaceSchema }),
]);
export type Actor = z.infer<typeof ActorSchema>;

/** Whose lines to show: the owner's, our support's, or one person's id. */
export type ActivityWho = string;
export const actorKey = (actor: Actor): ActivityWho =>
  actor.kind === 'staff' ? actor.person.id : actor.kind;

// One amount that came in or went back on an order, for the owner's order panel.
export const OrderPaymentSchema = z.object({
  id: IdSchema,
  kind: OrderPaymentKindEnum,
  // Why it went back; null for money that came in.
  cause: GiveBackCauseEnum.nullable(),
  method: PaymentMethodEnum,
  amount: CentavosSchema,
  at: IsoDateTimeSchema,
  // Null when it was copied from an order made before payments had their own rows.
  by: ActorSchema.nullable(),
  // It came from a payment photo we approved.
  photo: z.boolean(),
  // T230: who said yes when it was more than the person may give back alone, and what came back and why.
  yes: ActorSchema.nullable().default(null),
  back: z
    .object({ why: ReturnReasonEnum, items: z.array(ReturnedItemSchema) })
    .nullable()
    .default(null),
});
export type OrderPayment = z.infer<typeof OrderPaymentSchema>;

/** A senior or PWD card as the shop sees it once it is saved: the last numbers only (T231). */
export const ShownCardSchema = z.object({
  kind: CardKindEnum,
  ending: z.string().min(1),
  name: z.string().min(1),
});
export type ShownCard = z.infer<typeof ShownCardSchema>;

const line = { id: z.string().min(1), at: IsoDateTimeSchema, by: ActorSchema };
const onOrder = z.object({ id: IdSchema, orderNo: z.number().int().min(1) });
const onMember = z.object({ id: IdSchema, name: z.string().min(1) });
// Who said yes to it (T230); null when nobody had to.
const yes = ActorSchema.nullable().default(null);

/**
 * One line of Activity (T226). Each kind is read from the table that already keeps it, so a line can never say
 * something else than the order, the member or the photo it is about. No mobile numbers and no addresses.
 */
export const ActivityLineSchema = z.discriminatedUnion('kind', [
  z.object({
    ...line,
    kind: z.literal('give_back'),
    order: onOrder,
    amount: CentavosSchema,
    method: PaymentMethodEnum,
    yes,
    // Items that came back (T230): "Smash Classic, 2 Fries" and why. Null for change and a cancel sent later.
    subject: z.string().nullable().default(null),
    why: ReturnReasonEnum.nullable().default(null),
  }),
  // `amount` is what went back to the customer; 0 when nothing was paid yet, or when it is sent later.
  z.object({
    ...line,
    kind: z.literal('cancelled'),
    order: onOrder,
    amount: CentavosSchema,
    note: z.string().nullable(),
    yes,
  }),
  // A question no money followed: a no, no answer, taken back, or promised for later and not sent yet (T230).
  z.object({
    ...line,
    kind: z.literal('asked'),
    cause: AskCauseEnum.default('returned'),
    // Null for pesos off a sale that never became an order (T231), and for cash from the drawer (T232).
    order: onOrder.nullable(),
    amount: CentavosSchema,
    status: AskStatusEnum,
    reply: AskReplyEnum.nullable(),
    answer: ActorSchema.nullable(),
  }),
  // A discount at the counter (T231): on which cards, or why, and with whose yes.
  z.object({
    ...line,
    kind: z.literal('discount'),
    order: onOrder,
    amount: CentavosSchema,
    cards: z.array(ShownCardSchema),
    why: DiscountWhyEnum.nullable(),
    yes,
    // On how many other orders of that day one of these cards was used too.
    again: z.number().int().min(0),
  }),
  z.object({
    ...line,
    kind: z.literal('discount_off'),
    order: onOrder,
    amount: CentavosSchema,
  }),
  // The cash drawer (T232): `amount` is what was inside at the start.
  z.object({ ...line, kind: z.literal('drawer_opened'), amount: CentavosSchema }),
  // Whose drawer it was, what should have been inside and what was. `counted` is null when nobody counted it.
  z.object({
    ...line,
    kind: z.literal('drawer_closed'),
    whose: ActorSchema,
    shouldBe: z.number().int(),
    counted: CentavosSchema.nullable(),
  }),
  z.object({
    ...line,
    kind: z.literal('cash_out'),
    amount: CentavosSchema,
    why: CashOutWhyEnum,
    note: z.string().nullable(),
    yes,
  }),
  z.object({
    ...line,
    kind: z.literal('cash_in'),
    amount: CentavosSchema,
    why: CashInWhyEnum,
    note: z.string().nullable(),
  }),
  z.object({
    ...line,
    kind: z.literal('photo_approved'),
    order: onOrder,
    amount: CentavosSchema.nullable(),
  }),
  z.object({
    ...line,
    kind: z.literal('photo_refused'),
    order: onOrder,
    note: z.string().nullable(),
  }),
  z.object({
    ...line,
    kind: z.literal('order_changed'),
    order: onOrder,
    before: CentavosSchema,
    after: CentavosSchema,
  }),
  // Stamps by hand: above zero given, below zero taken off.
  z.object({
    ...line,
    kind: z.literal('stamps'),
    member: onMember,
    count: z.number().int(),
    // Left out means stamps (T240).
    unit: LoyaltyUnitEnum.optional(),
    reason: ManualReasonEnum.nullable(),
    note: z.string().nullable(),
  }),
  z.object({
    ...line,
    kind: z.literal('stamps_undone'),
    member: onMember,
    count: z.number().int(),
  }),
  z.object({
    ...line,
    kind: z.literal('prize_given'),
    member: onMember,
    // The prize's own name; null for a menu item handed over at the counter.
    subject: z.string().min(1).nullable(),
  }),
  // A pasted list of members is one line: no member, and how many.
  z.object({
    ...line,
    kind: z.literal('member_changed'),
    member: onMember.nullable(),
    count: z.number().int().min(1),
    what: z.enum(['added', 'name', 'phone', 'email', 'starter_pin']),
  }),
  z.object({
    ...line,
    kind: z.literal('price_changed'),
    itemId: IdSchema.nullable(),
    subject: z.string().min(1),
    before: CentavosSchema,
    after: CentavosSchema,
  }),
  z.object({
    ...line,
    kind: z.enum(['item_sold_out', 'item_back']),
    itemId: IdSchema.nullable(),
    subject: z.string().min(1),
  }),
  // The stock count (T235): what was counted in one go is one line. `subject` is the size when it was only one.
  z.object({
    ...line,
    kind: z.enum(['stock_started', 'stock_counted']),
    count: z.number().int().min(1),
    subject: z.string().min(1).nullable(),
    // Fewer and more on the shelf than there should have been; both 0 for a first count.
    missing: z.number().int().min(0),
    extra: z.number().int().min(0),
  }),
  z.object({
    ...line,
    kind: z.literal('stock_added'),
    subject: z.string().min(1),
    qty: z.number().int().min(1),
  }),
  z.object({
    ...line,
    kind: z.enum(['account_added', 'account_changed', 'account_removed']),
    subject: z.string().min(1),
  }),
  // The team (T227): the person's or the device's name.
  z.object({
    ...line,
    kind: z.enum([
      'person_added',
      'job_changed',
      'person_off',
      'person_on',
      'pin_new',
      'device_added',
      'device_off',
    ]),
    subject: z.string().min(1),
  }),
  z.object({ ...line, kind: z.literal('limit_changed'), limit: CashierLimitEnum }),
  // Vouchers (T241): the code.
  z.object({
    ...line,
    kind: z.enum([
      'voucher_added',
      'voucher_changed',
      'voucher_off',
      'voucher_on',
      'voucher_removed',
    ]),
    subject: z.string().min(1),
  }),
  // The new link (T263).
  z.object({ ...line, kind: z.literal('link_changed'), subject: z.string().min(1) }),
  z.object({ ...line, kind: z.enum(['shop_busy', 'shop_paused', 'shop_opened']) }),
]);
export type ActivityLine = z.infer<typeof ActivityLineSchema>;
export type ActivityKind = ActivityLine['kind'];

export const ActivityPageSchema = z.object({
  lines: z.array(ActivityLineSchema),
  // Sent back for the next, older page; null at the end.
  next: z.string().nullable(),
});
export type ActivityPage = z.infer<typeof ActivityPageSchema>;

/** One person's part of today: money they let out (discounts and cash from the drawer too), and stamps by hand. */
export const ActivityPersonSchema = z.object({
  by: ActorSchema,
  out: CentavosSchema,
  outTimes: z.number().int().min(0),
  stamps: z.number().int().min(0),
});
export type ActivityPerson = z.infer<typeof ActivityPersonSchema>;

/** Today's money that went out and the stamps nobody bought, beside the list. */
export const ActivityTodaySchema = z.object({
  gaveBack: CentavosSchema,
  gaveBackTimes: z.number().int().min(0),
  cancelled: CentavosSchema,
  cancelledTimes: z.number().int().min(0),
  stampsByHand: z.number().int().min(0),
  // T231: what was given off at the counter on orders that were not cancelled.
  discounts: CentavosSchema.default(0),
  discountsTimes: z.number().int().min(0).default(0),
  // T232: cash that was spent from the drawer. The safe and change are still the shop's money.
  cashOut: CentavosSchema.default(0),
  cashOutTimes: z.number().int().min(0).default(0),
  // The owner first, then the team (T227): the faces above the list. Our support only when they did something.
  people: z.array(ActivityPersonSchema),
});
export type ActivityToday = z.infer<typeof ActivityTodaySchema>;
