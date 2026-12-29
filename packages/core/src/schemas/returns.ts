// Items that came back after an order was finished (T230): what a screen sends, and what an order shows of it.
import { z } from 'zod';
import { CentavosSchema, IdSchema, IsoDateTimeSchema, MediaRefSchema } from './common.js';
import { ReturnReasonEnum } from './ask-enums.js';
import { GiveBackCauseEnum, PaymentMethodEnum } from './enums.js';
import { StaffFaceSchema } from './team.js';

export const ReturnPickSchema = z
  .object({ lineId: IdSchema, qty: z.number().int().min(1).max(99) })
  .strict();

export const RETURN_FIELDS = {
  picks: z.array(ReturnPickSchema).min(1).max(50),
  why: ReturnReasonEnum,
  // The way it goes back: one the order was paid with, or cash.
  method: PaymentMethodEnum,
  // What the person saw. The server works it out again and refuses when the order changed in the meantime.
  amount: CentavosSchema.min(1),
};

/** Money back for items, given alone. */
export const ReturnItemsInputSchema = z.object(RETURN_FIELDS).strict();
export type ReturnItemsInput = z.infer<typeof ReturnItemsInputSchema>;

export const ReturnedItemSchema = z.object({
  name: z.string().min(1),
  variantLabel: z.string().nullable(),
  qty: z.number().int().min(1),
  photo: MediaRefSchema.nullable(),
});
export type ReturnedItem = z.infer<typeof ReturnedItemSchema>;

/** Money of an order that somebody still has to send ("Give it back later"). */
export const MoneyPromiseSchema = z.object({
  askId: IdSchema,
  cause: GiveBackCauseEnum,
  amount: CentavosSchema,
  at: IsoDateTimeSchema,
  by: StaffFaceSchema,
  why: ReturnReasonEnum.nullable(),
  items: z.array(ReturnedItemSchema),
});
export type MoneyPromise = z.infer<typeof MoneyPromiseSchema>;
