// What a member does with their account, apart from queries.ts so only the screens that use it load it.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CustomerAddress } from '@smartapp/core';
import { useShopAdapters } from '../../adapters/index';
import { getDeviceStorage } from '../../device-storage';
import { qk } from './qk';

// Sign out on this phone: the member session ends; the basket and favourites stay.
export function useSignOutCustomer() {
  const { customerAuth } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: () => customerAuth.signOutCustomer(),
    onSuccess: () => {
      // The next person on this phone never sees the last one's name, number or address (T215).
      const storage = getDeviceStorage();
      storage.checkoutDraft.removeAll();
      storage.lastAddress.removeAll();
      void client.invalidateQueries({ queryKey: ['storefront'] });
    },
  });
}

export function useSaveAddress(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (address: CustomerAddress) => storefront.saveAddress({ slug, address }),
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.account(slug) }),
  });
}
