'use client';

import { useState, type ReactNode } from 'react';
import { cn } from '@smartapp/ui/lib/utils';

/** Four questions a shop gets every day; a tap shows who answers it now. All four answers are in the HTML. */
export function QuestionTabs({
  label,
  items,
}: {
  label: string;
  items: ReadonlyArray<{ ask: string; answer: ReactNode }>;
}) {
  const [open, setOpen] = useState(0);
  return (
    <div className="mt-8 grid land-cols-40 items-center gap-x-16 gap-y-8">
      <div
        role="group"
        aria-label={label}
        className="flex flex-wrap gap-2.75 md:grid md:justify-items-start"
      >
        {items.map(({ ask }, i) => (
          <button
            key={ask}
            type="button"
            aria-pressed={open === i}
            onClick={() => setOpen(i)}
            className={cn(
              'min-h-13 border-2 border-land-ink px-4 py-2.5 text-left text-lg/normal font-extrabold md:px-5 lg:text-2xl/normal',
              i === items.length - 1
                ? 'rounded-3xl rounded-br-sm md:justify-self-end'
                : 'rounded-3xl rounded-bl-sm',
              open === i ? 'bg-land-ink text-land-white' : 'bg-land-white',
            )}
          >
            {ask}
          </button>
        ))}
      </div>
      <div className="grid content-center md:min-h-140">
        {items.map(({ ask, answer }, i) => (
          <div
            key={ask}
            hidden={open !== i}
            className={cn('gap-5 motion-safe:animate-land-in', open === i && 'grid')}
          >
            {answer}
          </div>
        ))}
      </div>
    </div>
  );
}
