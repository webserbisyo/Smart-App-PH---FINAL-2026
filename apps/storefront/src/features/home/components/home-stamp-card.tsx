'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { imageSources, words } from '@smartapp/core';
import { useMyAccount } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { ClientOnly } from '@smartapp/ui/components/client-only';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { StampCard } from '@smartapp/ui/compositions/stamp-card';
import { useShop } from '../../shell/components/shop-context';

// Only a shop with points shows it (T240, JS budget).
const ShopPointsCard = dynamic(
  () => import('../../rewards/components/shop-points-card').then((m) => m.ShopPointsCard),
  { ssr: false, loading: () => <HomeStampCardSkeleton /> },
);

export interface HomeStampCardProps {
  slug: string;
}

const W = words.storefrontShell.home.stampCard;

// Guests see the real grid and Join; members their progress; a ready prize shines with Claim.
function HomeStampCardContent({ slug }: HomeStampCardProps) {
  // The fresh card, not the copy the server drew: an owner who just changed over sees it at once.
  const { stampCard } = useShop().shop.storefront;
  const account = useMyAccount(slug).data;
  const { status, rule, reward } = stampCard;
  if (status === 'off') return null;
  if (stampCard.points)
    return (
      <ShopPointsCard
        slug={slug}
        card={stampCard}
        points={stampCard.points}
        member={account ?? null}
        place="home"
      />
    );

  const needed = rule.stampsNeeded;
  const stamped = Math.min(account?.balance ?? 0, needed);
  const pending = account?.pendingStamps ?? 0;
  // Paused stops new stamps only; a ready reward still shines (M1).
  const ready = Boolean(account?.rewardReady);
  const href = account || status === 'paused' ? `/${slug}/rewards` : `/${slug}/join`;
  const prize = { title: reward.title, photo: imageSources(reward.image), label: W.prize };

  let title: string = W.guestTitle(needed, reward.title);
  let body: string | null = W.guestBody(rule.welcomeStamps);
  let action: string = W.join;
  if (ready) {
    title = W.readyTitle(reward.title);
    body = null;
    action = W.claim;
  } else if (status === 'paused') {
    title = W.pausedTitle;
    body = W.pausedBody;
    action = W.view;
  } else if (account) {
    title = W.memberTitle(Math.max(0, needed - stamped));
    body = pending > 0 ? W.pending(pending) : reward.title;
    action = W.view;
  }
  // T141: joined, but the welcome stamp waits for notifications; Get the app has the steps.
  const waiting = Boolean(account?.welcomeWaiting) && !ready && status === 'on';
  if (waiting) {
    title = words.rewards.firstSlot;
    body = W.waitingBody;
    action = W.getStamp;
  }

  return (
    <StampCard
      needed={needed}
      stamped={stamped}
      pending={pending}
      nextGlows={waiting}
      title={title}
      body={body}
      progressLabel={W.progress(stamped, needed)}
      prize={prize}
      ready={ready}
      readyLine={words.storefrontShell.home.rewards.ready}
      action={
        <Button
          size="lg"
          variant={account && !ready && !waiting ? 'outline' : 'default'}
          className="h-11 rounded-full"
          nativeButton={false}
          render={<Link href={waiting ? `/${slug}/app` : href} />}
        >
          {action}
        </Button>
      }
    />
  );
}

function HomeStampCardSkeleton() {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4">
      <div className="flex gap-3">
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="size-16 rounded-xl" />
      </div>
      <div className="grid grid-cols-5 justify-items-center gap-2">
        {Array.from({ length: 10 }, (_, i) => (
          <Skeleton key={i} className="size-12 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-11 w-full rounded-lg" />
    </div>
  );
}

export function HomeStampCard(props: HomeStampCardProps) {
  return (
    <ClientOnly fallback={<HomeStampCardSkeleton />}>
      <HomeStampCardContent {...props} />
    </ClientOnly>
  );
}
