'use client';

import { useState, type ReactNode } from 'react';

export interface PriceLength {
  id: 'one' | 'six';
  tab: string;
  total: string;
  amount: string;
  line: string;
}

/** One month or six on the receipt. The included lines and the Start button come from the server. */
export function PriceSwitch({
  label,
  lengths,
  children,
  start,
}: {
  label: string;
  lengths: readonly PriceLength[];
  children: ReactNode;
  start: ReactNode;
}) {
  const [open, setOpen] = useState<PriceLength['id']>('one');
  return (
    <div className="bg-land-paper px-6 pt-6.5 pb-8.5 font-semibold text-land-ink land-receipt">
      <div role="group" aria-label={label} className="mb-3.5 land-switch">
        {lengths.map(({ id, tab }) => (
          <button
            key={id}
            type="button"
            aria-pressed={open === id}
            onClick={() => setOpen(id)}
            className="flex-1"
          >
            {tab}
          </button>
        ))}
      </div>
      {children}
      <div aria-live="polite">
        {lengths.map(({ id, total, amount, line }) => (
          <div key={id} hidden={open !== id}>
            <p className="mt-4 mb-1 flex items-end justify-between">
              <span>{total}</span>
              <b className="land-head text-7xl leading-none text-land-blue">{amount}</b>
            </p>
            <p>{line}</p>
          </div>
        ))}
      </div>
      {start}
    </div>
  );
}
