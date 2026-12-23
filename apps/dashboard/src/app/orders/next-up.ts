import { boardColumn, isFinal, isStillOpenPast, manilaDate, type BoardOrder } from '@smartapp/core';

/** Today's open orders by due time; ones left from earlier days come last, they have their own card above. */
export function nextUp(open: readonly BoardOrder[], now: Date): BoardOrder[] {
  const today = manilaDate(now);
  const old = (o: BoardOrder) => (isStillOpenPast(o, today) ? 1 : 0);
  return [...open].sort((a, b) => old(a) - old(b) || a.dueAt.localeCompare(b.dueAt));
}

export function isOpenOnBoard(o: BoardOrder, now: Date): boolean {
  const col = boardColumn(o, now);
  return col !== null && col !== 'scheduled' && col !== 'done' && !isFinal(o.status);
}
