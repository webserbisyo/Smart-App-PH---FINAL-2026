// Settings › Devices (T180): the shop's phones that may sell without internet.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ArmDeviceInput } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';

export const ownerOfflineQk = {
  all: ['owner-offline'] as const,
  devices: (slug: string) => ['owner-offline', slug, 'devices'] as const,
};

/** The switch and every phone of the shop. Off for a shop that never had it on: the page says so. */
export function useOfflineDevices(slug: string, enabled = true) {
  const { ownerOffline } = useAdapters();
  return useQuery({
    queryKey: ownerOfflineQk.devices(slug),
    queryFn: () => ownerOffline.listOfflineDevices({ slug }),
    enabled: Boolean(slug) && enabled,
    staleTime: 30_000,
  });
}

export function useArmOfflineDevice(slug: string) {
  const { ownerOffline } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (device: ArmDeviceInput) => ownerOffline.armOfflineDevice({ slug, device }),
    onSettled: () => qc.invalidateQueries({ queryKey: ownerOfflineQk.devices(slug) }),
  });
}

export function useRevokeOfflineDevice(slug: string) {
  const { ownerOffline } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => ownerOffline.revokeOfflineDevice({ slug, id }),
    onSettled: () => qc.invalidateQueries({ queryKey: ownerOfflineQk.devices(slug) }),
  });
}
