import * as React from 'react';
import {
  BookingRulesSchema,
  asapChoice,
  firstOpenDay,
  manilaDate,
  nextOpenSlot,
  noDaysLine,
  resolvePick,
  scheduleDays,
  settingsWords,
  words,
  type BookableType,
  type BookingRules,
  type OrderType,
  type Storefront,
  type WhenMode,
} from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Card } from '@smartapp/ui/components/card';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { SlotMonth } from '@smartapp/ui/compositions/slot-month';
import { WhenCards, WhenTimes, type WhenPart } from '@smartapp/ui/compositions/when-choice';
import { PhoneScroll, ShopPreviewFrame } from './preview-frame.js';

const W = settingsWords.ordering;
// The rules decide what can be booked; how much is booked already is not theirs to show.
const NOTHING_BOOKED = { slotCounts: {}, itemCounts: {} };

/** Where each rule on the page shows in the picker. */
const PART_OF: Record<keyof BookingRules, WhenPart> = {
  prepMinutes: 'when',
  takeOrdersWhileClosed: 'when',
  daysAhead: 'day',
  slotMinutes: 'time',
  ordersPerSlot: 'time',
};
const RULES = BookingRulesSchema.keyof().options;

/**
 * "When" as customers pick it (T229: the storefront's own picker): ASAP or Schedule, the month and the
 * times, worked out from the rules on this page before they are saved.
 */
export function OrderingPreview({
  slug,
  rules,
  orderTypes,
}: {
  slug: string;
  rules: BookingRules;
  orderTypes: readonly OrderType[];
}) {
  const now = useNow();
  const type: BookableType | null = orderTypes.includes('pickup')
    ? 'pickup'
    : orderTypes.includes('delivery')
      ? 'delivery'
      : null;
  return (
    <ShopPreviewFrame slug={slug}>
      {(sf) =>
        type === null ? (
          <Card className="p-4 text-sm text-foreground">{W.pvWalkIn}</Card>
        ) : now ? (
          <Picker storefront={{ ...sf, ...rules }} type={type} now={now} />
        ) : (
          <Skeleton className="h-96 w-full rounded-2xl" />
        )
      }
    </ShopPreviewFrame>
  );
}

function Picker({
  storefront: sf,
  type,
  now,
}: {
  storefront: Storefront;
  type: BookableType;
  now: string;
}) {
  const schedule = scheduleDays(sf, [], [], NOTHING_BOOKED, now);
  const asap = asapChoice(sf, schedule, now);
  // It opens on Schedule, since that is what this page sets; ASAP is one tap away, as in the shop.
  const [picked, setPicked] = React.useState<WhenMode>('schedule');
  const mode: WhenMode = asap.available ? picked : 'schedule';
  const [pickedDay, setPickedDay] = React.useState<string | null>(null);
  const [pickedAt, setPickedAt] = React.useState<string | null>(null);

  // Which part of the picker the last changed rule shows in, so the box moves there.
  const rulesKey = RULES.map((field) => String(sf[field])).join(' ');
  const [follow, setFollow] = React.useState<{ sf: Storefront; part: WhenPart; key: string }>({
    sf,
    part: 'when',
    key: rulesKey,
  });
  if (follow.key !== rulesKey) {
    const changed = RULES.find((field) => sf[field] !== follow.sf[field]);
    setFollow({ sf, part: changed ? PART_OF[changed] : follow.part, key: rulesKey });
  }

  const isOpen = (date: string) => schedule.days.some((d) => d.date === date && d.state === 'open');
  const dayOnly = pickedDay !== null && pickedAt === null && isOpen(pickedDay);
  // A rule that takes the picked time away moves it to the next one, as the shop does.
  const at = dayOnly
    ? null
    : ((pickedAt ? resolvePick(schedule, pickedAt).at : null) ?? nextOpenSlot(schedule, now));
  const day = dayOnly ? pickedDay : at ? manilaDate(at) : firstOpenDay(schedule);

  return (
    <>
      <PhoneScroll follow={{ part: follow.part, key: follow.key }}>
        <div className="flex flex-col gap-4 p-4">
          <p data-preview-part={'when' satisfies WhenPart} className="text-sm font-medium">
            {words.location.when}
          </p>
          <WhenCards
            storefront={sf}
            type={type}
            now={now}
            asap={asap}
            noticeItemName={null}
            mode={mode}
            onModeChange={setPicked}
            idPrefix="preview-when"
          />
          {mode === 'asap' ? null : firstOpenDay(schedule) ? (
            <WhenTimes
              schedule={schedule}
              type={type}
              now={now}
              day={day}
              at={at}
              onDayChange={(date) => {
                setPickedDay(date);
                setPickedAt(null);
              }}
              onTimeChange={setPickedAt}
              month={SlotMonth}
            />
          ) : (
            <p className="rounded-2xl bg-muted/50 p-4 text-sm">{noDaysLine(schedule)}</p>
          )}
        </div>
      </PhoneScroll>
      {firstOpenDay(schedule) ? null : <NoTimes />}
    </>
  );
}

/** For the owner, under what customers read: why the picker is empty. */
function NoTimes() {
  return <p className="mt-2.5 text-sm text-muted-foreground">{W.pvNone}</p>;
}
