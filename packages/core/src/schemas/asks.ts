// "Can I give back 350 pesos?" (T230): a cashier's question when the money is more than they may give back alone,
// and the answer of the owner or a manager. A yes is for exactly one act on one order, once.
import { z } from 'zod';
import { CentavosSchema, IdSchema, IsoDateTimeSchema } from './common.js';
import {
  AskCauseEnum,
  AskReplyEnum,
  AskStatusEnum,
  AskWayEnum,
  CashOutWhyEnum,
  DiscountWhyEnum,
  ReturnReasonEnum,
} from './ask-enums.js';
import { CashierLimitEnum, PaymentMethodEnum } from './enums.js';
import { OwnerAvatarSchema } from './owner-avatar.js';
import { BoardOrderSchema, OwnerOrderPayloadSchema } from './owner-orders.js';
import { RETURN_FIELDS, ReturnedItemSchema } from './returns.js';
import { StaffFaceSchema, StaffLoginInputSchema } from './team.js';

/** What the cash was for in their own words: only, and always, when it is something else. */
export const CASH_NOTE_MAX = 80;
export const CashNoteSchema = z.string().trim().min(1).max(CASH_NOTE_MAX).nullable();
export const noteFits = (move: { why: string; note: string | null }): boolean =>
  (move.why === 'other') === (move.note !== null);
export const NOTE_ISSUE = { path: ['note'], message: 'Say what for' };

const about = { orderId: IdSchema, amount: RETURN_FIELDS.amount };

/** What the yes is for. */
export const AskInputSchema = z.discriminatedUnion('cause', [
  z.object({ cause: z.literal('returned'), ...about, ...RETURN_FIELDS }).strict(),
  z.object({ cause: z.literal('smaller_order'), ...about }).strict(),
  z
    .object({
      cause: z.literal('cancelled'),
      ...about,
      reason: z.string().trim().min(1).max(200),
    })
    .strict(),
  // Pesos off (T231): an open order, or the sale on the screen that is not an order yet.
  z
    .object({
      cause: z.literal('discount'),
      amount: RETURN_FIELDS.amount,
      why: DiscountWhyEnum,
      orderId: IdSchema.nullable(),
      sale: OwnerOrderPayloadSchema.nullable(),
    })
    .strict()
    .refine((a) => (a.orderId === null) !== (a.sale === null), {
      path: ['orderId'],
      message: 'An order or a sale',
    }),
  // Cash from the drawer (T232), for something else than an order.
  z
    .object({
      cause: z.literal('cash_out'),
      amount: RETURN_FIELDS.amount,
      why: CashOutWhyEnum,
      note: CashNoteSchema,
    })
    .strict()
    .refine(noteFits, NOTE_ISSUE),
]);
export type AskInput = z.infer<typeof AskInputSchema>;

export const AskSchema = z.object({
  id: IdSchema,
  // Null for a sale that is not an order yet (T231), and for cash from the drawer (T232).
  order: BoardOrderSchema.nullable(),
  cause: AskCauseEnum,
  amount: CentavosSchema,
  // A discount: what the items cost before it, why, and the member it is for when there is no order that says it.
  off: z
    .object({
      from: CentavosSchema,
      why: DiscountWhyEnum,
      member: z
        .object({ name: z.string().min(1), avatar: OwnerAvatarSchema.nullable() })
        .nullable(),
    })
    .nullable()
    .default(null),
  // Cash from the drawer (T232): what for.
  take: z.object({ why: CashOutWhyEnum, note: z.string().nullable() }).nullable().default(null),
  // What came back, why, and how the money goes back; for a cancel the reason the customer reads. A sale: its items.
  items: z.array(ReturnedItemSchema),
  why: ReturnReasonEnum.nullable(),
  method: PaymentMethodEnum.nullable(),
  reason: z.string().nullable(),
  by: StaffFaceSchema,
  askedAt: IsoDateTimeSchema,
  status: AskStatusEnum,
  answer: z
    .object({
      by: StaffFaceSchema,
      at: IsoDateTimeSchema,
      way: AskWayEnum,
      reply: AskReplyEnum.nullable(),
    })
    .nullable(),
  // Earlier today, by the same person: how often they let money out this way, and how often they asked.
  earlier: z.object({ gave: z.number().int().min(0), asked: z.number().int().min(0) }),
  // "Give it back later": since when, the customer's number (deleted 30 days after it is settled), and whether it is
  // the mobile number of the order.
  promisedAt: IsoDateTimeSchema.nullable(),
  sendTo: z.string().nullable(),
  sendToIs: z.enum(['same', 'other', 'none']).nullable(),
});
export type Ask = z.infer<typeof AskSchema>;

/** Someone who can answer: whether their phone rings for it, and whether their PIN works on this device now. */
export const AskHelperSchema = StaffFaceSchema.extend({
  rings: z.boolean(),
  pin: z.enum(['ready', 'waiting', 'none']),
});
export type AskHelper = z.infer<typeof AskHelperSchema>;

/** What the owner lets this person give back alone, and what they already gave today without a yes. */
export const GiveBackLimitSchema = z.object({
  limit: CashierLimitEnum,
  givenAlone: CentavosSchema,
});
export type GiveBackLimitNow = z.infer<typeof GiveBackLimitSchema>;

export const AnswerAskInputSchema = z
  .object({ yes: z.boolean(), reply: AskReplyEnum.nullable() })
  .strict();
export type AnswerAskInput = z.infer<typeof AnswerAskInputSchema>;

export const GiveLaterInputSchema = z.object({ sendTo: z.string().trim().min(1).max(20) }).strict();
export type GiveLaterInput = z.infer<typeof GiveLaterInputSchema>;

export const MoneySentInputSchema = z.object({ method: PaymentMethodEnum }).strict();
export type MoneySentInput = z.infer<typeof MoneySentInputSchema>;

/** A manager beside the cashier: their face and PIN, on the cashier's device. */
export const PinYesInputSchema = StaffLoginInputSchema;
export type PinYesInput = z.infer<typeof PinYesInputSchema>;
