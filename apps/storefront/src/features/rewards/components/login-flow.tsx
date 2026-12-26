'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MailIcon } from 'lucide-react';
import { CustomerEmailSchema, shopErrorWords, words, type PinLoginResult } from '@smartapp/core';
import {
  errorCodeOf,
  useCheckoutDraft,
  useHydrated,
  useMyAccount,
  useSendCode,
  useVerifyCode,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Pending } from '@smartapp/ui/components/pending';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Spinner } from '@smartapp/ui/components/spinner';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { OtpResend } from '@smartapp/ui/compositions/otp-resend';
import { useShop } from '../../shell/components/shop-context';
import type { LoginWay } from './pin-login';
import { maskEmail } from '../rewards-rules';

const W = words.login;
const J = words.join;

type Step = 'email' | 'code' | 'none';
type Setup = Extract<PinLoginResult, { step: 'setup' }>;

// The two ways and everything about PINs load after the page (T216, the JS budget).
const loadPin = () => import('./pin-login');
const LoginWays = dynamic(() => loadPin().then((m) => m.LoginWays), { loading: Loading });
const PinSetup = dynamic(() => loadPin().then((m) => m.PinSetup), { loading: Loading });

function Loading() {
  return (
    <div className="flex justify-center py-16">
      <Spinner />
    </div>
  );
}

/**
 * Log in (T144): a member back on a new phone, or after removing the app, types their email and the
 * 6-digit code; nothing else. A member lands on Rewards (Account when the shop has no stamp card). An email
 * with no card at this shop gets a Join button with the email filled in, and Join skips the second code.
 * A member the shop added logs in with a PIN instead (T216); the shop's link opens on it, code filled in.
 * Login never says whether an email is a member before the code is right.
 */
export function LoginFlow() {
  const { slug, shop } = useShop();
  const router = useRouter();
  const account = useMyAccount(slug);
  const hydrated = useHydrated();
  const { draft } = useCheckoutDraft(slug);
  const sendCode = useSendCode();
  const verifyCode = useVerifyCode();
  const cardOn = shop.storefront.stampCard.status !== 'off';

  // From checkout (T215): back there once logged in, with the details filled in.
  const params = useSearchParams();
  const toCheckout = params.get('next') === 'checkout';
  // From the shop's message or QR (T216): their member code, so only the PIN is left to type.
  const card = (params.get('card') ?? '').slice(0, 24);
  const [way, setWay] = useState<LoginWay>(card ? 'pin' : 'email');
  const [setup, setSetup] = useState<Setup | null>(null);

  const [step, setStep] = useState<Step>('email');
  const [typedEmail, setEmail] = useState<string | null>(null);
  const email = typedEmail ?? draft?.email ?? '';
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [resendAt, setResendAt] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Signed in as a member here (already, or right after the code): Rewards, or Account without a card.
  const isMember = Boolean(account.data);
  useEffect(() => {
    if (!isMember) return;
    router.replace(`/${slug}/${toCheckout ? 'checkout' : cardOn ? 'rewards' : 'account'}`);
  }, [isMember, router, slug, cardOn, toCheckout]);

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus();
    else headingRef.current?.focus();
  }, [step]);

  function send(onSent?: () => void) {
    sendCode.mutate(
      { email: email.trim() },
      {
        onSuccess: (result) => {
          setResendAt(result.resendAt);
          if (result.devCode) notify({ title: words.shop.devCode(result.devCode), tone: 'info' });
          onSent?.();
        },
        onError: (error) => {
          const message = shopErrorWords(errorCodeOf(error));
          if (step === 'code') setCodeError(message);
          else setFormError(message);
        },
      },
    );
  }

  function handleEmail(event: FormEvent) {
    event.preventDefault();
    const valid = CustomerEmailSchema.safeParse(email.trim()).success;
    setEmailError(valid ? null : J.emailInvalid);
    setFormError(null);
    if (!valid) return;
    send(() => {
      setCode('');
      setCodeError(null);
      setNotice(null);
      setStep('code');
    });
  }

  function handleVerify(value: string) {
    if (value.length < 6 || verifyCode.isPending || checking) return;
    setCodeError(null);
    verifyCode.mutate(
      { email: email.trim(), code: value },
      {
        onSuccess: () => {
          // The session is this email's now; the card (if any) decides where the customer goes.
          setChecking(true);
          void account.refetch().then((result) => {
            setChecking(false);
            if (result.isError) setCodeError(shopErrorWords(errorCodeOf(result.error)));
            else if (!result.data) setStep('none');
          });
        },
        onError: (error) => {
          const errorCode = errorCodeOf(error);
          if (errorCode === 'code_expired') {
            setCode('');
            send(() => setNotice(J.expired));
            return;
          }
          if (errorCode === 'invalid_code') setCode('');
          setCodeError(errorCode === 'invalid_code' ? J.wrongCode : shopErrorWords(errorCode));
          codeRef.current?.focus();
        },
      },
    );
  }

  if (!hydrated || account.isPending || isMember) {
    return <Loading />;
  }

  if (setup) {
    return (
      <PinSetup
        slug={slug}
        setup={setup}
        onStartOver={(message) => {
          setSetup(null);
          notify({ title: message, tone: 'error' });
        }}
      />
    );
  }

  if (step === 'none') {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pt-2 pb-6">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight outline-none"
        >
          {W.noCardTitle}
        </h1>
        <p className="break-words text-muted-foreground">{W.noCardBody(email.trim())}</p>
        <Button
          id="login-join"
          nativeButton={false}
          render={<Link href={`/${slug}/join?email=${encodeURIComponent(email.trim())}`} />}
          className="h-12 rounded-full bg-shop-10 text-base font-semibold text-shop-10-foreground hover:bg-shop-10-hover"
        >
          {J.title}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setStep('email')}
          className="h-11 self-center rounded-full px-4"
        >
          {W.otherEmail}
        </Button>
      </div>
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
          {step === 'email' ? W.title : J.codeTitle}
        </h1>
        {way === 'pin' ? null : (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {step === 'email' ? W.stepEmail : J.stepCode} · {step === 'email' ? '1' : '2'}/2
          </p>
        )}
      </div>

      {step === 'email' ? (
        <>
          <LoginWays way={way} onWayChange={setWay} slug={slug} card={card} onSetup={setSetup}>
            <form
              noValidate
              onSubmit={handleEmail}
              className="flex flex-col gap-5 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5"
            >
              <p className="text-sm text-muted-foreground">{W.intro}</p>
              <Field data-invalid={emailError ? 'true' : undefined}>
                <FieldLabel htmlFor="login-email">{J.email}</FieldLabel>
                <div className="relative">
                  <MailIcon
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="login-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={J.emailPlaceholder}
                    className="h-11 rounded-xl pl-10 text-base"
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? 'login-email-error' : undefined}
                  />
                </div>
                {emailError ? (
                  <p id="login-email-error" className="text-sm text-destructive-text">
                    {emailError}
                  </p>
                ) : null}
              </Field>

              {formError ? (
                <Alert variant="destructive">
                  <AlertDescription role="alert">{formError}</AlertDescription>
                </Alert>
              ) : null}

              <Pending isPending={sendCode.isPending}>
                <AsyncButton
                  id="login-send-code"
                  type="submit"
                  status={sendCode.isPending ? 'loading' : 'idle'}
                  busyLabel={J.sending}
                  doneLabel={J.sendCode}
                  className="h-12 w-full rounded-full text-base font-semibold"
                >
                  {J.sendCode}
                </AsyncButton>
              </Pending>
            </form>
          </LoginWays>
          <p className="flex items-center justify-center gap-1 text-sm">
            <span>{W.newHere}</span>
            <Link
              href={`/${slug}/join`}
              className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-4"
            >
              {J.title}
            </Link>
          </p>
        </>
      ) : (
        <div className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5">
          {notice ? (
            <Alert variant="info">
              <AlertDescription role="status">{notice}</AlertDescription>
            </Alert>
          ) : null}
          <OtpResend
            id="login-code"
            inputRef={codeRef}
            value={code}
            onChange={(value) => {
              setCode(value);
              if (codeError) setCodeError(null);
            }}
            onComplete={handleVerify}
            label={J.codeLabel}
            sentLine={J.sentTo(maskEmail(email.trim()))}
            hint={J.checkSpam}
            resendAt={resendAt}
            onResend={() => send(() => setNotice(J.resent))}
            resendLabel={J.resend}
            resendInLabel={J.resendIn}
            resending={sendCode.isPending}
            error={codeError}
            disabled={verifyCode.isPending || checking}
          />
          <AsyncButton
            id="login-verify"
            type="button"
            onClick={() => handleVerify(code)}
            status={verifyCode.isPending || checking ? 'loading' : 'idle'}
            busyLabel={J.verifying}
            doneLabel={W.verify}
            disabled={code.length < 6}
            className="h-12 w-full rounded-full text-base font-semibold"
          >
            {W.verify}
          </AsyncButton>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setStep('email')}
            className="h-11 self-center rounded-full px-4"
          >
            {J.changeEmail}
          </Button>
        </div>
      )}
    </div>
  );
}
