// Offline New order (T178, T180): the notes on an offline sale, shared by the upload answer and the owner's
// order, so owner-orders.ts and offline-sales.ts both read them without importing each other.
import { z } from 'zod';
import { IsoDateTimeSchema } from './common.js';

/**
 * Notes the server puts on an offline sale it accepted but wants the owner to look at. A note never refuses
 * a sale that was already paid (section 6.7). Mirrored by a database CHECK on `orders.offline_flags` (T177).
 */
export const OFFLINE_FLAGS = [
  'price_changed',
  'price_not_recognized',
  'item_changed',
  'sold_past_limit',
  'member_removed',
  'plan_paused',
  'time_adjusted',
  'over_cap',
  'late_sync',
  'key_reused',
] as const;
export const OfflineFlagEnum = z.enum(OFFLINE_FLAGS);
export type OfflineFlag = z.infer<typeof OfflineFlagEnum>;

// What the owner's order shows about a sale made without internet (T180): its phone label, when it was sold
// on the phone, when it reached the server, and the notes to check.
export const OwnerOfflineInfoSchema = z
  .object({
    label: z.string().max(12),
    flags: z.array(OfflineFlagEnum),
    soldAt: IsoDateTimeSchema.nullable(),
    sentAt: IsoDateTimeSchema.nullable(),
  })
  .strict();
export type OwnerOfflineInfo = z.infer<typeof OwnerOfflineInfoSchema>;
