import * as React from 'react';
import { handOverWords, teamWords, type FirstPin, type Team } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { PinToGive } from '@/app/hand-over';
import { dayInLine } from '@/app/team/when';
import { StaffFace } from '@/app/team/staff-face';
import { PersonLink } from './person-link.js';

const W = teamWords.firstPin;

/** The first PIN, to hand over: it shows only here, once, with the ways in (T227, T243). */
export function FirstPinView({
  made,
  devices,
  onDone,
}: {
  made: FirstPin;
  devices: Team['devices'];
  onDone: () => void;
}) {
  const { person, pin, until } = made;
  const [now] = React.useState(() => new Date());
  return (
    <div className="flex flex-col gap-4">
      <PinToGive
        face={<StaffFace person={person} size="lg" />}
        title={W.pin}
        pin={pin}
        line={handOverWords.pinLine(dayInLine(until, now))}
      />
      <PersonLink
        person={person}
        tablet={{ ready: devices.some((d) => d.kind === 'shared' && d.waitingUntil === null) }}
      />
      <ResponsiveDialogFooter>
        <Button variant="outline" className="h-12 w-full text-base font-bold" onClick={onDone}>
          {W.done}
        </Button>
      </ResponsiveDialogFooter>
    </div>
  );
}
