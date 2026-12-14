import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, CheckIcon, PackageIcon, UtensilsIcon } from 'lucide-react';
import {
  ApiErrorSchema,
  BRAND_COLOR_PRESETS,
  errorWords,
  normalisePhPhone,
  signupWords,
  type ErrorCode,
  ShopKind,
  type SignupSource,
} from '@smartapp/core';
import {
  PLATFORM_PRIVACY_PATH,
  PLATFORM_TERMS_PATH,
  PLATFORM_TERMS_VERSION,
} from '@smartapp/core/legal-words.js';
import {
  errorCodeOf,
  type UserClaims,
  useRegisterShop,
  useResendSignupCode,
  useSaveSignupLead,
  useSignUp,
  useVerifySignupCode,
} from '@smartapp/data';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@smartapp/ui/components/card';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { ColorPicker, ColorPickerSwatches } from '@smartapp/ui/components/reui/color-picker';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { MaskInput } from '@smartapp/ui/components/mask-input';
import { Button } from '@smartapp/ui/components/button';
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
} from '@smartapp/ui/components/reui/stepper';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { rewardReady } from '@smartapp/ui/compositions/celebrate';
import { notify } from '@smartapp/ui/compositions/notify';
import { OtpResend } from '@smartapp/ui/compositions/otp-resend';
import { cn } from 'cn';
import { env } from '@/app/env';
import { newEventId, pixelTrack, readFbp, type Attribution } from '@/app/meta-pixel';
import { adapters, ownerAuth } from '@/app/data';
import { useOnlineStatus } from '@/app/use-online-status';
import { PasswordInput } from './password-input.js';
import { clearSignupDraft, readSignupDraft, saveSignupDraft } from './signup-draft.js';

const W = signupWords;
// Step 1 again within a minute: the code from a moment ago still works, so the code step opens with Resend
// waiting this long (Supabase's 60 s between two codes).
const RESEND_WAIT_MS = 60_000;
// The ready moment's confetti and toast show this long before the dashboard loads.
const READY_PAUSE_MS = 1400;
const KIND_ICON: Record<ShopKind, React.ReactNode> = {
  food: <UtensilsIcon aria-hidden="true" />,
  retail: <PackageIcon aria-hidden="true" />,
};

type Step = 1 | 2 | 3;

interface You {
  fullName: string;
  email: string;
  phone: string;
  terms: boolean;
}

interface Shop {
  shopName: string;
  kind: ShopKind;
  city: string;
  facebookPage: string;
  colour: string | null;
  password: string;
}

/** What the phone beside the form shows while the person types (T108 L1). */
export interface ShopDraft {
  name: string;
  kind: ShopKind;
  colour: string | null;
}

/** An error's code: from the API, or from the login library's own error shape. */
function codeOf(err: unknown): ErrorCode {
  const fromApi = errorCodeOf(err);
  if (fromApi !== 'unknown') return fromApi;
  const parsed = ApiErrorSchema.safeParse(err);
  return parsed.success ? parsed.data.code : 'unknown';
}

function youProblems(you: You): Partial<Record<keyof You, string>> {
  const out: Partial<Record<keyof You, string>> = {};
  if (you.fullName.trim().length < 2) out.fullName = W.you.fullNameBad;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(you.email.trim())) out.email = W.you.emailBad;
  if (!normalisePhPhone(you.phone).ok) out.phone = W.you.phoneBad;
  if (!you.terms) out.terms = W.you.termsBad;
  return out;
}

function shopProblems(shop: Shop, needsPassword: boolean): Partial<Record<keyof Shop, string>> {
  const out: Partial<Record<keyof Shop, string>> = {};
  if (shop.shopName.trim().length < 2) out.shopName = W.shop.shopNameBad;
  if (shop.city.trim().length < 2) out.city = W.shop.cityBad;
  if (needsPassword && shop.password.length < 8) out.password = W.you.passwordBad;
  return out;
}

/**
 * The sign-up form (decisions T89, T108 L3, order T135): 1 You (name, email, mobile), saved as a lead and
 * answered with a 6-digit email code; 2 the code, which signs the owner in; 3 Your shop and its password,
 * which makes the shop. The code comes before the shop so nothing typed is lost while the owner reads the
 * email, and trying again with the same email only sends a new code. Every step tells Meta through NestJS
 * with the same id the pixel used (T90). `finishing` is an owner signed in with no shop yet: the form opens
 * on step 3.
 */
export function SignupForm({
  attribution,
  onDraft,
  onSignedIn,
  finishing = null,
  className,
}: {
  attribution: Attribution;
  onDraft?: ((draft: ShopDraft) => void) | undefined;
  onSignedIn?: ((email: string) => void) | undefined;
  finishing?: UserClaims | null | undefined;
  className?: string | undefined;
}) {
  const online = useOnlineStatus();
  const saveLead = useSaveSignupLead();
  const signUp = useSignUp(ownerAuth);
  const verify = useVerifySignupCode(ownerAuth);
  const resend = useResendSignupCode(ownerAuth);
  const register = useRegisterShop();
  const nextAction = useAsyncAction();
  const createAction = useAsyncAction();
  // A sign-up left on the code step comes back there (the app reloaded while the owner read the email).
  const [saved] = React.useState(() => (finishing ? null : readSignupDraft()));
  const [step, setStep] = React.useState<Step>(finishing ? 3 : saved ? 2 : 1);
  const [tried, setTried] = React.useState(false);
  const [leadId, setLeadId] = React.useState<string | null>(saved?.leadId ?? null);
  // Who the code signed in: their password step, and the name for the welcome.
  const [claims, setClaims] = React.useState<UserClaims | null>(finishing);
  const [you, setYou] = React.useState<You>({
    fullName: finishing?.fullName ?? saved?.fullName ?? '',
    email: finishing?.email ?? saved?.email ?? '',
    phone: saved?.phone ?? '',
    terms: finishing !== null || saved !== null,
  });
  const [shop, setShopState] = React.useState<Shop>({
    shopName: '',
    kind: 'food',
    city: '',
    facebookPage: '',
    colour: null,
    password: '',
  });
  const setShop = (next: Shop) => {
    setShopState(next);
    onDraft?.({ name: next.shopName, kind: next.kind, colour: next.colour });
  };
  const [code, setCode] = React.useState('');
  const [codeError, setCodeError] = React.useState<string | null>(null);
  const [codeNote, setCodeNote] = React.useState<string | null>(null);
  const [resendAt, setResendAt] = React.useState<string | null>(saved?.resendAt ?? null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [emailTaken, setEmailTaken] = React.useState(false);
  const checking = React.useRef(false);
  const heading = React.useRef<HTMLHeadingElement>(null);

  // An account made by the founder, a reset password or a password login already has one.
  const needsPassword = claims?.needsPassword !== false;
  const yp = youProblems(you);
  const sp = shopProblems(shop, needsPassword);
  const show = <T extends string>(problems: Partial<Record<T, string>>, key: T) =>
    tried ? problems[key] : undefined;

  const pageUrl = () => window.location.href.split('#')[0] ?? window.location.href;
  const ids = () => ({ fbp: readFbp(), fbc: attribution.fbc, pageUrl: pageUrl() });
  const source: SignupSource = attribution.source;
  const email = () => you.email.trim().toLowerCase();

  const goTo = (next: Step) => {
    setStep(next);
    setTried(false);
    setFormError(null);
    requestAnimationFrame(() => heading.current?.focus());
  };

  const openDashboard = () => {
    clearSignupDraft();
    window.location.assign('/');
  };

  // Step 1: the lead is saved first, so the founder can call someone who stops here; then the code goes out.
  const onYou = async () => {
    setTried(true);
    if (Object.keys(yp).length > 0) return;
    const phone = normalisePhPhone(you.phone);
    if (!phone.ok) return;
    const eventId = newEventId('Lead');
    setCodeNote(null);
    setEmailTaken(false);
    try {
      await nextAction.run(async () => {
        let lead = leadId;
        try {
          const res = await saveLead.mutateAsync({
            fullName: you.fullName.trim(),
            email: email(),
            phone: phone.e164,
            termsVersion: PLATFORM_TERMS_VERSION,
            source,
            eventId,
            ...ids(),
          });
          lead = res.leadId;
          // One Lead per person (T132): Back then Next, or starting over, reuses the same lead.
          if (res.isNew) pixelTrack('Lead', eventId);
        } catch (err) {
          // A lead that didn't save never stops a sign-up; no connection does, and an email that already
          // runs a shop is told to log in (T134 S2).
          const c = codeOf(err);
          if (c === 'offline' || c === 'email_taken') throw err;
        }
        setLeadId(lead);
        let wait: string;
        try {
          wait = (await signUp.mutateAsync({ fullName: you.fullName.trim(), email: email() }))
            .resendAt;
        } catch (err) {
          if (codeOf(err) !== 'rate_limited') throw err;
          // A code went out a moment ago (a second try, a reload): that one still works.
          wait = new Date(Date.now() + RESEND_WAIT_MS).toISOString();
          setCodeNote(W.code.alreadySent);
        }
        setResendAt(wait);
        saveSignupDraft({
          fullName: you.fullName.trim(),
          email: email(),
          phone: you.phone,
          leadId: lead,
          resendAt: wait,
        });
      });
      setCode('');
      setCodeError(null);
      goTo(2);
    } catch (err) {
      const c = codeOf(err);
      if (c === 'email_taken') {
        setEmailTaken(true);
        return;
      }
      setFormError(c === 'offline' ? W.offline : c === 'unknown' ? W.error : errorWords(c));
    }
  };

  // Step 2: the code signs the owner in. An email that already runs a shop (or the Super Admin, or a demo
  // shop's login) goes to its dashboard; anyone else makes their shop on step 3.
  const onCode = async (value: string) => {
    setCodeError(null);
    if (!/^\d{6}$/.test(value)) {
      setCodeError(W.code.bad);
      return;
    }
    // The last digit and the Confirm button can both ask; the first one checks.
    if (checking.current) return;
    checking.current = true;
    try {
      const who = await verify.mutateAsync({ email: email(), code: value });
      clearSignupDraft();
      if (who.isAdmin || who.demoOwner) {
        openDashboard();
        return;
      }
      const mine = await adapters.onboarding.getMyShop().catch(() => null);
      if (mine) {
        notify({ title: W.welcomeBack, tone: 'success' });
        openDashboard();
        return;
      }
      setClaims(who);
      onSignedIn?.(who.email);
      goTo(3);
    } catch (err) {
      const c = codeOf(err);
      setCodeError(c === 'invalid_code' || c === 'unknown' ? W.code.wrong : errorWords(c));
    } finally {
      checking.current = false;
    }
  };

  // Step 3: the shop and the password, in one call.
  const onShop = async () => {
    setTried(true);
    if (Object.keys(sp).length > 0) return;
    try {
      await createAction.run(async () => {
        const eventId = newEventId('CompleteRegistration');
        try {
          await register.mutateAsync({
            leadId,
            shop: {
              shopName: shop.shopName.trim(),
              kind: shop.kind,
              city: shop.city.trim(),
              facebookPage: shop.facebookPage.trim() === '' ? null : shop.facebookPage.trim(),
              brandColor: shop.colour,
            },
            password: needsPassword ? shop.password : null,
            eventId,
            ...ids(),
          });
        } catch (err) {
          // A double tap or a second tab made the shop already: open it instead of an error.
          const c = codeOf(err);
          if (c === 'already_has_shop' || c === 'not_allowed') {
            openDashboard();
            return;
          }
          throw err;
        }
        // Only once the shop is really made (review 12-14 #1): a failed try or a second tap counts nothing.
        // Same id as the server's copy, so Meta still counts it once.
        pixelTrack('CompleteRegistration', eventId);
        // The ready moment (T108): the reward confetti, then the dashboard.
        void rewardReady();
        notify({
          title: W.done.title((claims?.fullName ?? you.fullName).trim().split(/\s+/)[0] ?? ''),
          description: W.done.line,
          tone: 'success',
        });
        // A full page load into the dashboard leaves Meta's pixel behind on /signup (T118): it never sees the
        // owner's pages. The short wait lets the confetti and the toast show first.
        await new Promise((done) => window.setTimeout(done, READY_PAUSE_MS));
        openDashboard();
      });
    } catch (err) {
      const c = codeOf(err);
      setFormError(c === 'unknown' ? W.error : errorWords(c));
    }
  };

  return (
    <Card className={cn('elevation-sm', className)}>
      <CardHeader className="gap-4 lg:gap-3">
        <Stepper value={step} indicators={{}} className="w-full">
          <StepperNav>
            {([1, 2, 3] as const).map((n, i) => {
              const done = step > n;
              return (
                <StepperItem
                  key={n}
                  step={n}
                  completed={done}
                  className="relative items-start not-last:flex-1"
                >
                  <div className="flex flex-col items-center gap-1.5">
                    <StepperIndicator className="size-8">
                      <span
                        className={cn(
                          'flex size-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                          done
                            ? 'bg-primary text-primary-foreground'
                            : step === n
                              ? 'bg-card text-primary ring-2 ring-primary ring-inset'
                              : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {done ? <CheckIcon className="size-4" aria-hidden="true" /> : n}
                      </span>
                    </StepperIndicator>
                    <StepperTitle
                      className={cn(
                        'text-xs whitespace-nowrap',
                        step === n ? 'font-bold text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {n === 1 ? W.steps.you : n === 2 ? W.steps.code : W.steps.shop}
                    </StepperTitle>
                  </div>
                  {i < 2 ? (
                    <StepperSeparator
                      className={cn('mx-2 mt-4 flex-1', step > n && 'bg-primary')}
                    />
                  ) : null}
                </StepperItem>
              );
            })}
          </StepperNav>
        </Stepper>
        <div className="flex flex-col gap-1">
          <p className="sr-only">{W.progress(step)}</p>
          <CardTitle>
            <h2 ref={heading} tabIndex={-1} className="outline-none">
              {step === 1 ? W.you.title : step === 2 ? W.code.title : W.shop.title}
            </h2>
          </CardTitle>
          {step === 2 ? <CardDescription>{W.code.sent(you.email.trim())}</CardDescription> : null}
          {step === 3 ? <CardDescription>{W.shop.confirmed}</CardDescription> : null}
        </div>
      </CardHeader>
      <CardContent>
        {step === 1 ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void onYou();
            }}
          >
            <FieldGroup className="lg:gap-5">
              {formError ? <FieldError>{formError}</FieldError> : null}
              <Field data-invalid={show(yp, 'fullName') ? true : undefined}>
                <FieldLabel htmlFor="su-name">{W.you.fullName}</FieldLabel>
                <Input
                  id="su-name"
                  autoComplete="name"
                  className="h-11 text-base md:text-sm"
                  placeholder={W.you.fullNamePlaceholder}
                  value={you.fullName}
                  maxLength={80}
                  aria-invalid={show(yp, 'fullName') ? true : undefined}
                  onChange={(e) => setYou({ ...you, fullName: e.target.value })}
                />
                {show(yp, 'fullName') ? <FieldError>{yp.fullName}</FieldError> : null}
              </Field>
              {/* Laptops: email and mobile side by side, so the whole step fits one screen. */}
              <div className="grid gap-7 lg:grid-cols-2 lg:gap-4">
                <Field data-invalid={show(yp, 'email') || emailTaken ? true : undefined}>
                  <FieldLabel htmlFor="su-email">{W.you.email}</FieldLabel>
                  <Input
                    id="su-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    className="h-11 text-base md:text-sm"
                    placeholder={W.you.emailPlaceholder}
                    value={you.email}
                    maxLength={254}
                    aria-invalid={show(yp, 'email') || emailTaken ? true : undefined}
                    onChange={(e) => {
                      setEmailTaken(false);
                      setYou({ ...you, email: e.target.value });
                    }}
                  />
                  {emailTaken ? (
                    <FieldError>
                      {W.emailTaken}{' '}
                      <Link to="/login" className="underline underline-offset-4">
                        {W.logIn}
                      </Link>
                    </FieldError>
                  ) : show(yp, 'email') ? (
                    <FieldError>{yp.email}</FieldError>
                  ) : (
                    <FieldDescription>{W.you.emailHelp}</FieldDescription>
                  )}
                </Field>
                <Field data-invalid={show(yp, 'phone') ? true : undefined}>
                  <FieldLabel htmlFor="su-phone">{W.you.phone}</FieldLabel>
                  <MaskInput
                    id="su-phone"
                    mask={{
                      pattern: '####-###-####',
                      transform: (val) => val.replace(/\D/g, ''),
                      validate: (val) => normalisePhPhone(val).ok,
                    }}
                    inputMode="numeric"
                    autoComplete="tel-national"
                    className="h-11 text-base md:text-sm"
                    placeholder={W.you.phonePlaceholder}
                    value={you.phone}
                    aria-invalid={show(yp, 'phone') ? true : undefined}
                    onValueChange={(_, unmasked) => setYou({ ...you, phone: unmasked })}
                  />
                  {show(yp, 'phone') ? (
                    <FieldError>{yp.phone}</FieldError>
                  ) : (
                    <FieldDescription>{W.you.phoneHelp}</FieldDescription>
                  )}
                </Field>
              </div>
              <Field
                orientation="horizontal"
                data-invalid={show(yp, 'terms') ? true : undefined}
                className="items-start"
              >
                <Checkbox
                  id="su-terms"
                  checked={you.terms}
                  onCheckedChange={(checked) => setYou({ ...you, terms: checked === true })}
                  aria-invalid={show(yp, 'terms') ? true : undefined}
                  className="mt-0.5 size-5"
                />
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor="su-terms" className="font-normal">
                    <span>
                      {W.you.termsStart}{' '}
                      <a
                        href={`${env.VITE_STOREFRONT_URL}${PLATFORM_TERMS_PATH}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary underline underline-offset-2"
                      >
                        {W.you.termsLink}
                        <span className="sr-only"> {W.you.opensNewTab}</span>
                      </a>{' '}
                      {W.you.termsAnd}{' '}
                      <a
                        href={`${env.VITE_STOREFRONT_URL}${PLATFORM_PRIVACY_PATH}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary underline underline-offset-2"
                      >
                        {W.you.privacyLink}
                        <span className="sr-only"> {W.you.opensNewTab}</span>
                      </a>
                      {W.you.termsEnd}
                    </span>
                  </FieldLabel>
                  {show(yp, 'terms') ? <FieldError>{yp.terms}</FieldError> : null}
                </div>
              </Field>
              <AsyncButton
                type="submit"
                status={nextAction.status}
                busyLabel={W.you.nexting}
                doneLabel={W.you.next}
                disabled={!online}
                className="h-12 w-full text-base font-semibold"
              >
                {online ? W.you.next : W.offline}
                {online ? <ArrowRightIcon aria-hidden="true" /> : null}
              </AsyncButton>
              <p className="text-xs text-muted-foreground">{W.privacyLine}</p>
            </FieldGroup>
          </form>
        ) : null}

        {step === 2 ? (
          <div className="flex flex-col gap-4">
            {codeNote ? <p className="text-sm text-muted-foreground">{codeNote}</p> : null}
            <OtpResend
              id="su-code"
              value={code}
              onChange={(v) => {
                setCode(v);
                setCodeError(null);
              }}
              onComplete={(v) => void onCode(v)}
              label={W.code.label}
              sentLine={W.code.sent(you.email.trim())}
              hint={W.code.hint}
              resendAt={resendAt}
              resending={resend.isPending}
              onResend={() => {
                void resend
                  .mutateAsync({ email: email() })
                  .then((res) => {
                    setResendAt(res.resendAt);
                    setCodeNote(null);
                    saveSignupDraft({
                      fullName: you.fullName.trim(),
                      email: email(),
                      phone: you.phone,
                      leadId,
                      resendAt: res.resendAt,
                    });
                    notify({ title: W.code.resent, tone: 'success' });
                  })
                  .catch((err: unknown) =>
                    notify({ title: errorWords(codeOf(err)), tone: 'error' }),
                  );
              }}
              resendLabel={W.code.resend}
              resendInLabel={W.code.resendIn}
              error={codeError}
              disabled={verify.isPending}
            />
            <Button
              className="h-12 w-full text-base font-semibold"
              disabled={!online || verify.isPending}
              onClick={() => void onCode(code)}
            >
              {verify.isPending ? W.code.confirming : online ? W.code.confirm : W.offline}
            </Button>
            <Button
              variant="link"
              className="h-11 self-center"
              onClick={() => {
                clearSignupDraft();
                goTo(1);
              }}
            >
              {W.code.wrongEmail}
            </Button>
          </div>
        ) : null}
        {step === 3 ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void onShop();
            }}
          >
            <FieldGroup>
              {formError ? <FieldError>{formError}</FieldError> : null}
              <Field data-invalid={show(sp, 'shopName') ? true : undefined}>
                <FieldLabel htmlFor="su-shop">{W.shop.shopName}</FieldLabel>
                <Input
                  id="su-shop"
                  autoComplete="organization"
                  className="h-11 text-base md:text-sm"
                  placeholder={W.shop.shopNamePlaceholder}
                  value={shop.shopName}
                  maxLength={60}
                  aria-invalid={show(sp, 'shopName') ? true : undefined}
                  onChange={(e) => setShop({ ...shop, shopName: e.target.value })}
                />
                {show(sp, 'shopName') ? <FieldError>{sp.shopName}</FieldError> : null}
              </Field>
              <Field>
                <FieldLabel id="su-kind-label">{W.shop.kind}</FieldLabel>
                <ToggleGroup
                  aria-labelledby="su-kind-label"
                  value={[shop.kind]}
                  onValueChange={(value) => {
                    const next = ShopKind.find((k) => k === value[0]);
                    if (next) setShop({ ...shop, kind: next });
                  }}
                  className="grid w-full grid-cols-2"
                >
                  {ShopKind.map((k) => (
                    <ToggleGroupItem key={k} value={k} className="h-11 gap-2">
                      {KIND_ICON[k]}
                      {W.shop.kinds[k]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <FieldDescription>{W.shop.kindHelp}</FieldDescription>
              </Field>
              <Field>
                <FieldLabel id="su-colour-label">{W.shop.colour}</FieldLabel>
                <ColorPicker
                  value={shop.colour}
                  format="hex"
                  aria-label={W.shop.colour}
                  i18n={{ labels: { swatches: W.shop.colour } }}
                  onValueChange={(next) => {
                    if (next && /^#[0-9a-f]{6}$/i.test(next))
                      setShop({ ...shop, colour: next.toUpperCase() });
                  }}
                >
                  <ColorPickerSwatches shape="circle" colors={[...BRAND_COLOR_PRESETS]} />
                </ColorPicker>
                <FieldDescription>{W.shop.colourHelp}</FieldDescription>
              </Field>
              <Field data-invalid={show(sp, 'city') ? true : undefined}>
                <FieldLabel htmlFor="su-city">{W.shop.city}</FieldLabel>
                <Input
                  id="su-city"
                  autoComplete="address-level2"
                  className="h-11 text-base md:text-sm"
                  placeholder={W.shop.cityPlaceholder}
                  value={shop.city}
                  maxLength={60}
                  aria-invalid={show(sp, 'city') ? true : undefined}
                  onChange={(e) => setShop({ ...shop, city: e.target.value })}
                />
                {show(sp, 'city') ? <FieldError>{sp.city}</FieldError> : null}
              </Field>
              <Field>
                <FieldLabel htmlFor="su-fb">{W.shop.facebook}</FieldLabel>
                <Input
                  id="su-fb"
                  inputMode="url"
                  className="h-11 text-base md:text-sm"
                  placeholder={W.shop.facebookPlaceholder}
                  value={shop.facebookPage}
                  maxLength={200}
                  onChange={(e) => setShop({ ...shop, facebookPage: e.target.value })}
                />
                <FieldDescription>{W.shop.facebookHelp}</FieldDescription>
              </Field>
              {needsPassword ? (
                <Field data-invalid={show(sp, 'password') ? true : undefined}>
                  <FieldLabel htmlFor="su-password">{W.shop.password}</FieldLabel>
                  <PasswordInput
                    id="su-password"
                    capsId="su-password-caps"
                    autoComplete="new-password"
                    value={shop.password}
                    maxLength={72}
                    aria-invalid={show(sp, 'password') ? true : undefined}
                    onChange={(e) => setShop({ ...shop, password: e.target.value })}
                  />
                  {show(sp, 'password') ? (
                    <FieldError>{sp.password}</FieldError>
                  ) : (
                    <FieldDescription>{W.shop.passwordHelp}</FieldDescription>
                  )}
                </Field>
              ) : null}
              <div className="flex gap-2">
                <AsyncButton
                  type="submit"
                  status={createAction.status}
                  busyLabel={W.shop.creating}
                  doneLabel={W.shop.create}
                  disabled={!online}
                  className="h-12 flex-1 text-base font-semibold"
                >
                  {online ? W.shop.create : W.offline}
                </AsyncButton>
              </div>
            </FieldGroup>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}
