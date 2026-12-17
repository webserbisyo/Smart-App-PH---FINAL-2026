// Super Admin › Offline phones (T182, blueprint 10.3). Its own file so the storefront never carries it.
import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common.js';

// Every phone turned on, across shops, from its last heartbeat. No customer data: counts and times only.
export const AdminOfflineDeviceSchema = z
  .object({
    id: z.uuid(),
    shopId: IdSchema,
    shopName: z.string().min(1).max(60),
    isTest: z.boolean(),
    label: z.string().min(1).max(4),
    name: z.string().max(60),
    installed: z.boolean(),
    persisted: z.boolean().nullable(),
    armedAt: IsoDateTimeSchema,
    lastSeenAt: IsoDateTimeSchema.nullable(),
    lastQueued: z.number().int().min(0),
    lastNeedsCheck: z.number().int().min(0),
    lastQuarantined: z.number().int().min(0),
    lastOldestAt: IsoDateTimeSchema.nullable(),
    build: z.string().max(40).nullable(),
  })
  .strict();
export type AdminOfflineDevice = z.infer<typeof AdminOfflineDeviceSchema>;

export const AdminOfflineDevicesSchema = z
  .object({ rows: z.array(AdminOfflineDeviceSchema) })
  .strict();
export type AdminOfflineDevices = z.infer<typeof AdminOfflineDevicesSchema>;
