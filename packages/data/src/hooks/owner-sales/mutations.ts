import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SalesExportInput, SalesWeek, SaveCostsInput, SaveGoalInput } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { ownerSalesQk } from './qk';

/** The whole list answers what was saved; the pages behind the sheet work out what is left again. */
export function useSaveCosts() {
  const { ownerSales } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveCostsInput) => ownerSales.saveCosts(input),
    onSuccess: (costs) => {
      qc.setQueryData(ownerSalesQk.costs(), costs);
      void qc.invalidateQueries({ queryKey: ownerSalesQk.pages });
    },
  });
}

/**
 * The week's goal. The ring moves with every tap, so the number shows at once; quick taps are saved one after the other
 * and only the last answer is written back. A failed one brings the saved goal back.
 */
export function useSaveGoal() {
  const { ownerSales } = useAdapters();
  const qc = useQueryClient();
  const last = () => qc.isMutating({ mutationKey: ownerSalesQk.goal() }) === 1;
  return useMutation({
    mutationKey: ownerSalesQk.goal(),
    scope: { id: 'week-goal' },
    mutationFn: (input: SaveGoalInput) => ownerSales.saveGoal(input),
    onMutate: async ({ goal }) => {
      await qc.cancelQueries({ queryKey: ownerSalesQk.week() });
      qc.setQueryData<SalesWeek>(ownerSalesQk.week(), (week) => (week ? { ...week, goal } : week));
    },
    onSuccess: (week) => {
      if (last()) qc.setQueryData(ownerSalesQk.week(), week);
    },
    onError: () => {
      if (last()) void qc.invalidateQueries({ queryKey: ownerSalesQk.week() });
    },
  });
}

/** The Excel file for the bookkeeper. */
export function useSalesFile() {
  const { ownerSales } = useAdapters();
  return useMutation({
    mutationFn: (input: SalesExportInput) => ownerSales.makeSalesFile(input),
  });
}
