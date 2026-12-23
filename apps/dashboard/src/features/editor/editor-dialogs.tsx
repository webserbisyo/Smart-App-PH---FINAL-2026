import * as React from 'react';
import { EyeIcon, SendIcon } from 'lucide-react';
import {
  editorWords,
  errorWords,
  type EditorChange,
  type EditorSection,
  type StorefrontContent,
} from '@smartapp/core';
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
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { changeRow } from './change-row.js';
import { PART_ICONS } from './parts.js';
import { pictureSrc } from './picture.js';

const P = editorWords.publish;
const D = editorWords.discard;
const U = editorWords.unsaved;

/** Publish shows what will change before it goes live, each with its own Undo (rules E2, T207). */
export function PublishDialog({
  open,
  onOpenChange,
  changes,
  published,
  draft,
  onUndo,
  onSee,
  onPublish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  changes: EditorChange[];
  published: StorefrontContent;
  draft: StorefrontContent;
  onUndo: (change: EditorChange) => void;
  /** Closes the dialog and shows the page with nothing over it. */
  onSee: () => void;
  onPublish: () => Promise<void>;
}) {
  const action = useAsyncAction();
  const publish = async () => {
    try {
      await action.run(onPublish);
      onOpenChange(false);
      notify({ title: P.done, tone: 'success' });
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!action.busy) onOpenChange(next);
      }}
      title={P.title(changes.length)}
      description={P.body}
      scroll
    >
      <ul className="divide-y">
        {changes.map((change) => {
          const row = changeRow(change, published, draft);
          const Icon = PART_ICONS[row.section];
          const photo = pictureSrc(row.photo, 320);
          return (
            <li
              key={`${change.kind}-${row.title}`}
              className="flex min-h-19 items-center gap-3 py-2.5"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Icon className="size-4.5" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold">{row.title}</span>
                <span className="text-sm break-words text-muted-foreground">{row.detail}</span>
              </span>
              {photo ? (
                <img
                  src={photo}
                  alt=""
                  className="aspect-video w-20 shrink-0 rounded-lg bg-muted object-cover sm:w-24"
                />
              ) : row.colour ? (
                <span
                  aria-hidden
                  style={cssVars({ '--swatch': row.colour })}
                  className="size-8 shrink-0 rounded-full border border-border bg-(--swatch)"
                />
              ) : null}
              <Button
                variant="ghost"
                className="-mr-2 h-11 shrink-0 px-3 font-semibold text-primary hover:text-primary"
                disabled={action.busy}
                aria-label={P.undoAria(row.title)}
                onClick={() => {
                  onUndo(change);
                  if (changes.length === 1) onOpenChange(false);
                }}
              >
                {P.undo}
              </Button>
            </li>
          );
        })}
      </ul>
      <ResponsiveDialogFooter>
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant="outline"
            className="h-12 rounded-xl font-semibold"
            disabled={action.busy}
            onClick={onSee}
          >
            <EyeIcon aria-hidden />
            {P.see}
          </Button>
          <AsyncButton
            className="h-12 rounded-xl font-semibold"
            status={action.status}
            busyLabel={P.busy}
            doneLabel={P.published}
            onClick={() => void publish()}
          >
            <SendIcon aria-hidden />
            {P.confirm}
          </AsyncButton>
        </div>
      </ResponsiveDialogFooter>
    </ResponsiveDialog>
  );
}

export function DiscardDialog({
  open,
  onOpenChange,
  onDiscard,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => Promise<void>;
}) {
  const action = useAsyncAction();
  const discard = async () => {
    try {
      await action.run(onDiscard);
      onOpenChange(false);
      notify({ title: D.done, tone: 'success' });
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{D.title}</AlertDialogTitle>
          <AlertDialogDescription>{D.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 md:h-9">{D.keep}</AlertDialogCancel>
          <AsyncButton
            variant="destructive"
            className="h-11 font-semibold md:h-9"
            status={action.status}
            busyLabel={D.busy}
            doneLabel={D.discarded}
            onClick={() => void discard()}
          >
            {D.confirm}
          </AsyncButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Leaving a part that has its own Save with something changed (T208): save it, drop it, or stay. Used when the
 * owner picks another part, closes the panel, or leaves My App.
 */
export function UnsavedDialog({
  part,
  onSave,
  onDrop,
  onKeep,
}: {
  /** The part with changes, or null when nothing is being left. */
  part: EditorSection | null;
  onSave: () => Promise<boolean>;
  onDrop: () => void;
  onKeep: () => void;
}) {
  const action = useAsyncAction();
  // The name stays while the dialog fades out.
  const [name, setName] = React.useState<string>('');
  const next = part ? editorWords.sections[part] : name;
  if (next !== name) setName(next);
  const save = async () => {
    try {
      await action.run(async () => {
        if (!(await onSave())) throw new Error('not_saved');
      });
    } catch {
      // The panel says what to fix, or a toast said why it did not save: stay on it.
      onKeep();
    }
  };
  return (
    <AlertDialog open={part !== null} onOpenChange={(open) => !open && !action.busy && onKeep()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{U.title}</AlertDialogTitle>
          <AlertDialogDescription>{U.body(name)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:flex-col-reverse sm:items-stretch">
          <AlertDialogCancel className="h-11 md:h-9">{U.keep}</AlertDialogCancel>
          <Button variant="outline" className="h-11 md:h-9" disabled={action.busy} onClick={onDrop}>
            {U.drop}
          </Button>
          <AsyncButton
            className="h-11 font-semibold md:h-9"
            status={action.status}
            busyLabel={editorWords.save.saving}
            doneLabel={editorWords.save.saved}
            onClick={() => void save()}
          >
            {U.save}
          </AsyncButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
