import { useQuery } from '@tanstack/react-query';
import type { MemberVoucher } from '@smartapp/core';
import { useShopAdapters } from '../../adapters/index';
import { qk } from './qk';

/** The vouchers this member can use now; nobody logged in has none to pick (T241). */
export function useMyVouchers(slug: string, options: { enabled: boolean }) {
  const { storefront } = useShopAdapters();
  return useQuery<MemberVoucher[]>({
    queryKey: qk.myVouchers(slug),
    queryFn: () => storefront.getMyVouchers({ slug }),
    enabled: options.enabled,
    staleTime: 0,
  });
}
