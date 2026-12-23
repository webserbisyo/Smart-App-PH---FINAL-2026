import { deliveryRoad, formatPeso, settingsWords, type DistanceRow } from '@smartapp/core';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { kmText } from './km-input.js';

const W = settingsWords.delivery;
// Under this share of the bar only the fee fits.
const ROOM_FOR_TIME = 24;

/** The rows as a road from the shop: what each stretch costs, and where delivery by distance ends (T204). */
export function DeliveryRoad({ rows, short }: { rows: readonly DistanceRow[]; short: boolean }) {
  const road = deliveryRoad(rows);
  const cell =
    'flex min-w-0 w-(--share) flex-col items-center justify-center gap-0.5 px-1 leading-none';
  return (
    // Drawn from the rows under it, which say the same in words.
    <div aria-hidden="true" className="flex flex-col gap-1.5">
      <div className="flex h-14 gap-0.5 overflow-hidden rounded-2xl">
        {road.pieces.map((piece, i) => {
          const row = rows[i];
          return row ? (
            <span
              key={i}
              className={cn(
                cell,
                i === 0 ? 'bg-primary text-primary-foreground' : 'bg-primary-soft text-primary',
              )}
              style={cssVars({ '--share': `${piece.width}%` })}
            >
              <span className="max-w-full truncate text-base font-extrabold tabular-nums">
                {row.fee === 0 ? W.pvFree : formatPeso(row.fee)}
              </span>
              {piece.width >= ROOM_FOR_TIME ? (
                <span className="max-w-full truncate text-xs">{row.etaText}</span>
              ) : null}
            </span>
          ) : null;
        })}
        <span
          className={cn(cell, 'bg-muted text-muted-foreground')}
          style={cssVars({ '--share': `${road.rest}%` })}
        >
          <span className="max-w-full truncate text-sm font-bold">
            {short ? W.noDeliveryShort : W.noDelivery}
          </span>
          <span className="max-w-full truncate text-xs">{W.byDistance}</span>
        </span>
      </div>
      <div className="relative h-4 text-xs font-semibold text-muted-foreground">
        <span className="absolute left-0">{W.yourShop}</span>
        {road.pieces.map((piece, i) =>
          // The first tick can sit on "Your shop" when the first row is short.
          piece.end < 24 && road.pieces.length > 1 ? null : (
            <span
              key={i}
              className="absolute left-(--at) -translate-x-1/2 whitespace-nowrap tabular-nums"
              style={cssVars({ '--at': `${piece.end}%` })}
            >
              {W.km(kmText(piece.toKm))}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
