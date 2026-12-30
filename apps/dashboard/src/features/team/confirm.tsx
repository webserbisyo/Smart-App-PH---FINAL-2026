import * as React from 'react';
import { actionWords, errorWords, teamWords } from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';

export interface Question {
  title: string;
  line: string;
  button: string;
  destructive?: boolean;
  // A picture over the title: the person's face, the device.
  picture?: React.ReactNode;
  run: () => Promise<unknown>;
}

/** Asks before something that logs a person or a device out. The last question stays while the dialog closes. */
export function Confirm({ ask, onClose }: { ask: Question | null; onClose: () => void }) {
  const [last, setLast] = React.useState(ask);
  if (ask && ask !== last) setLast(ask);
  const action = useAsyncAction();
  const [problem, setProblem] = React.useState<string | null>(null);
  const close = () => {
    setProblem(null);
    onClose();
  };
  const run = async () => {
    if (!ask) return;
    setProblem(null);
    try {
      await action.run(ask.run);
      close();
    } catch (error) {
      setProblem(errorWords(errorCodeOf(error)));
    }
  };
  return (
    <AlertDialog
      open={ask !== null}
      onOpenChange={(open) => (open || action.busy ? undefined : close())}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          {last?.picture ? <span className="flex justify-center pb-1">{last.picture}</span> : null}
          <AlertDialogTitle>{last?.title}</AlertDialogTitle>
          <AlertDialogDescription>{last?.line}</AlertDialogDescription>
        </AlertDialogHeader>
        {problem ? (
          <p role="alert" className="text-center text-sm font-semibold text-destructive-text">
            {problem}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11" disabled={action.busy}>
            {teamWords.notNow}
          </AlertDialogCancel>
          <AsyncButton
            variant={last?.destructive ? 'destructive' : 'default'}
            status={action.status}
            busyLabel={actionWords.saving}
            doneLabel={actionWords.applied}
            onClick={() => void run()}
            className="h-11 font-semibold"
          >
            {last?.button}
          </AsyncButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
