'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { EyeIcon, EyeOffIcon } from 'lucide-react';
import {
  shopErrorWords,
  isEasyPin,
  normalisePhPhone,
  pinLoginWords,
  words,
  type PinLoginResult,
} from '@smartapp/core';
import { errorCodeOf, usePinLogin, usePinSetup } from '@smartapp/data';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@smartapp/ui/components/input-group';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import { Tabs, TabsContent, TabBar, TabBarItem } from '@smartapp/ui/compositions/tab-bar';

const W = pinLoginWords;
const J = words.join;
const CARD =
  'flex flex-col gap-5 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5';

type Setup = Extract<PinLoginResult, { step: 'setup' }>;
const WAYS = ['email', 'pin'] as const;
export type LoginWay = (typeof WAYS)[number];

/** Email code or PIN: `children` is the email form. */
export function LoginWays({
  way,
  onWayChange,
  children,
  ...pin
}: {
  way: LoginWay;
  onWayChange: (way: LoginWay) => void;
  children: ReactNode;
} & PinLoginProps) {
  return (
    <Tabs
      value={way}
      onValueChange={(value) => onWayChange(WAYS.find((w) => w === value) ?? 'email')}
      className="gap-4"
    >
      <TabBar look="pill" aria-label={W.ways} className="w-full">
        <TabBarItem value="email" className="flex-1">
          {W.byEmail}
        </TabBarItem>
        <TabBarItem value="pin" className="flex-1">
          {W.byPin}
        </TabBarItem>
      </TabBar>
      <TabsContent value="email">{children}</TabsContent>
      <TabsContent value="pin">
        <PinLogin {...pin} />
      </TabsContent>
    </Tabs>
  );
}

interface PinLoginProps {
  slug: string;
  // The member code from the shop's link or QR.
  card: string;
  onSetup: (setup: Setup) => void;
}

/** A PIN the customer types: dots, the number keys on a phone, and a button to look at it. */
function PinField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  autoComplete,
  length = 6,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null | undefined;
  hint?: string | undefined;
  autoComplete: 'current-password' | 'new-password';
  length?: number | undefined;
}) {
  const [shown, setShown] = useState(false);
  return (
    <Field data-invalid={error ? 'true' : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup className="h-11 rounded-xl">
        <InputGroupInput
          id={id}
          type={shown ? 'text' : 'password'}
          inputMode="numeric"
          autoComplete={autoComplete}
          maxLength={length}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className="text-base tracking-widest"
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-sm"
            aria-label={shown ? W.hide : W.show}
            aria-pressed={shown}
            className="size-11 text-muted-foreground"
            onClick={() => setShown(!shown)}
          >
            {shown ? <EyeOffIcon /> : <EyeIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {error ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : hint ? (
        <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>
      ) : null}
    </Field>
  );
}

/**
 * Log in with a PIN (T216): a mobile number or member code and the PIN. One answer for every failed login.
 * A starter PIN from the shop goes on to the first-login step.
 */
function PinLogin({ slug, card, onSetup }: PinLoginProps) {
  const login = usePinLogin(slug);
  const [who, setWho] = useState(card);
  const [pin, setPin] = useState('');
  const [errors, setErrors] = useState<{ who?: string; pin?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = {
      ...(who.trim().length < 4 ? { who: W.whoRequired } : {}),
      ...(pin.length === 4 || pin.length === 6 ? {} : { pin: W.pinRequired }),
    };
    setErrors(found);
    setFormError(null);
    if (found.who || found.pin) {
      document.getElementById(found.who ? 'pin-who' : 'pin-pin')?.focus();
      return;
    }
    login.mutate(
      { who: who.trim(), pin },
      {
        onSuccess: (result) => {
          if (result.step === 'setup') onSetup(result);
        },
        onError: (error) => {
          setPin('');
          setFormError(shopErrorWords(errorCodeOf(error)));
          document.getElementById('pin-pin')?.focus();
        },
      },
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={CARD}>
      <p className="text-sm text-muted-foreground">{W.intro}</p>
      <Field data-invalid={errors.who ? 'true' : undefined}>
        <FieldLabel htmlFor="pin-who">{W.who}</FieldLabel>
        <Input
          id="pin-who"
          autoComplete="username"
          autoCapitalize="characters"
          maxLength={24}
          value={who}
          onChange={(e) => setWho(e.target.value)}
          placeholder={W.whoPlaceholder}
          className="h-11 rounded-xl text-base"
          aria-invalid={Boolean(errors.who)}
          aria-describedby={errors.who ? 'pin-who-error' : undefined}
        />
        {errors.who ? <FieldError id="pin-who-error">{errors.who}</FieldError> : null}
      </Field>
      <PinField
        id="pin-pin"
        label={W.pin}
        value={pin}
        onChange={setPin}
        error={errors.pin}
        autoComplete="current-password"
      />
      {formError ? (
        <Alert variant="destructive">
          <AlertDescription role="alert">{formError}</AlertDescription>
        </Alert>
      ) : null}
      <AsyncButton
        type="submit"
        status={login.isPending ? 'loading' : 'idle'}
        busyLabel={W.checking}
        doneLabel={W.logIn}
        className="h-12 w-full rounded-full text-base font-semibold"
      >
        {W.logIn}
      </AsyncButton>
      <p className="text-sm text-muted-foreground">{W.forgot}</p>
    </form>
  );
}

/** First login with the shop's starter PIN: check the details, agree, and set a PIN only they know. */
export function PinSetup({
  slug,
  setup,
  onStartOver,
}: {
  slug: string;
  setup: Setup;
  onStartOver: (message: string) => void;
}) {
  const save = usePinSetup(slug);
  const [name, setName] = useState(setup.name);
  const [phone, setPhone] = useState(setup.phone);
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const length = setup.pinLength;

  useEffect(() => headingRef.current?.focus(), []);

  function show(found: Partial<Record<Key, string>>): boolean {
    setErrors(found);
    const first = KEYS.find((key) => found[key]);
    if (first) document.getElementById(`setup-${first}`)?.focus();
    return first !== undefined;
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const bad = show({
      ...(name.trim() ? {} : { name: J.nameRequired }),
      ...(normalisePhPhone(phone).ok ? {} : { phone: words.shop.phoneInvalid }),
      ...(pin.length !== length
        ? { pin: W.needsDigits(length) }
        : isEasyPin(pin)
          ? { pin: shopErrorWords('pin_too_easy') }
          : again !== pin
            ? { again: W.notSame }
            : {}),
    });
    if (bad) return;
    save.mutate(
      { name: name.trim(), phone: phone.trim(), pin, agreed: true },
      {
        onError: (error) => {
          const code = errorCodeOf(error);
          if (code === 'not_signed_in') onStartOver(W.startOver);
          else if (code === 'pin_too_easy') show({ pin: shopErrorWords(code) });
          else setFormError(shopErrorWords(code));
        },
      },
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pt-2 pb-6">
      <div className="flex flex-col gap-1">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight outline-none"
        >
          {W.setupTitle}
        </h1>
        <p className="text-sm text-muted-foreground">{W.setupIntro}</p>
      </div>
      <form noValidate onSubmit={handleSubmit} className={CARD}>
        <Field data-invalid={errors.name ? 'true' : undefined}>
          <FieldLabel htmlFor="setup-name">{J.name}</FieldLabel>
          <Input
            id="setup-name"
            autoComplete="name"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-xl text-base"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'setup-name-error' : undefined}
          />
          {errors.name ? <FieldError id="setup-name-error">{errors.name}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.phone ? 'true' : undefined}>
          <FieldLabel htmlFor="setup-phone">{J.mobile}</FieldLabel>
          <Input
            id="setup-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="h-11 rounded-xl text-base"
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'setup-phone-error' : undefined}
          />
          {errors.phone ? <FieldError id="setup-phone-error">{errors.phone}</FieldError> : null}
        </Field>
        <PinField
          id="setup-pin"
          label={W.newPin(length)}
          value={pin}
          onChange={setPin}
          error={errors.pin}
          hint={W.newPinHint}
          autoComplete="new-password"
          length={length}
        />
        <PinField
          id="setup-again"
          label={W.again}
          value={again}
          onChange={setAgain}
          error={errors.again}
          autoComplete="new-password"
          length={length}
        />
        {formError ? (
          <Alert variant="destructive">
            <AlertDescription role="alert">{formError}</AlertDescription>
          </Alert>
        ) : null}
        <AsyncButton
          type="submit"
          status={save.isPending || save.isSuccess ? 'loading' : 'idle'}
          busyLabel={W.saving}
          doneLabel={W.save}
          className="h-12 w-full rounded-full text-base font-semibold"
        >
          {W.save}
        </AsyncButton>
        <p className="text-center text-xs text-muted-foreground">
          {W.consent}{' '}
          <Link
            href={`/${slug}/privacy`}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {J.privacyLink}
          </Link>
        </p>
      </form>
    </div>
  );
}

const KEYS = ['name', 'phone', 'pin', 'again'] as const;
type Key = (typeof KEYS)[number];
