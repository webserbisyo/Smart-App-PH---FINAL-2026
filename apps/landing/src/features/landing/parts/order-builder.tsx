'use client';

import { useState } from 'react';
import { formatPeso } from '@smartapp/core/rules/money.js';
import { cn } from '@smartapp/ui/lib/utils';
import { Picture } from './picture';

export interface OrderChoice {
  id: string;
  name: string;
  /** What it adds, in centavos. */
  adds: number;
}

/** The price of the item with one size and any extras, in centavos. */
export function orderTotal(
  price: number,
  sizes: readonly OrderChoice[],
  size: string,
  extras: readonly OrderChoice[],
  picked: ReadonlySet<string>,
): number {
  const sizeAdds = sizes.find((choice) => choice.id === size)?.adds ?? 0;
  return extras.reduce(
    (sum, extra) => sum + (picked.has(extra.id) ? extra.adds : 0),
    price + sizeAdds,
  );
}

function Choice({
  choice,
  on,
  more,
  onClick,
}: {
  choice: OrderChoice;
  on: boolean;
  more: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-11 rounded-full border-2 px-3 py-2 text-base leading-none font-bold',
        on
          ? 'border-land-shop-kanto bg-land-shop-kanto text-land-white'
          : 'border-land-ink bg-land-white',
      )}
    >
      {choice.name}
      {choice.adds > 0 ? (
        <small className="ml-1 text-sm">{more.replace('{amount}', formatPeso(choice.adds))}</small>
      ) : null}
    </button>
  );
}

/** A small working order: pick a size and extras of a sample item, and the total follows (T214). */
export function OrderBuilder({
  item,
  price,
  sizeName,
  sizes,
  extras,
  words,
}: {
  item: string;
  price: number;
  sizeName: string;
  sizes: readonly OrderChoice[];
  extras: readonly OrderChoice[];
  words: { extras: string; total: string; more: string };
}) {
  const [size, setSize] = useState(sizes[0]?.id ?? '');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  return (
    <div className="rotate-1 bg-land-white p-3 pb-4 shadow-xl">
      <Picture
        file="ks_cheesy"
        alt={item}
        width={640}
        height={640}
        className="aspect-7/5 w-full object-cover"
      />
      <div className="px-1.5 pt-3">
        <p className="land-head text-xl">{item}</p>
        <p className="mt-3 mb-1.5 text-sm font-bold">{sizeName}</p>
        <div role="group" aria-label={sizeName} className="flex flex-wrap gap-1.75">
          {sizes.map((choice) => (
            <Choice
              key={choice.id}
              choice={choice}
              more={words.more}
              on={choice.id === size}
              onClick={() => setSize(choice.id)}
            />
          ))}
        </div>
        <p className="mt-3 mb-1.5 text-sm font-bold">{words.extras}</p>
        <div role="group" aria-label={words.extras} className="flex flex-wrap gap-1.75">
          {extras.map((choice) => (
            <Choice
              key={choice.id}
              choice={choice}
              more={words.more}
              on={picked.has(choice.id)}
              onClick={() => toggle(choice.id)}
            />
          ))}
        </div>
        <p className="mt-4 flex items-baseline justify-between border-t-2 border-dashed border-land-ink pt-2 font-bold">
          <span>{words.total}</span>
          <output aria-live="polite" className="land-head text-3xl">
            {formatPeso(orderTotal(price, sizes, size, extras, picked))}
          </output>
        </p>
      </div>
    </div>
  );
}
