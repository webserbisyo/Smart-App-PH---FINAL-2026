import { CoinsIcon, StampIcon } from 'lucide-react';
import { useStampCard } from '@smartapp/data';

/** The mark on a "give" button: a stamp, or coins in a shop that gives points (T240). */
export function GiveIcon() {
  const points = useStampCard().data?.points;
  return points ? <CoinsIcon aria-hidden="true" /> : <StampIcon aria-hidden="true" />;
}
