// Offline New order (blueprint docs/blueprints/offline-pos.md, T176). A sale made on an armed phone is saved
// in the phone's outbox first, then sent once to the server. These shapes are shared by the phone's engine
// (packages/data/src/offline), the mock adapter and the API, so all three agree.
import { z } from 'zod';
import { ErrorCodeEnum } from '../errors.js';
import { CentavosSchema, IdSchema, IsoDateTimeSchema } from './common.js';
import { OwnerOrderPayloadSchema, OwnerPaySchema } from './owner-orders.js';
import { PublicShopSchema } from './storefront.js';

/** Where a sale is on the phone: waiting, going out, made on the server, or waiting for the owner. */
export const OFFLINE_SALE_STATES = ['queued', 'sending', 'sent', 'needs_check'] as const;
export const OfflineSaleStateEnum = z.enum(OFFLINE_SALE_STATES);
export type OfflineSaleState = z.infer<typeof OfflineSaleStateEnum>;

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

/** The record versions this code can read. A record with any other `v` is quarantined, never sent. */
export const OFFLINE_SALE_VERSIONS = [1] as const;

/** Limits per armed phone (decision 9A): the owner can lower them, never raise them past these. */
export const OFFLINE_CAPS = { saleMax: 500_000, hourMax: 60 } as const;
/** How long a phone may sell without connecting (decision 8A): 3 days. */
export const OFFLINE_MAX_MS = 3 * 24 * 60 * 60 * 1000;
/** Sent sales stay listed on the phone this long, then they are dropped (never the unsent ones). */
export const OFFLINE_SENT_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

// A price the server signed in the offline pack (10.1 S1). `ref` is "variant:<id>" (the size's price) or
// "option:<id>" (an add-on's extra). The tag is HMAC-SHA256 cut to 128 bits, base64url (22 characters).
export const SignedPriceSchema = z
  .object({
    ref: z.string().min(1).max(80),
    price: z.number().int(),
    tag: z.string().length(22),
  })
  .strict();
export type SignedPrice = z.infer<typeof SignedPriceSchema>;

export const OfflineTotalsSchema = z
  .object({ subtotal: CentavosSchema, discount: CentavosSchema, total: CentavosSchema })
  .strict();
export type OfflineTotals = z.infer<typeof OfflineTotalsSchema>;

// What goes over the wire (and what the payload hash covers): the record without the phone's own fields.
export const OfflineSaleUploadV1Schema = z
  .object({
    v: z.literal(1),
    clientKey: z.uuid(),
    shopId: IdSchema,
    userId: IdSchema,
    deviceId: z.uuid(),
    seq: z.number().int().min(1),
    label: z.string().min(1).max(12),
    packId: z.string().min(1).max(80),
    createdAt: IsoDateTimeSchema,
    serverOffsetMs: z.number().int().nullable(),
    // v1 sells walk-ins paid in cash and handed over (decision 1A); the server refuses anything else.
    payload: OwnerOrderPayloadSchema,
    pay: OwnerPaySchema,
    handedOver: z.literal(true),
    prices: z.array(SignedPriceSchema).min(1).max(200),
    totals: OfflineTotalsSchema,
    payloadHash: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .strict();
export type OfflineSaleUploadV1 = z.infer<typeof OfflineSaleUploadV1Schema>;

export const OfflineSaleUploadSchema = z.discriminatedUnion('v', [OfflineSaleUploadV1Schema]);
export type OfflineSaleUpload = z.infer<typeof OfflineSaleUploadSchema>;

export const OfflineSaleResultSchema = z
  .object({
    orderId: IdSchema,
    orderNo: z.number().int().min(1),
    token: z.string().min(8),
    flags: z.array(OfflineFlagEnum),
  })
  .strict();
export type OfflineSaleResult = z.infer<typeof OfflineSaleResultSchema>;

/** The server's answer to one upload: the order, new or the one this key already made. */
export const OfflineUploadAnswerSchema = OfflineSaleResultSchema.extend({
  replayed: z.boolean(),
});
export type OfflineUploadAnswer = z.infer<typeof OfflineUploadAnswerSchema>;

// The record in the phone's outbox: the upload plus where it is.
export const OfflineSaleV1Schema = OfflineSaleUploadV1Schema.extend({
  state: OfflineSaleStateEnum,
  // Counts only refusals (4xx); a lost connection never counts.
  attempts: z.number().int().min(0),
  nextTryAt: IsoDateTimeSchema.nullable(),
  lastError: ErrorCodeEnum.nullable(),
  result: OfflineSaleResultSchema.nullable(),
  // When the server's answer came (the "Sent" list keeps 7 days from here).
  sentAt: IsoDateTimeSchema.nullable(),
}).strict();
export type OfflineSaleV1 = z.infer<typeof OfflineSaleV1Schema>;

export const OfflineSaleSchema = z.discriminatedUnion('v', [OfflineSaleV1Schema]);
export type OfflineSale = z.infer<typeof OfflineSaleSchema>;

/** What the engine may change on a saved sale (everything else is fixed once saved). */
export type OfflineSalePatch = Partial<
  Pick<OfflineSale, 'state' | 'attempts' | 'nextTryAt' | 'lastError' | 'result' | 'sentAt'>
>;

// A member the phone can attach offline by scanning their QR (decision 2A): id, name and code only.
export const OfflineMemberSchema = z
  .object({ id: IdSchema, name: z.string().max(120), code: z.string().max(40) })
  .strict();
export type OfflineMember = z.infer<typeof OfflineMemberSchema>;

// The offline pack (section 6.4 rule 9): everything a phone needs to sell with no internet. Every part
// must be there or the pack is not saved.
export const OfflinePackSchema = z
  .object({
    packId: z.string().min(1).max(80),
    shopId: IdSchema,
    issuedAt: IsoDateTimeSchema,
    expiresAt: IsoDateTimeSchema,
    shop: PublicShopSchema,
    prices: z.array(SignedPriceSchema).max(5000),
    members: z.array(OfflineMemberSchema).max(20000),
    caps: z.object({ saleMax: CentavosSchema, hourMax: z.number().int().min(1) }).strict(),
    planPaused: z.boolean(),
  })
  .strict();
export type OfflinePack = z.infer<typeof OfflinePackSchema>;

// The login copy kept on the phone so the dashboard opens offline (6.4 rule 10). Nothing secret: the
// login cookies stay httpOnly with the browser.
export const OfflineSessionCopySchema = z
  .object({
    userId: IdSchema,
    shopId: IdSchema,
    slug: z.string().min(1).max(80),
    role: z.string().min(1).max(40),
    shopName: z.string().max(120),
    savedAt: IsoDateTimeSchema,
  })
  .strict();
export type OfflineSessionCopy = z.infer<typeof OfflineSessionCopySchema>;

// This phone once armed (6.8): its own random id, the letter the server gave it, and until when.
export const OfflineDeviceIdentitySchema = z
  .object({
    deviceId: z.uuid(),
    label: z.string().min(1).max(4),
    armedAt: IsoDateTimeSchema,
    expiresAt: IsoDateTimeSchema,
  })
  .strict();
export type OfflineDeviceIdentity = z.infer<typeof OfflineDeviceIdentitySchema>;

// Settings › Devices (T177, section 6.8): turning a phone on, the list, the heartbeat.
export const OfflineCapsSchema = z
  .object({ saleMax: CentavosSchema, hourMax: z.number().int().min(1) })
  .strict();
export type OfflineCaps = z.infer<typeof OfflineCapsSchema>;

export const ArmDeviceInputSchema = z
  .object({
    deviceId: z.uuid(),
    name: z.string().trim().max(60),
    installed: z.boolean(),
    persisted: z.boolean().nullable(),
  })
  .strict();
export type ArmDeviceInput = z.infer<typeof ArmDeviceInputSchema>;

export const ArmedDeviceSchema = OfflineDeviceIdentitySchema.extend({
  caps: OfflineCapsSchema,
}).strict();
export type ArmedDevice = z.infer<typeof ArmedDeviceSchema>;

export const OfflineDeviceSchema = z
  .object({
    id: z.uuid(),
    label: z.string().min(1).max(4),
    name: z.string().max(60),
    installed: z.boolean(),
    persisted: z.boolean().nullable(),
    armedAt: IsoDateTimeSchema,
    expiresAt: IsoDateTimeSchema,
    revokedAt: IsoDateTimeSchema.nullable(),
    lastSeenAt: IsoDateTimeSchema.nullable(),
    lastQueued: z.number().int().min(0),
    lastNeedsCheck: z.number().int().min(0),
    lastQuarantined: z.number().int().min(0),
    lastOldestAt: IsoDateTimeSchema.nullable(),
    build: z.string().max(40).nullable(),
    // Turned on by the person looking (their own phone or computer).
    mine: z.boolean(),
  })
  .strict();
export type OfflineDevice = z.infer<typeof OfflineDeviceSchema>;

export const OfflineDevicesSchema = z
  .object({
    // The shop's switch (decision 14A): Super Admin turns it on for the pilot.
    enabled: z.boolean(),
    devices: z.array(OfflineDeviceSchema),
  })
  .strict();
export type OfflineDevices = z.infer<typeof OfflineDevicesSchema>;

export const OfflineHeartbeatInputSchema = z
  .object({
    deviceId: z.uuid(),
    lastSeq: z.number().int().min(0),
    queued: z.number().int().min(0),
    needsCheck: z.number().int().min(0),
    quarantined: z.number().int().min(0),
    oldestAt: IsoDateTimeSchema.nullable(),
    persisted: z.boolean().nullable(),
    usageBytes: z.number().int().min(0).nullable(),
    build: z.string().max(40),
  })
  .strict();
export type OfflineHeartbeatInput = z.infer<typeof OfflineHeartbeatInputSchema>;
