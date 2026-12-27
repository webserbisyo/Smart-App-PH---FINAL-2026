import { actionWords, choiceWords } from '@smartapp/core';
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
import type { ChoiceSet } from './sets.js';

/** Asks only when items would change, and shows those items. */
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
          <AlertDialogTitle>{set ? choiceWords.remove.title(set.name) : null}</AlertDialogTitle>
          <AlertDialogDescription>{set ? effect(set) : null}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11">{choiceWords.remove.keep}</AlertDialogCancel>
          <AsyncButton
            variant="destructive"
            status={status}
            busyLabel={actionWords.deleting}
            doneLabel={actionWords.deleted}
            onClick={onDelete}
            className="h-11 font-semibold"
          >
            {choiceWords.delete}
          </AsyncButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
