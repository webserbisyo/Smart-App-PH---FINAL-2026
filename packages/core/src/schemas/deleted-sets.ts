// Recently deleted (T245): add-ons and variants the owner deleted in the last 30 days.
import { z } from 'zod';
import { CentavosSchema, IdSchema, IsoDateTimeSchema } from './common.js';

export const DELETED_SET_KINDS = ['add_on', 'variant'] as const;
export const DeletedSetKindEnum = z.enum(DELETED_SET_KINDS);
export type DeletedSetKind = z.infer<typeof DeletedSetKindEnum>;

export const DeletedSetSchema = z.object({
  // The id it had, and has again when it is put back.
  id: IdSchema,
  kind: DeletedSetKindEnum,
  name: z.string(),
  options: z.array(z.object({ name: z.string(), plus: CentavosSchema.nullable() })),
  // The items it was on, the ones that are gone since too.
  itemIds: z.array(IdSchema),
  deletedAt: IsoDateTimeSchema,
  // Gone for good after this.
  until: IsoDateTimeSchema,
});
export type DeletedSet = z.infer<typeof DeletedSetSchema>;

// `missed`: items it was on that did not take it again (changed since, or gone from the menu).
export const PutBackResultSchema = z.object({ missed: z.number().int().min(0) });
export type PutBackResult = z.infer<typeof PutBackResultSchema>;

/** What is kept of an add-on, saved and read whole. */
export const KeptAddOnSchema = z.object({
  createdAt: z.string(),
  min: z.number().int(),
  max: z.number().int(),
  options: z.array(
    z.object({
      id: IdSchema,
      name: z.string(),
      priceDelta: CentavosSchema,
      isDefault: z.boolean(),
      soldOut: z.boolean(),
    }),
  ),
  items: z.array(z.object({ id: IdSchema, sort: z.number().int() })),
});
export type KeptAddOn = z.infer<typeof KeptAddOnSchema>;

/** What is kept of a variant. Its items keep their own sizes when it goes. */
export const KeptVariantSchema = z.object({
  createdAt: z.string(),
  sample: z.boolean(),
  options: z.array(z.object({ id: IdSchema, name: z.string() })),
  itemIds: z.array(IdSchema),
});
export type KeptVariant = z.infer<typeof KeptVariantSchema>;
