import { ArrowRightIcon, HandCoinsIcon } from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { useNow } from '../orders/use-now.js';
import { StaffFace } from './staff-face.js';
import { usePro } from './store.js';
import { whenText } from './time.js';
import { findPerson, usePeople } from './use-pro.js';

/** On the order itself: how much went back, who gave it and who said yes. */
export function GivenBack({ orderNo }: { orderNo: string }) {
  const people = usePeople();
  const now = useNow(30_000).getTime();
  const all = usePro((s) => s.backs);
  const backs = all.filter((b) => b.orderNo === orderNo);
  if (backs.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2 p-4">
      {backs.map((b) => {
        const by = findPerson(people, b.by);
        const yes = b.yes ? findPerson(people, b.yes) : null;
        return (
          <li
            key={b.at}
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 flex items-center gap-3 rounded-2xl bg-warning-soft p-3 text-warning-text"
          >
            <HandCoinsIcon aria-hidden="true" className="size-6 shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-bold">Given back · {b.why}</span>
              <span className="truncate text-xs">
                {b.what} · {whenText(b.at, now)}
              </span>
              <span className="flex items-center gap-1.5 pt-1.5 text-xs font-semibold">
                <StaffFace person={by} size="sm" badge={false} />
                {by.first}
                {yes ? (
                  <>
                    <ArrowRightIcon aria-hidden="true" className="size-3.5" />
                    <StaffFace person={yes} size="sm" badge={false} />
                    {yes.first} said yes
                  </>
                ) : (
                  'did it alone'
                )}
              </span>
            </span>
            <span className="text-lg font-extrabold tabular-nums">−{formatPeso(b.amount)}</span>
          </li>
        );
      })}
    </ul>
  );
}
