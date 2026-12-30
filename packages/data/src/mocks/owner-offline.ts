// Offline New order on sample data (T180): on only with ?mock=offline-sales, so the public demo never turns a
// phone on by itself (blueprint 6.8). The phone's sales become ordinary sample orders through New order.
import {
  ArmDeviceInputSchema,
  OFFLINE_CAPS,
  OFFLINE_MAX_MS,
  OfflineDeviceSchema,
  OfflineSaleUploadSchema,
  deviceLabelAt,
  optionRef,
  variantRef,
  type CreateOwnerOrderInput,
  type OfflineDevice,
  type OfflineMember,
  type OfflineFlag,
  type OwnerOfflineInfo,
  type PlanTier,
  type OwnerOrderCreated,
  type PublicShop,
} from '@smartapp/core';
import { z } from 'zod';
import type { OwnerOfflineAdapter } from '../adapters/types';
import { ApiRequestError } from '../api-client';

interface MockOfflineDeps {
  enabled: () => boolean;
  now: () => Date;
  shopOf: (slug: string) => Promise<PublicShop>;
  membersOf: (slug: string) => Promise<OfflineMember[]>;
  tier: (slug: string) => Promise<PlanTier>;
  createOrder: (slug: string, input: CreateOwnerOrderInput) => Promise<OwnerOrderCreated>;
  /** Marks the sample order as sold offline, so the order panel shows its label and notes. */
  markOffline: (slug: string, orderId: string, info: OwnerOfflineInfo) => Promise<void>;
}

function fail(code: 'not_allowed' | 'not_found' | 'device_revoked' | 'offline', status: number) {
  return new ApiRequestError({ status, code, message: code });
}

// Sample data signs nothing: every tag is the same placeholder (the server checks real tags).
const SAMPLE_TAG = 'sample-tag-not-checked';

// The sample phones live in this tab's session storage, so a reload (the offline tests do one) keeps them.
const DEVICES_KEY = 'smartapp:mock-offline-devices';
const StoredDevicesSchema = z.record(z.string(), z.array(OfflineDeviceSchema));

function loadDevices(): Map<string, OfflineDevice[]> {
  try {
    const raw = typeof window === 'undefined' ? null : window.sessionStorage.getItem(DEVICES_KEY);
    const parsed = raw ? StoredDevicesSchema.safeParse(JSON.parse(raw)) : null;
    return new Map(parsed?.success ? Object.entries(parsed.data) : []);
  } catch {
    return new Map();
  }
}

function saveDevices(devices: Map<string, OfflineDevice[]>): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(DEVICES_KEY, JSON.stringify(Object.fromEntries(devices)));
    }
  } catch {
    // storage blocked: the sample phones last until reload
  }
}

export function createMockOwnerOffline(deps: MockOfflineDeps): OwnerOfflineAdapter {
  const kept = loadDevices();
  const devices = {
    get: (slug: string) => kept.get(slug),
    set: (slug: string, list: OfflineDevice[]) => {
      kept.set(slug, list);
      saveDevices(kept);
    },
  };
  const listOf = (slug: string) => devices.get(slug) ?? [];
  const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  const wait = () => new Promise((resolve) => setTimeout(resolve, 250));
  const own = (slug: string, id: string) => {
    const device = listOf(slug).find((d) => d.id === id);
    if (!device) throw fail('not_found', 404);
    if (device.revokedAt) throw fail('device_revoked', 409);
    return device;
  };

  return {
    listOfflineDevices: async ({ slug }) => {
      await wait();
      if (offline()) throw fail('offline', 0);
      return { enabled: deps.enabled(), devices: structuredClone(listOf(slug)) };
    },
    armOfflineDevice: async ({ slug, device }) => {
      await wait();
      if (offline()) throw fail('offline', 0);
      if (!deps.enabled()) throw fail('not_allowed', 403);
      const input = ArmDeviceInputSchema.parse(device);
      const now = deps.now();
      const expiresAt = new Date(now.getTime() + OFFLINE_MAX_MS).toISOString();
      const list = listOf(slug);
      const found = list.find((d) => d.id === input.deviceId);
      if (found?.revokedAt) throw fail('device_revoked', 409);
      const row: OfflineDevice = found
        ? { ...found, name: input.name, expiresAt }
        : {
            id: input.deviceId,
            label: deviceLabelAt(list.length),
            name: input.name,
            installed: input.installed,
            persisted: input.persisted,
            armedAt: now.toISOString(),
            expiresAt,
            revokedAt: null,
            lastSeenAt: now.toISOString(),
            lastQueued: 0,
            lastNeedsCheck: 0,
            lastQuarantined: 0,
            lastOldestAt: null,
            build: null,
            mine: true,
          };
      devices.set(slug, [...list.filter((d) => d.id !== row.id), row]);
      return {
        deviceId: row.id,
        label: row.label,
        armedAt: row.armedAt,
        expiresAt: row.expiresAt,
        caps: { ...OFFLINE_CAPS },
      };
    },
    revokeOfflineDevice: async ({ slug, id }) => {
      await wait();
      const list = listOf(slug);
      const device = list.find((d) => d.id === id);
      if (!device) throw fail('not_found', 404);
      const revokedAt = device.revokedAt ?? deps.now().toISOString();
      devices.set(
        slug,
        list.map((d) => (d.id === id ? { ...d, revokedAt } : d)),
      );
      return { revokedAt };
    },
    getOfflinePack: async ({ slug, deviceId }) => {
      await wait();
      if (offline()) throw fail('offline', 0);
      own(slug, deviceId);
      const shop = await deps.shopOf(slug);
      const issuedAt = deps.now();
      const expiresAt = new Date(issuedAt.getTime() + OFFLINE_MAX_MS);
      const sec = (d: Date) => Math.floor(d.getTime() / 1000);
      return {
        packId: `k1.${sec(issuedAt)}.${sec(expiresAt)}`,
        shopId: shop.storefront.slug,
        issuedAt: issuedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        shop,
        prices: [
          ...shop.catalog.items.flatMap((i) =>
            i.variants.map((v) => ({ ref: variantRef(v.id), price: v.price, tag: SAMPLE_TAG })),
          ),
          ...shop.catalog.optionGroups.flatMap((g) =>
            g.options.map((o) => ({ ref: optionRef(o.id), price: o.priceDelta, tag: SAMPLE_TAG })),
          ),
        ],
        members: await deps.membersOf(slug),
        caps: { ...OFFLINE_CAPS },
        planPaused: false,
        pro: (await deps.tier(slug)) === 'pro',
      };
    },
    sendOfflineSale: async ({ slug, sale }) => {
      await wait();
      if (offline()) throw fail('offline', 0);
      const parsed = OfflineSaleUploadSchema.parse(sale);
      own(slug, parsed.deviceId);
      const made = await deps.createOrder(slug, {
        payload: parsed.payload,
        pay: parsed.pay,
        handedOver: true,
        clientKey: parsed.clientKey,
      });
      // Like the server (T178): a price that moved since the phone's menu copy is kept, with a note.
      const shop = await deps.shopOf(slug);
      const today = new Map([
        ...shop.catalog.items.flatMap((i) =>
          i.variants.map((v) => [variantRef(v.id), v.price] as const),
        ),
        ...shop.catalog.optionGroups.flatMap((g) =>
          g.options.map((o) => [optionRef(o.id), o.priceDelta] as const),
        ),
      ]);
      const flags: OfflineFlag[] = [];
      if (parsed.prices.some((p) => today.get(p.ref) !== p.price)) flags.push('price_changed');
      const sentAt = deps.now();
      if (sentAt.getTime() - new Date(parsed.createdAt).getTime() > 24 * 60 * 60 * 1000) {
        flags.push('late_sync');
      }
      await deps.markOffline(slug, made.orderId, {
        label: parsed.label,
        flags,
        soldAt: parsed.createdAt,
        sentAt: sentAt.toISOString(),
      });
      return {
        orderId: made.orderId,
        orderNo: made.orderNo,
        token: made.token,
        flags,
        replayed: false,
      };
    },
    offlineHeartbeat: async ({ slug, beat }) => {
      await wait();
      if (offline()) throw fail('offline', 0);
      devices.set(
        slug,
        listOf(slug).map((d) =>
          d.id === beat.deviceId
            ? {
                ...d,
                lastSeenAt: deps.now().toISOString(),
                lastQueued: beat.queued,
                lastNeedsCheck: beat.needsCheck,
                lastQuarantined: beat.quarantined,
                lastOldestAt: beat.oldestAt,
                persisted: beat.persisted,
                build: beat.build,
              }
            : d,
        ),
      );
    },
  };
}
