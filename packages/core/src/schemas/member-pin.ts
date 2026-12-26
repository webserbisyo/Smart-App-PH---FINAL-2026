// Members the shop adds by hand, and logging in with a PIN (T216).
import { z } from 'zod';
import { PIN_LENGTHS } from '../rules/pin.js';
import { IsoDateTimeSchema } from './common.js';
import { CustomerEmailSchema } from './loyalty.js';
import { MemberDetailSchema } from './members.js';

export const PinLengthSchema = z.union([z.literal(PIN_LENGTHS[0]), z.literal(PIN_LENGTHS[1])]);
const PinSchema = z.string().regex(/^(\d{4}|\d{6})$/);

// How this shop gives PINs: the length, and one starter PIN for everyone or a random one each.
export const PinSettingsSchema = z
  .object({
    length: PinLengthSchema,
    sharedPin: PinSchema.nullable(),
  })
  .refine((s) => s.sharedPin === null || s.sharedPin.length === s.length, { path: ['sharedPin'] });
export type PinSettings = z.infer<typeof PinSettingsSchema>;

export const ADD_MEMBER_MAX_STAMPS = 50;

export const AddMemberInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(1).max(20),
  email: CustomerEmailSchema.nullable(),
  // Stamps from their old paper card.
  stamps: z.number().int().min(0).max(ADD_MEMBER_MAX_STAMPS),
  // The customer said yes to being added (Data Privacy Act).
  agreed: z.literal(true),
  // The owner saw who already uses this number and adds another card anyway (a family sharing a phone).
  sharedPhoneOk: z.boolean(),
});
export type AddMemberInput = z.infer<typeof AddMemberInputSchema>;

export const EditMemberInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(1).max(20),
  email: CustomerEmailSchema.nullable(),
});
export type EditMemberInput = z.infer<typeof EditMemberInputSchema>;

// The starter PIN shows here once, to hand to the customer.
export const StarterPinSchema = z.object({
  member: MemberDetailSchema,
  pin: PinSchema,
  until: IsoDateTimeSchema,
});
export type StarterPin = z.infer<typeof StarterPinSchema>;

export const PinLoginInputSchema = z.object({
  // A mobile number or a member code.
  who: z.string().trim().min(4).max(24),
  pin: PinSchema,
});
export type PinLoginInput = z.infer<typeof PinLoginInputSchema>;

// `in`: logged in. `setup`: that was the shop's starter PIN, so the member checks their details and sets
// their own PIN first.
export const PinLoginResultSchema = z.discriminatedUnion('step', [
  z.object({ step: z.literal('in') }),
  z.object({
    step: z.literal('setup'),
    name: z.string(),
    phone: z.string(),
    pinLength: PinLengthSchema,
  }),
]);
export type PinLoginResult = z.infer<typeof PinLoginResultSchema>;

export const PinSetupInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(1).max(20),
  pin: PinSchema,
  // "By continuing you agree…" was on the screen.
  agreed: z.literal(true),
});
export type PinSetupInput = z.infer<typeof PinSetupInputSchema>;
