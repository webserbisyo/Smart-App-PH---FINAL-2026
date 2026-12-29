// The closed lists of a yes for big money and of items that came back (T230), each mirrored by a CHECK. Apart from
// enums.ts, which every shop page loads: customers never need these (the 300 KB budget, T31).
import { z } from 'zod';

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
