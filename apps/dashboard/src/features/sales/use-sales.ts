import * as React from 'react';
import { manilaDate, type HomePeriod, type PeriodDates } from '@smartapp/core';
import { useHomePeriod, useOwnerItems } from '@smartapp/data';
import { useNow } from '@/app/orders/use-now';
import { daysBefore, itemRows, moneyPath } from './numbers.js';
import { useSalesPeriod, useSetSalesSearch } from './search.js';

/** Everything a Sales tab reads: the picked days, the same number of days before them, and the items. */
export function useSales() {
  const now = useNow(60_000);
  const today = manilaDate(now);
  const { period, dates } = useSalesPeriod(today);
  const setSearch = useSetSalesSearch();
  const query = useHomePeriod(dates, today);
  const beforeQuery = useHomePeriod(daysBefore(dates), today);
  const items = useOwnerItems();
  const data = query.data;
  const before = beforeQuery.data;
  const rows = React.useMemo(
    () => (data ? itemRows(items.data ?? [], data, before) : []),
    [items.data, data, before],
  );
  const path = React.useMemo(() => (data ? moneyPath(data, rows) : null), [data, rows]);
  const setPeriod = React.useCallback(
    (next: HomePeriod, picked?: PeriodDates) =>
      setSearch({
        period: next === '7d' ? undefined : next,
        from: next === 'custom' ? picked?.from : undefined,
        to: next === 'custom' ? picked?.to : undefined,
      }),
    [setSearch],
  );
  return {
    now,
    today,
    period,
    dates,
    setPeriod,
    data,
    before,
    rows,
    path,
    pending: query.isPending || items.isPending,
    failed: query.isError,
    retry: () => void query.refetch(),
  };
}
export type Sales = ReturnType<typeof useSales>;
