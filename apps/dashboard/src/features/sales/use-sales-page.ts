import { manilaDate } from '@smartapp/core';
import { useSales } from '@smartapp/data';
import { useNow } from '@/app/orders/use-now';
import { useNoOrdersYet } from '@/app/use-no-orders-yet';
import { useSalesDays, useSetSalesDays } from './search.js';

/** Everything a Sales tab reads: the picked days with the days before them, and whether the shop sold at all yet. */
export function useSalesPage() {
  const now = useNow(60_000);
  const today = manilaDate(now);
  const { period, dates } = useSalesDays(today);
  const setDays = useSetSalesDays();
  const query = useSales(dates, today);
  const data = query.data;
  // Only a page with nothing on it asks if there was ever an order: its days then say so, or explain the page.
  const never = useNoOrdersYet(data !== undefined && data.numbers.orders === 0);
  return {
    now,
    today,
    period,
    dates,
    setDays,
    data,
    never: never === true,
    // The days before stay on screen, a little faded, until the new ones are here.
    moving: query.isPlaceholderData,
    pending: (data === undefined && !query.isError) || never === null,
    error: data === undefined ? query.error : null,
    retry: () => void query.refetch(),
  };
}
export type SalesPage = ReturnType<typeof useSalesPage>;
