'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  chosenOrderType,
  chosenZone,
  closedShopWords,
  closedTodayReason,
  deliveryFee,
  formatClock,
  formatPeso,
  lastOrderAt,
  asLastAddress,
  sameAddress,
  isShortMapsLink,
  mapsLinkFor,
  openState,
  openStateText,
  openingWhen,
  orderTypeDetail,
  parseMapsLink,
  pastLastOrder,
  readyEstimate,
  roundKm,
  words,
  OrderTypeEnum,
  type LatLng,
  type OrderType,
} from '@smartapp/core';
import { useResolveMapsLink } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@smartapp/ui/components/input-group';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import { Alert, AlertDescription, AlertTitle } from '@smartapp/ui/components/reui/alert';
import { Spinner } from '@smartapp/ui/components/spinner';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import {
  AlertTriangleIcon,
  CheckIcon,
  CircleAlertIcon,
  ExternalLinkIcon,
  LocateFixedIcon,
  MapPinIcon,
} from 'lucide-react';
import { useBasketView } from '../../basket/components/use-basket-view';
import { useShop } from '../../shell/components/shop-context';
import { ORDER_TYPE_ICON } from './order-type-icons';
import { useLocationChoice } from './use-location-choice';
import { WhenPicker, type WhenValue } from './when-picker';
import { whenSummary, type WhenMode } from '../when-rules';
import { notify } from '@smartapp/ui/compositions/notify';

const TYPE_COLS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' };

function Required() {
  return (
    <span className="text-destructive-text">
      <span aria-hidden="true">*</span>
      <span className="sr-only">{words.location.required}</span>
    </span>
  );
}

type GeoStatus = 'idle' | 'locating' | 'done' | 'denied';

/** The box the sheet opens at, when checkout sent the customer here to fill it (T173). */
type SheetFocus = 'address' | 'zone' | null | undefined;

// Waits for the sheet to finish opening, then brings the box into view (and the cursor into a text box).
const SHEET_OPEN_MS = 320;
/** The customer already tapped a text box in this sheet: moving the cursor would send their typing elsewhere. */
function isTyping(): boolean {
  const at = document.activeElement;
  return (
    at instanceof HTMLElement &&
    at.closest('#how-where-form') !== null &&
    at.matches('textarea, input:not([type="radio"], [type="checkbox"])')
  );
}
function bringIntoView(id: string, focus: boolean) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ block: 'center' });
  if (focus) el.focus({ preventScroll: true });
}

function HowWhereForm({
  now,
  onDone,
  initialMode,
  rejectedAt,
  rejectedFull,
  focus,
  startType,
  requireAddress = false,
}: {
  now: string;
  onDone: () => void;
  initialMode?: WhenMode | undefined;
  rejectedAt?: string | null | undefined;
  rejectedFull?: boolean | undefined;
  focus?: SheetFocus;
  startType?: OrderType | null | undefined;
  requireAddress?: boolean | undefined;
}) {
  const { slug, shop } = useShop();
  const sf = shop.storefront;
  const { goodRows } = useBasketView(shop);
  const resolveMaps = useResolveMapsLink();
  const { choice, address, saved, save } = useLocationChoice(slug);

  // Walk-in means ordering inside the shop now, so it is greyed while the shop is closed, saying when it
  // opens (T129: hiding it confused people who walk in every day).
  const shopState = openState(sf, now);
  const walkInOff = shopState.state === 'closed' && !shopState.paused;
  const walkInOpens =
    walkInOff && shopState.nextOpening ? openingWhen(shopState.nextOpening, now) : null;
  const firstType = sf.orderTypes.find((t) => !(walkInOff && t === 'walk_in'));
  const savedType = startType ?? chosenOrderType(sf, choice.type);

  const [type, setType] = useState<OrderType>(
    (savedType === 'walk_in' && walkInOff ? null : savedType) ??
      firstType ??
      sf.orderTypes[0] ??
      'pickup',
  );
  // When (O6): ASAP or a booked day and time, for pickup and delivery; walk-in is never scheduled.
  const [when, setWhen] = useState<WhenValue>({
    mode: initialMode ?? (choice.scheduledAt ? 'schedule' : 'asap'),
    at: choice.scheduledAt,
  });
  const [bookable, setBookable] = useState(true);
  const onWhenChange = useCallback((next: WhenValue) => setWhen(next), []);

  // Delivery fields
  const [spot, setSpot] = useState<LatLng | null>(address.spot ?? null);
  const [zoneId, setZoneId] = useState<string | null>(
    chosenZone(sf, address.zoneId)?.id ?? sf.delivery.zones[0]?.id ?? null,
  );
  const [addressLine, setAddressLine] = useState(address.addressLine ?? '');
  const [houseNo, setHouseNo] = useState(address.houseNo ?? '');
  const [floor, setFloor] = useState(address.floor ?? '');
  const [landmark, setLandmark] = useState(address.landmark ?? '');
  // Checkout needs a street address before Save (T173: Save took an empty one and checkout greyed out).
  const [addressError, setAddressError] = useState(false);

  // Opened from checkout at a missing box: show it, cursor in the street address.
  useEffect(() => {
    if (!focus) return;
    const timer = setTimeout(() => {
      if (isTyping()) return;
      bringIntoView(focus === 'address' ? 'rider-address' : 'how-area', focus === 'address');
    }, SHEET_OPEN_MS);
    return () => clearTimeout(timer);
  }, [focus]);

  // Geolocation state (pattern c-button-44)
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle');

  // Google Maps link paste input state
  const [mapsInput, setMapsInput] = useState('');
  const [mapsValid, setMapsValid] = useState(false);
  const [mapsError, setMapsError] = useState(false);

  // Re-evaluate Maps input whenever text changes
  async function handleMapsInputChange(val: string) {
    setMapsInput(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setMapsValid(false);
      setMapsError(false);
      return;
    }

    const parsed = parseMapsLink(trimmed);
    if (parsed) {
      setSpot(parsed);
      setMapsValid(true);
      setMapsError(false);
      return;
    }

    if (isShortMapsLink(trimmed)) {
      try {
        const resolved = await resolveMaps.mutateAsync({ url: trimmed });
        if (resolved) {
          setSpot(resolved);
          setMapsValid(true);
          setMapsError(false);
          return;
        }
      } catch {
        // Fall through to error
      }
    }

    setMapsValid(false);
    setMapsError(true);
  }

  // Geolocation trigger (only after tap)
  function requestLocation() {
    if (geoStatus === 'locating') return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('denied');
      return;
    }
    setGeoStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSpot({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoStatus('done');
      },
      () => {
        setGeoStatus('denied');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  // Auto-reset 'done' status after 2 seconds
  useEffect(() => {
    if (geoStatus !== 'done') return;
    const timer = setTimeout(() => setGeoStatus('idle'), 2000);
    return () => clearTimeout(timer);
  }, [geoStatus]);

  // Delivery fee & range result, from the basket's real prices (the same lines the basket shows).
  const basketSubtotal = goodRows.reduce((sum, row) => sum + row.lineTotal, 0);
  const deliveryResult = deliveryFee(sf, { spot, zoneId }, basketSubtotal);

  // Google maps search link for "Fix pin in Google Maps"
  const mapsSearchUrl = spot
    ? mapsLinkFor(spot)
    : sf.info.contact.pin
      ? mapsLinkFor(sf.info.contact.pin)
      : 'https://www.google.com/maps';

  function submit() {
    if (requireAddress && type === 'delivery' && !addressLine.trim()) {
      setAddressError(true);
      bringIntoView('rider-address', true);
      return;
    }
    save({
      type,
      scheduledAt: type === 'walk_in' || when.mode === 'asap' ? null : when.at,
      zoneId: type === 'delivery' ? zoneId : null,
      spot: type === 'delivery' ? spot : null,
      addressLine: type === 'delivery' ? addressLine.trim() : '',
      houseNo: type === 'delivery' ? houseNo.trim() : '',
      floor: type === 'delivery' ? floor.trim() : '',
      landmark: type === 'delivery' ? landmark.trim() : '',
    });
    onDone();
  }

  const isTooFar = !deliveryResult.ok && deliveryResult.code === 'out_of_range';
  // Below the minimum order the address still saves: checkout asks for more items, not a new address.
  const belowMin = !deliveryResult.ok && deliveryResult.code === 'below_min_order';
  const isDeliveryDisabled = type === 'delivery' && !deliveryResult.ok && !belowMin;

  const zone = chosenZone(sf, zoneId);
  // Pickup's "Ready in about 20 min" only while an order for now can be made (T129); otherwise the line
  // says when the shop opens and the When picker below offers a time.
  const lastOrder = lastOrderAt(sf, now);
  const typeDetail =
    type === 'pickup' && !readyEstimate(sf, now)
      ? lastOrder && pastLastOrder(sf, now)
        ? closedShopWords.lastOrders(formatClock(lastOrder))
        : openStateText(shopState, now, closedTodayReason(sf, now))
      : type === 'walk_in' && walkInOpens
        ? closedShopWords.walkInClosed(walkInOpens)
        : orderTypeDetail(sf, type);
  const typeCols = TYPE_COLS[Math.min(sf.orderTypes.length, 3)] ?? 'grid-cols-3';

  return (
    <form
      id="how-where-form"
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {/* Order type: a segmented choice with icons (c-radio-group-7 cards). */}
      <FieldSet className="gap-3">
        <FieldLegend variant="label">{words.location.orderType}</FieldLegend>
        <RadioGroup
          value={type}
          onValueChange={(value) => {
            const parsed = OrderTypeEnum.safeParse(value);
            if (parsed.success) setType(parsed.data);
          }}
          className={`grid gap-2 ${typeCols}`}
        >
          {sf.orderTypes.map((t) => {
            const Icon = ORDER_TYPE_ICON[t];
            const off = t === 'walk_in' && walkInOff;
            return (
              <FieldLabel key={t} htmlFor={`how-${t}`} className="rounded-2xl">
                <Field
                  data-disabled={off ? 'true' : undefined}
                  className="min-h-20 items-center justify-center gap-1.5 text-center"
                >
                  <RadioGroupItem value={t} id={`how-${t}`} className="sr-only" disabled={off} />
                  <Icon aria-hidden="true" className="size-6" />
                  <FieldTitle className="justify-center text-sm">
                    {words.shop.orderType[t]}
                  </FieldTitle>
                  {off && walkInOpens ? (
                    <FieldDescription className="text-xs">
                      {closedShopWords.opensAt(walkInOpens)}
                    </FieldDescription>
                  ) : null}
                </Field>
              </FieldLabel>
            );
          })}
        </RadioGroup>
        <p className="text-sm text-muted-foreground">{typeDetail}</p>
      </FieldSet>

      {type === 'pickup' || type === 'delivery' ? (
        <WhenPicker
          type={type}
          now={now}
          value={when}
          onChange={onWhenChange}
          onBookableChange={setBookable}
          rejectedAt={rejectedAt}
          rejectedFull={rejectedFull}
        />
      ) : null}

      {type === 'delivery' ? (
        <div className="flex flex-col gap-6">
          {/* The account's addresses (T215): a tap fills in the area and the rider details below. */}
          {saved.length > 0 ? (
            <FieldSet className="gap-3">
              <FieldLegend variant="label">{words.location.savedAddresses}</FieldLegend>
              <div className="flex flex-col gap-2">
                {[...saved].reverse().map((place) => {
                  const picked = sameAddress(place, {
                    zoneId,
                    addressLine,
                    houseNo,
                    floor,
                    landmark,
                  });
                  return (
                    <Button
                      key={place.id}
                      type="button"
                      variant="outline"
                      aria-pressed={picked}
                      onClick={() => {
                        const next = asLastAddress(place);
                        setSpot(next.spot);
                        setZoneId(chosenZone(sf, next.zoneId)?.id ?? zoneId);
                        setAddressLine(next.addressLine);
                        setHouseNo(next.houseNo);
                        setFloor(next.floor);
                        setLandmark(next.landmark);
                        setAddressError(false);
                      }}
                      className="h-auto min-h-12 w-full justify-start gap-3 rounded-2xl px-3.5 py-2.5 text-left whitespace-normal"
                    >
                      <MapPinIcon aria-hidden="true" className="size-5 shrink-0" />
                      <span className="min-w-0 flex-1 break-words">
                        {[place.addressLine, place.houseNo, place.floor, place.landmark]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {picked ? <CheckIcon aria-hidden="true" className="size-5 shrink-0" /> : null}
                    </Button>
                  );
                })}
              </div>
            </FieldSet>
          ) : null}
          <FieldSet id="how-area" className="gap-3">
            <FieldLegend variant="label">{words.location.area}</FieldLegend>
            {/* Use my location: pattern c-button-44, big and first. */}
            <Button
              type="button"
              onClick={requestLocation}
              disabled={geoStatus === 'locating'}
              aria-busy={geoStatus === 'locating'}
              aria-live="polite"
              className="h-12 w-full gap-2 rounded-full text-base font-semibold"
            >
              {geoStatus === 'locating' ? (
                <>
                  <Spinner aria-hidden="true" />
                  {words.location.locating}
                </>
              ) : geoStatus === 'done' ? (
                <>
                  <CheckIcon aria-hidden="true" className="size-5" />
                  {words.location.locationUsed}
                </>
              ) : (
                <>
                  <LocateFixedIcon aria-hidden="true" className="size-5" />
                  {words.location.useMyLocation}
                </>
              )}
            </Button>

            {geoStatus === 'denied' ? (
              <Alert variant="destructive" role="status">
                <CircleAlertIcon aria-hidden="true" />
                <AlertTitle>{words.location.locationOffTitle}</AlertTitle>
                <AlertDescription>{words.location.locationDenied}</AlertDescription>
              </Alert>
            ) : null}

            {/* Paste full Maps link field: patterns c-input-group-10 / 24 / 3 */}
            <Field className="w-full">
              <FieldLabel htmlFor="maps-link-input">{words.location.pasteMapsLink}</FieldLabel>
              <InputGroup data-invalid={mapsError ? 'true' : undefined} className="h-11 rounded-xl">
                <InputGroupInput
                  id="maps-link-input"
                  value={mapsInput}
                  onChange={(e) => void handleMapsInputChange(e.target.value)}
                  placeholder={words.location.mapsPlaceholder}
                  aria-invalid={mapsError}
                  aria-describedby={mapsError ? 'maps-link-error' : undefined}
                  className="text-base"
                />
                <InputGroupAddon align="inline-end">
                  {mapsValid ? (
                    <div className="flex items-center gap-1.5 px-2 text-xs font-medium text-success-text">
                      <CheckIcon className="size-3.5" aria-hidden="true" />
                      <span>{words.location.validLink}</span>
                    </div>
                  ) : (
                    <InputGroupButton
                      className="h-9 rounded-lg px-3"
                      onClick={async () => {
                        try {
                          const clip = await navigator.clipboard.readText();
                          if (clip) void handleMapsInputChange(clip);
                        } catch {
                          // Reading the clipboard was refused: say how to paste by hand (decision T44).
                          notify({ title: words.location.pasteFailed, tone: 'error' });
                        }
                      }}
                    >
                      {words.location.pasteButton}
                    </InputGroupButton>
                  )}
                </InputGroupAddon>
              </InputGroup>
              {mapsError ? (
                <p id="maps-link-error" className="text-sm text-destructive-text">
                  {words.location.pasteError}
                </p>
              ) : null}
            </Field>

            <Button
              type="button"
              variant="ghost"
              render={<a href={mapsSearchUrl} target="_blank" rel="noopener noreferrer" />}
              nativeButton={false}
              className="h-11 gap-1.5 self-start rounded-full px-3"
            >
              <ExternalLinkIcon aria-hidden="true" className="size-4" />
              {words.location.fixPinInMaps}
            </Button>

            {/* Zones: compact cards (pattern c-radio-group-8). */}
            {sf.delivery.zones.length > 0 ? (
              <RadioGroup
                value={zoneId}
                onValueChange={(value) => {
                  if (typeof value === 'string') {
                    setZoneId(value);
                    setSpot(null); // Switching to zone clears spot override
                  }
                }}
                className="grid gap-2 sm:grid-cols-2"
              >
                {sf.delivery.zones.map((z) => (
                  <FieldLabel key={z.id} htmlFor={`zone-${z.id}`} className="rounded-2xl">
                    <Field orientation="horizontal" className="min-h-14 items-start gap-2.5">
                      <RadioGroupItem value={z.id} id={`zone-${z.id}`} />
                      <FieldContent className="min-w-0">
                        <FieldTitle className="w-full">
                          <span className="min-w-0 flex-1 truncate">{z.name}</span>
                          <span className="shrink-0 whitespace-nowrap tabular">
                            {z.fee === 0 ? words.shop.free : formatPeso(z.fee)}
                          </span>
                        </FieldTitle>
                        <FieldDescription>{z.etaText}</FieldDescription>
                      </FieldContent>
                    </Field>
                  </FieldLabel>
                ))}
              </RadioGroup>
            ) : null}
          </FieldSet>

          {/* Result line: pattern c-item-1 tabular or c-alert-7 too far */}
          {deliveryResult.ok ? (
            <div
              role="status"
              className="flex items-center gap-3 rounded-2xl bg-shop-10-soft px-3.5 py-3 text-shop-10-soft-foreground"
            >
              <MapPinIcon aria-hidden="true" className="size-5 shrink-0" />
              <span className="text-sm font-semibold tabular">
                {deliveryResult.via === 'distance'
                  ? words.location.deliverySummary(
                      roundKm(deliveryResult.distanceM ?? 0),
                      deliveryResult.fee === 0 ? words.shop.free : formatPeso(deliveryResult.fee),
                      deliveryResult.etaText,
                    )
                  : words.location.zoneSummary(
                      zone?.name ?? '',
                      deliveryResult.fee === 0 ? words.shop.free : formatPeso(deliveryResult.fee),
                      deliveryResult.etaText,
                    )}
              </span>
            </div>
          ) : isTooFar ? (
            <Alert variant="warning" role="alert">
              <AlertTriangleIcon aria-hidden="true" />
              <AlertTitle>{words.location.tooFarTitle}</AlertTitle>
              <AlertDescription className="flex flex-col gap-2">
                <span>{words.location.tooFar(deliveryResult.km ?? 0, deliveryResult.maxKm)}</span>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-fit rounded-full px-4"
                  onClick={() => setType('pickup')}
                >
                  {words.location.switchToPickup}
                </Button>
              </AlertDescription>
            </Alert>
          ) : belowMin ? (
            <div
              role="status"
              className="flex items-center gap-3 rounded-2xl bg-muted px-3.5 py-3 text-foreground"
            >
              <MapPinIcon aria-hidden="true" className="size-5 shrink-0" />
              <span className="text-sm font-semibold tabular">
                {words.shop.minOrder(formatPeso(deliveryResult.minOrder))}
              </span>
            </div>
          ) : null}

          {/* Rider details: pattern c-field-2 */}
          <FieldSet className="gap-3">
            <FieldLegend variant="label">{words.location.riderDetails}</FieldLegend>
            <FieldGroup className="gap-4">
              <Field data-invalid={addressError ? 'true' : undefined}>
                <FieldLabel htmlFor="rider-address">
                  {words.location.addressLine} <Required />
                </FieldLabel>
                <Input
                  id="rider-address"
                  maxLength={160}
                  value={addressLine}
                  onChange={(e) => {
                    setAddressLine(e.target.value);
                    if (e.target.value.trim()) setAddressError(false);
                  }}
                  placeholder={words.location.addressPlaceholder}
                  autoComplete="street-address"
                  className="h-11 rounded-xl"
                  aria-invalid={addressError}
                  aria-describedby={addressError ? 'rider-address-error' : undefined}
                />
                {addressError ? (
                  <p id="rider-address-error" className="text-sm text-destructive-text">
                    {words.checkout.enterAddress}
                  </p>
                ) : null}
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="rider-house-no">{words.location.houseNo}</FieldLabel>
                    <Badge variant="outline" size="lg" radius="full">
                      {words.location.optionalBadge}
                    </Badge>
                  </div>
                  <Input
                    id="rider-house-no"
                    maxLength={40}
                    value={houseNo}
                    onChange={(e) => setHouseNo(e.target.value)}
                    placeholder={words.location.houseNoPlaceholder}
                    className="h-11 rounded-xl"
                  />
                </Field>
                <Field>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="rider-floor">{words.location.floor}</FieldLabel>
                    <Badge variant="outline" size="lg" radius="full">
                      {words.location.optionalBadge}
                    </Badge>
                  </div>
                  <Input
                    id="rider-floor"
                    maxLength={40}
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    placeholder={words.location.floorPlaceholder}
                    className="h-11 rounded-xl"
                  />
                </Field>
              </div>

              {/* Landmark: pattern c-input-13. Optional, as the server takes it (T173). */}
              <Field>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="rider-landmark">{words.location.landmark}</FieldLabel>
                  <Badge variant="outline" size="lg" radius="full">
                    {words.location.optionalBadge}
                  </Badge>
                </div>
                <Input
                  id="rider-landmark"
                  maxLength={120}
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder={words.location.landmarkPlaceholder}
                  className="h-11 rounded-xl"
                />
              </Field>
            </FieldGroup>
          </FieldSet>
        </div>
      ) : null}

      <ResponsiveDialogFooter>
        <Button
          id="how-where-save"
          type="submit"
          size="lg"
          className="h-12 w-full rounded-full text-base font-semibold"
          disabled={
            (type !== 'walk_in' && when.mode === 'schedule' && !when.at && bookable) ||
            (type === 'delivery' && Boolean(isDeliveryDisabled))
          }
        >
          {type !== 'walk_in' && when.mode === 'schedule' && when.at
            ? words.location.saveWhen(whenSummary(type, when.at, now))
            : words.location.save}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}

/** The How and where sheet: drawer on phones, dialog from tablets up; the body scrolls, Save stays. */
export function HowWhereSheet({
  open,
  onOpenChange,
  now,
  initialMode,
  rejectedAt,
  rejectedFull,
  focus,
  startType,
  requireAddress,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  now: string;
  /** Opens on Schedule (Order again of a booked order). */
  initialMode?: WhenMode | undefined;
  /** A time the shop just turned away: the picker says so and opens at its day. */
  rejectedAt?: string | null | undefined;
  /** The turned-away time was full, not closed. */
  rejectedFull?: boolean | undefined;
  /** Checkout sent the customer here for a missing box (T173). */
  focus?: SheetFocus;
  /** The type the customer just tapped on the page; nothing is saved until they tap Save (T220). */
  startType?: OrderType | null | undefined;
  /** Save waits for a street address (checkout only; the top pill can save a delivery area alone). */
  requireAddress?: boolean | undefined;
}) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={words.location.sheetTitle}
      description={words.location.sheetDescription}
      scroll
    >
      {open ? (
        <HowWhereForm
          now={now}
          onDone={() => onOpenChange(false)}
          initialMode={initialMode}
          rejectedAt={rejectedAt}
          rejectedFull={rejectedFull}
          focus={focus}
          startType={startType}
          requireAddress={requireAddress}
        />
      ) : null}
    </ResponsiveDialog>
  );
}
