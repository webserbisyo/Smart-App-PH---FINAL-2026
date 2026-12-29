// "Can I give back 350 pesos?" (T230): a cashier's question when the money is more than they may give back alone,
// and the answer of the owner or a manager. A yes is for exactly one act on one order, once.
import { z } from 'zod';
import { CentavosSchema, IdSchema, IsoDateTimeSchema } from './common.js';
import { AskReplyEnum, AskStatusEnum, AskWayEnum, ReturnReasonEnum } from './ask-enums.js';
import { CashierLimitEnum, GiveBackCauseEnum, PaymentMethodEnum } from './enums.js';
import { BoardOrderSchema } from './owner-orders.js';
import { RETURN_FIELDS, ReturnedItemSchema } from './returns.js';
import { StaffFaceSchema, StaffLoginInputSchema } from './team.js';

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
]);
export type AskInput = z.infer<typeof AskInputSchema>;

export const AskSchema = z.object({
  id: IdSchema,
  order: BoardOrderSchema,
  cause: GiveBackCauseEnum,
  amount: CentavosSchema,
  // What came back, why, and how the money goes back; for a cancel the reason the customer reads.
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
  // Earlier today, by the same person: how often money went back, and how often they asked.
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
