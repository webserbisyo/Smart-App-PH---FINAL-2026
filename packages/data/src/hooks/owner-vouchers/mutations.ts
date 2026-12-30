import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { OwnerVouchers, VoucherInput } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import type { OwnerVouchersAdapter } from '../../adapters/types';
import { ownerTeamQk } from '../owner-team/qk';
import { ownerVouchersQk } from './qk';

/** Every change answers with the whole page. Activity has a new line, and the counter another list. */
function useVoucherChange<I>(
  send: (vouchers: OwnerVouchersAdapter, input: I) => Promise<OwnerVouchers>,
) {
  const { ownerVouchers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: I) => send(ownerVouchers, input),
    onSuccess: (page) => qc.setQueryData(ownerVouchersQk.page(), page),
    onError: () => qc.invalidateQueries({ queryKey: ownerVouchersQk.page() }),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ownerVouchersQk.ready() }),
        qc.invalidateQueries({ queryKey: ownerTeamQk.all }),
      ]),
  });
}

/** A new voucher, or a changed one when it has an id. */
export const useSaveVoucher = () =>
  useVoucherChange((vouchers, { id, input }: { id: string | null; input: VoucherInput }) =>
    id === null ? vouchers.createVoucher({ input }) : vouchers.changeVoucher({ id, input }),
  );

export const useTurnVoucher = () =>
  useVoucherChange((vouchers, input: { id: string; on: boolean }) => vouchers.turnVoucher(input));

export const useRemoveVoucher = () =>
  useVoucherChange((vouchers, input: { id: string }) => vouchers.removeVoucher(input));
