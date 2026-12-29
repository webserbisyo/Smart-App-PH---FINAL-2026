import {
  GIVE_BACK_LIMITS,
  doorWords,
  errorWords,
  formatPeso,
  mayGiveBack,
  type BoardOrder,
} from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';
import { useStaff } from '../me.js';
import { useLock } from '../shell/use-lock.js';

/**
 * A cashier who would give back more than they may alone (T227). The way out is on the same tablet: a manager taps
 * their own face and finds this order open, so the money goes out under the manager's name.
 */
export function useOverLimit() {
  const staff = useStaff();
  const lock = useLock();
  const callManager = (orderId: string) =>
    lock({ page: `/orders?${new URLSearchParams({ order: orderId }).toString()}` });
  return {
    callManager,
    /** Known before asking, from the order alone. What they gave back earlier today only the API knows. */
    sure: (order: BoardOrder): string | null => {
      if (!staff?.limit || mayGiveBack('cashier', staff.limit, order.paidAmount, 0)) return null;
      return doorWords.overLimit(
        formatPeso(order.paidAmount),
        formatPeso(GIVE_BACK_LIMITS[staff.limit].each ?? 0),
      );
    },
    /** Says what went wrong, with the way out when it is the limit. */
    say: (err: unknown, orderId: string) => {
      const code = errorCodeOf(err);
      notify({
        title: errorWords(code),
        tone: 'error',
        action:
          code === 'over_limit'
            ? { label: doorWords.switchPerson, onClick: () => callManager(orderId) }
            : undefined,
      });
    },
  };
}
