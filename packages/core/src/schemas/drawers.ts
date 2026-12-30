// The cash drawer (T232): the count at the start, cash in and out, and the count at the end. A shop has one open at a
// time and all its cash goes in it. What should be inside is worked out, never saved (rules/drawers.ts), and never sent
// to somebody who still has to count it.
import { z } from 'zod';
import { ActivityLineSchema, ActorSchema } from './activity.js';
import { CashInWhyEnum, CashOutWhyEnum } from './ask-enums.js';
import { CashNoteSchema, noteFits, NOTE_ISSUE } from './asks.js';
import { CentavosSchema, IdSchema, IsoDateTimeSchema } from './common.js';

/** The most a count or a move can be: ₱1,000,000. A slip of the finger, never a small shop's drawer. */
export const DRAWER_MAX = 100_000_000;

const CountSchema = CentavosSchema.max(DRAWER_MAX);
const TimesSchema = z.number().int().min(0);

/** After this many days without a drawer, a shop is not told any more that cash goes in none. */
export const COUNTS_DAYS = 30;

// ---- My drawer, for whoever takes cash ----

export const MyDrawerSchema = z.object({
  // The shop's open drawer. `mine`: I counted it at the start. `again`: the first count at the end was not the same.
  open: z
    .object({
      id: IdSchema,
      by: ActorSchema,
      mine: z.boolean(),
      openedAt: IsoDateTimeSchema,
      again: z.boolean(),
    })
    .nullable(),
  // This shop counts its cash: somebody opened a drawer in the last COUNTS_DAYS days.
  counts: z.boolean(),
  // My last drawers that were exact, in a row.
  streak: TimesSchema,
  // What I did today: orders taken, stamps given, members added.
  today: z.object({ orders: TimesSchema, stamps: TimesSchema, members: TimesSchema }),
  lines: z.array(ActivityLineSchema),
});
export type MyDrawer = z.infer<typeof MyDrawerSchema>;

export const OpenDrawerInputSchema = z.object({ opening: CountSchema }).strict();
export type OpenDrawerInput = z.infer<typeof OpenDrawerInputSchema>;

export const CountDrawerInputSchema = z
  // takeOver: the person who counts goes on with this cash as their own drawer.
  .object({ counted: CountSchema, takeOver: z.boolean() })
  .strict();
export type CountDrawerInput = z.infer<typeof CountDrawerInputSchema>;

/**
 * `again`: not the same, count once more; nothing is closed yet. `off`: closed, and somebody will look at it. It never
 * says how much, or which way.
 */
export const DRAWER_RESULTS = ['again', 'exact', 'off'] as const;
export const CountedDrawerSchema = z.object({
  result: z.enum(DRAWER_RESULTS),
  // Exact drawers in a row of whoever opened it, this one too.
  streak: TimesSchema,
});
export type CountedDrawer = z.infer<typeof CountedDrawerSchema>;

const move = { amount: CountSchema.min(1), note: CashNoteSchema };
export const DrawerMoveInputSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('out'),
      ...move,
      why: CashOutWhyEnum,
      // The yes, when it is more than this person may take out alone.
      askId: IdSchema.nullable(),
    })
    .strict()
    .refine(noteFits, NOTE_ISSUE),
  z
    .object({ kind: z.literal('in'), ...move, why: CashInWhyEnum })
    .strict()
    .refine(noteFits, NOTE_ISSUE),
]);
export type DrawerMoveInput = z.infer<typeof DrawerMoveInputSchema>;

// ---- Team, Drawers: for the owner and the managers ----

const moved = {
  id: IdSchema,
  amount: CentavosSchema,
  note: z.string().nullable(),
  at: IsoDateTimeSchema,
  by: ActorSchema,
};
export const DrawerMoveSchema = z.discriminatedUnion('kind', [
  z.object({
    ...moved,
    kind: z.literal('out'),
    why: CashOutWhyEnum,
    // Who said yes; null when nobody had to.
    yes: ActorSchema.nullable(),
  }),
  z.object({ ...moved, kind: z.literal('in'), why: CashInWhyEnum }),
]);
export type DrawerMove = z.infer<typeof DrawerMoveSchema>;

export const DrawerSchema = z.object({
  id: IdSchema,
  by: ActorSchema,
  openedAt: IsoDateTimeSchema,
  opening: CentavosSchema,
  // What the drawer before it was closed with: money can leave the box between two people too.
  before: z.object({ by: ActorSchema, counted: CentavosSchema }).nullable(),
  // Null while it is open.
  closedAt: IsoDateTimeSchema.nullable(),
  closedBy: ActorSchema.nullable(),
  // The count that closed it; null when it was closed without one. `firstCount`: the first try, when it was not the same.
  counted: CentavosSchema.nullable(),
  firstCount: CentavosSchema.nullable(),
  // Below zero when more was taken out than ever went in. Null for a manager while it is open: they may be the next one
  // to count it. The owner always sees it.
  shouldBe: z.number().int().nullable(),
  // "I talked to them", by somebody else than the person whose drawer it was.
  looked: z.object({ by: ActorSchema, at: IsoDateTimeSchema }).nullable(),
});
export type Drawer = z.infer<typeof DrawerSchema>;

export const DrawersPageSchema = z.object({
  open: DrawerSchema.nullable(),
  // Not exact or not counted, and nobody looked yet: the newest first, on the first page only.
  look: z.array(DrawerSchema),
  // Every closed one, the newest first.
  drawers: z.array(DrawerSchema),
  next: z.string().nullable(),
  // The counted drawers of the last 30 days, and how many were exact.
  lately: z.object({ counted: TimesSchema, exact: TimesSchema }),
  // Who has the most exact drawers in a row now, two at least.
  streak: z.object({ by: ActorSchema, times: TimesSchema }).nullable(),
  // Cash of today's orders that went in no drawer, because none was open.
  loose: z.object({ amount: z.number().int(), times: TimesSchema }),
});
export type DrawersPage = z.infer<typeof DrawersPageSchema>;

export const DrawerDetailSchema = DrawerSchema.extend({
  // How it adds up; null when `shouldBe` is.
  sums: z
    .object({
      cashIn: CentavosSchema,
      cashInTimes: TimesSchema,
      cashBack: CentavosSchema,
      cashBackTimes: TimesSchema,
      movedIn: CentavosSchema,
      movedOut: CentavosSchema,
    })
    .nullable(),
  // Cash of sales made without internet that reached us after the count (T236); part of `cashIn`. Null when there is none.
  late: z.object({ amount: CentavosSchema, times: TimesSchema }).nullable().default(null),
  moves: z.array(DrawerMoveSchema),
});
export type DrawerDetail = z.infer<typeof DrawerDetailSchema>;
