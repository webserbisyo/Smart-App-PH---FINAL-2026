import { CalendarClockIcon, TimerOffIcon, XCircleIcon } from 'lucide-react';
import {
  boardColumn,
  findWords,
  ordersWords,
  type BoardOrder,
  type ShopKind,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { StageChip } from './stage-chip.js';

const L = ordersWords.list;

/** Where any order stands, finished ones too (T192): its stage, Booked for a later one, Cancelled or Expired. */
export function OrderStateChip({
  order,
  kind,
  now,
}: {
  order: Pick<BoardOrder, 'status' | 'startBy'>;
  kind: ShopKind;
  now: Date;
}) {
  const column = boardColumn(order, now);
  if (column === 'scheduled')
    return (
      <Badge
        variant="outline"
        size="lg"
        radius="full"
        className="gap-1 font-semibold text-muted-foreground dark:bg-transparent"
      >
        <CalendarClockIcon aria-hidden="true" />
        {findWords.booked}
      </Badge>
    );
  if (column) return <StageChip stage={column} kind={kind} />;
  if (order.status === 'expired')
    return (
      <Badge
        variant="outline"
        size="lg"
        radius="full"
        className="gap-1 font-semibold text-muted-foreground dark:bg-transparent"
      >
        <TimerOffIcon aria-hidden="true" />
        {L.expired}
      </Badge>
    );
  return (
    <Badge variant="destructive-light" size="lg" radius="full" className="gap-1 font-semibold">
      <XCircleIcon aria-hidden="true" />
      {L.cancelled}
    </Badge>
  );
}
