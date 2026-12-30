import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAdapters } from '../../adapters/index';
import { ownerSalesQk } from './qk';

/** Today's sales move with every order; a minute old is fine for a page of whole days. */
export const SALES_REFRESH_MS = 60_000;
/** Days that are over change only when an order is changed late. */
export const SALES_PAST_STALE_MS = 5 * 60_000;

/** The Sales page for these days. The days before stay on screen while new ones load, so nothing jumps. */
export function useSales(
  dates: { from: string; to: string },
  today: string,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const { ownerSales } = useAdapters();
  const live = dates.to >= today;
  return useQuery({
    enabled,
    queryKey: ownerSalesQk.page(dates.from, dates.to),
    queryFn: () => ownerSales.getSales(dates),
    staleTime: live ? SALES_REFRESH_MS : SALES_PAST_STALE_MS,
    refetchInterval: live ? SALES_REFRESH_MS : false,
    refetchOnWindowFocus: live,
    placeholderData: keepPreviousData,
  });
}

/** This week next to its goal, for Home and the Sales page. */
export function useSalesWeek({ enabled = true }: { enabled?: boolean } = {}) {
  const { ownerSales } = useAdapters();
  return useQuery({
    enabled,
    queryKey: ownerSalesQk.week(),
    queryFn: () => ownerSales.getSalesWeek(),
    staleTime: SALES_REFRESH_MS,
    refetchInterval: SALES_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}

/** What each item costs the shop. Only the owner's own login may ask. */
export function useItemCosts({ enabled = true }: { enabled?: boolean } = {}) {
  const { ownerSales } = useAdapters();
  return useQuery({
    enabled,
    queryKey: ownerSalesQk.costs(),
    queryFn: () => ownerSales.getCosts(),
    staleTime: SALES_REFRESH_MS,
  });
}
