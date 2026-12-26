'use client';

import { useState, type FormEvent } from 'react';
import {
  asLastAddress,
  formatPeso,
  myDetailsWords,
  sameAddress,
  shopErrorWords,
  words,
  type CustomerAddress,
  type PublicShop,
} from '@smartapp/core';
import { errorCodeOf, useLastAddress, useRemoveAddress, useSaveAddress } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import {
  Field,
  FieldContent,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { generateClientKey } from '../../checkout/checkout-rules';
import { FormError, SaveFooter } from './my-details-forms';

const W = myDetailsWords;
const L = words.location;

/**
 * One saved delivery address (T217): add, edit, make it the default, or remove. The phone's own last address
 * follows, so checkout on this phone shows what was just picked here.
 */
export function AddressForm({
  slug,
  shop,
  saved,
  place,
  onDone,
}: {
  slug: string;
  shop: PublicShop;
  saved: readonly CustomerAddress[];
  /** Null adds a new one. */
  place: CustomerAddress | null;
  onDone: () => void;
}) {
  const save = useSaveAddress(slug);
  const remove = useRemoveAddress(slug);
  const last = useLastAddress(slug);
  const zones = shop.storefront.delivery.zones;
  const [zoneId, setZoneId] = useState(
    zones.find((z) => z.id === place?.zoneId)?.id ?? (zones.length === 1 ? zones[0]?.id : null),
  );
  const [addressLine, setAddressLine] = useState(place?.addressLine ?? '');
  const [houseNo, setHouseNo] = useState(place?.houseNo ?? '');
  const [floor, setFloor] = useState(place?.floor ?? '');
  const [landmark, setLandmark] = useState(place?.landmark ?? '');
  const [isDefault, setIsDefault] = useState(place?.isDefault ?? saved.length === 0);
  const [errors, setErrors] = useState<{ zone?: string; line?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const onPhone = Boolean(place && last.address && sameAddress(place, last.address));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const line = addressLine.trim();
    const found = {
      ...(zones.length > 0 && !zoneId ? { zone: W.areaRequired } : {}),
      ...(line ? {} : { line: words.checkout.enterAddress }),
    };
    setErrors(found);
    if (found.zone || found.line) {
      document.getElementById(found.zone ? `my-zone-${zones[0]?.id}` : 'my-street')?.focus();
      return;
    }
    // The old map pin only fits the old street and area.
    const moved = line !== place?.addressLine || (zoneId ?? null) !== place.zoneId;
    const next: CustomerAddress = {
      id: place?.id ?? generateClientKey(),
      label: place && !moved ? place.label : line.slice(0, 30),
      addressLine: line,
      houseNo: houseNo.trim() || null,
      floor: floor.trim() || null,
      landmark: landmark.trim() || null,
      spot: moved ? null : place.spot,
      zoneId: zoneId ?? null,
      isDefault,
    };
    save.mutate(next, {
      onSuccess: () => {
        if (isDefault || onPhone) last.save(asLastAddress(next));
        notify({ title: W.saved, tone: 'success' });
        onDone();
      },
      onError: (error) => setFormError(shopErrorWords(errorCodeOf(error))),
    });
  }

  function handleRemove(id: string) {
    remove.mutate(id, {
      onSuccess: () => {
        if (onPhone) last.clear();
        notify({ title: W.removed, tone: 'success' });
        onDone();
      },
      onError: (error) => setFormError(shopErrorWords(errorCodeOf(error))),
    });
  }

  if (place && asking) {
    return (
      <div className="flex flex-col gap-4">
        <div role="alert" className="flex flex-col gap-1">
          <p className="font-semibold">{W.removeTitle}</p>
          <p className="break-words">{place.addressLine}</p>
          <p className="text-sm text-muted-foreground">{W.removeBody}</p>
        </div>
        <FormError>{formError}</FormError>
        <ResponsiveDialogFooter>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAsking(false)}
              className="h-12 flex-1 rounded-full text-base"
            >
              {W.keep}
            </Button>
            <AsyncButton
              type="button"
              status={remove.isPending ? 'loading' : 'idle'}
              busyLabel={W.removing}
              doneLabel={W.removed}
              onClick={() => handleRemove(place.id)}
              className="h-12 flex-1 rounded-full bg-destructive text-base font-semibold text-destructive-foreground hover:bg-destructive/90"
            >
              {W.remove}
            </AsyncButton>
          </div>
        </ResponsiveDialogFooter>
      </div>
    );
  }

  const extra = [
    { id: 'my-house', label: L.houseNo, value: houseNo, set: setHouseNo, max: 40 },
    { id: 'my-floor', label: L.floor, value: floor, set: setFloor, max: 40 },
    { id: 'my-landmark', label: L.landmark, value: landmark, set: setLandmark, max: 120 },
  ];

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      {zones.length > 0 ? (
        <FieldSet className="gap-3" data-invalid={errors.zone ? 'true' : undefined}>
          <FieldLegend variant="label">{L.area}</FieldLegend>
          <RadioGroup
            value={zoneId ?? null}
            onValueChange={(value) => {
              if (typeof value === 'string') setZoneId(value);
            }}
            className="grid gap-2 sm:grid-cols-2"
          >
            {zones.map((z) => (
              <FieldLabel key={z.id} htmlFor={`my-zone-${z.id}`} className="rounded-2xl">
                <Field orientation="horizontal" className="min-h-12 items-center gap-2.5">
                  <RadioGroupItem value={z.id} id={`my-zone-${z.id}`} />
                  <FieldTitle className="w-full min-w-0">
                    <span className="min-w-0 flex-1 truncate">{z.name}</span>
                    <span className="shrink-0 whitespace-nowrap tabular">
                      {z.fee === 0 ? words.shop.free : formatPeso(z.fee)}
                    </span>
                  </FieldTitle>
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
          {errors.zone ? <FieldError>{errors.zone}</FieldError> : null}
        </FieldSet>
      ) : null}
      <Field data-invalid={errors.line ? 'true' : undefined}>
        <FieldLabel htmlFor="my-street">{L.addressLine}</FieldLabel>
        <Input
          id="my-street"
          autoComplete="street-address"
          maxLength={160}
          value={addressLine}
          onChange={(e) => setAddressLine(e.target.value)}
          placeholder={L.addressPlaceholder}
          className="h-11 rounded-xl text-base"
          aria-invalid={Boolean(errors.line)}
          aria-describedby={errors.line ? 'my-street-error' : undefined}
        />
        {errors.line ? <FieldError id="my-street-error">{errors.line}</FieldError> : null}
      </Field>
      {extra.map((box) => (
        <Field key={box.id}>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={box.id}>{box.label}</FieldLabel>
            <Badge variant="outline" size="lg" radius="full">
              {L.optionalBadge}
            </Badge>
          </div>
          <Input
            id={box.id}
            maxLength={box.max}
            value={box.value}
            onChange={(e) => box.set(e.target.value)}
            className="h-11 rounded-xl text-base"
          />
        </Field>
      ))}
      <Field orientation="horizontal" className="min-h-11 items-center">
        <Checkbox
          id="my-default"
          checked={isDefault}
          onCheckedChange={(checked) => setIsDefault(checked)}
        />
        <FieldContent>
          <FieldLabel htmlFor="my-default" className="cursor-pointer font-medium">
            {W.makeDefault}
          </FieldLabel>
        </FieldContent>
      </Field>
      {zones.length === 0 ? <p className="text-sm text-muted-foreground">{W.pinLater}</p> : null}
      <FormError>{formError}</FormError>
      <SaveFooter busy={save.isPending}>
        {place ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setFormError(null);
              setAsking(true);
            }}
            className="h-11 self-center rounded-full px-4 text-destructive-text"
          >
            {W.remove}
          </Button>
        ) : null}
      </SaveFooter>
    </form>
  );
}
