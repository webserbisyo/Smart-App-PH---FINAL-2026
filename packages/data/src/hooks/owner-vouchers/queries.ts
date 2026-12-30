import { useQuery } from '@tanstack/react-query';
import type { MemberVoucher, OwnerVouchers } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { ownerVouchersQk } from './qk';

/** Members › Vouchers. Each order can use one, so the numbers are asked again when the page opens. */
export function useVouchers(options: { enabled: boolean }) {
  const { ownerVouchers } = useAdapters();
  return useQuery<OwnerVouchers>({
    queryKey: ownerVouchersQk.page(),
    queryFn: () => ownerVouchers.listVouchers(),
    enabled: options.enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/** The vouchers that are on, for whoever sells at the counter. */
export function useReadyVouchers(options: { enabled: boolean }) {
  const { ownerVouchers } = useAdapters();
  return useQuery<MemberVoucher[]>({
    queryKey: ownerVouchersQk.ready(),
    queryFn: () => ownerVouchers.listReady(),
    enabled: options.enabled,
    staleTime: 0,
  });
}
