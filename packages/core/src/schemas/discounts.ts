// The discount somebody at the counter gives on an order (T231): a senior or PWD card, or pesos off with a reason.
// Staff screens only: customers read one row with its name (OrderReceipt.discountLabel).
import { z } from 'zod';
import { ActorSchema, ShownCardSchema } from './activity.js';
import { CardKindEnum, DiscountWhyEnum } from './ask-enums.js';
import { CentavosSchema, IdSchema, IsoDateTimeSchema } from './common.js';

export const DISCOUNT_KINDS = ['cards', 'pesos'] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];

export const DISCOUNT_PEOPLE_MAX = 20;
export const DISCOUNT_CARDS_MAX = 6;
export const CARD_NO_MIN = 3;
export const CARD_NO_MAX = 30;
export const CARD_NAME_MAX = 80;

/** A card's number the one way it is saved: capitals, numbers and dashes, however it was typed. */
export const cardNo = (text: string) =>
  text
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, CARD_NO_MAX);

export const DiscountCardSchema = z
  .object({
    kind: CardKindEnum,
    idNo: z.string().max(60).transform(cardNo).pipe(z.string().min(CARD_NO_MIN)),
    name: z.string().trim().min(1).max(CARD_NAME_MAX),
  })
  .strict();
export type DiscountCard = z.infer<typeof DiscountCardSchema>;

/** What a screen sends. The server works the amount of a card discount out; nobody types it. */
export const DiscountInputSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('cards'),
      // How many people the bill is shared by: the law gives each card holder 20% off their own share.
      people: z.number().int().min(1).max(DISCOUNT_PEOPLE_MAX),
      cards: z.array(DiscountCardSchema).min(1).max(DISCOUNT_CARDS_MAX),
    })
    .strict()
    .refine((d) => d.cards.length <= d.people, {
      path: ['people'],
      message: 'More cards than people',
    })
    .refine((d) => new Set(d.cards.map((c) => `${c.kind} ${c.idNo}`)).size === d.cards.length, {
      path: ['cards'],
      message: 'The same card twice',
    }),
  z
    .object({
      kind: z.literal('pesos'),
      amount: CentavosSchema.min(1),
      why: DiscountWhyEnum,
      // The yes, when it is more than this person may give alone.
      askId: IdSchema.nullable(),
    })
    .strict(),
]);
export type DiscountInput = z.infer<typeof DiscountInputSchema>;

export const SetDiscountInputSchema = z
  .object({
    // The version the screen loaded; an older one is `order_changed`.
    version: z.number().int().min(1),
    // Null takes it off.
    discount: DiscountInputSchema.nullable(),
  })
  .strict();
export type SetDiscountInput = z.infer<typeof SetDiscountInputSchema>;

const given = {
  // What it takes off now.
  amount: CentavosSchema.min(1),
  at: IsoDateTimeSchema,
  by: ActorSchema,
};

/** The discount on an order as the shop sees it. */
export const OrderDiscountSchema = z.discriminatedUnion('kind', [
  z.object({
    ...given,
    kind: z.literal('cards'),
    percent: z.number().int().min(1).max(100),
    people: z.number().int().min(1).max(DISCOUNT_PEOPLE_MAX),
    // Only the last numbers of a card: the whole number is in the owner's export, for the tax office.
    cards: z.array(ShownCardSchema).min(1),
  }),
  z.object({
    ...given,
    kind: z.literal('pesos'),
    why: DiscountWhyEnum,
    // Who said yes; null when nobody had to.
    yes: ActorSchema.nullable(),
  }),
]);
export type OrderDiscount = z.infer<typeof OrderDiscountSchema>;
