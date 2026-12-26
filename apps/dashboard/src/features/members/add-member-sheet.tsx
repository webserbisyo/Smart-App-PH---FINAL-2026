import * as React from 'react';
import { ArrowLeftIcon, KeyRoundIcon, UsersIcon, XIcon } from 'lucide-react';
import {
  ADD_MEMBER_MAX_STAMPS,
  addMemberWords,
  errorWords,
  membersWords,
  type CustomerRow,
  type StarterPin,
} from '@smartapp/core';
import { errorCodeOf, useAddMember, useCustomers, usePinSettings } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { MemberAvatar } from '@/app/members/member-avatar';
import { Notice } from '@/app/notice';
import {
  checkMemberFields,
  MemberFields,
  type MemberFieldErrors,
  type MemberFieldValues,
} from './member-fields.js';
import { PinSettingsForm } from './pin-settings-form.js';
import { StarterPinCard } from './starter-pin-card.js';

const W = addMemberWords;
const EMPTY: MemberFieldValues = { name: '', phone: '', email: '' };
const FORM_ID = 'add-member-form';

export interface AddMemberSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  online: boolean;
  // Opens a card that already uses this number.
  onOpenMember: (row: CustomerRow) => void;
}

/**
 * Add a member by hand (T216): name and mobile, stamps from the paper card, then a starter PIN to hand over.
 * A number already on a card shows whose it is first; a family may share one.
 */
export function AddMemberSheet(props: AddMemberSheetProps) {
  // Each opening starts fresh, and a starter PIN never stays behind on the counter's screen.
  const [opened, setOpened] = React.useState(0);
  const [wasOpen, setWasOpen] = React.useState(props.open);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setOpened((n) => n + 1);
  }
  return <AddMember key={opened} {...props} />;
}

function AddMember({ open, onOpenChange, online, onOpenMember }: AddMemberSheetProps) {
  const add = useAddMember();
  const action = useAsyncAction();
  const settings = usePinSettings();
  const [step, setStep] = React.useState<'form' | 'settings'>('form');
  const [values, setValues] = React.useState(EMPTY);
  const [stamps, setStamps] = React.useState('');
  const [agreed, setAgreed] = React.useState(false);
  const [errors, setErrors] = React.useState<MemberFieldErrors & { agreed?: string }>({});
  // The number that already has a card, until it is changed or the owner adds another card anyway.
  const [sharedPhone, setSharedPhone] = React.useState<string | null>(null);
  const [made, setMade] = React.useState<StarterPin | null>(null);

  const save = async (sharedPhoneOk: boolean) => {
    const found = {
      ...checkMemberFields(values),
      ...(agreed ? {} : { agreed: W.agreedRequired }),
    };
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`add-member-${first}`)?.focus();
      return;
    }
    try {
      const result = await action.run(() =>
        add.mutateAsync({
          name: values.name.trim(),
          phone: values.phone.trim(),
          email: values.email.trim() || null,
          stamps: Number(stamps || 0),
          agreed: true,
          sharedPhoneOk,
        }),
      );
      setMade(result);
    } catch (err) {
      const code = errorCodeOf(err);
      if (code === 'member_phone_shared') setSharedPhone(values.phone.trim());
      else if (code === 'member_email_taken') setErrors({ email: errorWords(code) });
      else notify({ title: errorWords(code), tone: 'error' });
    }
  };

  const again = () => {
    setMade(null);
    setValues(EMPTY);
    setStamps('');
    setAgreed(false);
    setErrors({});
    setSharedPhone(null);
  };

  const title = made ? W.pinReady(made.member.name) : step === 'settings' ? W.settings : W.title;
  const subtitle = made ? null : step === 'settings' ? W.settingsBody : W.intro;
  const pin = settings.data;

  const footer = made ? (
    <div className="flex gap-2">
      <Button variant="outline" className="h-12 flex-1 font-bold" onClick={again}>
        {W.addNext}
      </Button>
      <Button className="h-12 flex-1 text-base font-bold" onClick={() => onOpenChange(false)}>
        {W.done}
      </Button>
    </div>
  ) : step === 'settings' || sharedPhone !== null ? undefined : (
    <AsyncButton
      type="submit"
      form={FORM_ID}
      status={action.status}
      busyLabel={W.saving}
      doneLabel={W.added}
      disabled={!online}
      className="h-12 w-full text-base font-bold"
    >
      {W.save}
    </AsyncButton>
  );

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      footer={footer}
      header={
        <div className="flex shrink-0 items-start gap-2 border-b px-4 py-3">
          {step === 'settings' && !made ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label={W.back}
              className="-ml-2 size-11 shrink-0 md:size-9"
              onClick={() => setStep('form')}
            >
              <ArrowLeftIcon />
            </Button>
          ) : null}
          <div className="min-w-0 flex-1 py-1">
            <h2 className="text-lg leading-tight font-bold wrap-anywhere">{title}</h2>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={membersWords.panel.close}
            className="size-11 shrink-0 md:size-9"
            onClick={() => onOpenChange(false)}
          >
            <XIcon />
          </Button>
        </div>
      }
    >
      <div className="p-4">
        {made ? (
          <StarterPinCard made={made} />
        ) : step === 'settings' && pin ? (
          <PinSettingsForm settings={pin} onSaved={() => setStep('form')} />
        ) : (
          <form
            id={FORM_ID}
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (sharedPhone === null) void save(false);
            }}
          >
            <MemberFields
              id="add-member"
              values={values}
              errors={errors}
              emailHint={W.emailHint}
              onChange={(patch) => {
                setValues((v) => ({ ...v, ...patch }));
                setErrors({});
                if (patch.phone !== undefined) setSharedPhone(null);
              }}
            />
            {sharedPhone !== null ? (
              <SharedPhone
                phone={sharedPhone}
                busy={action.busy}
                onOpen={onOpenMember}
                onAdd={() => void save(true)}
              />
            ) : null}
            <Field>
              <FieldLabel htmlFor="add-member-stamps">{W.stamps}</FieldLabel>
              <Input
                id="add-member-stamps"
                inputMode="numeric"
                autoComplete="off"
                value={stamps}
                placeholder="0"
                onChange={(e) => {
                  const typed = e.target.value.replace(/\D/g, '').slice(0, 2);
                  setStamps(
                    Number(typed) > ADD_MEMBER_MAX_STAMPS ? String(ADD_MEMBER_MAX_STAMPS) : typed,
                  );
                }}
                className="h-11 w-24 text-base"
              />
              <FieldDescription>{W.stampsHint}</FieldDescription>
            </Field>
            <Field data-invalid={errors.agreed ? true : undefined}>
              <label
                htmlFor="add-member-agreed"
                className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium"
              >
                <Checkbox
                  id="add-member-agreed"
                  checked={agreed}
                  aria-invalid={Boolean(errors.agreed)}
                  aria-describedby={errors.agreed ? 'add-member-agreed-error' : undefined}
                  className="size-5"
                  onCheckedChange={(on) => {
                    setAgreed(on);
                    setErrors({});
                  }}
                />
                {W.agreed}
              </label>
              {errors.agreed ? (
                <FieldError id="add-member-agreed-error">{errors.agreed}</FieldError>
              ) : null}
            </Field>
            <div className="flex items-center gap-3 rounded-xl bg-muted px-3 py-2 text-sm">
              <KeyRoundIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <p className="min-w-0 flex-1">
                <span className="font-semibold">{W.starter}</span>
                {pin ? (
                  <span className="block text-muted-foreground">
                    {W.settingsLine(pin.length, pin.sharedPin !== null)}
                  </span>
                ) : null}
              </p>
              <Button
                type="button"
                variant="outline"
                className="h-11 shrink-0 md:h-9"
                disabled={!pin || !online}
                onClick={() => setStep('settings')}
              >
                {W.changeSettings}
              </Button>
            </div>
          </form>
        )}
      </div>
    </ResponsiveSheet>
  );
}

/** Whose card already uses this number: open it, or add another for someone in the family. */
function SharedPhone({
  phone,
  busy,
  onOpen,
  onAdd,
}: {
  phone: string;
  busy: boolean;
  onOpen: (row: CustomerRow) => void;
  onAdd: () => void;
}) {
  const found = useCustomers({
    filter: 'all',
    q: phone,
    stamps: null,
    sort: 'name',
    cursor: 0,
    limit: 6,
  });
  return (
    <Notice tone="warning" icon={<UsersIcon className="size-4" />}>
      <div className="flex flex-col gap-3" role="alert">
        <div>
          <p className="font-semibold">{W.sharedTitle}</p>
          <p className="text-sm">{W.sharedBody}</p>
        </div>
        <ul className="flex flex-col gap-2">
          {found.data?.rows.map((row) => (
            <li
              key={row.id}
              className="flex items-center gap-3 rounded-lg border bg-card p-2 text-foreground"
            >
              <MemberAvatar name={row.name} avatar={row.avatar} className="size-9" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{row.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{row.memberCode}</span>
              </span>
              <Button
                type="button"
                variant="outline"
                className="h-11 shrink-0 md:h-9"
                onClick={() => onOpen(row)}
              >
                {W.open}
              </Button>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="outline"
          className="h-11 text-foreground"
          disabled={busy}
          onClick={onAdd}
        >
          {W.addAnyway}
        </Button>
      </div>
    </Notice>
  );
}
