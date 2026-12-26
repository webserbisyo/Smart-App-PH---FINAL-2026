import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';
import { z } from 'zod';
import {
  HomePeriodEnum,
  IsoDateSchema,
  periodDates,
  type HomePeriod,
  type PeriodDates,
} from '@smartapp/core';

// The period, the item group and the open item live in the address, so Back and a shared link keep them.
export const SALES_GROUPS = ['best', 'rising', 'slowing', 'still'] as const;
export type SalesGroup = (typeof SALES_GROUPS)[number];

export const SalesSearchSchema = z.object({
  period: HomePeriodEnum.optional().catch(undefined),
  from: IsoDateSchema.optional().catch(undefined),
  to: IsoDateSchema.optional().catch(undefined),
  group: z.enum(SALES_GROUPS).optional().catch(undefined),
  item: z.string().max(80).optional().catch(undefined),
});
export type SalesSearch = z.infer<typeof SalesSearchSchema>;

export function useSalesSearch(): SalesSearch {
  return SalesSearchSchema.parse(useSearch({ strict: false }));
}

/** The days on screen. Sales opens on the last 7 days: one day is Home's job. */
export function useSalesPeriod(today: string): { period: HomePeriod; dates: PeriodDates } {
  const search = useSalesSearch();
  const period = search.period ?? '7d';
  const custom = search.from ? { from: search.from, to: search.to ?? search.from } : undefined;
  return { period, dates: periodDates(period, today, custom) };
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
