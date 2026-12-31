// The team (T227): the people of a shop, their devices, and the staff login on a tablet or phone.
import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common.js';
import { CashierLimitEnum, ShopDeviceKindEnum, StaffJobEnum, StaffRoleEnum } from './enums.js';
import { OwnerAvatarSchema } from './owner-avatar.js';
import { MyShopSchema } from './platform.js';

const PinSchema = z.string().regex(/^\d{4}$/);
const NameSchema = z.string().trim().min(1).max(60);
const DeviceNameSchema = z.string().trim().min(1).max(40);

// A face the app ships, or initials: a few letters of JSON, because it goes with every line they did.
export const StaffAvatarSchema = z.discriminatedUnion('kind', [
  OwnerAvatarSchema.options[0],
  OwnerAvatarSchema.options[2],
]);
export type StaffAvatar = z.infer<typeof StaffAvatarSchema>;

/** Someone's name and face, as every screen shows them. The owner's come from their own login. */
export const StaffFaceSchema = z.object({
  id: IdSchema,
  role: StaffRoleEnum,
  // Empty for an owner whose login has no name yet: screens say "Owner".
  name: z.string(),
  avatar: OwnerAvatarSchema.nullable(),
});
export type StaffFaceData = z.infer<typeof StaffFaceSchema>;

// ---- Team, for the owner ----

// none: no PIN yet (only the owner). starter: the first PIN waits for them. ended: it was not used in time.
// own: they picked their own. waiting: 5 wrong tries, wait. blocked: too many wrong tries today, needs a new PIN.
export const STAFF_PIN_STATES = ['none', 'starter', 'ended', 'own', 'waiting', 'blocked'] as const;
export const StaffPinStateEnum = z.enum(STAFF_PIN_STATES);
export type StaffPinState = z.infer<typeof StaffPinStateEnum>;

export const TeamPersonSchema = StaffFaceSchema.extend({
  pin: StaffPinStateEnum,
  // When the first PIN ends, or when they can try again.
  pinUntil: IsoDateTimeSchema.nullable(),
  // Their login is off since; their old orders keep their name.
  offAt: IsoDateTimeSchema.nullable(),
  onNow: z.boolean(),
  // The device they are on, or were on last.
  where: z.string().nullable(),
  lastSeenAt: IsoDateTimeSchema.nullable(),
});
export type TeamPerson = z.infer<typeof TeamPersonSchema>;

export const TeamDeviceSchema = z.object({
  id: IdSchema,
  kind: ShopDeviceKindEnum,
  name: z.string().min(1),
  // Whose phone it is.
  staffId: IdSchema.nullable(),
  // Who is logged in on it now.
  usedBy: IdSchema.nullable(),
  lastSeenAt: IsoDateTimeSchema.nullable(),
  // A link was made and nobody opened it yet.
  waitingUntil: IsoDateTimeSchema.nullable(),
});
export type TeamDevice = z.infer<typeof TeamDeviceSchema>;

export const TeamSchema = z.object({
  // The owner first, then who can log in, then who is off.
  people: z.array(TeamPersonSchema),
  devices: z.array(TeamDeviceSchema),
  limit: CashierLimitEnum,
  // False until this server has the secret PINs are kept with: nobody can be added yet.
  pinsReady: z.boolean(),
});
export type Team = z.infer<typeof TeamSchema>;

export const PersonInputSchema = z.object({
  name: NameSchema,
  role: StaffJobEnum,
  avatar: StaffAvatarSchema,
});
export type PersonInput = z.infer<typeof PersonInputSchema>;

// The first PIN shows once, to hand over.
export const FirstPinSchema = z.object({
  person: TeamPersonSchema,
  pin: PinSchema,
  until: IsoDateTimeSchema,
});
export type FirstPin = z.infer<typeof FirstPinSchema>;

export const PinInputSchema = z.object({ pin: PinSchema });
export type PinInput = z.infer<typeof PinInputSchema>;

export const CashierLimitInputSchema = z.object({ limit: CashierLimitEnum });
export type CashierLimitInput = z.infer<typeof CashierLimitInputSchema>;

export const UseHereInputSchema = z.object({ name: DeviceNameSchema });
export type UseHereInput = z.infer<typeof UseHereInputSchema>;

// A link for someone's own phone, or for a tablet the owner does not want to log in on.
export const DeviceLinkInputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('own'), staffId: IdSchema }),
  z.object({ kind: z.literal('shared'), name: DeviceNameSchema }),
]);
export type DeviceLinkInput = z.infer<typeof DeviceLinkInputSchema>;

// `code` goes behind the # of the link, so it never reaches a server log.
export const DeviceLinkSchema = z.object({
  device: TeamDeviceSchema,
  code: z.string().min(1),
  // The short code to type in the app instead (T255): `KS4H7QP2`, shown as `KS4H-7QP2`. Lives as long as the link.
  teamCode: z.string().length(8),
  until: IsoDateTimeSchema,
});
export type DeviceLink = z.infer<typeof DeviceLinkSchema>;

// The link of someone's own phone, sent to their email. The address is used once and never kept (T244).
export const EmailLinkInputSchema = z.object({
  code: z.string().trim().min(20).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
});
export type EmailLinkInput = z.infer<typeof EmailLinkInputSchema>;

// When the next one may go to this person; null is no more today.
export const LinkEmailedSchema = z.object({ nextAt: IsoDateTimeSchema.nullable() });
export type LinkEmailed = z.infer<typeof LinkEmailedSchema>;

// ---- The staff login, on the device ----

const DoorDeviceSchema = z.object({ kind: ShopDeviceKindEnum, name: z.string().min(1) });

export const DoorPersonSchema = StaffFaceSchema.extend({
  // Too many wrong tries: when they can try again. `blocked` (PIN off, or the first PIN ended) needs a new PIN
  // from the owner.
  waitUntil: IsoDateTimeSchema.nullable(),
  blocked: z.boolean(),
});
export type DoorPerson = z.infer<typeof DoorPersonSchema>;

/**
 * What a browser with no owner logged in may open. none: it is nobody's device. paused: the shop is on Starter
 * now. locked: tap your face. setup: pick your own PIN first. in: this person is logged in.
 */
export const StaffDoorSchema = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('none'),
    // It was one until the owner logged it out.
    unlinked: z.boolean(),
  }),
  z.object({ state: z.literal('paused'), shop: MyShopSchema }),
  z.object({
    state: z.literal('locked'),
    shop: MyShopSchema,
    device: DoorDeviceSchema,
    people: z.array(DoorPersonSchema),
    // Orders nobody opened yet, so a locked tablet still rings. Only how many.
    newOrders: z.number().int().min(0),
  }),
  z.object({
    state: z.literal('setup'),
    shop: MyShopSchema,
    device: DoorDeviceSchema,
    person: StaffFaceSchema,
  }),
  z.object({
    state: z.literal('in'),
    shop: MyShopSchema,
    device: DoorDeviceSchema,
    person: StaffFaceSchema,
    // What a cashier may give back alone; null for anyone without a limit.
    limit: CashierLimitEnum.nullable(),
  }),
]);
export type StaffDoor = z.infer<typeof StaffDoorSchema>;
export type StaffDoorOf<S extends StaffDoor['state']> = Extract<StaffDoor, { state: S }>;

export const StaffLoginInputSchema = z.object({ staffId: IdSchema, pin: PinSchema });
export type StaffLoginInput = z.infer<typeof StaffLoginInputSchema>;

// The whole link's code, or the short team code typed by hand (T255).
export const OpenLinkInputSchema = z.object({ code: z.string().trim().min(8).max(120) });
export type OpenLinkInput = z.infer<typeof OpenLinkInputSchema>;
