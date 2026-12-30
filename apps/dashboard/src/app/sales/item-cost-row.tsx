import { ChevronRightIcon, PiggyBankIcon } from 'lucide-react';
import { formatPeso, salesWords, type ItemCost } from '@smartapp/core';
import { useItemCosts } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { useCan } from '../me.js';
import { useIsPro } from '../use-is-pro.js';
import { useCostsSheet } from './costs-sheet.js';

const W = salesWords.costs;

function costText({ sizes }: ItemCost): { title: string; line: string | null } {
  const typed = sizes.filter((s) => s.cost !== null).length;
  if (typed === 0) return { title: W.rowNone, line: W.line };
  const [only] = sizes;
  if (sizes.length > 1 || !only || only.cost === null)
    return { title: W.row, line: W.rowSizes(typed, sizes.length) };
  const earns = only.price - only.cost;
  return {
    title: `${W.row} ${formatPeso(only.cost)}`,
    line: earns < 0 ? W.lose(formatPeso(-earns)) : W.earn(formatPeso(earns)),
  };
}

/**
 * What this item costs the shop, under its price on the item's own page (T233). It is saved by itself, not with the
 * item: a cost is the owner's own note and never part of what customers get.
 */
export function ItemCostRow({ itemId }: { itemId: string }) {
  const may = useCan('menu:manage');
  const { pro } = useIsPro();
  const on = may && pro;
  const { data, isError } = useItemCosts({ enabled: on });
  const costs = useCostsSheet();
  if (!on || isError) return null;
  if (!data) return <Skeleton className="h-14 rounded-xl" />;
  const item = data.find((i) => i.itemId === itemId);
  if (!item) return null;
  const { title, line } = costText(item);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-auto min-h-14 w-full justify-start gap-3 rounded-xl p-2.5 text-left whitespace-normal"
        onClick={() => costs.open(itemId)}
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-chart-2/15 text-chart-2"
        >
          <PiggyBankIcon className="size-4.5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-bold tabular-nums">{title}</span>
          {line ? (
            <span className="text-xs font-normal text-muted-foreground tabular-nums">{line}</span>
          ) : null}
        </span>
        <ChevronRightIcon aria-hidden="true" className="text-muted-foreground" />
      </Button>
      {costs.sheet}
    </>
  );
}
