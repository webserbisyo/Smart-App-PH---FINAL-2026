// The Sales page (T233): one stretch of days in numbers, against the same number of days before it. Everything is worked
// out from orders, their lines, who took them and the money that went back (rules/sales.ts), so it always adds up to the
// same total Home shows. Only two things are typed and saved: what an item costs the shop, and the week's goal.
import { z } from 'zod';
import {
  CentavosSchema,
  IdSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  MediaRefSchema,
} from './common.js';
import { HomeStepEnum } from './owner-enums.js';
import { HomeBuyerMixSchema, HomeMoneySchema, HomeTypeMixSchema } from './owner-home.js';
import { StaffFaceSchema } from './team.js';

/** The most days on screen at once: a quarter. The page also reads as many days before them. */
export const SALES_MAX_DAYS = 92;
/** How far back the page goes: a year, so this month can be seen next to the same month last year. */
export const SALES_HISTORY_DAYS = 366;

const CountSchema = z.number().int().min(0);
// Selling under cost is real: what is left can be less than nothing.
const LeftSchema = z.number().int();

export const SalesNumbersSchema = z.object({
  sales: CentavosSchema,
  orders: CountSchema,
  // Sales over orders; null without one.
  average: CentavosSchema.nullable(),
  // What is left after the items' cost and the delivery fees. Null: too few costs typed, or this login may not see it.
  left: LeftSchema.nullable(),
});
export type SalesNumbers = z.infer<typeof SalesNumbersSchema>;

// One bar: an hour of one day, or a day.
export const SalesSlotSchema = z.object({
  date: IsoDateSchema,
  hour: z.number().int().min(0).max(23).nullable(),
  sales: CentavosSchema,
  orders: CountSchema,
  left: LeftSchema.nullable(),
});
export type SalesSlot = z.infer<typeof SalesSlotSchema>;

/** menu - discounts - given back + delivery = sales; sales - delivery - cost = left. */
export const SalesPathSchema = z.object({
  menu: CentavosSchema,
  // Senior and PWD, pesos off, and the items paid with a full stamp card.
  discounts: CentavosSchema,
  // For items that came back. A cancelled order is not in any of these numbers.
  givenBack: CentavosSchema,
  delivery: CentavosSchema,
  sales: CentavosSchema,
  cost: CentavosSchema.nullable(),
  left: LeftSchema.nullable(),
});
export type SalesPath = z.infer<typeof SalesPathSchema>;

/**
 * How an item did next to the days before. up and down only when it is a real change (SALES_CHANGE_*). new: it was not
 * on the menu for all of these days, so selling little says nothing yet.
 */
export const SALES_TRENDS = ['up', 'down', 'same', 'none', 'new'] as const;
export const SalesTrendEnum = z.enum(SALES_TRENDS);
export type SalesTrend = z.infer<typeof SalesTrendEnum>;

export const SalesItemSchema = z.object({
  itemId: IdSchema,
  name: z.string().min(1),
  photo: MediaRefSchema.nullable(),
  // The size sold most (the first one when nothing sold): its name when the item has more than one, its price today and
  // what it costs the shop today.
  size: z.string().min(1).nullable(),
  price: CentavosSchema,
  cost: CentavosSchema.nullable(),
  qty: CountSchema,
  sales: CentavosSchema,
  // Its sales less what those pieces cost; null while a piece has no cost, or this login may not see it.
  left: LeftSchema.nullable(),
  // Sold in the days before, up to the same moment.
  before: CountSchema,
  trend: SalesTrendEnum,
  // Sold in each slot, in the same order as the slots.
  perSlot: z.array(CountSchema),
  // Still on the menu. An archived item stays in the list while it has sales.
  active: z.boolean(),
  soldOut: z.boolean(),
  pairIds: z.array(IdSchema),
});
export type SalesItem = z.infer<typeof SalesItemSchema>;

// Who took the orders: a person of the team, the owner, or nobody because the customer ordered in the app.
export const SalesSellerSchema = z.object({
  who: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('app') }),
    z.object({ kind: z.literal('person'), face: StaffFaceSchema }),
  ]),
  sales: CentavosSchema,
  orders: CountSchema,
  // Stamps they gave and members they added in these days; always 0 for the app.
  stamps: CountSchema,
  joined: CountSchema,
  // What they sold most.
  top: z.object({ name: z.string().min(1), qty: z.number().int().positive() }).nullable(),
  perSlot: z.array(CentavosSchema),
});
export type SalesSeller = z.infer<typeof SalesSellerSchema>;

// Who made the orders on the Kitchen or Packing screen (T228).
export const SalesMakerSchema = z.object({
  face: StaffFaceSchema,
  orders: z.number().int().positive(),
  // From start to ready, the middle order; null when none was started first.
  minutes: z.number().min(0).nullable(),
});
export type SalesMaker = z.infer<typeof SalesMakerSchema>;

export const SalesDataSchema = z.object({
  asOf: IsoDateTimeSchema,
  from: IsoDateSchema,
  to: IsoDateSchema,
  step: HomeStepEnum,
  money: HomeMoneySchema,
  mix: z.object({
    types: z.array(HomeTypeMixSchema),
    buyers: z.array(HomeBuyerMixSchema),
  }),
  numbers: SalesNumbersSchema,
  slots: z.array(SalesSlotSchema),
  // The days it is measured against. When the days on screen end today, these numbers stop at the same time of day, so
  // half a day is never put next to a whole one. The slots are whole: they are the shapes behind the bars.
  before: z.object({
    from: IsoDateSchema,
    to: IsoDateSchema,
    numbers: SalesNumbersSchema,
    slots: z.array(SalesSlotSchema),
  }),
  path: SalesPathSchema,
  items: z.array(SalesItemSchema),
  // How much of the costs is typed: the part of these sales with a known cost (0 to 100), and the items on the menu
  // still without one. Null for a login that may not see costs.
  costs: z.object({ known: z.number().int().min(0).max(100), missing: CountSchema }).nullable(),
  sellers: z.array(SalesSellerSchema),
  makers: z.array(SalesMakerSchema),
  // The first day the picker offers.
  earliest: IsoDateSchema,
});
export type SalesData = z.infer<typeof SalesDataSchema>;

// ---- What items cost ----

export const ItemCostSchema = z.object({
  itemId: IdSchema,
  name: z.string().min(1),
  photo: MediaRefSchema.nullable(),
  // On the menu now; a hidden item can have its cost typed before it is shown.
  active: z.boolean(),
  sizes: z
    .array(
      z.object({
        variantId: IdSchema,
        // Null when the item comes in one size.
        label: z.string().min(1).nullable(),
        price: CentavosSchema,
        cost: CentavosSchema.nullable(),
      }),
    )
    .min(1),
});
export type ItemCost = z.infer<typeof ItemCostSchema>;

/** The most one piece can cost: ₱1,000,000, the same as its price. */
export const COST_MAX = 100_000_000;

export const SaveCostsInputSchema = z
  .object({
    costs: z
      .array(
        z.object({ variantId: IdSchema, cost: CentavosSchema.max(COST_MAX).nullable() }).strict(),
      )
      .min(1)
      .max(500),
  })
  .strict()
  .refine((v) => new Set(v.costs.map((c) => c.variantId)).size === v.costs.length, {
    message: 'Each size once',
    path: ['costs'],
  });
export type SaveCostsInput = z.infer<typeof SaveCostsInputSchema>;

// ---- This week's goal ----

export const SalesWeekSchema = z.object({
  // What the owner set; null: `suggested` is used.
  goal: CentavosSchema.nullable(),
  // A little above last week, in round thousands.
  suggested: CentavosSchema.min(1),
  // Monday to Sunday.
  days: z
    .array(
      z.object({
        date: IsoDateSchema,
        sales: CentavosSchema,
        // The same day last week, whole.
        before: CentavosSchema,
      }),
    )
    .length(7),
});
export type SalesWeek = z.infer<typeof SalesWeekSchema>;

/** The most a goal can be: ₱20,000,000 a week. */
export const GOAL_MAX = 2_000_000_000;
export const SaveGoalInputSchema = z
  .object({ goal: z.number().int().min(100_000).max(GOAL_MAX).nullable() })
  .strict();
export type SaveGoalInput = z.infer<typeof SaveGoalInputSchema>;

// ---- The bookkeeper's Excel file ----

export const SalesExportInputSchema = z.object({ from: IsoDateSchema, to: IsoDateSchema }).strict();
export type SalesExportInput = z.infer<typeof SalesExportInputSchema>;

export const SalesExportSchema = z.object({
  fileName: z.string().min(1),
  // Works for a day.
  url: z.url(),
});
export type SalesExport = z.infer<typeof SalesExportSchema>;
