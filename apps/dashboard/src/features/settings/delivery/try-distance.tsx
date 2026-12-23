import * as React from 'react';
import { MapPinIcon } from 'lucide-react';
import {
  distanceRowFor,
  formatPeso,
  settingsWords,
  tryDistanceMax,
  type DeliverySettings,
} from '@smartapp/core';
import { useStorefront } from '@smartapp/data';
import { Card } from '@smartapp/ui/components/card';
import { Slider } from '@smartapp/ui/components/slider';
import { ShopLookTheme } from '@/app/shop-look';
import { kmText } from './km-input.js';

const W = settingsWords.delivery;
const START_KM = 2.5;

/** What a customer pays at a distance (T204), from the rows on the page before they are saved. */
export function TryDistance({ slug, delivery }: { slug: string; delivery: DeliverySettings }) {
  const look = useStorefront(slug).data?.storefront.look;
  const max = tryDistanceMax(delivery.distance);
  const [picked, setPicked] = React.useState(START_KM);
  const km = Math.min(picked, max);
  const row = distanceRowFor(delivery.distance, km);
  return (
    <ShopLookTheme look={look}>
      <Card className="gap-3 p-4 text-foreground">
        <p className="text-lg font-bold">{settingsWords.sectionTitles.delivery}</p>
        {delivery.distance.length === 0 ? (
          <Areas zones={delivery.zones} />
        ) : (
          <>
            <p className="flex items-center gap-2.5 text-sm">
              <MapPinIcon aria-hidden="true" className="size-5 shrink-0 text-shop-10-text" />
              <span>
                {W.pvAway.before}
                <span className="font-bold tabular-nums">{W.km(kmText(km))}</span>
                {W.pvAway.after}
              </span>
            </p>
            <Slider
              value={[km]}
              onValueChange={(next) => {
                const value = Array.isArray(next) ? next[0] : next;
                if (typeof value === 'number') setPicked(value);
              }}
              min={0.5}
              max={max}
              step={0.5}
              aria-label={W.calcLabel}
              className="*:h-11 *:*:last:size-5"
            />
            <div
              aria-live="polite"
              className="flex flex-col gap-3 border-t border-border pt-3 text-sm"
            >
              {row ? (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="flex flex-col gap-0.5">
                      <span className="font-bold">{W.pvFee}</span>
                      <span className="text-muted-foreground">{row.etaText}</span>
                      {row.minOrder > 0 ? (
                        <span className="text-muted-foreground">
                          {W.pvMin(formatPeso(row.minOrder))}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-2xl font-extrabold tabular-nums">
                      {row.fee === 0 ? W.pvFree : formatPeso(row.fee)}
                    </span>
                  </div>
                  {delivery.freeDeliveryFrom !== null && row.fee > 0 ? (
                    <p className="rounded-xl bg-success-soft px-3.5 py-2.5 font-semibold text-success-text">
                      {W.pvFreeFrom(formatPeso(delivery.freeDeliveryFrom))}
                    </p>
                  ) : null}
                </>
              ) : (
                <p>{delivery.zones.length > 0 ? W.pvTooFarAreas : W.pvTooFar}</p>
              )}
            </div>
          </>
        )}
      </Card>
    </ShopLookTheme>
  );
}

/** A shop that delivers by area only: customers pick theirs, so there is no distance to try. */
function Areas({ zones }: { zones: DeliverySettings['zones'] }) {
  if (zones.length === 0) return <p className="text-sm">{W.pvNothing}</p>;
  return (
    <>
      <p className="text-sm">{W.pvPickArea}</p>
      <ul className="flex flex-col divide-y divide-border border-t border-border">
        {zones.map((zone) => (
          <li key={zone.id} className="flex items-baseline justify-between gap-3 pt-2.5 pb-2.5">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-bold break-words">{zone.name || W.newZone}</span>
              <span className="text-sm text-muted-foreground">{zone.etaText}</span>
            </span>
            <span className="font-extrabold tabular-nums">
              {zone.fee === 0 ? W.pvFree : formatPeso(zone.fee)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
