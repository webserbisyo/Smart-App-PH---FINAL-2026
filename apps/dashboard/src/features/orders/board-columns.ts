// Which column each open order sits in on the Board, with no React, so it is tested on its own.
import { boardColumn, type BoardOrder, type OrderStage } from '@smartapp/core';

export type Columns = Record<OrderStage, BoardOrder[]>;

const byDue = (a: BoardOrder, b: BoardOrder) =>
  a.dueAt.localeCompare(b.dueAt) || a.orderNo - b.orderNo;

/**
 * Open orders by stage, oldest due first. Placed orders that start later sit off the board, unless the owner
 * asked for certain orders (a photo to check, a search, one payment place): then every match shows, booked
 * ones in New with their day on the card (T199).
 */
export function groupByStage(
  orders: readonly BoardOrder[],
  now: Date,
  showBooked = false,
): Columns {
  const cols: Columns = { new: [], preparing: [], ready: [], out: [], done: [] };
  for (const order of orders) {
    const col = boardColumn(order, now);
    if (col === 'scheduled') {
      if (showBooked) cols.new.push(order);
    } else if (col) cols[col].push(order);
  }
  cols.new.sort(byDue);
  cols.preparing.sort(byDue);
  cols.ready.sort(byDue);
  cols.out.sort(byDue);
  return cols;
}
