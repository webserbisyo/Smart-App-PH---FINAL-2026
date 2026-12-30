import {
  actorKey,
  errorWords,
  mayLook,
  needsLook,
  teamDrawerWords,
  type Actor,
  type Drawer,
} from '@smartapp/core';
import { errorCodeOf, useLookAtDrawer } from '@smartapp/data';
import { EyeIcon } from 'lucide-react';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { useActorName } from '../activity/activity-row.js';
import { jobOf, useStaff } from '../me.js';
import { useSupport } from '../support.js';

const W = teamDrawerWords;

/** Whether this login can mark a drawer as looked at (T232). The API asks the same rule again. */
export function useMayLook(): (drawer: Drawer) => boolean {
  const staff = useStaff();
  const helped = useSupport() !== null;
  const me: Actor =
    staff && staff.person.role !== 'owner'
      ? { kind: 'staff', person: staff.person }
      : { kind: 'owner' };
  return (drawer) =>
    !helped &&
    needsLook(drawer) &&
    mayLook(jobOf(staff), actorKey(me), {
      by: actorKey(drawer.by),
      closedBy: drawer.closedBy && actorKey(drawer.closedBy),
    });
}

/** "I talked to Jen": the drawer leaves the list, and it stays written who said so. */
export function LookButton({
  drawer,
  className,
  onDone,
}: {
  drawer: Drawer;
  className?: string;
  onDone?: () => void;
}) {
  const nameOf = useActorName();
  const look = useLookAtDrawer();
  const saving = useAsyncAction();
  const label = drawer.by.kind === 'staff' ? W.talked(nameOf(drawer.by)) : W.checked;
  return (
    <AsyncButton
      variant="outline"
      status={saving.status}
      busyLabel={label}
      doneLabel={W.saved}
      className={cn('h-11 gap-1.5 font-bold md:h-9', className)}
      onClick={() => {
        saving
          .run(() => look.mutateAsync({ id: drawer.id }))
          .then(() => onDone?.())
          .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
      }}
    >
      <EyeIcon aria-hidden="true" />
      {label}
    </AsyncButton>
  );
}
