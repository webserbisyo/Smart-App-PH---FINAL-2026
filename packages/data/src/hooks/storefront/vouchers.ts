import { useMutation, useQuery } from '@tanstack/react-query';
import { voucherProblemOf, type MemberVoucher, type OrderPayload } from '@smartapp/core';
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

/** Why a code can't be used on this order, or null when it can. Nothing is saved. */
export function useTryVoucher(slug: string) {
  const { storefront } = useShopAdapters();
  return useMutation({
    retry: false,
    mutationFn: async (payload: OrderPayload) =>
      voucherProblemOf((await storefront.quoteOrder({ slug, payload })).problems),
  });
}
