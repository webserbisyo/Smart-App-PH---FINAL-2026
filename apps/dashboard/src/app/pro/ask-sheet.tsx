import * as React from 'react';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { useNow } from '../orders/use-now.js';
import { AskCard } from './ask-card.js';
import { usePro } from './store.js';

/**
 * The owner's and manager's side of a question: it opens by itself on whatever page they are on, like a call.
 * Closing it leaves the question on Home and in Team.
 */
export function AskSheet() {
  const role = usePro((s) => s.role);
  const locked = usePro((s) => s.locked);
  const asks = usePro((s) => s.asks);
  const now = useNow(15_000).getTime();
  const [closed, setClosed] = React.useState<string | null>(null);
  const next = asks.find((a) => a.state === 'waiting');
  const answers = role === 'owner' || role === 'manager';
  const open = answers && !locked && next !== undefined && next.id !== closed;
  // Kept while it slides away.
  const [shown, setShown] = React.useState(next);
  if (next && next !== shown) setShown(next);
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? undefined : setClosed(shown?.id ?? null))}
      title="Someone needs your yes"
    >
      {shown ? <AskCard ask={shown} now={now} className="pt-2 pb-2" /> : null}
    </ResponsiveDialog>
  );
}
