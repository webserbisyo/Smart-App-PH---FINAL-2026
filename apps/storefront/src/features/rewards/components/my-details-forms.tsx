'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import {
  CustomerEmailSchema,
  formatPhPhone,
  isEasyPin,
  myDetailsWords,
  normalisePhPhone,
  pinLoginWords,
  shopErrorWords,
  words,
  type MemberAccount,
  type MyLogin,
} from '@smartapp/core';
import { errorCodeOf, useSaveMyDetails, useSaveMyEmail, useSaveMyPin } from '@smartapp/data';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { OtpResend } from '@smartapp/ui/compositions/otp-resend';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { maskEmail } from '../rewards-rules';
import { PinField } from './pin-field';
import { useEmailCode, useProof } from './use-proof';

const W = myDetailsWords;
const J = words.join;

interface FormProps {
  slug: string;
  member: MemberAccount;
  login: MyLogin;
  onDone: () => void;
}

export function FormError({ children }: { children: string | null }) {
  return children ? (
    <Alert variant="destructive">
      <AlertDescription role="alert">{children}</AlertDescription>
    </Alert>
  ) : null;
}

export function SaveFooter({
  busy,
  disabled = false,
  children,
}: {
  busy: boolean;
  disabled?: boolean | undefined;
  children?: ReactNode;
}) {
  return (
    <ResponsiveDialogFooter>
      <div className="flex flex-col gap-1">
        <AsyncButton
          type="submit"
          status={busy ? 'loading' : 'idle'}
          busyLabel={W.saving}
          doneLabel={W.saved}
          disabled={disabled}
          className="h-12 w-full rounded-full text-base font-semibold"
        >
          {W.save}
        </AsyncButton>
        {children}
      </div>
    </ResponsiveDialogFooter>
  );
}

function shownPhone(phone: string): string {
  const ok = normalisePhPhone(phone);
  return ok.ok ? formatPhPhone(ok.e164) : phone;
}

/** Name and mobile. The name just saves; a new mobile asks for their PIN or an email code first. */
export function NameForm({ slug, member, login, onDone }: FormProps) {
  const save = useSaveMyDetails(slug);
  const proof = useProof(login, member.email);
  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(shownPhone(member.phone));
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const typed = normalisePhPhone(phone);
  const before = normalisePhPhone(member.phone);
  const newPhone = typed.ok && !(before.ok && before.e164 === typed.e164);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const found = {
      ...(name.trim() ? {} : { name: J.nameRequired }),
      ...(typed.ok ? {} : { phone: words.shop.phoneInvalid }),
    };
    setErrors(found);
    if (found.name || found.phone) {
      document.getElementById(found.name ? 'my-name' : 'my-phone')?.focus();
      return;
    }
    const taken = newPhone ? proof.take() : null;
    if (taken === undefined) return;
    save.mutate(
      { name: name.trim(), phone: phone.trim(), proof: taken },
      {
        onSuccess: () => {
          notify({ title: W.saved, tone: 'success' });
          onDone();
        },
        onError: (error) => {
          const code = errorCodeOf(error);
          const message = shopErrorWords(code);
          if (!proof.refused(code, message)) setFormError(message);
        },
      },
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Field data-invalid={errors.name ? 'true' : undefined}>
        <FieldLabel htmlFor="my-name">{W.name}</FieldLabel>
        <Input
          id="my-name"
          autoComplete="name"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-11 rounded-xl text-base"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'my-name-error' : undefined}
        />
        {errors.name ? <FieldError id="my-name-error">{errors.name}</FieldError> : null}
      </Field>
      <Field data-invalid={errors.phone ? 'true' : undefined}>
        <FieldLabel htmlFor="my-phone">{W.phone}</FieldLabel>
        <Input
          id="my-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="h-11 rounded-xl text-base"
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={errors.phone ? 'my-phone-error' : undefined}
        />
        {errors.phone ? <FieldError id="my-phone-error">{errors.phone}</FieldError> : null}
      </Field>
      {newPhone ? proof.field : null}
      <FormError>{formError}</FormError>
      <SaveFooter busy={save.isPending} disabled={newPhone && !proof.possible} />
    </form>
  );
}

/** Add or change the email: a 6-digit code to the new one proves it is theirs. */
export function EmailForm({ slug, member, onDone }: FormProps) {
  const save = useSaveMyEmail(slug);
  const mail = useEmailCode();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  function sendCode(event: FormEvent) {
    event.preventDefault();
    const next = email.trim().toLowerCase();
    const problem = !CustomerEmailSchema.safeParse(next).success
      ? J.emailInvalid
      : next === member.email
        ? W.emailSame
        : null;
    setError(problem);
    if (problem) {
      document.getElementById('my-email')?.focus();
      return;
    }
    setCode('');
    mail.send(next);
  }

  function handleSave(typed: string) {
    if (!mail.sent || save.isPending) return;
    if (typed.length < 6) {
      setError(W.codeRequired);
      return;
    }
    setError(null);
    save.mutate(
      { email: mail.sent.to, code: typed },
      {
        onSuccess: () => {
          notify({ title: W.saved, tone: 'success' });
          onDone();
        },
        onError: (e) => {
          setCode('');
          setError(shopErrorWords(errorCodeOf(e)));
        },
      },
    );
  }

  if (mail.sent) {
    const to = mail.sent.to;
    return (
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          handleSave(code);
        }}
        className="flex flex-col gap-4"
      >
        <OtpResend
          id="my-email-code"
          value={code}
          onChange={(value) => {
            setCode(value);
            setError(null);
          }}
          onComplete={handleSave}
          label={W.codeLabel}
          sentLine={J.sentTo(maskEmail(to))}
          hint={J.checkSpam}
          resendAt={mail.sent.resendAt}
          onResend={() => mail.send(to)}
          resendLabel={J.resend}
          resendInLabel={J.resendIn}
          resending={mail.sending}
          error={error ?? mail.error}
          disabled={save.isPending}
        />
        <SaveFooter busy={save.isPending}>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              mail.reset();
              setError(null);
            }}
            className="h-11 self-center rounded-full px-4"
          >
            {W.emailOther}
          </Button>
        </SaveFooter>
      </form>
    );
  }

  const problem = error ?? mail.error;
  return (
    <form noValidate onSubmit={sendCode} className="flex flex-col gap-4">
      <Field data-invalid={problem ? 'true' : undefined}>
        <FieldLabel htmlFor="my-email">{member.email ? W.emailNew : W.email}</FieldLabel>
        <Input
          id="my-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={J.emailPlaceholder}
          className="h-11 rounded-xl text-base"
          aria-invalid={Boolean(problem)}
          aria-describedby={problem ? 'my-email-error' : undefined}
        />
        {problem ? <FieldError id="my-email-error">{problem}</FieldError> : null}
      </Field>
      <p className="text-sm text-muted-foreground">
        {member.email ? `${W.emailOld} ${W.emailHere}` : W.emailNone}
      </p>
      <ResponsiveDialogFooter>
        <AsyncButton
          type="submit"
          status={mail.sending ? 'loading' : 'idle'}
          busyLabel={J.sending}
          doneLabel={J.sendCode}
          className="h-12 w-full rounded-full text-base font-semibold"
        >
          {J.sendCode}
        </AsyncButton>
      </ResponsiveDialogFooter>
    </form>
  );
}

/** Set a first PIN or change it, after checking it is them. */
export function PinForm({ slug, member, login, onDone }: FormProps) {
  const save = useSaveMyPin(slug);
  const proof = useProof(login, member.email);
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<{ pin?: string; again?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const length = login.pinLength;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const found: { pin?: string; again?: string } =
      pin.length !== length
        ? { pin: pinLoginWords.needsDigits(length) }
        : isEasyPin(pin)
          ? { pin: shopErrorWords('pin_too_easy') }
          : again !== pin
            ? { again: pinLoginWords.notSame }
            : {};
    setErrors(found);
    if (found.pin || found.again) {
      document.getElementById(found.pin ? 'my-pin' : 'my-pin-again')?.focus();
      return;
    }
    const taken = proof.take();
    if (taken === undefined) return;
    save.mutate(
      { pin, proof: taken },
      {
        onSuccess: () => {
          notify({ title: W.pinSaved, tone: 'success' });
          onDone();
        },
        onError: (error) => {
          const code = errorCodeOf(error);
          const message = shopErrorWords(code);
          if (code === 'pin_too_easy') setErrors({ pin: message });
          else if (!proof.refused(code, message)) setFormError(message);
        },
      },
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      {proof.field}
      {proof.possible ? (
        <>
          <PinField
            id="my-pin"
            label={pinLoginWords.newPin(length)}
            value={pin}
            onChange={setPin}
            error={errors.pin}
            hint={W.newPinHint}
            autoComplete="new-password"
            length={length}
          />
          <PinField
            id="my-pin-again"
            label={pinLoginWords.again}
            value={again}
            onChange={setAgain}
            error={errors.again}
            autoComplete="new-password"
            length={length}
          />
          {login.hasPin ? <p className="text-sm text-muted-foreground">{W.pinSignsOut}</p> : null}
        </>
      ) : null}
      <FormError>{formError}</FormError>
      <SaveFooter busy={save.isPending} disabled={!proof.possible} />
    </form>
  );
}
