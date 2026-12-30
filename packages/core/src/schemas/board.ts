// The kitchen screen of a food shop, the packing screen of a retail shop (T228): only what to make. No price, no
// mobile number, no address and nothing about the payment, so a kitchen login can never read them.
import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema, MediaRefSchema } from './common.js';
import { OrderTypeEnum } from './enums.js';
import { OwnerAvatarSchema } from './owner-avatar.js';

// The steps a ticket can show. A cancelled one stays for a few minutes, so nobody keeps cooking it.
export const BOARD_STATUSES = ['placed', 'preparing', 'ready', 'cancelled'] as const;
export const BoardStatusEnum = z.enum(BOARD_STATUSES);
export type BoardStatus = z.infer<typeof BoardStatusEnum>;

export const MakeLineSchema = z.object({
  id: IdSchema,
  itemId: IdSchema,
  name: z.string().min(1),
  variantLabel: z.string().nullable(),
  optionLabels: z.array(z.string()),
  note: z.string(),
  qty: z.number().int().min(1),
  photo: MediaRefSchema.nullable(),
  // Ticked on the board since; null while it still has to be made.
  madeAt: IsoDateTimeSchema.nullable(),
});
export type MakeLine = z.infer<typeof MakeLineSchema>;

export const KitchenTicketSchema = z.object({
  id: IdSchema,
  orderNo: z.number().int().min(1),
  type: OrderTypeEnum,
  status: BoardStatusEnum,
  customerName: z.string().min(1),
  customerAvatar: OwnerAvatarSchema.nullable(),
  placedAt: IsoDateTimeSchema,
  scheduledAt: IsoDateTimeSchema.nullable(),
  dueAt: IsoDateTimeSchema,
  startBy: IsoDateTimeSchema,
  lastStepAt: IsoDateTimeSchema,
  // When the shop last changed the order; null when it is as the customer sent it.
  changedAt: IsoDateTimeSchema.nullable(),
  note: z.string(),
  // Every line, never "and 3 more": a line that does not show is a line nobody makes.
  lines: z.array(MakeLineSchema),
});
export type KitchenTicket = z.infer<typeof KitchenTicketSchema>;

export const KitchenBoardSchema = z.object({
  // The API's clock: a tablet with a wrong clock still counts the right minutes.
  at: IsoDateTimeSchema,
  tickets: z.array(KitchenTicketSchema),
  // Orders made ready today (Manila), and the usual minutes from the start to Ready. Theirs on a kitchen login,
  // the whole shop's for anyone else. Null minutes until one was timed.
  today: z.object({
    orders: z.number().int().min(0),
    minutes: z.number().int().min(0).nullable(),
  }),
});
export type KitchenBoard = z.infer<typeof KitchenBoardSchema>;

// Tick or untick one line. Sending the same thing twice changes nothing.
export const LineMadeInputSchema = z.object({ made: z.boolean() });
export type LineMadeInput = z.infer<typeof LineMadeInputSchema>;

export const BoardStepInputSchema = z.object({ to: z.enum(['preparing', 'ready']) });
export type BoardStepInput = z.infer<typeof BoardStepInputSchema>;

// "What ran out?": the menu as photos, each size on its own when there is more than one.
export const BoardItemSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  photo: MediaRefSchema.nullable(),
  // Every size is out.
  soldOut: z.boolean(),
  // Out because the stock count says none are left (T235): counting them again brings it back, not this list.
  byCount: z.boolean(),
  sizes: z.array(
    z.object({
      id: IdSchema,
      label: z.string().min(1),
      soldOut: z.boolean(),
      byCount: z.boolean(),
    }),
  ),
});
export type BoardItem = z.infer<typeof BoardItemSchema>;

export const BoardSoldOutInputSchema = z.object({
  soldOut: z.boolean(),
  // Only these sizes; left out, the whole item.
  sizeIds: z.array(IdSchema).min(1).max(200).optional(),
});
export type BoardSoldOutInput = z.infer<typeof BoardSoldOutInputSchema>;
