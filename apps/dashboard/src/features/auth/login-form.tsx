import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ApiErrorSchema,
  authWords,
  errorWords,
  LoginSchema,
  previewWords,
  signupWords,
  words,
  type LoginInput,
} from '@smartapp/core';
import { errorCodeOf, useSignIn, useTrialDays } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Alert, AlertDescription, AlertTitle } from '@smartapp/ui/components/reui/alert';
import { MailIcon, StoreIcon, UsersIcon } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@smartapp/ui/components/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { cn } from '@smartapp/ui/lib/utils';
import { writePreviewViewer } from '@/app/preview';
import { env } from '@/app/env';
import { LoginSideEnum, type LoginNextPath, type LoginSide } from '@/app/guards';
import { ownerAuth } from '@/app/data';
import { useOnlineStatus } from '@/app/use-online-status';
import { Tabs, TabsContent, TabBar, TabBarItem } from '@smartapp/ui/compositions/tab-bar';
import { PasswordInput } from './password-input.js';
import { TeamCodeForm } from './team-code-form.js';
import { clearSignupDraft, readSignupDraft } from './signup-draft.js';

/**
 * What a failed login says (rule 12: one answer for every wrong email or password). Only a wait, no connection or
 * our own fault get their own words, since none of them says whether the account exists.
 */
// Which side this phone used last (T255): a cashier's phone opens on Team, the owner's on Owner.
const SIDE_KEY = 'smartapp:login-side';
function lastSide(): LoginSide {
  try {
    return LoginSideEnum.catch('owner').parse(globalThis.localStorage?.getItem(SIDE_KEY));
  } catch {
    return 'owner';
  }
}
function keepSide(side: LoginSide): void {
  try {
    globalThis.localStorage?.setItem(SIDE_KEY, side);
  } catch {
    // Storage blocked: it opens on Owner next time.
  }
}

function loginErrorOf(err: unknown): string {
  const fromApi = errorCodeOf(err);
  const parsed = ApiErrorSchema.safeParse(err);
  const code = fromApi !== 'unknown' ? fromApi : parsed.success ? parsed.data.code : 'unknown';
  if (code === 'rate_limited' || code === 'offline' || code === 'unknown') return errorWords(code);
  return words.errors.invalidLogin;
}

export function LoginForm({
  className,
  next,
  side: asked,
  ...props
}: React.ComponentProps<'div'> & {
  next?: LoginNextPath | undefined;
  side?: LoginSide | undefined;
}) {
  // The free trial days from Super Admin › Setup (T261).
  const trialDays = useTrialDays();
  const navigate = useNavigate();
  const [side, setSide] = useState<LoginSide>(() => asked ?? lastSide());
  const isOnline = useOnlineStatus();
  const isOffline = !isOnline;
  const signIn = useSignIn(ownerAuth);
  const [formError, setFormError] = useState<string | null>(null);
  // A sign-up left on the code step (T135): an installed app reopens here, so it offers the way back.
  const [pending, setPending] = useState(() => {
    const draft = readSignupDraft();
    return draft?.at === 'code' ? draft : null;
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  async function onSubmit(data: LoginInput): Promise<void> {
    setFormError(null);
    try {
      await signIn.mutateAsync(data);
      await navigate({ to: next ?? '/' });
    } catch (err) {
      setFormError(loginErrorOf(err));
    }
  }

  const buttonText = isOffline
    ? words.auth.offline
    : isSubmitting
      ? words.auth.loggingIn
      : words.auth.loginButton;

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <Card className="elevation-sm">
        <Tabs
          value={side}
          onValueChange={(value) => {
            const next = LoginSideEnum.catch('owner').parse(value);
            setSide(next);
            keepSide(next);
          }}
          className="gap-6"
        >
          <CardContent>
            <TabBar aria-label={authWords.tabs.label} className="grid w-full grid-cols-2">
              <TabBarItem value="owner" className="gap-2 text-base md:text-sm">
                <StoreIcon aria-hidden="true" />
                {authWords.tabs.owner}
              </TabBarItem>
              <TabBarItem value="team" className="gap-2 text-base md:text-sm">
                <UsersIcon aria-hidden="true" />
                {authWords.tabs.team}
              </TabBarItem>
            </TabBar>
          </CardContent>
          <CardHeader>
            <CardTitle>
              <h1 className="text-xl font-bold">
                {side === 'team' ? authWords.team.title : authWords.welcome}
              </h1>
            </CardTitle>
            <CardDescription>
              {side === 'team' ? authWords.team.line : authWords.welcomeLine}
            </CardDescription>
          </CardHeader>
          <TabsContent value="team">
            <CardContent>
              <TeamCodeForm />
            </CardContent>
          </TabsContent>
          <TabsContent value="owner">
            <CardContent className="flex flex-col gap-6">
              {pending ? (
                <Alert>
                  <MailIcon aria-hidden="true" />
                  <AlertTitle>{signupWords.resume.title}</AlertTitle>
                  <AlertDescription className="flex flex-col gap-3">
                    <span className="break-words">{signupWords.resume.line(pending.email)}</span>
                    <span className="flex flex-wrap gap-2">
                      <Button className="h-11" nativeButton={false} render={<Link to="/signup" />}>
                        {signupWords.resume.action}
                      </Button>
                      <Button
                        variant="outline"
                        className="h-11"
                        onClick={() => {
                          clearSignupDraft();
                          setPending(null);
                        }}
                      >
                        {signupWords.resume.startOver}
                      </Button>
                    </span>
                  </AlertDescription>
                </Alert>
              ) : null}
              <form onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
                <FieldGroup>
                  {formError ? <FieldError>{formError}</FieldError> : null}
                  <Field data-invalid={Boolean(errors.email)}>
                    <FieldLabel htmlFor="email">{words.auth.emailLabel}</FieldLabel>
                    <Input
                      id="email"
                      type="email"
                      className="h-11 text-base md:text-sm"
                      autoComplete="email"
                      inputMode="email"
                      placeholder={words.auth.emailPlaceholder}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? 'email-error' : undefined}
                      {...register('email')}
                    />
                    {errors.email?.message ? (
                      <FieldError id="email-error">{errors.email.message}</FieldError>
                    ) : null}
                  </Field>
                  <Field data-invalid={Boolean(errors.password)}>
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor="password">{words.auth.passwordLabel}</FieldLabel>
                      <Link
                        to="/forgot"
                        className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {authWords.forgot}
                      </Link>
                    </div>
                    <PasswordInput
                      id="password"
                      capsId="password-caps"
                      autoComplete="current-password"
                      placeholder={words.auth.passwordPlaceholder}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'password-error' : undefined}
                      {...register('password')}
                    />
                    {errors.password?.message ? (
                      <FieldError id="password-error">{errors.password.message}</FieldError>
                    ) : null}
                  </Field>
                  <Field>
                    <Button
                      type="submit"
                      disabled={isSubmitting || isOffline}
                      className="h-12 w-full text-base font-semibold"
                    >
                      {buttonText}
                    </Button>
                    <FieldDescription className="text-center">
                      {authWords.newHere}{' '}
                      <Link
                        to="/signup"
                        className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
                      >
                        {authWords.startFree(trialDays)}
                      </Link>
                    </FieldDescription>
                  </Field>
                  {/* Sample sign-in (T100): development and preview builds on sample data only. */}
                  {(import.meta.env.DEV || import.meta.env.VITE_APP_ENV === 'preview') &&
                  env.VITE_DATA_SOURCE === 'mock' ? (
                    <Field>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                          writePreviewViewer('kanto-smash');
                          void navigate({ to: '/' });
                        }}
                      >
                        {previewWords.sampleSignIn}
                      </Button>
                      <FieldDescription className="text-center">
                        {previewWords.sampleSignInLine}
                      </FieldDescription>
                    </Field>
                  ) : null}
                </FieldGroup>
              </form>
            </CardContent>
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}
