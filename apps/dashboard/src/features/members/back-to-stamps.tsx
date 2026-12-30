import * as React from 'react';
import { StampIcon } from 'lucide-react';
import { errorWords, pointsWords, type StampCardSettings } from '@smartapp/core';
import { errorCodeOf, useBackToStamps } from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';

const W = pointsWords.back;

/** Stamps picked while the shop gives points (T240): the old card as they left it, and the way back to it. */
export function BackToStamps({
  card,
  online,
  preview,
}: {
  card: StampCardSettings;
  online: boolean;
  preview: React.ReactNode;
}) {
  const [asking, setAsking] = React.useState(false);
  const back = useBackToStamps();
  const action = useAsyncAction();
  const perStamp = card.points?.perStamp ?? 1;
  const goBack = () => {
    setAsking(false);
    action
      .run(() => back.mutateAsync())
      .then(() => notify({ title: W.done, tone: 'success' }))
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };
  return (
    <div className="grid gap-4 lg:grid-cols-5 lg:items-start lg:gap-5 xl:grid-cols-3">
      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5 lg:col-span-3 xl:col-span-2">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-xl bg-member-soft text-member-text"
        >
          <StampIcon className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">{W.title}</h2>
          <p>{W.body(card.rule.stampsNeeded, card.reward.title)}</p>
          <p className="text-sm text-muted-foreground">{W.rate(perStamp)}</p>
        </div>
        <AsyncButton
          status={action.status}
          busyLabel={W.button}
          doneLabel={W.done}
          disabled={!online}
          className="h-11 self-start px-5 font-bold"
          onClick={() => setAsking(true)}
        >
          {W.button}
        </AsyncButton>
      </section>
      <aside className="lg:col-span-2 xl:col-span-1">{preview}</aside>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.ask}</AlertDialogTitle>
            <AlertDialogDescription>
              {W.rate(perStamp)} {W.askBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{W.cancel}</AlertDialogCancel>
            <Button className="h-11 md:h-9" onClick={goBack}>
              {W.confirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
