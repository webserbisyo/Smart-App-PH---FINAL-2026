import * as React from 'react';
import { ZapIcon } from 'lucide-react';
import {
  formatClock,
  formatPeso,
  manilaDate,
  manilaParts,
  newOrderWords,
  ordersWords,
  type Schedule,
  type Storefront,
} from '@smartapp/core';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Switch } from '@smartapp/ui/components/switch';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { DayChips, TimeChips, type SlotChip } from '@smartapp/ui/compositions/slot-chips';
import { cn } from 'cn';
import { dayChipLabel, dayLong } from '@/app/orders/calendar-days';
import { PesoInput } from '@/app/peso-input';
import { partValid, type Draft } from './draft.js';

const W = newOrderWords;
const PRESSED = 'aria-pressed:bg-primary aria-pressed:text-primary-foreground';
const SOFT_PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:ring-1 aria-pressed:ring-primary';

type TimeGroup = keyof typeof W.schedule.groups;

function groupOf(at: string): TimeGroup {
  const { hour } = manilaParts(at);
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}

function dayDetail(state: Schedule['days'][number]['state']): string | undefined {
  if (state === 'closed') return ordersWords.bookings.closed;
  if (state === 'full') return ordersWords.bookings.full;
  if (state === 'too_soon') return ordersWords.bookings.tooSoon;
  if (state === 'no_times') return ordersWords.bookings.noTimes;
  return undefined;
}

/**
 * When (T185): Soonest, or a day from a row of day chips and a time from chips grouped Morning,
 * Afternoon and Evening, all from the shop's own schedule. Full times are struck out; Allow anyway books
 * one (closed days stay closed). Replaces the month and the Hour and Minute columns on this screen only.
 */
export function WhenPicker({
  draft,
  onChange,
  schedule,
  loading,
  today,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  schedule: Schedule | undefined;
  loading: boolean;
  today: string;
}) {
  const days = schedule?.days ?? [];
  const pickable = (state: Schedule['days'][number]['state']) =>
    state === 'open' || (draft.override && state !== 'closed' && state !== 'no_times');
  const [day, setDay] = React.useState<string | null>(
    draft.scheduledAt ? manilaDate(draft.scheduledAt) : null,
  );
  const shownDay = day ?? days.find((d) => pickable(d.state))?.date ?? null;
  const active = days.find((d) => d.date === shownDay);

  const dayChips: SlotChip[] = days.map((d) => ({
    value: d.date,
    label: dayChipLabel(d.date, today),
    detail: dayDetail(d.state),
    tone: d.state === 'open' ? 'muted' : 'danger',
    disabled: !pickable(d.state),
    ariaLabel: [dayLong(d.date), dayDetail(d.state)].filter(Boolean).join(', '),
  }));

  const groups = (['morning', 'afternoon', 'evening'] as const)
    .map((g) => ({
      group: g,
      chips: (active?.slots ?? [])
        .filter((slot) => groupOf(slot.at) === g)
        .map((slot): SlotChip => {
          const full = slot.state === 'full';
          return {
            value: slot.at,
            label: formatClock(slot.at),
            detail: full ? W.when.full : undefined,
            tone: full ? 'danger' : 'muted',
            disabled: full && !draft.override,
            struck: full && !draft.override,
          };
        }),
    }))
    .filter((g) => g.chips.length > 0);
  const anyFull = (active?.slots ?? []).some((s) => s.state === 'full');

  return (
    <div className="flex flex-col gap-4">
      <ToggleGroup
        value={draft.later ? [] : ['soonest']}
        onValueChange={(next) => {
          if (next[0] === 'soonest') onChange({ later: false, scheduledAt: null });
        }}
        aria-label={W.when.title}
        className="w-full"
      >
        <ToggleGroupItem
          value="soonest"
          variant="outline"
          className={cn(
            'h-auto min-h-12 w-full justify-start gap-3 rounded-xl px-3 py-2 text-left',
            SOFT_PRESSED,
          )}
        >
          <ZapIcon aria-hidden="true" className="size-5 shrink-0" />
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-semibold">{W.schedule.soonest}</span>
            <span className="text-xs font-medium text-muted-foreground">
              {W.schedule.soonestHint}
            </span>
          </span>
        </ToggleGroupItem>
      </ToggleGroup>

      {loading && days.length === 0 ? (
        <div className="flex flex-col gap-2" aria-label={W.when.loading}>
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{W.schedule.day}</span>
            <DayChips
              chips={dayChips}
              value={draft.later ? shownDay : null}
              onValueChange={(date) => {
                setDay(date);
                onChange({ later: true, scheduledAt: null });
              }}
              label={W.schedule.day}
              pressedClassName={PRESSED}
            />
          </div>
          <div className="flex flex-col gap-3">
            <span className="text-sm font-semibold">
              {W.schedule.time}
              {shownDay ? (
                <span className="font-normal text-muted-foreground"> · {dayLong(shownDay)}</span>
              ) : null}
            </span>
            {groups.length === 0 ? (
              <p className="rounded-xl border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
                {W.when.noTimes}
              </p>
            ) : (
              groups.map((g) => (
                <div key={g.group} className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground uppercase">
                    {W.schedule.groups[g.group]}
                  </span>
                  <TimeChips
                    chips={g.chips}
                    value={draft.later ? draft.scheduledAt : null}
                    onValueChange={(at) => onChange({ later: true, scheduledAt: at })}
                    label={`${W.schedule.time}, ${W.schedule.groups[g.group]}`}
                    pressedClassName={PRESSED}
                  />
                </div>
              ))
            )}
            {anyFull && !draft.override ? (
              <p className="text-sm text-muted-foreground">{W.schedule.struckHint}</p>
            ) : null}
          </div>
          <Field orientation="horizontal" className="rounded-xl border p-3">
            <FieldContent>
              <FieldLabel htmlFor="new-order-allow">{W.when.allowAnyway}</FieldLabel>
              <FieldDescription>{W.when.allowAnywayHint}</FieldDescription>
            </FieldContent>
            <Switch
              id="new-order-allow"
              checked={draft.override}
              onCheckedChange={(on) => {
                const slot = active?.slots.find((s) => s.at === draft.scheduledAt);
                // Turning it off drops a time that only Allow anyway made possible.
                const keep = on || (slot?.state === 'open' && active?.state === 'open');
                onChange({ override: on, scheduledAt: keep ? draft.scheduledAt : null });
              }}
            />
          </Field>
        </>
      )}
    </div>
  );
}

/** The delivery address, landmark, area and fee (T111). */
export function DeliveryFields({
  draft,
  onChange,
  storefront,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  storefront: Storefront;
}) {
  const zones = storefront.delivery.zones;
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <FieldLabel htmlFor="new-order-address">{W.delivery.address}</FieldLabel>
        <Input
          id="new-order-address"
          value={draft.addressLine}
          maxLength={200}
          autoComplete="off"
          placeholder={W.delivery.addressPlaceholder}
          onChange={(e) => onChange({ addressLine: e.target.value })}
          className="h-11 text-base md:h-9 md:text-sm"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="new-order-landmark">{W.delivery.landmark}</FieldLabel>
        <Input
          id="new-order-landmark"
          value={draft.landmark}
          maxLength={120}
          autoComplete="off"
          placeholder={W.delivery.landmarkPlaceholder}
          onChange={(e) => onChange({ landmark: e.target.value })}
          className="h-11 text-base md:h-9 md:text-sm"
        />
      </Field>
      {zones.length > 0 ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{W.delivery.area}</span>
          <ToggleGroup
            value={draft.zoneId ? [draft.zoneId] : []}
            onValueChange={(next) => {
              const zone = zones.find((z) => z.id === next[0]);
              if (zone) onChange({ zoneId: zone.id, deliveryFee: zone.fee });
            }}
            aria-label={W.delivery.area}
            spacing={2}
            className="flex flex-wrap justify-start"
          >
            {zones.map((z) => (
              <ToggleGroupItem
                key={z.id}
                value={z.id}
                variant="outline"
                className={`h-11 gap-1.5 rounded-full px-3 text-sm md:h-9 ${PRESSED}`}
              >
                {z.name}
                <span className="text-xs tabular-nums opacity-80">{formatPeso(z.fee)}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}
      <Field>
        <FieldLabel htmlFor="new-order-fee">{W.delivery.fee}</FieldLabel>
        <PesoInput
          id="new-order-fee"
          value={draft.deliveryFee}
          onChange={(fee) => onChange({ deliveryFee: fee })}
          className="sm:max-w-48"
        />
        <FieldDescription>{W.delivery.feeHint}</FieldDescription>
      </Field>
    </div>
  );
}

const PAID_SO_FAR = ['unpaid', 'part', 'paid'] as const;

/**
 * Paid so far (T185), for an order for later: not paid, a deposit, or paid in full, with what is left
 * to collect when it is picked up or delivered.
 */
export function PaidSoFar({
  draft,
  onChange,
  total,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  total: number;
}) {
  const word = { unpaid: W.schedule.notPaid, part: W.schedule.deposit, paid: W.schedule.paidFull };
  const badPart = draft.paidKind === 'part' && draft.partAmount > 0 && !partValid(draft, total);
  const left =
    draft.paidKind === 'paid'
      ? 0
      : draft.paidKind === 'part'
        ? Math.max(0, total - draft.partAmount)
        : total;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{W.schedule.paidSoFar}</span>
      <ToggleGroup
        value={[draft.paidKind]}
        onValueChange={(next) => {
          const kind = PAID_SO_FAR.find((k) => k === next[0]);
          if (kind) onChange({ paidKind: kind, handedOver: false });
        }}
        aria-label={W.schedule.paidSoFar}
        spacing={2}
        className="grid w-full grid-cols-3"
      >
        {PAID_SO_FAR.map((k) => (
          <ToggleGroupItem
            key={k}
            value={k}
            variant="outline"
            className={`h-11 px-2 text-sm font-semibold md:h-9 ${PRESSED}`}
          >
            {word[k]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {draft.paidKind === 'part' ? (
        <Field data-invalid={badPart || undefined}>
          <FieldLabel htmlFor="new-order-part">{W.schedule.depositAmount}</FieldLabel>
          <PesoInput
            id="new-order-part"
            value={draft.partAmount}
            onChange={(amount) => onChange({ partAmount: amount })}
            className="sm:max-w-48"
          />
          <FieldDescription className={cn(badPart && 'text-destructive')}>
            {badPart ? W.pay.partInvalid(formatPeso(total)) : W.pay.partHint(formatPeso(total))}
          </FieldDescription>
        </Field>
      ) : null}
      {left > 0 && total > 0 ? (
        <p className="text-sm font-medium text-muted-foreground tabular-nums">
          {W.schedule.left(formatPeso(left), W.how[draft.type])}
        </p>
      ) : null}
    </div>
  );
}
