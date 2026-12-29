import { ShieldCheckIcon } from 'lucide-react';
import { askWords } from '@smartapp/core';
import { useWaitingAsks } from '@smartapp/data';
import { cn } from 'cn';
import { CARD } from '../home/home-card.js';
import { useCan } from '../me.js';
import { useSupport } from '../support.js';
import { useIsPro } from '../use-is-pro.js';
import { AskCard } from './ask-card.js';
import { isMoneyAsk } from './money-look.js';
import { PromiseCard } from './promises.js';

/**
 * On Home, only while somebody waits (T230): the questions the owner or the manager closed, and money that was
 * promised to a customer. A shop back on Starter still has its old promises to keep.
 */
export function AsksHome({ now }: { now: Date }) {
  const may = useCan('asks:answer');
  const helped = useSupport() !== null;
  const { pro } = useIsPro();
  const asks = useWaitingAsks({ enabled: may && !helped, live: pro }).data ?? [];
  if (asks.length === 0) return null;
  return (
    <section aria-labelledby="asks-title" className={cn(CARD, 'gap-3')}>
      <h2 id="asks-title" className="flex items-center gap-2 text-base font-bold">
        <ShieldCheckIcon aria-hidden="true" className="size-5 text-warning-text" />
        {askWords.title}
        <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-extrabold text-warning-text tabular-nums">
          {asks.length}
        </span>
      </h2>
      <ul className={cn('grid gap-3', asks.length > 1 && 'lg:grid-cols-2')}>
        {asks.map((ask) => (
          <li key={ask.id} className="min-w-0">
            {ask.status === 'promised' && isMoneyAsk(ask) ? (
              <PromiseCard ask={ask} now={now} />
            ) : (
              <AskCard ask={ask} now={now} className="rounded-2xl border border-warning/50 p-3.5" />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
