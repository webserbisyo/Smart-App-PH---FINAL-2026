// Set up with AI (T254): what the reader hands back from a photo, PDF, sheet or text of a shop. It is a draft for
// the Super Admin's eyes: nothing here is saved to the shop until they post it, and then it goes through the
// owner's normal routes. Prices are centavos; a price the reader could not see is null, never a guess.
import { z } from 'zod';
import { IconKeyEnum } from '../icons.js';
import { VARIANT_LIMITS } from '../rules/variant-limits.js';
import { CentavosSchema, ClockSchema } from './common.js';
import { WeekdaySchema } from './enums.js';

export const AI_LIMITS = {
  files: 8,
  // One photo or PDF as sent (after a photo is made smaller), and all of them together.
  fileBytes: 6 * 1024 * 1024,
  totalBytes: 14 * 1024 * 1024,
  text: 20_000,
  items: 150,
  groups: 30,
} as const;

export const AI_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export const AiFileTypeEnum = z.enum(AI_FILE_TYPES);
export type AiFileType = z.infer<typeof AiFileTypeEnum>;

export const ReadSetupInputSchema = z
  .object({
    // What was typed, and what a sheet or a Word file says.
    text: z.string().max(AI_LIMITS.text),
    files: z
      .array(
        z.object({
          name: z.string().min(1).max(120),
          type: AiFileTypeEnum,
          // The file itself, base64.
          data: z
            .string()
            .min(1)
            .max(Math.ceil((AI_LIMITS.fileBytes * 4) / 3) + 4),
        }),
      )
      .max(AI_LIMITS.files),
  })
  .refine((v) => v.files.length > 0 || v.text.trim().length > 0, { message: 'nothing_to_read' });
export type ReadSetupInput = z.infer<typeof ReadSetupInputSchema>;

export const AiCategorySchema = z.object({
  name: z.string().trim().min(1).max(40),
  icon: IconKeyEnum.catch('other'),
});
export type AiCategory = z.infer<typeof AiCategorySchema>;

export const AiChoiceSchema = z.object({
  name: z.string().trim().min(1).max(VARIANT_LIMITS.nameLength),
  values: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(VARIANT_LIMITS.valueLength),
        // Added to the item's price: the cheapest size is 0.
        priceDelta: CentavosSchema,
      }),
    )
    .min(1)
    .max(VARIANT_LIMITS.values),
});
export type AiChoice = z.infer<typeof AiChoiceSchema>;

export const AiItemSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).nullable(),
  category: z.string().trim().min(1).max(40),
  price: CentavosSchema.nullable(),
  choices: z.array(AiChoiceSchema).max(VARIANT_LIMITS.axes),
  // Add-on groups by name.
  addOns: z.array(z.string().trim().min(1).max(40)).max(10),
  // Stands in for the photo until there is one.
  icon: IconKeyEnum.catch('other'),
  photo: z.string().nullable().default(null),
  // What the reader was not sure of, as one question; null when it was sure.
  ask: z.string().trim().max(160).nullable(),
});
export type AiItem = z.infer<typeof AiItemSchema>;

export const AiAddOnGroupSchema = z.object({
  name: z.string().trim().min(1).max(40),
  min: z.number().int().min(0).max(10),
  max: z.number().int().min(1).max(10),
  options: z
    .array(z.object({ name: z.string().trim().min(1).max(60), priceDelta: CentavosSchema }))
    .min(1)
    .max(20),
});
export type AiAddOnGroup = z.infer<typeof AiAddOnGroupSchema>;

export const AiShopSchema = z.object({
  phone: z.string().trim().max(20).nullable(),
  messenger: z.string().trim().max(100).nullable(),
  facebook: z.string().trim().max(200).nullable(),
  address: z.string().trim().max(200).nullable(),
  city: z.string().trim().max(60).nullable(),
  pickupNote: z.string().trim().max(200).nullable(),
});
export type AiShop = z.infer<typeof AiShopSchema>;

export const AiHoursSchema = z
  .array(z.object({ day: WeekdaySchema, open: ClockSchema, close: ClockSchema }))
  .max(28);
export type AiHours = z.infer<typeof AiHoursSchema>;

export const AiDeliverySchema = z.object({
  areas: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        fee: CentavosSchema,
        etaText: z.string().trim().min(1).max(40),
      }),
    )
    .max(20),
  freeDeliveryFrom: CentavosSchema.nullable(),
});
export type AiDelivery = z.infer<typeof AiDeliverySchema>;

export const AiLookSchema = z.object({
  tagline: z.string().trim().max(80).nullable(),
  about: z.string().trim().max(600).nullable(),
  announcement: z.string().trim().max(200).nullable(),
  // A banner needs a photo before it can go up; the words come first.
  banners: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(40),
        description: z.string().trim().max(90).nullable(),
        photo: z.string().nullable().default(null),
      }),
    )
    .max(3),
});
export type AiLook = z.infer<typeof AiLookSchema>;

export const AiReadingSchema = z.object({
  categories: z.array(AiCategorySchema).max(40),
  items: z.array(AiItemSchema).max(AI_LIMITS.items),
  addOns: z.array(AiAddOnGroupSchema).max(AI_LIMITS.groups),
  // Each part is null when the files say nothing about it.
  shop: AiShopSchema.nullable(),
  hours: AiHoursSchema.nullable(),
  delivery: AiDeliverySchema.nullable(),
  look: AiLookSchema.nullable(),
  // A GCash, Maya or bank account was on the paper. It is never copied: the owner types it from their own login.
  sawPayment: z.boolean(),
});
export type AiReading = z.infer<typeof AiReadingSchema>;
