'use client';

import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { CheckIcon } from 'lucide-react';
import {
  errorWords,
  getAppWords,
  shopNewsWords,
  type MemberAccount,
  type PublicStampCard,
} from '@smartapp/core';
import { errorCodeOf, useClaimWelcomeStamp } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
} from '@smartapp/ui/components/reui/stepper';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import { stampBurst } from '@smartapp/ui/compositions/celebrate';
import { notify } from '@smartapp/ui/compositions/notify';
import { isIos } from '../install-rules';
import { useInstallGuide } from '../install-store';
import { useAllowFirst, refreshPushState, usePushState } from '../push';
import { AllowNote, DeniedSteps } from './allow-first';
import { InstallGuide } from './install-guide';

const W = getAppWords;

type StepId = 'join' | 'add' | 'notify';

interface Step {
  id: StepId;
  title: string;
  hint: string;
  done: boolean;
  optional: boolean;
  body: ReactNode;
}

function noSubscribe() {
  return () => {};
}

function useIphone(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => isIos(navigator.userAgent),
    () => false,
  );
}

/**
 * The welcome stamp steps (T141): Join, add to the home screen and turn on notifications, with the right
 * install steps for this phone. On iPhone adding comes first (Apple only allows notifications in the Home Screen
 * app); elsewhere notifications come first and adding is optional. The stamp lands when the server's welcome
 * push reaches the phone. Without a welcome stamp (card Off, or already given) the same steps set up the app.
 */
export function GetAppSteps({
  slug,
  shopName,
  account,
  card,
}: {
  slug: string;
  shopName: string;
  account: MemberAccount | null;
  card: PublicStampCard;
}) {
  const guide = useInstallGuide();
  const iphone = useIphone();
  const push = usePushState();
  const claim = useClaimWelcomeStamp(slug);
  const [earned, setEarned] = useState(false);
  // The phone's yes is read once per render; this keeps it after the tap.
  const [turnedOn, setTurnedOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The Shop news tick (T145): always unticked until the customer ticks it; the welcome stamp needs it.
  const [news, setNews] = useState(false);
  const newsId = useId();
  const newsBox = useRef<HTMLButtonElement>(null);
  const allowFirst = useAllowFirst();

  const guestStamp = card.status === 'on' && card.rule.welcomeStamps > 0;
  const stampMode = earned || (account ? account.welcomeWaiting : guestStamp);
  const notifyDone =
    account !== null &&
    (stampMode ? earned || !account.welcomeWaiting : turnedOn || push === 'granted');

  async function turnOn() {
    setError(null);
    // Asked here first, so the phone's Allow question only comes once the tick is there.
    if (stampMode && !news) {
      setError(errorWords('welcome_needs_news'));
      newsBox.current?.focus();
      return;
    }
    // Our note first, then the phone's question (T149). Don't Allow shows the Settings steps instead.
    const answer = await allowFirst.ask();
    if (answer !== 'granted') return;
    claim.mutate(news, {
      onSuccess: (next) => {
        setTurnedOn(true);
        if (!stampMode) return;
        if (next.welcomeWaiting) return;
        setEarned(true);
        notify({ title: W.stampIn, tone: 'success' });
        const tile = document.querySelector('[data-slot="stamp-card"] [role="img"]');
        const box = tile?.getBoundingClientRect();
        void stampBurst(
          box
            ? { x: (box.left + 24) / window.innerWidth, y: (box.top + 24) / window.innerHeight }
            : { x: 0.5, y: 0.4 },
        );
      },
      onError: (failure) => {
        refreshPushState();
        setError(errorWords(errorCodeOf(failure)));
      },
    });
  }

  function notifyBody(): ReactNode {
    if (push === 'needs_install') {
      return <p className="text-sm text-muted-foreground">{W.notify.openApp(shopName)}</p>;
    }
    if (push === 'unsupported') {
      return guide === 'in_app' ? (
        <InstallGuide guide="in_app" shopName={shopName} />
      ) : (
        <p className="text-sm text-muted-foreground">{shopNewsWords.unsupportedHelp}</p>
      );
    }
    if (push === 'denied') return <DeniedSteps shopName={shopName} />;
    return (
      <div className="flex flex-col gap-3">
        <Field orientation="horizontal" className="items-start gap-3">
          <Checkbox
            id={newsId}
            ref={newsBox}
            checked={news}
            disabled={claim.isPending}
            onCheckedChange={(next) => {
              setNews(next);
              if (next) setError(null);
            }}
            aria-describedby={`${newsId}-help`}
            aria-invalid={error !== null && stampMode && !news}
            className="mt-0.5 size-5 border-muted-foreground"
          />
          <FieldContent>
            <FieldLabel htmlFor={newsId} className="text-base font-medium">
              {stampMode ? W.notify.newsStamp : W.notify.newsPlain}
            </FieldLabel>
            <FieldDescription id={`${newsId}-help`}>
              {stampMode ? W.notify.newsStampHelp : W.notify.newsPlainHelp}
            </FieldDescription>
          </FieldContent>
        </Field>
        <AsyncButton
          id="get-app-notify"
          type="button"
          onClick={() => void turnOn()}
          status={claim.isPending ? 'loading' : 'idle'}
          busyLabel={W.notify.busy}
          doneLabel={W.notify.turnOn}
          className="h-12 w-full rounded-full text-base font-semibold sm:w-auto sm:self-start sm:px-6"
        >
          {push === 'granted' && stampMode ? W.notify.getStamp : W.notify.turnOn}
        </AsyncButton>
        {allowFirst.prompt ? <AllowNote shopName={shopName} {...allowFirst.prompt} /> : null}
        {error ? (
          <Alert variant="destructive">
            <AlertDescription role="alert">{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>
    );
  }

  const join: Step = {
    id: 'join',
    title: account ? W.join.done : W.join.title,
    hint: W.join.hint,
    done: account !== null,
    optional: false,
    body: (
      <Button
        nativeButton={false}
        render={<Link href={`/${slug}/join`} />}
        className="h-12 w-full rounded-full text-base font-semibold sm:w-auto sm:self-start sm:px-6"
      >
        {W.join.action}
      </Button>
    ),
  };
  const add: Step = {
    id: 'add',
    title: guide === 'installed' ? W.add.done : W.add.title,
    hint: iphone ? W.add.iphoneHint : W.add.hint,
    done: guide === 'installed',
    optional: !iphone,
    body: <InstallGuide guide={guide} shopName={shopName} />,
  };
  const notifyStep: Step = {
    id: 'notify',
    title: notifyDone ? W.notify.done : W.notify.title,
    hint: stampMode ? W.notify.stampHint : W.notify.hint,
    done: notifyDone,
    optional: false,
    body: notifyBody(),
  };
  const steps = iphone ? [join, add, notifyStep] : [join, notifyStep, add];
  const current = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  const required = steps.filter((s) => !s.optional);
  const allSet = required.every((s) => s.done);

  return (
    <section
      id="get-app-steps"
      aria-labelledby="get-app-steps-title"
      className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="get-app-steps-title" className="text-lg font-semibold text-balance">
            {stampMode ? W.stampTitle : W.plainTitle}
          </h2>
          <p className="text-sm text-muted-foreground">
            {allSet ? W.allSetBody : stampMode ? W.stampHelp : W.plainHelp}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-sm font-medium tabular">
          {W.progress(doneCount, steps.length)}
        </span>
      </div>

      <Stepper
        value={current === -1 ? steps.length + 1 : current + 1}
        orientation="vertical"
        role="group"
        aria-label={W.stepsLabel}
        indicators={{ completed: <CheckIcon aria-hidden="true" className="size-4" /> }}
      >
        <StepperNav>
          {steps.map((step, index) => {
            // The install steps stay open until done, so an iPhone can add the shop before joining.
            const open = !step.done && (index === current || step.id === 'add');
            return (
              <StepperItem
                key={step.id}
                step={index + 1}
                completed={step.done}
                className="relative items-start"
              >
                <div className="flex w-full items-start gap-3 pb-6 group-last/step:pb-0">
                  <StepperIndicator
                    className={`size-8 rounded-full text-sm font-semibold ${
                      step.done
                        ? 'bg-success-soft text-success-text'
                        : index === current
                          ? 'bg-shop-10 text-shop-10-foreground'
                          : 'bg-muted text-foreground'
                    }`}
                  >
                    {index + 1}
                  </StepperIndicator>
                  <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1">
                    <div className="flex flex-col">
                      <StepperTitle className="flex flex-wrap items-center gap-2 text-base font-semibold">
                        {step.title}
                        {step.optional && !step.done ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                            {W.optional}
                          </span>
                        ) : null}
                      </StepperTitle>
                      {step.done ? null : (
                        <StepperDescription className="text-sm text-muted-foreground">
                          {step.hint}
                        </StepperDescription>
                      )}
                    </div>
                    {open ? step.body : null}
                  </div>
                </div>
                {index < steps.length - 1 ? (
                  <StepperSeparator className="absolute top-9 left-4 m-0 h-full-less-8 w-px -translate-x-1/2 bg-border" />
                ) : null}
              </StepperItem>
            );
          })}
        </StepperNav>
      </Stepper>

      {allSet ? (
        <p className="flex items-center gap-2 font-semibold text-success-text">
          <CheckIcon aria-hidden="true" className="size-5" />
          {W.allSet}
        </p>
      ) : null}
    </section>
  );
}
