'use client';

import { useState } from 'react';
import {
  shopErrorWords,
  myDetailsWords,
  pinLoginWords,
  words,
  type MemberProof,
  type MyLogin,
} from '@smartapp/core';
import { errorCodeOf, useSendCode } from '@smartapp/data';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { OtpResend } from '@smartapp/ui/compositions/otp-resend';
import { maskEmail } from '../rewards-rules';
import { PinField } from './pin-field';

const W = myDetailsWords;
const J = words.join;

/** Sends a 6-digit code to an email and keeps when the next one may go. */
export function useEmailCode() {
  const send = useSendCode();
  const [sent, setSent] = useState<{ to: string; resendAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  return {
    sent,
    error,
    setError,
    sending: send.isPending,
    reset: () => setSent(null),
    send(email: string) {
      setError(null);
      send.mutate(
        { email },
        {
          onSuccess: (result) => {
            setSent({ to: email, resendAt: result.resendAt });
            if (result.devCode) notify({ title: words.shop.devCode(result.devCode), tone: 'info' });
          },
          onError: (e) => setError(shopErrorWords(errorCodeOf(e))),
        },
      );
    },
  };
}

/**
 * "Check it's you" before a new mobile or PIN (T217): the member's PIN, or a code sent to the email on the
 * card. Nothing is asked minutes after an email login. `take` answers undefined, with the error shown, when
 * something is missing.
 */
export function useProof(login: MyLogin, email: string | null) {
  const mail = useEmailCode();
  const [byPin, setByPin] = useState(login.hasPin);
  const [pin, setPin] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const possible = login.confirmed || login.hasPin || email !== null;

  function take(): MemberProof | null | undefined {
    if (login.confirmed) return null;
    if (byPin) {
      if (pin.length === 4 || pin.length === 6) return { pin };
      setError(pinLoginWords.pinRequired);
      document.getElementById('proof-pin')?.focus();
      return undefined;
    }
    if (mail.sent && code.length === 6) return { code };
    setError(W.codeRequired);
    document.getElementById(mail.sent ? 'proof-code' : 'proof-send')?.focus();
    return undefined;
  }

  /** Shows a refused PIN or code at its box; false when the error is about something else. */
  function refused(errorCode: string, message: string): boolean {
    if (errorCode !== 'pin_wrong' && errorCode !== 'invalid_code' && errorCode !== 'code_expired')
      return false;
    setPin('');
    setCode('');
    setError(message);
    return true;
  }

  function swap() {
    setByPin(!byPin);
    setError(null);
    mail.setError(null);
  }

  const field = login.confirmed ? null : !possible ? (
    <Alert variant="warning">
      <AlertDescription>{W.askShop}</AlertDescription>
    </Alert>
  ) : (
    <fieldset className="flex flex-col gap-3 rounded-2xl border p-4">
      <legend className="sr-only">{W.proof}</legend>
      {byPin ? (
        <PinField
          id="proof-pin"
          label={W.currentPin}
          value={pin}
          onChange={(value) => {
            setPin(value);
            setError(null);
          }}
          error={error}
          autoComplete="current-password"
        />
      ) : email && mail.sent ? (
        <OtpResend
          id="proof-code"
          value={code}
          onChange={(value) => {
            setCode(value);
            setError(null);
          }}
          label={W.codeLabel}
          sentLine={J.sentTo(maskEmail(email))}
          hint={J.checkSpam}
          resendAt={mail.sent.resendAt}
          onResend={() => mail.send(email)}
          resendLabel={J.resend}
          resendInLabel={J.resendIn}
          resending={mail.sending}
          error={error ?? mail.error}
        />
      ) : email ? (
        <>
          <AsyncButton
            id="proof-send"
            type="button"
            variant="outline"
            status={mail.sending ? 'loading' : 'idle'}
            busyLabel={J.sending}
            doneLabel={J.sendCode}
            onClick={() => {
              setError(null);
              mail.send(email);
            }}
            className="h-auto min-h-11 rounded-full px-4 whitespace-normal"
          >
            {W.sendCode(maskEmail(email))}
          </AsyncButton>
          {(error ?? mail.error) ? (
            <p role="alert" className="text-sm text-destructive-text">
              {error ?? mail.error}
            </p>
          ) : null}
        </>
      ) : null}
      {login.hasPin && email ? (
        <Button
          type="button"
          variant="ghost"
          onClick={swap}
          className="h-11 self-start rounded-full px-3"
        >
          {byPin ? W.useCode : W.usePin}
        </Button>
      ) : null}
    </fieldset>
  );

  return { field, possible, take, refused };
}
