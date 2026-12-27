import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { AsyncButton, type AsyncStatus } from '@smartapp/ui/compositions/async-button';
import { ItemStack } from './item-stack.js';
import { KEEP_DAYS } from './deleted.js';
import type { ChoiceSet } from './sets.js';

/** Asks only when items would change: it shows those items, and says that it can come back. */
export function DeleteSet({
  set,
  effect,
  status,
  onDelete,
  onClose,
}: {
  set: ChoiceSet | null;
  // What happens to the items ("lose it", "keep their sizes").
  effect: (set: ChoiceSet) => string;
  status: AsyncStatus;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <AlertDialog open={set !== null} onOpenChange={(o) => (o ? undefined : onClose())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          {set ? <ItemStack items={set.items} max={5} className="justify-center pb-2" /> : null}
          <AlertDialogTitle>Delete {set?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {set ? effect(set) : null} You can put it back for {KEEP_DAYS} days.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11">Keep it</AlertDialogCancel>
          <AsyncButton
            variant="destructive"
            status={status}
            busyLabel="Deleting"
            doneLabel="Deleted"
            onClick={onDelete}
            className="h-11 font-semibold"
          >
            Delete
          </AsyncButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
