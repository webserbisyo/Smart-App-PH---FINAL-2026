import { useHome } from '@smartapp/data';

/**
 * A shop that has not had an order yet (none in the last weeks, none booked), as Home counts it. A quiet
 * morning is not that: the pages then say "none today" instead of explaining themselves again.
 */
export function useNoOrdersYet(): boolean {
  const { data } = useHome();
  return data ? data.daysWithOrders === 0 && data.upcomingCount === 0 : false;
}
