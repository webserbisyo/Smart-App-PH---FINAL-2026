import * as React from 'react';
import { callName, teamWords, type FirstPin, type Team, type TeamPerson } from '@smartapp/core';
import { useAddPerson, useChangePerson } from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { DeviceForm } from './device-form.js';
import { FirstPinView } from './first-pin.js';
import { MyPin } from './my-pin.js';
import { PersonForm } from './person-form.js';
import { PersonLink } from './person-link.js';

const W = teamWords;

/** What Team's one dialog is doing. */
export type TeamFlow =
  | { kind: 'add' }
  | { kind: 'edit'; person: TeamPerson }
  | { kind: 'pin'; made: FirstPin }
  | { kind: 'my-pin' }
  | { kind: 'phone'; person: TeamPerson }
  | { kind: 'use-here' }
  | { kind: 'use-other' };

function headOf(flow: TeamFlow): { title: string; line?: string } {
  switch (flow.kind) {
    case 'add':
      return { title: W.addTitle, line: W.addLine };
    case 'edit':
      return { title: W.editTitle(callName(flow.person.name, [])) };
    case 'pin':
      return { title: W.firstPin.title(callName(flow.made.person.name, [])) };
    case 'my-pin':
      return { title: W.myPinTitle, line: W.myPinLine };
    case 'phone':
      return {
        title: W.firstPin.phone(callName(flow.person.name, [])),
        line: W.firstPin.phoneLine,
      };
    case 'use-here':
      return { title: W.device.hereTitle, line: W.device.hereLine };
    case 'use-other':
      return { title: W.device.otherTitle, line: W.device.otherLine };
  }
}

/** Every form of Team in one sheet, so adding a person turns into their PIN without closing and opening. */
export function TeamDialog({
  flow,
  team,
  onFlow,
  onPick,
}: {
  flow: TeamFlow | null;
  team: Team;
  onFlow: (next: TeamFlow | null) => void;
  // Shows this person beside the list.
  onPick: (id: string) => void;
}) {
  // The last one stays while the sheet closes.
  const [last, setLast] = React.useState(flow);
  if (flow && flow !== last) setLast(flow);
  const add = useAddPerson();
  const change = useChangePerson();
  const close = () => onFlow(null);
  if (!last) return null;
  const head = headOf(last);
  return (
    <ResponsiveDialog
      open={flow !== null}
      onOpenChange={(open) => (open ? undefined : close())}
      title={head.title}
      description={head.line}
      scroll
    >
      {last.kind === 'add' ? (
        <PersonForm
          person={null}
          people={team.people}
          onSave={async (input) => {
            const made = await add.mutateAsync(input);
            onPick(made.person.id);
            onFlow({ kind: 'pin', made });
          }}
        />
      ) : last.kind === 'edit' ? (
        <PersonForm
          person={last.person}
          people={team.people}
          onSave={async (input) => {
            await change.mutateAsync({ id: last.person.id, ...input });
            close();
          }}
        />
      ) : last.kind === 'pin' ? (
        <FirstPinView made={last.made} devices={team.devices} onDone={close} />
      ) : last.kind === 'my-pin' ? (
        <MyPin
          onSaved={() => {
            notify({ title: W.myPinSaved, tone: 'success' });
            close();
          }}
        />
      ) : last.kind === 'phone' ? (
        <PersonLink person={last.person} />
      ) : (
        <DeviceForm key={last.kind} here={last.kind === 'use-here'} team={team} onDone={close} />
      )}
    </ResponsiveDialog>
  );
}
