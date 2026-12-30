// Stock counts (T235): how many of each size the shop still has, for the sizes it picked. One row for each size; what the
// customer's app and New order read is `left` on the menu itself (schemas/catalog.ts).
import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common.js';

/** The most one count or one delivery can be: a slip of the finger, never a small shop's shelf. */
export const STOCK_MAX = 99_999;
/** The most sizes one save can count. */
export const STOCK_LINES_MAX = 500;

/** How long it lasts at the speed it sells: until a time today, today, or so many days. Null when nobody bought it yet. */
export const StockLastsSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('until'), at: IsoDateTimeSchema }),
  z.object({ kind: z.literal('today') }),
  z.object({ kind: z.literal('days'), days: z.number().int().min(1) }),
]);
export type StockLasts = z.infer<typeof StockLastsSchema>;

export const StockSizeSchema = z.object({
  itemId: IdSchema,
  variantId: IdSchema,
  // What can still be sold. Below zero: sold anyway at the counter.
  left: z.number().int(),
  // On the shelf now: what is left, and what open orders still have to take from it.
  shelf: z.number().int(),
  // What a full shelf holds: the most there was after the last deliveries.
  full: z.number().int().min(0),
  // Sold on a usual day, from the last two weeks.
  perDay: z.number().min(0),
  lasts: StockLastsSchema.nullable(),
});
export type StockSize = z.infer<typeof StockSizeSchema>;

export const StockBookSchema = z.object({ sizes: z.array(StockSizeSchema) });
export type StockBook = z.infer<typeof StockBookSchema>;

export const CountStockInputSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            variantId: IdSchema,
            shelf: z.number().int().min(0).max(STOCK_MAX),
            // The number on the shelf that the person was shown; null for a first count.
            seen: z.number().int().nullable(),
          })
          .strict(),
      )
      .min(1)
      .max(STOCK_LINES_MAX)
      .refine((l) => new Set(l.map((x) => x.variantId)).size === l.length, {
        message: 'One line for each size',
      }),
  })
  .strict();
export type CountStockInput = z.infer<typeof CountStockInputSchema>;

export const AddStockInputSchema = z
  .object({ variantId: IdSchema, qty: z.number().int().min(1).max(STOCK_MAX) })
  .strict();
export type AddStockInput = z.infer<typeof AddStockInputSchema>;

export const StopStockInputSchema = z
  .object({ variantIds: z.array(IdSchema).min(1).max(STOCK_LINES_MAX) })
  .strict();
export type StopStockInput = z.infer<typeof StopStockInputSchema>;
