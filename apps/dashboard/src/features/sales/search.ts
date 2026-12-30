import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';
import { z } from 'zod';
import {
  IsoDateSchema,
  SALES_PERIODS,
  salesDates,
  type PeriodDates,
  type SalesPeriod,
} from '@smartapp/core';

// The period, the item group and the open item live in the address, so Back and a shared link keep them.
export const SALES_GROUPS = ['best', 'rising', 'slowing', 'still'] as const;
export type SalesGroup = (typeof SALES_GROUPS)[number];

export const SalesSearchSchema = z.object({
  period: z.enum(SALES_PERIODS).optional().catch(undefined),
  from: IsoDateSchema.optional().catch(undefined),
  to: IsoDateSchema.optional().catch(undefined),
  group: z.enum(SALES_GROUPS).optional().catch(undefined),
  item: z.string().max(80).optional().catch(undefined),
});
export type SalesSearch = z.infer<typeof SalesSearchSchema>;

export function useSalesSearch(): SalesSearch {
  return SalesSearchSchema.parse(useSearch({ strict: false }));
}

/** Sales opens on the last 7 days: one day is Home's job. */
const FIRST_PERIOD = '7d' satisfies SalesPeriod;

/** The days on screen, always inside what the page has. */
export function useSalesDays(today: string): { period: SalesPeriod; dates: PeriodDates } {
  const search = useSalesSearch();
  const custom = search.from ? { from: search.from, to: search.to ?? search.from } : undefined;
  const period = search.period ?? FIRST_PERIOD;
  return { period, dates: salesDates(period, today, custom) };
}

export function useSetSalesSearch(): (patch: Partial<SalesSearch>) => void {
  const navigate = useNavigate();
  return useCallback(
    (patch) =>
      void navigate({
        to: '.',
        search: (before: Record<string, unknown>) => ({ ...before, ...patch }),
        replace: true,
        resetScroll: false,
      }),
    [navigate],
  );
}

export function useSetSalesDays(): (period: SalesPeriod, picked?: PeriodDates) => void {
  const set = useSetSalesSearch();
  return useCallback(
    (period, picked) =>
      set({
        period: period === FIRST_PERIOD ? undefined : period,
        from: period === 'custom' ? picked?.from : undefined,
        to: period === 'custom' ? picked?.to : undefined,
      }),
    [set],
  );
}
