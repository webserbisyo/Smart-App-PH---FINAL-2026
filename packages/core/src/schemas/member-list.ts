// A whole customer list the shop adds at once (T218). The screen checks every row first, then saves in small
// batches, so a slow connection never loses the whole list.
import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common.js';
import { CustomerEmailSchema } from './loyalty.js';
import { ADD_MEMBER_MAX_STAMPS } from './member-pin.js';

export const MEMBER_LIST_MAX = 500;
// Each new card needs one slow PIN hash, so a batch stays near two seconds.
export const MEMBER_LIST_BATCH = 20;

const PersonSchema = z.object({
  phone: z.string().trim().min(1).max(20),
  email: CustomerEmailSchema.nullable(),
});

export const CheckMemberListInputSchema = z.object({
  people: z.array(PersonSchema).min(1).max(MEMBER_LIST_MAX),
});
export type CheckMemberListInput = z.infer<typeof CheckMemberListInputSchema>;

// Who on the list already has a card here: their place in `people`, and whose card it is.
export const MemberListCheckSchema = z.object({
  members: z.array(z.object({ index: z.number().int().min(0), name: z.string() })),
});
export type MemberListCheck = z.infer<typeof MemberListCheckSchema>;

export const AddMemberListInputSchema = z.object({
  people: z
    .array(
      PersonSchema.extend({
        name: z.string().trim().min(1).max(80),
        stamps: z.number().int().min(0).max(ADD_MEMBER_MAX_STAMPS),
      }),
    )
    .min(1)
    .max(MEMBER_LIST_BATCH),
  // The shop has these customers' yes (Data Privacy Act).
  agreed: z.literal(true),
});
export type AddMemberListInput = z.infer<typeof AddMemberListInputSchema>;

// A card just made. The starter PIN shows here once.
export const ListedMemberSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  // Display form, e.g. "0917 000 2001".
  phone: z.string().min(1),
  memberCode: z.string().min(4).max(16),
  pin: z.string().regex(/^(\d{4}|\d{6})$/),
  until: IsoDateTimeSchema,
});
export type ListedMember = z.infer<typeof ListedMemberSchema>;

export const AddMemberListResultSchema = z.object({
  added: z.array(ListedMemberSchema),
  // People whose number or email got a card since the check, so no second card was made.
  skipped: z.number().int().min(0),
});
export type AddMemberListResult = z.infer<typeof AddMemberListResultSchema>;
