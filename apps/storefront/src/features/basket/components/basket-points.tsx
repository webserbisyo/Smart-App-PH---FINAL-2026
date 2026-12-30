'use client';

import { CoinsIcon } from 'lucide-react';
import { formatPeso, pointsFor, pointsShopWords, type PointsCard } from '@smartapp/core';

/** What this order gives in a shop with points (T240), where the stamp line stands in the others. */
export function BasketPoints({ points, subtotal }: { points: PointsCard; subtotal: number }) {
  const earns = pointsFor(points, subtotal);
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-xl bg-member-soft px-3 py-2 text-sm font-semibold text-member-text"
    >
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-member text-member-foreground"
      >
        <CoinsIcon className="size-4" />
      </span>
      {earns > 0
        ? pointsShopWords.basket(earns)
        : pointsShopWords.basketMore(formatPeso(points.pesosPerPoint * 100 - subtotal))}
    </div>
  );
}
