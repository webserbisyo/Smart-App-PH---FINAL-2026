import * as React from 'react';
import { MapPinIcon, TruckIcon } from 'lucide-react';
import {
  distanceRowFor,
  formatPeso,
  settingsWords,
  tryDistanceMax,
  words,
  type DeliverySettings,
} from '@smartapp/core';
import { Card } from '@smartapp/ui/components/card';
import { Slider } from '@smartapp/ui/components/slider';
import { AreaChoice } from '@smartapp/ui/compositions/area-choice';
import { ShopPreviewFrame } from '../preview-frame.js';
import { kmText } from './km-input.js';

const W = settingsWords.delivery;
const START_KM = 2.5;
// The areas that fit beside the form; a line says how many more there are.
const PV_AREAS = 4;

/**
 * What a customer pays at a distance (T204), and the areas they can pick instead, on the shop's own cards
 * (T229), from the rows on the page before they are saved.
 */
export function TryDistance({ slug, delivery }: { slug: string; delivery: DeliverySettings }) {
  const max = tryDistanceMax(delivery.distance);
  const [picked, setPicked] = React.useState(START_KM);
  const km = Math.min(picked, max);
  const row = distanceRowFor(delivery.distance, km);
  return (
    <ShopPreviewFrame slug={slug}>
      {() => (
        <Card className="gap-3 p-4 text-foreground">
          <p className="text-lg font-bold">{settingsWords.sectionTitles.delivery}</p>
          {delivery.distance.length === 0 ? (
            delivery.zones.length > 0 ? (
              <Areas title={W.pvPickArea} zones={delivery.zones} />
            ) : (
              <p className="text-sm">{W.pvNothing}</p>
            )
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
              {delivery.zones.length > 0 ? (
                <Areas title={W.pvOrArea} zones={delivery.zones} />
              ) : null}
            </>
          )}
        </Card>
      )}
    </ShopPreviewFrame>
  );
}

/** The areas as customers pick them, and the line they read once one is picked. */
function Areas({ title, zones }: { title: string; zones: DeliverySettings['zones'] }) {
  const [picked, setPicked] = React.useState<string | null>(null);
  const shown = zones.slice(0, PV_AREAS).map((z) => ({ ...z, name: z.name.trim() || W.newZone }));
  const zone = shown.find((z) => z.id === picked);
  return (
    <div className="flex flex-col gap-2.5 border-t border-border pt-3">
      <p className="text-sm font-medium">{title}</p>
      <AreaChoice
        zones={shown}
        value={zone?.id ?? null}
        onValueChange={setPicked}
        idPrefix="preview-zone"
      />
      {zones.length > shown.length ? (
        <p className="text-sm text-muted-foreground">
          {W.pvMoreAreas(zones.length - shown.length)}
        </p>
      ) : null}
      {zone ? (
        <p
          role="status"
          className="flex items-center gap-3 rounded-2xl bg-shop-10-soft px-3.5 py-3 text-sm font-semibold text-shop-10-soft-foreground"
        >
          <TruckIcon aria-hidden="true" className="size-5 shrink-0" />
          <span className="min-w-0 break-words tabular">
            {words.location.zoneSummary(
              zone.name,
              zone.fee === 0 ? words.shop.free : formatPeso(zone.fee),
              zone.etaText,
            )}
          </span>
        </p>
      ) : null}
    </div>
  );
}
