'use client';

import { lazy, Suspense, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { CheckIcon } from 'lucide-react';
import {
  allowWords,
  shopErrorWords,
  getAppWords,
  imageSources,
  shopNewsWords,
  welcomeStampOffered,
  type MemberAccount,
  type PublicStampCard,
  type ShopKind,
  pointsShopWords,
  vocab,
  words,
} from '@smartapp/core';
import { errorCodeOf, useClaimWelcomeStamp, useNewsChoice } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Skeleton } from '@smartapp/ui/components/skeleton';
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
import { stampLanded } from '@smartapp/ui/compositions/celebrate';
import { notify } from '@smartapp/ui/compositions/notify';
import { isIos } from '../install-rules';
import { useInstallGuide } from '../install-store';
import { askPhone, refreshPushState, usePushState } from '../push';
import { DeniedSteps } from './allow-first';
import { InstallGuide } from './install-guide';

// On its own, so Join and Get the app share it with Home and Rewards (JS budget).
const StampCard = lazy(() =>
  import('@smartapp/ui/compositions/stamp-card').then((m) => ({ default: m.StampCard })),
);
// Only a shop with points shows it (T240).
const ShopPointsCard = lazy(() =>
  import('../../rewards/components/shop-points-card').then((m) => ({ default: m.ShopPointsCard })),
);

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
 * app); elsewhere notifications come first and adding is optional. A guest sees adding first (T161). The
 * stamp lands when the server's welcome push reaches the phone. A member sees their card on top with the one next
 * button on it, so the stamp comes down right where they tapped (T259); the steps are below it. Without a welcome stamp (card Off, or already given) the same steps set up the app.
 */
export function GetAppSteps({
  slug,
  shopName,
  kind,
  account,
  card,
}: {
  slug: string;
  shopName: string;
  kind: ShopKind;
  account: MemberAccount | null;
  card: PublicStampCard;
}) {
  // The welcome points of a shop with points have their own words (T240).
  const G = card.points
    ? pointsShopWords.getApp
    : { ...W.notify, stampTitle: W.stampTitle, stampHelp: W.stampHelp, stampIn: W.stampIn };
  const guide = useInstallGuide();
  const iphone = useIphone();
  const push = usePushState();
  const claim = useClaimWelcomeStamp(slug);
  // A phone that already allowed notifications (the receipt, say) still needs shop news on (T158).
  const news = useNewsChoice(slug);
  const [earned, setEarned] = useState(false);
  // Stamps past this one came in while the card was open, so they come down on it.
  const [landFrom] = useState(account?.balance ?? 0);
  // The phone's yes is read once per render; this keeps it after the tap.
  const [turnedOn, setTurnedOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const guestStamp = welcomeStampOffered(card);
  const stampMode = earned || (account ? account.welcomeWaiting : guestStamp);
  const notifyDone =
    account !== null &&
    (stampMode
      ? earned || !account.welcomeWaiting
      : turnedOn || (push === 'granted' && (news.isPending || news.data?.news === true)));

  // One tap turns on order updates and shop news together (T155): the phone's own Allow comes straight from
  // this tap (iPhone needs the tap), with no note or tick box first. The line under the button says news is
  // in. Don't Allow shows the Settings steps instead.
  function turnOn() {
    setError(null);
    setAsking(true);
    void askPhone().then((answer) => {
      setAsking(false);
      if (answer === 'granted') claimStamp();
    });
  }

  function claimStamp() {
    claim.mutate(true, {
      onSuccess: (next) => {
        setTurnedOn(true);
        if (!stampMode) return;
        if (next.welcomeWaiting) return;
        setEarned(true);
        if (!onCard) notify({ title: G.stampIn, tone: 'success' });
        stampLanded(
          document.querySelector('[data-slot="stamp-card"] [role="img"]')?.children[landFrom] ??
            null,
        );
      },
      onError: (failure) => {
        refreshPushState();
        setError(shopErrorWords(errorCodeOf(failure)));
      },
    });
  }

  // A member's card carries the next step; a guest, or a shop with no card, only has the steps.
  const onCard = account !== null && card.status === 'on';
  // The button sits on the card when one tap is all that is left; the steps then only name it.
  const oneTap =
    onCard &&
    stampMode &&
    !earned &&
    (push === 'ask' || push === 'granted') &&
    !(iphone && guide !== 'installed');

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
    return turnOnButton();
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
  function turnOnButton(): ReactNode {
    return (
      <div className="flex flex-col gap-2">
        <AsyncButton
          id="get-app-notify"
          type="button"
          onClick={turnOn}
          aria-describedby="get-app-notify-line"
          status={asking || claim.isPending ? 'loading' : 'idle'}
          busyLabel={W.notify.busy}
          doneLabel={W.notify.turnOn}
          className="h-12 w-full rounded-full text-base font-semibold"
        >
          {stampMode ? (push === 'granted' ? G.getStamp : G.turnOnStamp) : W.notify.turnOn}
        </AsyncButton>
        {/* On the mint points card the line takes the card's own text colour. */}
        <p
          id="get-app-notify-line"
          className={oneTap && card.points ? 'text-sm' : 'text-sm text-muted-foreground'}
        >
          {push === 'ask' ? `${allowWords.phoneAsks} ` : null}
          {stampMode ? G.stampLine : W.notify.line}
        </p>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription role="alert">{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>
    );
  }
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
    hint: stampMode ? G.stampHint : W.notify.hint,
    done: notifyDone,
    optional: false,
    body: oneTap ? null : notifyBody(),
  };
  // A guest came to add the shop (the top bar's icon or the App QR, T161), so adding comes first; a member
  // keeps the welcome stamp order: iPhone adds before notifications, others turn on first.
  const steps = !account
    ? [add, join, notifyStep]
    : iphone
      ? [join, add, notifyStep]
      : [join, notifyStep, add];
  const current = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  const required = steps.filter((s) => !s.optional);
  const allSet = required.every((s) => s.done);

  const needed = card.rule.stampsNeeded;
  const stamps = Math.min(account?.balance ?? 0, needed);
  const left = needed - stamps;
  const waiting = stampMode && !earned;
  const cardAction: ReactNode = oneTap ? (
    turnOnButton()
  ) : waiting ? (
    <Button
      nativeButton={false}
      render={<a href="#get-app-steps" />}
      className="h-12 rounded-full text-base font-semibold"
    >
      {W.card.showSteps}
    </Button>
  ) : (
    <>
      <Button
        nativeButton={false}
        render={<Link href={`/${slug}/menu`} />}
        className="h-12 rounded-full text-base font-semibold"
      >
        {W.card.menu(vocab(kind).catalog)}
      </Button>
      <Button
        variant={card.points ? 'default' : 'outline'}
        nativeButton={false}
        render={<Link href={`/${slug}/rewards`} />}
        className={
          card.points
            ? 'h-12 rounded-full bg-card text-base text-card-foreground hover:bg-card/90'
            : 'h-12 rounded-full text-base'
        }
      >
        {card.points ? pointsShopWords.seeCard : W.card.seeCard}
      </Button>
    </>
  );

  return (
    <>
      {!onCard ? null : card.points ? (
        <Suspense fallback={<Skeleton className="h-56 w-full rounded-3xl" />}>
          <ShopPointsCard
            slug={slug}
            card={card}
            points={card.points}
            member={account}
            place="join"
            countFrom={account.balance}
            action={cardAction}
          />
        </Suspense>
      ) : (
        <Suspense fallback={<Skeleton className="h-56 w-full rounded-2xl" />}>
          <StampCard
            needed={needed}
            stamped={stamps}
            pending={account.pendingStamps}
            landFrom={landFrom}
            nextGlows={waiting}
            ready={account.rewardReady}
            title={
              waiting
                ? words.rewards.firstSlot
                : left === 0
                  ? words.storefrontShell.home.stampCard.readyTitle(card.reward.title)
                  : earned && stamps === 1
                    ? W.card.first(left, card.reward.title)
                    : words.rewards.toGo(left, card.reward.title)
            }
            body={
              !waiting
                ? null
                : oneTap
                  ? words.storefrontShell.home.stampCard.guestTitle(needed, card.reward.title)
                  : iphone && guide !== 'installed'
                    ? W.card.addFirst
                    : W.card.stepsFirst
            }
            progressLabel={words.storefrontShell.home.stampCard.progress(stamps, needed)}
            prize={{
              title: card.reward.title,
              photo: imageSources(card.reward.image),
              label: words.storefrontShell.home.stampCard.prize,
            }}
            action={cardAction}
          />
        </Suspense>
      )}
      <p role="status" className="sr-only">
        {earned && onCard ? G.stampIn : null}
      </p>
      <section
        id="get-app-steps"
        // Clear of the top bar when the card's button jumps here.
        aria-labelledby="get-app-steps-title"
        className="flex scroll-mt-20 flex-col gap-4 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 id="get-app-steps-title" className="text-lg font-semibold text-balance">
              {allSet ? W.allSet : stampMode ? G.stampTitle : W.plainTitle}
            </h2>
            <p className="text-sm text-muted-foreground">
              {allSet ? W.allSetBody : stampMode ? G.stampHelp : W.plainHelp}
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
      </section>
    </>
  );
}
