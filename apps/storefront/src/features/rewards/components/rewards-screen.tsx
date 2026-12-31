'use client';

import { lazy, Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CalendarCheckIcon, PauseCircleIcon, RotateCwIcon, WifiOffIcon } from 'lucide-react';
import {
  imageSources,
  rewardState,
  stampProgress,
  variantAvailability,
  words,
} from '@smartapp/core';
import {
  useCelebratedReward,
  useHydrated,
  useMyAccount,
  useNow,
  useOnline,
  useSeenStamps,
} from '@smartapp/data';
import { CountUp } from '@smartapp/ui/compositions/count-up';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import {
  CircularProgress,
  CircularProgressIndicator,
  CircularProgressRange,
  CircularProgressTrack,
} from '@smartapp/ui/components/circular-progress';
import { Alert, AlertDescription, AlertTitle } from '@smartapp/ui/components/reui/alert';
import { Tabs, TabsContent, TabBar, TabBarItem } from '@smartapp/ui/compositions/tab-bar';
import { rewardReady } from '@smartapp/ui/compositions/celebrate';
import { StampCard, type StampCardProps } from '@smartapp/ui/compositions/stamp-card';
import { useShop } from '../../shell/components/shop-context';
import { capReached, rewardRound } from '../rewards-rules';
import { LoginLink } from './login-link';
import { RewardAction, RewardCard } from './reward-card';
import { RewardsSkeleton } from './rewards-skeleton';

// History and Member QR are tabs behind the card, and the QR maker is big, so both load after the page
// (decision R49).
const StampHistory = lazy(() =>
  import('./rewards-parts').then((m) => ({ default: m.StampHistory })),
);
// Only a shop with points shows it (T240).
const PointsRewards = lazy(() =>
  import('./points-rewards').then((m) => ({ default: m.PointsRewards })),
);
// Only while the shop has a voucher on (T241).
const MyVouchers = lazy(() => import('./my-vouchers').then((m) => ({ default: m.MyVouchers })));
// Only a shop with no stamp card shows it (T199).
const SukiInvite = lazy(() => import('./suki-invite').then((m) => ({ default: m.SukiInvite })));
const HowItWorks = lazy(() => import('./rewards-parts').then((m) => ({ default: m.HowItWorks })));
const MemberQr = lazy(() => import('./rewards-parts').then((m) => ({ default: m.MemberQr })));

const W = words.rewards;
const S = words.shop.stamps;
const TABS = ['card', 'history', 'qr'] as const;
type RewardsTab = (typeof TABS)[number];

function isTab(value: unknown): value is RewardsTab {
  return TABS.some((tab) => tab === value);
}

/**
 * The card on Rewards (T259): the one place for progress. Stamps since the last visit come down on their slots, the
 * count ticks up with them and the ring around the prize fills.
 */
function RewardsStampCard({
  seen,
  member,
  ...props
}: StampCardProps & { seen: number | null; member: boolean }) {
  // Read once, when the card shows: the page saves the new count right after.
  const [from] = useState(Math.min(seen ?? props.stamped, props.stamped));
  if (!member) return <StampCard {...props} />;
  return (
    <StampCard
      {...props}
      landFrom={from}
      count={
        <p className="mb-1 text-3xl leading-none font-extrabold">
          <CountUp value={props.stamped} from={from} />{' '}
          <span className="text-base font-semibold text-muted-foreground">
            {W.countOf(props.needed)}
          </span>
        </p>
      }
      prizeRing={
        <CircularProgress value={props.stamped} max={props.needed} size={76} thickness={5}>
          <CircularProgressIndicator>
            <CircularProgressTrack className="text-member/25" />
            <CircularProgressRange className="text-member" />
          </CircularProgressIndicator>
        </CircularProgress>
      }
    />
  );
}

/**
 * Rewards (T12): the stamp card in the member colour, the reward, stamp history and the member QR. Guests
 * see the card, the rule and Join; before a shop has a card, an honest invite to join (decision R25).
 */
export function RewardsScreen() {
  const { slug, shop } = useShop();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const now = useNow();
  const account = useMyAccount(slug);
  // Loading look until the page is awake, so it always matches the server's copy (T110).
  const hydrated = useHydrated();
  const member = account.data ?? null;
  const card = shop.storefront.stampCard;
  const kind = shop.storefront.info.kind;
  const { celebrated, remember } = useCelebratedReward(slug);
  const { seen, remember: rememberSeen } = useSeenStamps(slug);

  const needed = card.rule.stampsNeeded;
  const balance = member?.balance ?? 0;
  const progress = stampProgress(balance, needed);
  const freeItem = shop.catalog.items
    .find((i) => i.id === card.reward.itemId)
    ?.variants.find((v) => v.id === card.reward.variantId);
  const state = rewardState({
    card,
    member,
    freeItemAvailable: freeItem && now ? variantAvailability(freeItem, now) === 'available' : true,
  });
  const round = member ? rewardRound(member.history) : 0;
  const shouldCelebrate = state === 'ready' && member !== null && !celebrated(round);

  // Confetti once per reward (never under reduced motion: celebrate turns itself off).
  useEffect(() => {
    if (!shouldCelebrate) return;
    remember(round);
    void rewardReady();
  }, [shouldCelebrate, remember, round]);

  // The count only ticks up when it changed since the last visit.
  useEffect(() => {
    // A points shop saves its own, once its card shows.
    if (member && !card.points && seen !== balance) rememberSeen(balance);
  }, [card.points, member, seen, balance, rememberSeen]);

  if (card.status === 'off') {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6">
        <h1 id="rewards-title" className="text-2xl font-bold tracking-tight">
          {W.title}
        </h1>
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
          <SukiInvite
            slug={slug}
            shopName={shop.storefront.info.name}
            member={!hydrated || (account.isPending && online) ? undefined : member}
          />
        </Suspense>
      </div>
    );
  }

  if (!hydrated || (account.isPending && online)) return <RewardsSkeleton />;

  const rawTab = params.get('tab');
  const tab: RewardsTab = isTab(rawTab) ? rawTab : 'card';
  function setTab(next: RewardsTab) {
    const search = new URLSearchParams(params);
    search.set('tab', next);
    router.replace(`${pathname}?${search.toString()}`, { scroll: false });
  }

  const prize = {
    title: card.reward.title,
    photo: imageSources(card.reward.image),
    label: words.storefrontShell.home.stampCard.prize,
  };
  const ready = state === 'ready';
  const waiting = Boolean(member?.welcomeWaiting) && !ready && card.status === 'on';
  const how = (
    <Suspense fallback={<Skeleton className="h-36 w-full rounded-3xl" />}>
      <HowItWorks rule={card.rule} />
    </Suspense>
  );
  const stampCard = (
    <RewardsStampCard
      seen={member ? seen : null}
      member={member !== null}
      needed={needed}
      stamped={progress.filled}
      nextGlows={waiting}
      pending={member?.pendingStamps ?? 0}
      title={
        member
          ? ready
            ? words.storefrontShell.home.stampCard.readyTitle(card.reward.title)
            : waiting
              ? W.firstSlot
              : W.toGo(progress.left, card.reward.title)
          : words.storefrontShell.home.stampCard.guestTitle(needed, card.reward.title)
      }
      body={
        member
          ? member.pendingStamps > 0
            ? W.pendingLine(member.pendingStamps)
            : waiting
              ? words.storefrontShell.home.stampCard.waitingBody
              : null
          : words.storefrontShell.home.stampCard.guestBody(card.rule.welcomeStamps)
      }
      progressLabel={words.storefrontShell.home.stampCard.progress(progress.filled, needed)}
      prize={prize}
      ready={ready}
      readyLine={S.ready}
      action={
        member ? (
          ready ? (
            <RewardAction slug={slug} kind={kind} card={card} />
          ) : waiting ? (
            // T141: the welcome stamp waits for notifications; Get the app has the one tap.
            <Button
              id="welcome-waiting"
              nativeButton={false}
              render={<Link href={`/${slug}/app`} />}
              className="h-12 rounded-full text-base font-semibold"
            >
              {words.storefrontShell.home.stampCard.getStamp}
            </Button>
          ) : undefined
        ) : (
          <div className="flex flex-col gap-1">
            <Button
              id="rewards-join"
              nativeButton={false}
              render={<Link href={`/${slug}/join`} />}
              className="h-12 rounded-full bg-shop-10 text-base font-semibold text-shop-10-foreground hover:bg-shop-10-hover"
            >
              {W.join}
            </Button>
            <LoginLink slug={slug} />
          </div>
        )
      }
    />
  );

  const pointsPage = card.points ? (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
      <PointsRewards
        slug={slug}
        catalog={shop.catalog}
        card={card}
        points={card.points}
        member={member}
      />
    </Suspense>
  ) : null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6">
      <h1 id="rewards-title" className="text-2xl font-bold tracking-tight">
        {W.title}
      </h1>

      {!online ? (
        <Alert variant="info">
          <WifiOffIcon aria-hidden="true" />
          <AlertDescription>{W.offline}</AlertDescription>
        </Alert>
      ) : account.isError ? (
        <Alert variant="warning">
          <RotateCwIcon aria-hidden="true" />
          <AlertTitle>{W.errorTitle}</AlertTitle>
          <AlertDescription>
            <Button
              variant="outline"
              onClick={() => void account.refetch()}
              className="h-11 rounded-full px-4"
            >
              {W.tryAgain}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {card.status === 'paused' && !pointsPage ? (
        <Alert variant="warning">
          <PauseCircleIcon aria-hidden="true" />
          <AlertDescription>{S.paused}</AlertDescription>
        </Alert>
      ) : null}

      {pointsPage && !member ? (
        pointsPage
      ) : !member ? (
        <>
          {stampCard}
          {how}
          <RewardCard card={card} state="not_ready" account={null} />
        </>
      ) : (
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (isTab(value)) setTab(value);
          }}
          className="gap-4"
        >
          <TabBar look="pill" aria-label={W.sections} className="grid w-full grid-cols-3">
            <TabBarItem value="card">{W.card}</TabBarItem>
            <TabBarItem value="history">{W.history}</TabBarItem>
            <TabBarItem value="qr">{W.memberQr}</TabBarItem>
          </TabBar>

          <TabsContent value="card" className="flex flex-col gap-4">
            {pointsPage ?? (
              <>
                {stampCard}
                {how}
                {capReached(card.rule, member.history, now) ? (
                  <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
                    <CalendarCheckIcon aria-hidden="true" className="size-4" />
                    {S.capReached(card.rule)}
                  </p>
                ) : null}
                <RewardCard card={card} state={state} account={member} />
                {shop.storefront.vouchers ? (
                  <Suspense fallback={null}>
                    <MyVouchers slug={slug} />
                  </Suspense>
                ) : null}
              </>
            )}
          </TabsContent>

          <TabsContent value="history">
            <Suspense fallback={<Skeleton className="h-48 w-full rounded-3xl" />}>
              <StampHistory history={member.history} />
            </Suspense>
          </TabsContent>

          <TabsContent value="qr">
            <Suspense fallback={<Skeleton className="mx-auto size-64 rounded-3xl" />}>
              <MemberQr account={member} />
            </Suspense>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
