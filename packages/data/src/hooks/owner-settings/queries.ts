import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FILE_PICTURES_MAX, type CleanupKind } from '@smartapp/core';
import type { OwnerSettingsAdapter } from '../../adapters/types';
import { inBatches } from './in-batches';
import { useAdapters } from '../../adapters/index';
import { ownerSettingsQk } from './qk';

/** The whole Settings area in one read; each section edits its own part. */
export function useOwnerSettings() {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.settings(),
    queryFn: () => ownerSettings.getSettings(),
  });
}

/** The shop's printed receipt (T234). Asked only where the shop is on Pro and this person sells. */
export function useReceiptSettings({ enabled = true }: { enabled?: boolean } = {}) {
  const { ownerSettings } = useAdapters();
  return useQuery({
    enabled,
    queryKey: ownerSettingsQk.receipt(),
    queryFn: () => ownerSettings.getReceipt(),
    staleTime: 5 * 60_000,
  });
}

/** The same receipt, asked outside a screen: from memory while it is fresh, so a sale prints right away. */
export function useFetchReceiptSettings() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useCallback(
    () =>
      qc.fetchQuery({
        queryKey: ownerSettingsQk.receipt(),
        queryFn: () => ownerSettings.getReceipt(),
        staleTime: 5 * 60_000,
      }),
    [qc, ownerSettings],
  );
}

export function useOwnerProfile() {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.profile(),
    queryFn: () => ownerSettings.getProfile(),
    staleTime: 60_000,
  });
}

/** The push key, read before the tap so the browser asks right away (iPhone wants the ask on the tap). */
export function useOwnerPushKey(enabled: boolean) {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.pushKey(),
    queryFn: () => ownerSettings.getOwnerPushKey(),
    enabled,
    staleTime: Infinity,
  });
}

/** Whether this device gets new-order alerts; `endpoint` is its push address (null: none yet). */
export function useDeviceAlerts(endpoint: string | null) {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.deviceAlerts(endpoint ?? ''),
    queryFn: () => ownerSettings.getDeviceAlerts({ endpoint: endpoint ?? '' }),
    enabled: endpoint !== null,
  });
}

export function useNotificationPrefs() {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.notifications(),
    queryFn: () => ownerSettings.getNotificationPrefs(),
  });
}

/** The plan and its Billing chat; while a payment waits to be checked it looks again every 10 s, else every minute. */
export function usePlan(enabled = true) {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.plan(),
    queryFn: () => ownerSettings.getPlan(),
    refetchInterval: (query) => (query.state.data?.pending ? 10_000 : 60_000),
    enabled,
  });
}

/**
 * The plan the shop is on, for the menu (T226): asked when the dashboard opens and when the owner comes back to
 * it, so a shop we just moved to Pro sees its new pages without signing in again.
 */
export function useShopTier(options: { enabled?: boolean } = {}) {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.plan(),
    queryFn: () => ownerSettings.getPlan(),
    select: (plan) => plan.name,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    ...(options.enabled === undefined ? {} : { enabled: options.enabled }),
  });
}

/** Used storage, cleanups and the last export; while an export is being made it looks every 2 s. */
export function useStorage(enabled = true) {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.storage(),
    queryFn: () => ownerSettings.getStorage(),
    refetchInterval: (query) =>
      query.state.data?.lastExport?.status === 'preparing' ? 2_000 : false,
    enabled,
  });
}

/** What a cleanup would delete, read fresh when its confirm opens; null while it is closed. */
export function useCleanupPreview(kind: CleanupKind | null) {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.cleanup(kind ?? ''),
    queryFn: () => {
      if (!kind) throw new Error('no cleanup picked');
      return ownerSettings.previewCleanup({ kind });
    },
    enabled: kind !== null,
    staleTime: 0,
    gcTime: 0,
  });
}

/** Every photo the shop keeps, for the photo library (T93, T202). */
export function useStoredFiles() {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.files(),
    queryFn: () => ownerSettings.listStoredFiles(),
  });
}

// A link works for 5 minutes, so one read again after 4 is still good when the picture is drawn.
const PICTURE_FRESH_MS = 4 * 60_000;

/** One link per payment photo; the ones asked for together go out in one call (`inBatches`). */
const askers = new WeakMap<OwnerSettingsAdapter, (id: string) => Promise<string | null>>();
function askerOf(adapter: OwnerSettingsAdapter): (id: string) => Promise<string | null> {
  const known = askers.get(adapter);
  if (known) return known;
  const ask = inBatches(FILE_PICTURES_MAX, async (ids) => {
    const { pictures } = await adapter.listFilePictures({ ids });
    return new Map(pictures.map((p) => [p.id, p.url]));
  });
  askers.set(adapter, ask);
  return ask;
}

/** A 5-minute link to one payment photo in the library (T202); null asks nothing. */
export function useFilePicture(id: string | null) {
  const { ownerSettings } = useAdapters();
  return useQuery({
    queryKey: ownerSettingsQk.picture(id ?? ''),
    queryFn: () => (id ? askerOf(ownerSettings)(id) : null),
    enabled: id !== null,
    staleTime: PICTURE_FRESH_MS,
    gcTime: PICTURE_FRESH_MS,
    // A new link downloads the picture again, so coming back to the tab keeps the ones already drawn.
    refetchOnWindowFocus: false,
  });
}
