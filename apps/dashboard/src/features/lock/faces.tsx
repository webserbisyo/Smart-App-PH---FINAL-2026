import { BellRingIcon, ClockIcon, KeyRoundIcon } from 'lucide-react';
import {
  callName,
  doorWords,
  formatClock,
  jobText,
  type DoorPerson,
  type StaffDoorOf,
} from '@smartapp/core';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { useShopKind } from '@/app/shop';
import { StaffFace, staffName } from '@/app/team/staff-face';

const W = doorWords;

/** Tap your face. The owner's is last: a counter tablet is mostly for the team. */
export function Faces({
  door,
  onPick,
}: {
  door: StaffDoorOf<'locked'>;
  onPick: (person: DoorPerson) => void;
}) {
  const everyone = door.people.map(staffName);
  const people = [...door.people].sort(
    (a, b) => Number(a.role === 'owner') - Number(b.role === 'owner'),
  );
  return (
    <>
      <h1 className="text-3xl font-extrabold md:text-4xl">{W.who}</h1>
      <ul
        aria-label={W.faces}
        className="grid w-full max-w-5xl grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:justify-center md:gap-4"
      >
        {people.map((p, i) => (
          <li key={p.id} className={cn(staggerIn(i), 'md:w-44')}>
            <button
              type="button"
              onClick={() => onPick(p)}
              className="flex h-full w-full pressable flex-col items-center gap-2 rounded-3xl border bg-card p-4 shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring md:p-6 hover-hover:hover:border-primary hover-hover:hover:bg-primary-soft"
            >
              <StaffFace
                person={p}
                className={cn('size-20 md:size-24', (p.blocked || p.waitUntil) && 'opacity-50')}
              />
              <span className="flex w-full min-w-0 flex-col items-center">
                <span className="w-full truncate text-center text-lg font-extrabold">
                  {callName(staffName(p), everyone)}
                </span>
                <FaceNote person={p} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {door.newOrders > 0 ? (
        <p
          role="status"
          className="motion-safe:animate-in motion-safe:zoom-in-90 motion-safe:fade-in flex items-center gap-2 rounded-full bg-destructive px-4 py-2 text-sm font-bold text-destructive-foreground shadow-sm motion-safe:duration-300"
        >
          <BellRingIcon aria-hidden="true" className="size-4 shrink-0" />
          {W.newOrders(door.newOrders)}
          <span className="font-medium">· {W.newOrdersLine}</span>
        </p>
      ) : null}
    </>
  );
}

function FaceNote({ person }: { person: DoorPerson }) {
  const kind = useShopKind();
  const quiet = 'flex items-center gap-1 text-sm text-muted-foreground';
  if (person.blocked)
    return (
      <span className={quiet}>
        <KeyRoundIcon aria-hidden="true" className="size-3.5" />
        {W.pinOff}
      </span>
    );
  if (person.waitUntil)
    return (
      <span className={quiet}>
        <ClockIcon aria-hidden="true" className="size-3.5" />
        {formatClock(person.waitUntil)}
      </span>
    );
  return <span className="text-sm text-muted-foreground">{jobText(person.role, kind).name}</span>;
}
