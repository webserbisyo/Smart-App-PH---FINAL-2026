import * as React from 'react';
import { CalendarClockIcon, ZapIcon } from 'lucide-react';
import {
  downpaymentAmount,
  addDays,
  closedShopWords,
  formatClock,
  formatPeso,
  manilaDate,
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
import { Button } from '@smartapp/ui/components/button';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { type SlotChip } from '@smartapp/ui/compositions/slot-chips';
import { SlotMonth, type SlotMonthDay } from '@smartapp/ui/compositions/slot-month';
import { SlotTimeColumns, columnSlotsFromChips } from '@smartapp/ui/compositions/slot-time-columns';
import { cn } from 'cn';
import { dayChipLabel, dayLong, whenLong } from '@/app/orders/calendar-days';
import { PesoInput } from '@/app/peso-input';
import { clockOf } from '../calendar-facts.js';
import { ADDRESS_MAX, partValid, type Draft } from './draft.js';

const W = newOrderWords;
const PRESSED = 'aria-pressed:bg-primary aria-pressed:text-primary-foreground';
const SOFT_PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:ring-1 aria-pressed:ring-primary';

function dayDetail(state: Schedule['days'][number]['state']): string | undefined {
  if (state === 'closed') return ordersWords.bookings.closed;
  if (state === 'full') return ordersWords.bookings.full;
  if (state === 'too_soon') return ordersWords.bookings.tooSoon;
  if (state === 'no_times') return ordersWords.bookings.noTimes;
  return undefined;
}

/** "Today · 5:30 PM", "Tomorrow · 9 AM" or "Sun 20 Dec · 11 AM": the picked time in one line. */
export function whenLabel(at: string, today: string): string {
  const day = manilaDate(at);
  const near = day === today || day === addDays(today, 1);
  return near ? `${dayChipLabel(day, today)} · ${formatClock(at)}` : whenLong(at);
}

/**
 * When (T185, T190): Soonest, or Pick day and time. The second opens one sheet with the month (any open
 * day the owner can book) and Hour, Minute and AM or PM built from that day's real times, plus Allow
 * anyway; Use sets the time. The step itself stays two short tiles.
 */
export function WhenPicker({
  draft,
  onChange,
  schedule,
  loading,
  today,
  startDay,
  startFrom,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  schedule: Schedule | undefined;
  loading: boolean;
  today: string;
  // "+ Schedule" on a Calendar day (T190): the sheet opens on that day.
  startDay?: string | undefined;
  startFrom?: number | undefined;
}) {
  // Opens only on a tap; a day from the Calendar is already picked inside.
  const [open, setOpen] = React.useState(false);
  const picked = draft.later && draft.scheduledAt ? draft.scheduledAt : null;
  const missing = draft.later && !draft.scheduledAt;

  return (
    <div className="flex flex-col gap-2">
      <ToggleGroup
        value={draft.later ? ['pick'] : ['soonest']}
        onValueChange={(next) => {
          if (next[0] === 'soonest') onChange({ later: false, scheduledAt: null });
        }}
        aria-label={W.when.title}
        spacing={2}
        className="grid w-full grid-cols-2 items-stretch"
      >
        <ToggleGroupItem
          value="soonest"
          variant="outline"
          className={cn(
            'h-auto min-h-14 w-full justify-start gap-3 rounded-xl px-3 py-2 text-left whitespace-normal',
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
        <ToggleGroupItem
          value="pick"
          variant="outline"
          onClick={() => setOpen(true)}
          className={cn(
            'h-auto min-h-14 w-full justify-start gap-3 rounded-xl px-3 py-2 text-left whitespace-normal',
            SOFT_PRESSED,
            missing &&
              'aria-pressed:border-warning aria-pressed:bg-warning-soft aria-pressed:text-warning-text aria-pressed:ring-warning',
          )}
        >
          <CalendarClockIcon aria-hidden="true" className="size-5 shrink-0" />
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-semibold text-balance tabular-nums">
              {picked ? whenLabel(picked, today) : W.schedule.pickTitle}
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              {picked ? W.schedule.pickChange : W.schedule.pickHint}
            </span>
          </span>
        </ToggleGroupItem>
      </ToggleGroup>

      <WhenSheet
        open={open}
        onOpenChange={setOpen}
        draft={draft}
        onChange={onChange}
        schedule={schedule}
        loading={loading}
        today={today}
        startDay={startDay}
        startFrom={startFrom}
      />
    </div>
  );
}

function WhenSheet({
  open,
  onOpenChange,
  draft,
  onChange,
  schedule,
  loading,
  today,
  startDay,
  startFrom,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  schedule: Schedule | undefined;
  loading: boolean;
  today: string;
  startDay: string | undefined;
  startFrom: number | undefined;
}) {
  const days = schedule?.days ?? [];
  const pickable = (state: Schedule['days'][number]['state']) =>
    state === 'open' || (draft.override && state !== 'closed' && state !== 'no_times');
  // The + of the Calendar's afternoon suggests the first free time of that afternoon.
  const firstFree = (): string | null => {
    if (startFrom === undefined) return null;
    const slots = days.find((d) => d.date === startDay)?.slots ?? [];
    return slots.find((s) => s.state !== 'full' && clockOf(s.at) >= startFrom)?.at ?? null;
  };
  // What the sheet holds until Use; the order changes only then.
  const [day, setDay] = React.useState<string | null>(
    draft.scheduledAt ? manilaDate(draft.scheduledAt) : (startDay ?? null),
  );
  const [at, setAt] = React.useState<string | null>(draft.scheduledAt);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDay(draft.scheduledAt ? manilaDate(draft.scheduledAt) : (day ?? startDay ?? null));
      setAt(draft.scheduledAt ?? firstFree());
    }
  }
  const shownDay = day ?? days.find((d) => pickable(d.state))?.date ?? null;
  const active = days.find((d) => d.date === shownDay);

  const monthDays: SlotMonthDay[] = days.map((d) => {
    const detail = dayDetail(d.state);
    return {
      date: d.date,
      disabled: !pickable(d.state),
      detail,
      tone: d.state === 'open' ? 'muted' : 'danger',
      ariaLabel: [dayLong(d.date), detail].filter(Boolean).join(', '),
    };
  });
  const chips: SlotChip[] = (active?.slots ?? []).map((slot) => {
    const full = slot.state === 'full';
    return {
      value: slot.at,
      label: formatClock(slot.at),
      detail: full ? W.when.full : undefined,
      tone: full ? 'danger' : 'muted',
      disabled: full && !draft.override,
      struck: full && !draft.override,
    };
  });
  const usable =
    at !== null &&
    (active?.slots ?? []).some((s) => s.at === at) &&
    (active ? pickable(active.state) : false);

  const footer = (
    <div className="flex flex-col gap-2 border-t p-4">
      <Button
        type="button"
        disabled={!usable}
        onClick={() => {
          if (!at) return;
          onChange({ later: true, scheduledAt: at });
          onOpenChange(false);
        }}
        className="h-12 w-full text-base font-semibold md:h-10 md:text-sm"
      >
        {usable && at
          ? W.schedule.pickUse(whenLabel(at, today))
          : shownDay
            ? W.schedule.pickNeedTime
            : W.schedule.pickNoDay}
      </Button>
    </div>
  );

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={W.schedule.pickTitle}
      header={
        <div className="flex shrink-0 flex-col border-b px-4 py-3">
          <h2 className="text-lg font-bold">{W.schedule.pickTitle}</h2>
          <p className="truncate text-sm text-muted-foreground">
            {shownDay ? dayLong(shownDay) : W.schedule.pickNoDay}
          </p>
        </div>
      }
      footer={footer}
    >
      <div className="flex flex-col gap-5 p-4">
        {loading && days.length === 0 ? (
          <div className="flex flex-col gap-2" aria-label={W.when.loading}>
            <Skeleton className="h-72 w-full rounded-2xl" />
            <Skeleton className="h-40 w-full rounded-2xl" />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{W.schedule.day}</span>
              <SlotMonth
                days={monthDays}
                value={shownDay}
                today={today}
                onValueChange={(date) => {
                  setDay(date);
                  setAt(null);
                }}
              />
              <p className="text-xs text-muted-foreground">{W.schedule.pickLegend}</p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{W.schedule.time}</span>
              {active && active.state === 'closed' ? (
                <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                  {W.schedule.pickClosed}
                </p>
              ) : chips.length === 0 ? (
                <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                  {W.when.noTimes}
                </p>
              ) : (
                // Hour, Minute and AM or PM from the day's real times (T129), as in Change time.
                <SlotTimeColumns
                  slots={columnSlotsFromChips(chips)}
                  value={at}
                  onValueChange={setAt}
                  labels={{
                    hour: closedShopWords.hour,
                    minute: closedShopWords.minute,
                    period: closedShopWords.amPm,
                  }}
                  pressedClassName={PRESSED}
                />
              )}
              {chips.some((c) => c.struck) ? (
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
                  onChange({ override: on });
                  const slot = active?.slots.find((s) => s.at === at);
                  // Turning it off drops a time that only Allow anyway made possible.
                  if (!on && !(slot?.state === 'open' && active?.state === 'open')) setAt(null);
                }}
              />
            </Field>
          </>
        )}
      </div>
    </ResponsiveSheet>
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
          maxLength={ADDRESS_MAX}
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
  storefront,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  total: number;
  storefront: Pick<Storefront, 'downpayment'>;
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
          if (!kind) return;
          // The shop's own downpayment is filled in (T195); the owner can type another amount.
          const ask = storefront.downpayment;
          const partAmount =
            kind === 'part' && draft.partAmount === 0 && ask && total > 0
              ? downpaymentAmount(ask, total)
              : draft.partAmount;
          onChange({ paidKind: kind, handedOver: false, partAmount });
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
