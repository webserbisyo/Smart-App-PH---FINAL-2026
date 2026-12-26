import * as React from 'react';
import { KeyRoundIcon } from 'lucide-react';
import {
  addMemberWords,
  errorWords,
  formatManila,
  membersWords,
  type MemberDetail,
  type StarterPin,
} from '@smartapp/core';
import { errorCodeOf, useEditMember, useNewStarterPin } from '@smartapp/data';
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
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { checkMemberFields, MemberFields, type MemberFieldErrors } from './member-fields.js';
import { StarterPinCard } from './starter-pin-card.js';

const W = addMemberWords;
const DAY_MS = 86_400_000;

/** How this member logs in with a PIN, and who changed the card (T216). */
export function PinAndChanges({ member, now }: { member: MemberDetail; now: Date }) {
  const { state, until } = member.pin;
  const daysLeft = until ? Math.round((Date.parse(until) - now.getTime()) / DAY_MS) : 0;
  return (
    <section className="flex flex-col gap-2 rounded-xl border px-3 py-2.5 text-sm">
      <div className="flex items-start gap-2.5">
        <KeyRoundIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{W.login}</h3>
          <p className={state === 'off' ? 'text-destructive-text' : 'text-muted-foreground'}>
            {W.state[state]}
            {state === 'starter' ? ` · ${W.ends(daysLeft)}` : ''}
          </p>
        </div>
      </div>
      {member.changes.length > 0 ? (
        <div className="border-t pt-2">
          <h3 className="text-muted-foreground">{W.changes}</h3>
          <ul className="flex flex-col gap-1 pt-1">
            {member.changes.map((c) => (
              <li key={`${c.at}-${c.what}`} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  {W.change[c.what]} {W.by[c.by]}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatManila(c.at, 'date')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

interface DialogProps {
  member: MemberDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The shop fixes a name, number or email. An email they log in with is theirs to change. */
export function EditMemberDialog({ member, open, onOpenChange }: DialogProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={W.editTitle}
      description={W.editIntro}
    >
      <EditForm member={member} onDone={() => onOpenChange(false)} />
    </ResponsiveDialog>
  );
}

function EditForm({ member, onDone }: { member: MemberDetail; onDone: () => void }) {
  const edit = useEditMember();
  const action = useAsyncAction();
  const [values, setValues] = React.useState({
    name: member.name,
    phone: member.phone,
    email: member.email ?? '',
  });
  const [errors, setErrors] = React.useState<MemberFieldErrors>({});
  const save = async () => {
    const found = checkMemberFields(values);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`edit-member-${first}`)?.focus();
      return;
    }
    try {
      await action.run(() =>
        edit.mutateAsync({
          customerId: member.id,
          name: values.name.trim(),
          phone: values.phone.trim(),
          email: values.email.trim() || null,
        }),
      );
      notify({ title: W.editSaved, tone: 'success' });
      onDone();
    } catch (err) {
      const code = errorCodeOf(err);
      if (code === 'member_email_taken' || code === 'member_email_linked')
        setErrors({ email: errorWords(code) });
      else notify({ title: errorWords(code), tone: 'error' });
    }
  };
  return (
    <form
      noValidate
      className="flex flex-col gap-4 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <MemberFields
        id="edit-member"
        values={values}
        errors={errors}
        emailLocked={member.emailLinked}
        emailHint={member.emailLinked ? W.emailLinked : W.emailHint}
        onChange={(patch) => {
          setValues((v) => ({ ...v, ...patch }));
          setErrors({});
        }}
      />
      <ResponsiveDialogFooter>
        <AsyncButton
          type="submit"
          status={action.status}
          busyLabel={membersWords.adjust.saving}
          doneLabel={W.settingsSaved}
          className="h-11 w-full"
        >
          {W.editSave}
        </AsyncButton>
      </ResponsiveDialogFooter>
    </form>
  );
}

/** A new starter PIN, after asking: the old PIN stops. Then it shows once, to hand over. */
export function NewStarterPin({ member, open, onOpenChange }: DialogProps) {
  const make = useNewStarterPin();
  const action = useAsyncAction();
  const [made, setMade] = React.useState<StarterPin | null>(null);
  return (
    <>
      <AlertDialog open={open} onOpenChange={onOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.newPinTitle(member.name)}</AlertDialogTitle>
            <AlertDialogDescription>{W.newPinBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{W.keep}</AlertDialogCancel>
            <AsyncButton
              status={action.status}
              busyLabel={W.newPinBusy}
              doneLabel={W.newPinDone}
              onClick={() => {
                action
                  .run(() => make.mutateAsync({ customerId: member.id }))
                  .then((result) => {
                    onOpenChange(false);
                    setMade(result);
                  })
                  .catch((err: unknown) =>
                    notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                  );
              }}
            >
              {W.newPinConfirm}
            </AsyncButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ResponsiveDialog
        open={made !== null}
        onOpenChange={(next) => {
          if (!next) setMade(null);
        }}
        title={W.pinReady(member.name)}
      >
        {made ? (
          <div className="pt-2">
            <StarterPinCard made={made} />
          </div>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}
