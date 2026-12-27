import { useHome } from '@smartapp/data';

/**
 * A shop that has not had an order yet (none in the last weeks, none booked), as Home counts it. A quiet
 * morning is not that: the pages then say "none today" instead of explaining themselves again. Asks only
 * while `ask` is true (nothing open to show), so a busy shop's Orders page never loads Home's numbers.
 * Null while it is not known yet.
 */
export function useNoOrdersYet(ask: boolean): boolean | null {
  const { data, isPending, fetchStatus } = useHome({ enabled: ask });
  if (!ask) return false;
  if (data) return data.daysWithOrders === 0 && data.upcomingCount === 0;
  // Offline the question waits, so the page must not wait with it.
  return isPending && fetchStatus !== 'paused' ? null : false;
}
