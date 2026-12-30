import { useState } from 'react';
import type { StaffFaceData } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { CanDo } from '@/app/team/can-do';
import { PinPad } from '@/app/team/pin-pad';
import { JobTag, StaffFace } from '@/app/team/staff-face';
import { AskPrimitiveSections } from './ask-primitives.js';
import { DrawerPrimitiveSections } from './drawer-primitives.js';
import { KitSection } from './kit-section.js';
import { PrintPrimitiveSections } from './print-primitives.js';
import { SalesPrimitiveSections } from './sales-primitives.js';

const MANAGER: StaffFaceData = {
  id: 'kit-manager',
  name: 'Mika Ramos',
  role: 'manager',
  avatar: { kind: 'face', style: 'bright', face: 4, theme: 'blush' },
};
const CASHIER: StaffFaceData = {
  id: 'kit-cashier',
  name: 'Jen Flores',
  role: 'cashier',
  avatar: { kind: 'initials', theme: 'sun' },
};
const PEOPLE: StaffFaceData[] = [
  {
    id: 'kit-owner',
    name: 'Paolo Reyes',
    role: 'owner',
    avatar: { kind: 'face', style: 'people', face: 2, theme: 'sky' },
  },
  MANAGER,
  CASHIER,
  {
    id: 'kit-kitchen',
    name: 'Carlo Cruz',
    role: 'kitchen',
    avatar: { kind: 'face', style: 'people', face: 5, theme: 'mint' },
  },
];
const SIZES = ['sm', 'md', 'lg', 'xl'] as const;

function PadDemo() {
  const [tries, setTries] = useState(0);
  // The pad takes the keyboard as soon as it shows, so this page only shows it when asked.
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button variant="outline" className="h-11" onClick={() => setOpen(true)}>
        Show the PIN pad
      </Button>
    );
  return (
    <PinPad
      key={tries}
      compact
      label="PIN"
      wrong={tries > 0}
      onDone={() => setTries((n) => n + 1)}
    />
  );
}

/** The parts the lock screen, Team and Activity share (T227). */
export function TeamPrimitiveSections() {
  return (
    <>
      <KitSection
        title="Staff faces and jobs (T227)"
        library="composition of shadcn Avatar (OwnerAvatarView)"
        path="apps/dashboard/src/app/team/staff-face.tsx"
        usedIn="Lock screen, Team, Activity, the staff menu"
      >
        <div className="flex flex-col gap-4">
          {PEOPLE.map((person) => (
            <div key={person.id} className="flex flex-wrap items-center gap-4">
              {SIZES.map((size) => (
                <StaffFace key={size} person={person} size={size} />
              ))}
              <JobTag job={person.role} />
            </div>
          ))}
        </div>
      </KitSection>
      <KitSection
        title="PIN pad (T227)"
        library="composition of shadcn Input OTP and Button"
        path="apps/dashboard/src/app/team/pin-pad.tsx"
        usedIn="Lock screen, a person’s first PIN, the owner’s own PIN"
      >
        <PadDemo />
      </KitSection>
      <KitSection
        title="What a job can do (T227)"
        library="semantic HTML, Lucide icons and status colours"
        path="apps/dashboard/src/app/team/can-do.tsx"
        usedIn="Team › Jobs, Add a person"
      >
        <div className="grid gap-6 lg:grid-cols-3">
          <CanDo job="cashier" limit="small" />
          <CanDo job="manager" limit="small" />
          <CanDo job="kitchen" limit="small" />
        </div>
      </KitSection>
      <AskPrimitiveSections cashier={CASHIER} manager={MANAGER} />
      <DrawerPrimitiveSections />
      <SalesPrimitiveSections />
      <PrintPrimitiveSections />
    </>
  );
}
