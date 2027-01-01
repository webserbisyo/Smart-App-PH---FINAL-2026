import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { CheckIcon, ConciergeBellIcon, ShoppingBagIcon, SmartphoneIcon } from 'lucide-react';
import {
  ApiErrorSchema,
  errorWords,
  normalisePhPhone,
  type OwnerOnboarding,
  signupWords,
  type ErrorCode,
  ShopKind,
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
  useShopLink,
  useSignUp,
  useVerifySignupCode,
} from '@smartapp/data';
import { Card, CardContent } from '@smartapp/ui/components/card';
import { Checkbox } from '@smartapp/ui/components/checkbox';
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
} from '@smartapp/ui/components/reui/stepper';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { rewardReady } from '@smartapp/ui/compositions/celebrate';
import { notify } from '@smartapp/ui/compositions/notify';
import { OtpResend } from '@smartapp/ui/compositions/otp-resend';
import { cn } from 'cn';
import { env } from '@/app/env';
import { useInstallGuide } from '@/app/install';
import { InstallGuideSteps, PhoneQr } from '@/app/install-guide';
import { newEventId, pixelTrack, readFbp, type Attribution } from '@/app/meta-pixel';
import { adapters, ownerAuth } from '@/app/data';
import { ShopLinkDialog } from '@/app/shop-link-dialog';
import { ShopLinkRow } from '@/app/shop-link-line';
import { useOnlineStatus } from '@/app/use-online-status';
import { clearSignupDraft, saveSignupDraft, signupDraftFor } from './signup-draft.js';

const W = signupWords;
// Asked again within a minute: the code from a moment ago still works, so the code step opens with Resend
// waiting this long (Supabase's 60 s between two codes).
const RESEND_WAIT_MS = 60_000;
const KIND_ICON: Record<ShopKind, React.ReactNode> = {
  food: <ConciergeBellIcon aria-hidden="true" className="size-10 text-primary" />,
  retail: <ShoppingBagIcon aria-hidden="true" className="size-10 text-primary" />,
};
const BOX = 'h-13 rounded-xl border-border-strong px-4 text-base font-medium md:text-base';
const BIG_BUTTON = 'h-14 w-full rounded-xl text-base font-bold';
const LINK = 'font-medium text-primary underline underline-offset-2';

type Step = 1 | 2 | 3;

interface Shop {
  shopName: string;
  kind: ShopKind;
}

interface You {
  email: string;
  phone: string;
  terms: boolean;
}

/** An error's code: from the API, or from the login library's own error shape. */
function codeOf(err: unknown): ErrorCode {
  const fromApi = errorCodeOf(err);
  if (fromApi !== 'unknown') return fromApi;
  const parsed = ApiErrorSchema.safeParse(err);
  return parsed.success ? parsed.data.code : 'unknown';
}

const lineOf = (code: ErrorCode): string =>
  code === 'offline' ? W.offline : code === 'unknown' ? W.error : errorWords(code);

function youProblems(you: You): Partial<Record<keyof You, string>> {
  const out: Partial<Record<keyof You, string>> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(you.email.trim())) out.email = W.you.emailBad;
  if (!normalisePhPhone(you.phone).ok) out.phone = W.you.phoneBad;
  if (!you.terms) out.terms = W.you.termsBad;
  return out;
}

const focusOn = (id: string) => document.getElementById(id)?.focus();

/**
 * The short sign-up form (decision T249; T89, T135 before it): 1 the shop's name and how it sells; 2 email and
 * mobile, saved as a lead and answered with a 6-digit email code; 3 the code, which signs the owner in and makes
 * the shop at once. The rest (name, city, password) waits on Home. Every step tells Meta through NestJS with the
 * same id the pixel used (T90). `finishing` is an owner signed in with no shop yet: only step 1 is left for them.
 */
export function SignupForm({
  attribution,
  onShopName,
  onSignedIn,
  finishing = null,
  className,
}: {
  attribution: Attribution;
  onShopName?: ((name: string) => void) | undefined;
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
  const sendAction = useAsyncAction();
  const openAction = useAsyncAction();
  // What they typed before a reload comes back; never another person's, when someone is signed in.
  const [saved] = React.useState(() => signupDraftFor(finishing?.email ?? null));
  const [step, setStep] = React.useState<Step>(
    finishing || !saved ? 1 : saved.at === 'code' ? 3 : 2,
  );
  const [tried, setTried] = React.useState(false);
  // Signed in: on arrival, or once the code is typed here.
  const [claims, setClaims] = React.useState<UserClaims | null>(finishing);
  const [shop, setShop] = React.useState<Shop>({
    shopName: saved?.shopName ?? '',
    // The landing page's retail buttons arrive with #retail.
    kind: saved?.kind ?? (window.location.hash === '#retail' ? 'retail' : 'food'),
  });
  const [you, setYou] = React.useState<You>({
    email: saved?.email ?? '',
    phone: saved?.phone ?? '',
    terms: saved?.at === 'code',
  });
  const [lead, setLead] = React.useState({
    id: saved?.leadId ?? null,
    sent: saved?.leadSent ?? false,
  });
  const [code, setCode] = React.useState('');
  const [codeError, setCodeError] = React.useState<string | null>(null);
  const [codeNote, setCodeNote] = React.useState<string | null>(null);
  const [resendAt, setResendAt] = React.useState<string | null>(saved?.resendAt ?? null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [emailTaken, setEmailTaken] = React.useState(false);
  const [made, setMade] = React.useState<OwnerOnboarding | null>(null);
  const [opening, setOpening] = React.useState(false);
  const busy = React.useRef(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const codeInput = React.useRef<HTMLInputElement>(null);

  const yp = youProblems(you);
  const show = (key: keyof You) => (tried ? yp[key] : undefined);
  const shopBad = shop.shopName.trim().length < 2;

  const pageUrl = () => window.location.href.split('#')[0] ?? window.location.href;
  const ids = () => ({ fbp: readFbp(), fbc: attribution.fbc, pageUrl: pageUrl() });
  const email = () => you.email.trim().toLowerCase();

  const keep = (now: Partial<Parameters<typeof saveSignupDraft>[0]>) =>
    saveSignupDraft({
      shopName: shop.shopName.trim(),
      kind: shop.kind,
      at: 'reach',
      email: email(),
      phone: you.phone,
      leadId: lead.id,
      leadSent: lead.sent,
      resendAt,
      ...now,
    });

  const goTo = (next: Step) => {
    setStep(next);
    setTried(false);
    setFormError(null);
    window.scrollTo({ top: 0 });
    // The code box takes the focus, so the phone offers the code; other steps read out their title.
    requestAnimationFrame(() => (next === 3 ? codeInput.current : heading.current)?.focus());
  };

  // A full page load leaves Meta's pixel behind on /signup (T118): it never sees the owner's pages.
  const openDashboard = () => {
    clearSignupDraft();
    window.location.assign('/');
  };

  // The shop, in one call. Failing sends a signed-in owner back to step 1, with everything still typed.
  const makeShop = async () => {
    const eventId = newEventId('CompleteRegistration');
    try {
      const onboarding = await register.mutateAsync({
        leadId: lead.id,
        shop: {
          shopName: shop.shopName.trim(),
          kind: shop.kind,
          city: '',
          facebookPage: null,
          brandColor: null,
        },
        eventId,
        ...ids(),
      });
      // Only once the shop is really made (review 12-14 #1): a failed try or a second tap counts nothing.
      // Same id as the server's copy, so Meta still counts it once.
      pixelTrack('CompleteRegistration', eventId);
      clearSignupDraft();
      setMade(onboarding);
      void rewardReady();
      window.scrollTo({ top: 0 });
      requestAnimationFrame(() => heading.current?.focus());
    } catch (err) {
      // A double tap or a second tab made the shop already: open it instead of an error.
      const c = codeOf(err);
      if (c === 'already_has_shop' || c === 'not_allowed') {
        openDashboard();
        return;
      }
      goTo(1);
      setFormError(lineOf(c));
    }
  };

  // Step 1: the shop. Signed in already: this is the last step.
  const onShop = async () => {
    setTried(true);
    if (shopBad) {
      focusOn('su-shop');
      return;
    }
    if (!claims) {
      keep({});
      goTo(2);
      return;
    }
    if (busy.current) return;
    busy.current = true;
    setFormError(null);
    await openAction.run(makeShop);
    busy.current = false;
  };

  // Step 2: the lead is saved first, so the founder can call someone who stops here; then the code goes out.
  const onYou = async () => {
    setTried(true);
    setFormError(null);
    const phone = normalisePhPhone(you.phone);
    if (Object.keys(yp).length > 0 || !phone.ok) {
      focusOn(yp.email ? 'su-email' : yp.phone ? 'su-phone' : 'su-terms');
      return;
    }
    const eventId = newEventId('Lead');
    setCodeNote(null);
    setEmailTaken(false);
    try {
      await sendAction.run(async () => {
        let now = lead;
        try {
          const res = await saveLead.mutateAsync({
            email: email(),
            phone: phone.e164,
            shopName: shop.shopName.trim(),
            shopKind: shop.kind,
            leadSent: lead.sent,
            termsVersion: PLATFORM_TERMS_VERSION,
            source: attribution.source,
            eventId,
            ...ids(),
          });
          now = { id: res.leadId, sent: true };
          setLead(now);
          // One Lead per person (T132, T249): Back then Send again, starting over or a corrected email adds none.
          if (res.isNew) pixelTrack('Lead', eventId);
        } catch (err) {
          // A lead that didn't save never stops a sign-up; no connection does, and an email that already
          // runs a shop is told to log in (T134 S2).
          const c = codeOf(err);
          if (c === 'offline' || c === 'email_taken') throw err;
        }
        let wait: string;
        try {
          wait = (await signUp.mutateAsync({ email: email() })).resendAt;
        } catch (err) {
          if (codeOf(err) !== 'rate_limited') throw err;
          // A code went out a moment ago (a second try, a reload): that one still works.
          wait = new Date(Date.now() + RESEND_WAIT_MS).toISOString();
          setCodeNote(W.code.alreadySent);
        }
        setResendAt(wait);
        keep({ at: 'code', leadId: now.id, leadSent: now.sent, resendAt: wait });
      });
      setCode('');
      setCodeError(null);
      goTo(3);
    } catch (err) {
      const c = codeOf(err);
      if (c === 'email_taken') {
        setEmailTaken(true);
        focusOn('su-email');
        return;
      }
      setFormError(lineOf(c));
    }
  };

  // Step 3: the code signs the owner in and the shop is made. An email that already runs a shop (or the Super
  // Admin, or a demo shop's login) goes to its dashboard instead.
  const checkCode = async (value: string) => {
    let who: UserClaims;
    try {
      who = await verify.mutateAsync({ email: email(), code: value });
    } catch (err) {
      const c = codeOf(err);
      setCodeError(c === 'invalid_code' || c === 'unknown' ? W.code.wrong : errorWords(c));
      requestAnimationFrame(() => codeInput.current?.focus());
      return;
    }
    if (who.isAdmin || who.demoOwner) {
      openDashboard();
      return;
    }
    if (await adapters.onboarding.getMyShop().catch(() => null)) {
      notify({ title: W.welcomeBack, tone: 'success' });
      openDashboard();
      return;
    }
    setClaims(who);
    onSignedIn?.(who.email);
    // A draft from the page before T249 has no shop in it: they type it now.
    if (shopBad) goTo(1);
    else await makeShop();
  };

  const onCode = async (value: string) => {
    setCodeError(null);
    if (!/^\d{6}$/.test(value)) {
      setCodeError(W.code.bad);
      codeInput.current?.focus();
      return;
    }
    // The last number and the button can both ask; the first one checks.
    if (busy.current) return;
    busy.current = true;
    setOpening(true);
    await checkCode(value);
    setOpening(false);
    busy.current = false;
  };

  if (made)
    return (
      <Frame className={className}>
        <Finish made={made} shop={shop.shopName.trim()} heading={heading} onOpen={openDashboard} />
      </Frame>
    );

  return (
    <Frame className={className}>
      <div className="flex flex-col gap-4">
        {claims ? null : (
          <Stepper value={step} indicators={{}} className="w-full">
            <StepperNav className="gap-1.5" aria-hidden="true">
              {([1, 2, 3] as const).map((n) => (
                <StepperItem key={n} step={n} completed={step > n} className="flex-1">
                  <StepperIndicator className="h-1.5 w-full rounded-full bg-muted">
                    {null}
                  </StepperIndicator>
                </StepperItem>
              ))}
            </StepperNav>
          </Stepper>
        )}
        <div className="flex flex-col gap-1.5">
          {claims ? null : (
            <p id="su-progress" className="sr-only">
              {W.progress(step)}
            </p>
          )}
          <h2
            ref={heading}
            tabIndex={-1}
            aria-describedby={claims ? undefined : 'su-progress'}
            className="text-2xl leading-tight font-extrabold tracking-tight text-foreground outline-none"
          >
            {step === 1 ? W.shop.title : step === 2 ? W.you.title : W.code.title}
          </h2>
          {step === 1 && claims ? (
            <p className="text-base text-muted-foreground">{W.shop.confirmed}</p>
          ) : null}
        </div>
      </div>

      {step === 1 ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void onShop();
          }}
        >
          <FieldGroup className="gap-5">
            {formError ? <FieldError>{formError}</FieldError> : null}
            <Field data-invalid={tried && shopBad ? true : undefined}>
              <FieldLabel htmlFor="su-shop" className="text-base font-bold">
                {W.shop.shopName}
              </FieldLabel>
              <Input
                id="su-shop"
                autoComplete="organization"
                className={BOX}
                placeholder={W.shop.shopNamePlaceholder}
                value={shop.shopName}
                maxLength={60}
                aria-invalid={tried && shopBad ? true : undefined}
                aria-describedby={tried && shopBad ? 'su-shop-error' : undefined}
                onChange={(e) => {
                  setShop({ ...shop, shopName: e.target.value });
                  onShopName?.(e.target.value);
                }}
              />
              {tried && shopBad ? (
                <FieldError id="su-shop-error">{W.shop.shopNameBad}</FieldError>
              ) : null}
            </Field>
            <Field>
              <FieldLabel id="su-kind-label" className="text-base font-bold">
                {W.shop.kind}
              </FieldLabel>
              <ToggleGroup
                aria-labelledby="su-kind-label"
                value={[shop.kind]}
                onValueChange={(value) => {
                  const next = ShopKind.find((k) => k === value[0]);
                  if (next) setShop({ ...shop, kind: next });
                }}
                className="grid w-full grid-cols-2 items-stretch gap-2.5"
              >
                {ShopKind.map((k) => (
                  <ToggleGroupItem
                    key={k}
                    value={k}
                    className="h-auto flex-col gap-1 rounded-2xl border-2 border-border-strong px-2 py-4 whitespace-normal aria-pressed:border-primary aria-pressed:bg-primary-soft"
                  >
                    {KIND_ICON[k]}
                    <span className="mt-1.5 text-base leading-snug font-bold text-foreground">
                      {W.shop.pick[k].title}
                    </span>{' '}
                    <span className="text-sm leading-snug font-normal text-muted-foreground">
                      {W.shop.pick[k].line}
                    </span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription aria-live="polite">{W.shop.says[shop.kind]}</FieldDescription>
            </Field>
            {claims ? (
              <AsyncButton
                type="submit"
                status={openAction.status}
                busyLabel={W.shop.creating}
                doneLabel={W.shop.create}
                disabled={!online}
                className={BIG_BUTTON}
              >
                {online ? W.shop.create : W.offline}
              </AsyncButton>
            ) : (
              <Button type="submit" className={BIG_BUTTON}>
                {W.shop.next}
              </Button>
            )}
          </FieldGroup>
        </form>
      ) : null}

      {step === 2 ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void onYou();
          }}
        >
          <FieldGroup className="gap-5">
            {formError ? <FieldError>{formError}</FieldError> : null}
            <Field data-invalid={show('email') || emailTaken ? true : undefined}>
              <FieldLabel htmlFor="su-email" className="text-base font-bold">
                {W.you.email}
              </FieldLabel>
              <Input
                id="su-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="off"
                className={BOX}
                placeholder={W.you.emailPlaceholder}
                value={you.email}
                maxLength={254}
                aria-invalid={show('email') || emailTaken ? true : undefined}
                aria-describedby={show('email') || emailTaken ? 'su-email-error' : undefined}
                onChange={(e) => {
                  setEmailTaken(false);
                  setYou({ ...you, email: e.target.value });
                }}
              />
              {emailTaken ? (
                <FieldError id="su-email-error">
                  {W.emailTaken}{' '}
                  <Link to="/login" className="underline underline-offset-4">
                    {W.logIn}
                  </Link>
                </FieldError>
              ) : show('email') ? (
                <FieldError id="su-email-error">{yp.email}</FieldError>
              ) : null}
            </Field>
            <Field data-invalid={show('phone') ? true : undefined}>
              <FieldLabel htmlFor="su-phone" className="text-base font-bold">
                {W.you.phone}
              </FieldLabel>
              <MaskInput
                id="su-phone"
                mask={{
                  pattern: '#### ### ####',
                  transform: (val) => val.replace(/\D/g, ''),
                  validate: (val) => normalisePhPhone(val).ok,
                }}
                inputMode="numeric"
                autoComplete="tel-national"
                className={BOX}
                placeholder={W.you.phonePlaceholder}
                value={you.phone}
                aria-invalid={show('phone') ? true : undefined}
                aria-describedby={show('phone') ? 'su-phone-error' : undefined}
                onValueChange={(_, unmasked) => setYou({ ...you, phone: unmasked })}
              />
              {show('phone') ? <FieldError id="su-phone-error">{yp.phone}</FieldError> : null}
            </Field>
            <Field
              orientation="horizontal"
              data-invalid={show('terms') ? true : undefined}
              className="items-start"
            >
              <Checkbox
                id="su-terms"
                checked={you.terms}
                onCheckedChange={(checked) => setYou({ ...you, terms: checked === true })}
                aria-invalid={show('terms') ? true : undefined}
                aria-describedby={show('terms') ? 'su-terms-error' : undefined}
                className="size-6 border-border-strong [&_svg]:size-4"
              />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="su-terms" className="text-base font-normal">
                  <span>
                    {W.you.termsStart}{' '}
                    <a
                      href={`${env.VITE_STOREFRONT_URL}${PLATFORM_TERMS_PATH}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LINK}
                    >
                      {W.you.termsLink}
                      <span className="sr-only"> {W.you.opensNewTab}</span>
                    </a>{' '}
                    {W.you.termsAnd}{' '}
                    <a
                      href={`${env.VITE_STOREFRONT_URL}${PLATFORM_PRIVACY_PATH}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LINK}
                    >
                      {W.you.privacyLink}
                      <span className="sr-only"> {W.you.opensNewTab}</span>
                    </a>
                    {W.you.termsEnd}
                  </span>
                </FieldLabel>
                {show('terms') ? <FieldError id="su-terms-error">{yp.terms}</FieldError> : null}
              </div>
            </Field>
            <div className="flex flex-col gap-2">
              <AsyncButton
                type="submit"
                status={sendAction.status}
                busyLabel={W.you.nexting}
                doneLabel={W.you.next}
                disabled={!online}
                className={BIG_BUTTON}
              >
                {online ? W.you.next : W.offline}
              </AsyncButton>
              <p className="text-xs text-muted-foreground">{W.privacyLine}</p>
              <BackButton
                disabled={sendAction.busy}
                onClick={() => {
                  keep({});
                  goTo(1);
                }}
              >
                {W.back}
              </BackButton>
            </div>
          </FieldGroup>
        </form>
      ) : null}

      {step === 3 ? (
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
            sentLine={
              <span className="text-base">
                {W.code.sentTo} <strong className="break-words">{you.email.trim()}</strong>
              </span>
            }
            hint={W.code.hint}
            resendAt={resendAt}
            resending={resend.isPending}
            onResend={() => {
              void resend
                .mutateAsync({ email: email() })
                .then((res) => {
                  setResendAt(res.resendAt);
                  setCodeNote(null);
                  keep({ at: 'code', resendAt: res.resendAt });
                  notify({ title: W.code.resent, tone: 'success' });
                })
                .catch((err: unknown) => notify({ title: errorWords(codeOf(err)), tone: 'error' }));
            }}
            resendLabel={W.code.resend}
            resendInLabel={W.code.resendIn}
            error={codeError}
            disabled={opening}
            inputRef={codeInput}
          />
          <div className="flex flex-col gap-2">
            <AsyncButton
              status={opening ? 'loading' : 'idle'}
              busyLabel={W.shop.creating}
              doneLabel={W.shop.create}
              disabled={!online}
              className={BIG_BUTTON}
              onClick={() => void onCode(code)}
            >
              {online ? W.shop.create : W.offline}
            </AsyncButton>
            <BackButton
              disabled={opening}
              onClick={() => {
                keep({});
                goTo(2);
              }}
            >
              {W.code.wrongEmail}
            </BackButton>
          </div>
        </div>
      ) : null}
    </Frame>
  );
}

function Frame({
  className,
  children,
}: {
  className?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn('rounded-3xl py-6 elevation-lg', className)}>
      <CardContent className="flex flex-col gap-5 px-5 sm:px-6">{children}</CardContent>
    </Card>
  );
}

function BackButton(
  props: Pick<React.ComponentProps<'button'>, 'onClick' | 'disabled' | 'children'>,
) {
  return (
    <Button
      type="button"
      variant="link"
      className="h-11 self-center text-base font-semibold text-foreground underline underline-offset-4"
      {...props}
    />
  );
}

/** The shop is made (T249): what is left for later, and the way in. A name or password we have is not asked. */
function Finish({
  made,
  shop,
  heading,
  onOpen,
}: {
  made: OwnerOnboarding;
  shop: string;
  heading: React.Ref<HTMLHeadingElement>;
  onOpen: () => void;
}) {
  const D = W.done;
  // Their link, changed here before anything is shared or printed (T263).
  const link = useShopLink();
  const [linkOpen, setLinkOpen] = React.useState(false);
  const has = (step: 'name' | 'password') => made.ownerSteps.some((s) => s.step === step && s.done);
  const rows = [
    D.rows.menu,
    D.rows.look,
    D.rows.city,
    ...(has('name') ? [] : [D.rows.name]),
    ...(has('password') ? [] : [D.rows.password]),
  ];
  return (
    <>
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-18 items-center justify-center rounded-full bg-success text-success-foreground">
          <CheckIcon className="size-9" strokeWidth={3} aria-hidden="true" />
        </span>
        <h2
          ref={heading}
          tabIndex={-1}
          className="max-w-full text-2xl leading-tight font-extrabold tracking-tight break-words text-foreground outline-none"
        >
          {D.title(shop)}
        </h2>
        <p className="text-base text-muted-foreground">{D.line}</p>
      </div>
      <ul className="divide-y divide-border border-y border-border text-base">
        {rows.map((row) => (
          <li key={row.title} className="flex items-center justify-between gap-3 py-3">
            <span className="font-bold text-foreground">{row.title}</span>
            <span className="text-right text-sm text-muted-foreground">{row.line}</span>
          </li>
        ))}
      </ul>
      {link.data ? <ShopLinkRow slug={link.data.slug} onChange={() => setLinkOpen(true)} /> : null}
      <AppStep />
      <Button className={BIG_BUTTON} onClick={onOpen}>
        {D.open}
      </Button>
      {/* The hook's answer changes with the save, so the row above shows the new link at once. */}
      <ShopLinkDialog open={linkOpen} onOpenChange={setLinkOpen} onChanged={() => undefined} />
    </>
  );
}

/** The app on this phone, or a QR to the phone (T255). Not shown inside the app itself. */
function AppStep() {
  const guide = useInstallGuide();
  const A = W.done.app;
  if (guide === 'installed') return null;
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
        >
          <SmartphoneIcon className="size-6" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-base font-bold text-foreground">{A.title}</h3>
          <p className="text-sm text-muted-foreground">{A.line}</p>
        </div>
      </div>
      {guide === 'desktop' ? (
        <PhoneQr />
      ) : (
        <>
          <InstallGuideSteps guide={guide} />
          <p className="text-sm text-muted-foreground">{A.then}</p>
        </>
      )}
      <p className="text-sm text-muted-foreground">{A.skip}</p>
    </section>
  );
}
