'use client';

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { GiftIcon, MailIcon, StampIcon } from 'lucide-react';
import {
  CustomerEmailSchema,
  shopErrorWords,
  imageSources,
  normalisePhPhone,
  vocab,
  words,
  type MemberAccount,
} from '@smartapp/core';
import {
  errorCodeOf,
  useCheckoutDraft,
  useGuestOrderTokens,
  useHydrated,
  useJoin,
  useMyAccount,
  useSendCode,
  useVerifyCode,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { MaskInput } from '@smartapp/ui/components/mask-input';
import { Pending } from '@smartapp/ui/components/pending';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Spinner } from '@smartapp/ui/components/spinner';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { OtpResend } from '@smartapp/ui/compositions/otp-resend';
import { useShop } from '../../shell/components/shop-context';
import { maskEmail } from '../rewards-rules';
import { LoginLink } from './login-link';

// The card and the welcome stamp steps show only after the customer joins, so their code loads then (T141).
const StampCard = lazy(() =>
  import('@smartapp/ui/compositions/stamp-card').then((m) => ({ default: m.StampCard })),
);
// Only a shop with points shows them (T240, JS budget).
const PointsPerk = lazy(() => import('./points-join').then((m) => ({ default: m.PointsPerk })));
const PointsJoined = lazy(() => import('./points-join').then((m) => ({ default: m.PointsJoined })));
const GetAppSteps = lazy(() =>
  import('../../install/components/get-app-steps').then((m) => ({ default: m.GetAppSteps })),
);

const W = words.join;

type Step = 'details' | 'code' | 'done';

/**
 * Join, one round at a time: Next keeps the page alive, hidden, when the customer moves on (React Activity).
 * A finished join starts a new round when the page is hidden, so after Sign out the next person gets an empty
 * form, never the last member's welcome.
 */
export function JoinFlow() {
  const [round, setRound] = useState(0);
  const nextRound = useCallback(() => setRound((r) => r + 1), []);
  return <JoinRound key={round} onSpent={nextRound} />;
}

/**
 * Join (T12): only name, mobile and email (T192: a picture is an optional edit in Account), then the 6-digit email code (otp-resend), then the welcome stamp
 * landing on the card. Already a member on this phone: straight to Rewards.
 */
function JoinRound({ onSpent }: { onSpent: () => void }) {
  const { slug, shop } = useShop();
  const router = useRouter();
  const account = useMyAccount(slug);
  const hydrated = useHydrated();
  const { draft } = useCheckoutDraft(slug);
  const tokens = useGuestOrderTokens(slug);
  const sendCode = useSendCode();
  const verifyCode = useVerifyCode();
  const join = useJoin(slug);
  // From Log in with no card here (T144): that email is already proven, so Join needs no second code.
  const proven = useSearchParams().get('email');
  const card = shop.storefront.stampCard;
  const cardOn = card.status !== 'off';

  const [step, setStep] = useState<Step>('details');
  // Typed values, else what checkout saved on this phone (read after hydration, so no effect needed).
  const [typedName, setName] = useState<string | null>(null);
  const [typedPhone, setPhone] = useState<string | null>(null);
  const [typedEmail, setEmail] = useState<string | null>(null);
  const name = typedName ?? draft?.name ?? '';
  const phone = typedPhone ?? draft?.phone ?? '';
  const email = typedEmail ?? proven ?? draft?.email ?? '';
  const [code, setCode] = useState('');
  const [resendAt, setResendAt] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; email?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [joined, setJoined] = useState<MemberAccount | null>(null);
  useLayoutEffect(
    () => () => {
      if (step === 'done') onSpent();
    },
    [step, onSpent],
  );
  const codeRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Already a member here: Rewards (or Account when the shop has no stamp card).
  const isMember = Boolean(account.data) && step !== 'done';
  useEffect(() => {
    if (isMember) router.replace(`/${slug}/${cardOn ? 'rewards' : 'account'}`);
  }, [isMember, router, slug, cardOn]);

  // The code step puts the cursor in the code boxes, so the keyboard is ready (decision T45);
  // the other steps move focus to their heading.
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

  function handleDetails(event: FormEvent) {
    event.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = W.nameRequired;
    if (!normalisePhPhone(phone).ok) next.phone = words.shop.phoneInvalid;
    if (!CustomerEmailSchema.safeParse(email.trim()).success) next.email = W.emailInvalid;
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;
    const toCode = () =>
      send(() => {
        setCode('');
        setCodeError(null);
        setNotice(null);
        setStep('code');
      });
    if (proven && email.trim() === proven) finish(toCode);
    else toCode();
  }

  // Joins with this phone's session; without one (or after Sign out) the email code comes first.
  function finish(signedOut: () => void) {
    join.mutate(
      { name: name.trim(), phone, orderToken: tokens.at(-1) },
      {
        // The welcome stamp waits for notifications (T141): the steps below bring it.
        onSuccess: (member) => {
          setJoined(member);
          setStep('done');
        },
        onError: (error) => {
          const errorCode = errorCodeOf(error);
          if (errorCode === 'not_signed_in') signedOut();
          else if (step === 'code') setCodeError(shopErrorWords(errorCode));
          else setFormError(shopErrorWords(errorCode));
        },
      },
    );
  }

  function handleVerify(value: string) {
    if (value.length < 6 || verifyCode.isPending || join.isPending) return;
    setCodeError(null);
    verifyCode.mutate(
      { email: email.trim(), code: value },
      {
        onSuccess: () => finish(() => setCodeError(shopErrorWords('not_signed_in'))),
        onError: (error) => {
          const errorCode = errorCodeOf(error);
          if (errorCode === 'code_expired') {
            setCode('');
            send(() => setNotice(W.expired));
            return;
          }
          // Clear a wrong code so typing the next one starts fresh (and fires onComplete again).
          if (errorCode === 'invalid_code') setCode('');
          setCodeError(errorCode === 'invalid_code' ? W.wrongCode : shopErrorWords(errorCode));
          codeRef.current?.focus();
        },
      },
    );
  }

  if (step === 'done' && joined) {
    // The card the steps update in place (the welcome stamp lands on it), else the one Join returned.
    const member = account.data ?? joined;
    const stamps = member.balance;
    const waiting = member.welcomeWaiting;
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pt-2 pb-6">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight outline-none"
        >
          {W.doneTitle(member.name.split(' ')[0] ?? member.name)}
        </h1>
        {cardOn && card.points ? null : (
          <p className="text-muted-foreground">{waiting ? W.doneWaiting : W.doneBody(stamps)}</p>
        )}
        {cardOn && card.points ? (
          <Suspense fallback={<Skeleton className="h-56 w-full rounded-3xl" />}>
            <PointsJoined slug={slug} card={card} points={card.points} member={member} />
          </Suspense>
        ) : cardOn ? (
          <Suspense fallback={<Skeleton className="h-56 w-full rounded-3xl" />}>
            <StampCard
              needed={card.rule.stampsNeeded}
              stamped={Math.min(stamps, card.rule.stampsNeeded)}
              pending={member.pendingStamps}
              pressIndex={stamps > 0 ? stamps - 1 : undefined}
              title={
                waiting
                  ? W.waitingTitle
                  : words.rewards.toGo(
                      Math.max(0, card.rule.stampsNeeded - stamps),
                      card.reward.title,
                    )
              }
              progressLabel={words.storefrontShell.home.stampCard.progress(
                stamps,
                card.rule.stampsNeeded,
              )}
              prize={{
                title: card.reward.title,
                photo: imageSources(card.reward.image),
                label: words.storefrontShell.home.stampCard.prize,
              }}
              action={
                <Button
                  nativeButton={false}
                  render={<Link href={`/${slug}/rewards`} />}
                  className="h-12 rounded-full text-base"
                >
                  {W.seeCard}
                </Button>
              }
            />
          </Suspense>
        ) : (
          <Button
            nativeButton={false}
            render={<Link href={`/${slug}/menu`} />}
            className="h-12 rounded-full text-base"
          >
            {words.rewards.order(vocab(shop.storefront.info.kind).catalog)}
          </Button>
        )}
        <Suspense fallback={null}>
          <GetAppSteps
            slug={slug}
            shopName={shop.storefront.info.name}
            account={member}
            card={card}
          />
        </Suspense>
      </div>
    );
  }

  // A proven email joins at once, so the button says Join instead of Send code.
  const submitLabel = proven && email.trim() === proven ? W.verify : W.sendCode;

  if (!hydrated || account.isPending || isMember) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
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
          {step === 'details' ? W.title : W.codeTitle}
        </h1>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {step === 'details' ? W.stepDetails : W.stepCode} · {step === 'details' ? '1' : '2'}/2
        </p>
        {step === 'details' ? <LoginLink slug={slug} className="-my-2 justify-start" /> : null}
      </div>

      {step === 'details' ? (
        <>
          <section
            aria-label={W.title}
            className="flex items-center gap-3 rounded-3xl bg-member-soft p-4 text-member-soft-foreground"
          >
            {cardOn && card.points ? (
              <Suspense fallback={<Skeleton className="h-11 w-full" />}>
                <PointsPerk card={card} points={card.points} />
              </Suspense>
            ) : (
              <>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-member text-member-foreground">
                  {cardOn ? (
                    <StampIcon aria-hidden="true" className="size-5" />
                  ) : (
                    <GiftIcon aria-hidden="true" className="size-5" />
                  )}
                </span>
                <div className="flex min-w-0 flex-col">
                  <p className="font-semibold">
                    {cardOn ? W.perk(card.rule.stampsNeeded, card.reward.title) : W.noCardPerk}
                  </p>
                  {cardOn ? <p className="text-sm">{W.welcome(card.rule.welcomeStamps)}</p> : null}
                </div>
              </>
            )}
          </section>

          <form
            noValidate
            onSubmit={handleDetails}
            className="flex flex-col gap-5 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5"
          >
            <FieldGroup className="gap-4">
              <Field data-invalid={errors.name ? 'true' : undefined}>
                <FieldLabel htmlFor="join-name">{W.name}</FieldLabel>
                <Input
                  id="join-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={W.namePlaceholder}
                  autoComplete="name"
                  maxLength={80}
                  className="h-11 rounded-xl text-base"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'join-name-error' : undefined}
                />
                {errors.name ? (
                  <p id="join-name-error" className="text-sm text-destructive-text">
                    {errors.name}
                  </p>
                ) : null}
              </Field>
              <Field data-invalid={errors.phone ? 'true' : undefined}>
                <FieldLabel htmlFor="join-phone">{W.mobile}</FieldLabel>
                <MaskInput
                  id="join-phone"
                  mask={{
                    pattern: '####-###-####',
                    transform: (val) => val.replace(/\D/g, ''),
                    validate: (val) => normalisePhPhone(val).ok,
                  }}
                  inputMode="numeric"
                  value={phone}
                  onValueChange={(_, unmasked) => setPhone(unmasked)}
                  placeholder={words.checkout.mobilePlaceholder}
                  autoComplete="tel"
                  className="h-11 rounded-xl text-base"
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'join-phone-error' : undefined}
                />
                {errors.phone ? (
                  <p id="join-phone-error" className="text-sm text-destructive-text">
                    {errors.phone}
                  </p>
                ) : null}
              </Field>
              <Field data-invalid={errors.email ? 'true' : undefined}>
                <FieldLabel htmlFor="join-email">{W.email}</FieldLabel>
                <div className="relative">
                  <MailIcon
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="join-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={W.emailPlaceholder}
                    className="h-11 rounded-xl pl-10 text-base"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'join-email-error' : 'join-email-hint'}
                  />
                </div>
                {errors.email ? (
                  <p id="join-email-error" className="text-sm text-destructive-text">
                    {errors.email}
                  </p>
                ) : (
                  <FieldDescription id="join-email-hint">{W.emailHint}</FieldDescription>
                )}
              </Field>
            </FieldGroup>

            {formError ? (
              <Alert variant="destructive">
                <AlertDescription role="alert">{formError}</AlertDescription>
              </Alert>
            ) : null}

            <Pending isPending={sendCode.isPending || join.isPending}>
              <AsyncButton
                id="join-send-code"
                type="submit"
                status={sendCode.isPending || join.isPending ? 'loading' : 'idle'}
                busyLabel={join.isPending ? W.verifying : W.sending}
                doneLabel={submitLabel}
                className="h-12 w-full rounded-full text-base font-semibold"
              >
                {submitLabel}
              </AsyncButton>
            </Pending>
            <p className="text-center text-xs text-muted-foreground">
              {W.consent}{' '}
              <Link
                href={`/${slug}/privacy`}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {W.privacyLink}
              </Link>
            </p>
          </form>
        </>
      ) : (
        <div className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5">
          {notice ? (
            <Alert variant="info">
              <AlertDescription role="status">{notice}</AlertDescription>
            </Alert>
          ) : null}
          <OtpResend
            id="join-code"
            inputRef={codeRef}
            value={code}
            onChange={(value) => {
              setCode(value);
              if (codeError) setCodeError(null);
            }}
            onComplete={handleVerify}
            label={W.codeLabel}
            sentLine={W.sentTo(maskEmail(email.trim()))}
            hint={W.checkSpam}
            resendAt={resendAt}
            onResend={() => send(() => setNotice(W.resent))}
            resendLabel={W.resend}
            resendInLabel={W.resendIn}
            resending={sendCode.isPending}
            error={codeError}
            disabled={verifyCode.isPending || join.isPending}
          />
          <AsyncButton
            id="join-verify"
            type="button"
            onClick={() => handleVerify(code)}
            status={verifyCode.isPending || join.isPending ? 'loading' : 'idle'}
            busyLabel={W.verifying}
            doneLabel={W.verify}
            disabled={code.length < 6}
            className="h-12 w-full rounded-full text-base font-semibold"
          >
            {W.verify}
          </AsyncButton>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setStep('details')}
            className="h-11 self-center rounded-full px-4"
          >
            {W.changeEmail}
          </Button>
        </div>
      )}
    </div>
  );
}
