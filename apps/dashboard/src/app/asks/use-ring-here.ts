import { useCan, useStaff } from '../me.js';
import { useAlertsHere } from '../use-alerts-here.js';

/**
 * Whether this phone can ring for a cashier's question (T246): someone's own phone, and a job that answers. The
 * tablet at the counter is for everybody, and the owner's email login has its own switch in Settings.
 */
export function useRingHere() {
  const staff = useStaff();
  const may = useCan('asks:answer') && staff?.device.kind === 'own';
  return { may, here: useAlertsHere(may) };
}
