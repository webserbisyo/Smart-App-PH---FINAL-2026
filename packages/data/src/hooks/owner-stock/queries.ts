import { useQuery } from '@tanstack/react-query';
import type { StockBook } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { ownerStockQk } from './qk';

/** What is counted and how much is left (T235). Every sale moves it, so it is asked again each time somebody looks. */
export function useStock(options: { enabled: boolean }) {
  const { ownerStock } = useAdapters();
  return useQuery<StockBook>({
    queryKey: ownerStockQk.book(),
    queryFn: () => ownerStock.getStock(),
    enabled: options.enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });
}
