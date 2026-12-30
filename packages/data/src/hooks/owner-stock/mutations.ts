import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AddStockInput, CountStockInput, StockBook, StopStockInput } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import type { OwnerStockAdapter } from '../../adapters/types';
import { ownerCatalogQk } from '../owner-catalog/qk';
import { ownerTeamQk } from '../owner-team/qk';
import { useSameSend, type SameSend } from '../same-send';
import { ownerStockQk } from './qk';

/** The answer is the new book. The menu shows what is left too, and Activity who did it, so both are read again. */
function useStockChange<I>(
  send: (stock: OwnerStockAdapter, input: I, sameSend: SameSend) => Promise<StockBook>,
) {
  const { ownerStock } = useAdapters();
  const qc = useQueryClient();
  const sameSend = useSameSend();
  return useMutation({
    mutationFn: (input: I) => send(ownerStock, input, sameSend),
    onSuccess: (book) => qc.setQueryData(ownerStockQk.book(), book),
    // `count_changed` needs the new number at once, so the sheet can show it.
    onError: () => qc.invalidateQueries({ queryKey: ownerStockQk.all }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ownerCatalogQk.items() });
      void qc.invalidateQueries({ queryKey: ownerTeamQk.all });
      void qc.invalidateQueries({ queryKey: ['storefront'] });
    },
  });
}

/** "I counted it": one size, or the whole first count. */
export const useCountStock = () =>
  useStockChange((stock, input: CountStockInput, sameSend) =>
    sameSend(JSON.stringify(input), (requestKey) => stock.countStock({ ...input, requestKey })),
  );

/** "New stock came". */
export const useAddStock = () =>
  useStockChange((stock, input: AddStockInput, sameSend) =>
    sameSend(JSON.stringify(input), (requestKey) => stock.addStock({ ...input, requestKey })),
  );

export const useStopStock = () =>
  useStockChange((stock, input: StopStockInput) => stock.stopStock(input));
