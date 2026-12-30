// The closed lists of a yes for big money and of items that came back (T230), each mirrored by a CHECK. Apart from
// enums.ts, which every shop page loads: customers never need these (the 300 KB budget, T31).
import { z } from 'zod';
import { GIVE_BACK_CAUSES } from './enums.js';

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

// The cards that give a discount by law (T231).
export const CARD_KINDS = ['senior', 'pwd'] as const;
export const CardKindEnum = z.enum(CARD_KINDS);
export type CardKind = z.infer<typeof CardKindEnum>;

// Why somebody takes pesos off an order (T231).
export const DISCOUNT_WHYS = ['suki', 'many', 'flaw', 'sorry'] as const;
export const DiscountWhyEnum = z.enum(DISCOUNT_WHYS);
export type DiscountWhy = z.infer<typeof DiscountWhyEnum>;

// Why cash leaves the drawer for something else than an order, and why it comes in (T232). `safe` and `change` are not
// spent: the money is still the shop's.
export const CASH_OUT_WHYS = ['supplies', 'rider', 'change', 'safe', 'staff', 'other'] as const;
export const CashOutWhyEnum = z.enum(CASH_OUT_WHYS);
export type CashOutWhy = z.infer<typeof CashOutWhyEnum>;

export const CASH_IN_WHYS = ['float', 'change', 'unused', 'other'] as const;
export const CashInWhyEnum = z.enum(CASH_IN_WHYS);
export type CashInWhy = z.infer<typeof CashInWhyEnum>;

// What the yes is for: money that goes back, pesos off a sale, or cash from the drawer.
export const ASK_CAUSES = [...GIVE_BACK_CAUSES, 'discount', 'cash_out'] as const;
export const AskCauseEnum = z.enum(ASK_CAUSES);
export type AskCause = z.infer<typeof AskCauseEnum>;

// What to do instead, sent with a no.
export const ASK_REPLIES = ['change_item', 'check_item', 'was_used', 'call_me'] as const;
export const AskReplyEnum = z.enum(ASK_REPLIES);
export type AskReply = z.infer<typeof AskReplyEnum>;

// login: on their own phone or screen. pin: typed on the device of the person who asked.
export const ASK_WAYS = ['login', 'pin'] as const;
export const AskWayEnum = z.enum(ASK_WAYS);
