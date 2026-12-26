import { CheckIcon, CircleAlertIcon, EyeIcon } from 'lucide-react';
import { addDays, formatManila, formatPeso, manilaDate, manilaToDate } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { cn } from 'cn';
import type { StaffPerson } from './people.js';
import { StaffFace } from './staff-face.js';
import { usePro, type DrawerRecord } from './store.js';
import { findPerson } from './use-pro.js';

/** "Exact", "₱50 short" or "₱5 extra", each with its icon. Short money is the only red one. */
export function DrawerResult({ gap }: { gap: number }) {
  if (gap === 0)
    return (
      <Badge variant="success-light" radius="full" size="lg">
        <CheckIcon aria-hidden="true" />
        Exact
      </Badge>
    );
  return (
    <Badge variant={gap < 0 ? 'destructive-light' : 'warning-light'} radius="full" size="lg">
      <CircleAlertIcon aria-hidden="true" />
      {formatPeso(Math.abs(gap))} {gap < 0 ? 'short' : 'extra'}
    </Badge>
  );
}

export function drawerDay(day: number): string {
  if (day === 0) return 'Today';
  if (day === 1) return 'Yesterday';
  return formatManila(manilaToDate(addDays(manilaDate(new Date()), -day), '12:00'), 'date');
}

/** One closed drawer: who counted it, what should be in it, what was, and the difference. */
export function DrawerRow({
  drawer,
  people,
  className,
}: {
  drawer: DrawerRecord;
  people: readonly StaffPerson[];
  className?: string | undefined;
}) {
  const looked = usePro((s) => s.looked);
  const person = findPerson(people, drawer.who);
  const gap = drawer.counted - drawer.expected;
  return (
    <li className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-3', className)}>
      <StaffFace person={person} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-bold">{person.first}’s drawer</span>
        <span className="truncate text-xs text-muted-foreground">
          {drawerDay(drawer.day)} · {drawer.hours}
        </span>
      </span>
      <span className="hidden flex-col items-end text-xs text-muted-foreground tabular-nums sm:flex">
        <span>Should be {formatPeso(drawer.expected)}</span>
        <span className="font-semibold text-foreground">Counted {formatPeso(drawer.counted)}</span>
      </span>
      <DrawerResult gap={gap} />
      {drawer.looked ? null : (
        <Button
          variant="outline"
          className="h-11 gap-1.5 font-bold max-sm:w-full md:h-9"
          onClick={() => looked(drawer.id)}
        >
          <EyeIcon aria-hidden="true" />I talked to {person.first}
        </Button>
      )}
    </li>
  );
}
