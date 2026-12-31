'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  formatPeso,
  nextPrize,
  pointsShopWords,
  type MemberAccount,
  type PointsCard as Points,
  type PublicStampCard,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { CountUp } from '@smartapp/ui/compositions/count-up';
import { PointsCard } from '@smartapp/ui/compositions/points-card';
import { LoginLink } from './login-link';

const W = pointsShopWords;

/** "₱50": what 1 point costs. */
export function everyText(points: Pick<Points, 'pesosPerPoint'>): string {
  return formatPeso(points.pesosPerPoint * 100);
}

export interface ShopPointsCardProps {
  slug: string;
  card: PublicStampCard;
  points: Points;
  member: MemberAccount | null;
  // Home shows the way to the prizes, Rewards has them right under the card, Join has its own button.
  place: 'home' | 'rewards' | 'join';
  action?: ReactNode;
  // The points seen last time: the number counts up from there (T259). Left out, it just shows.
  countFrom?: number | undefined;
}

/** The points card with the customer's own numbers (T240): a guest reads how it works and joins. */
export function ShopPointsCard({
  slug,
  card,
  points,
  member,
  place,
  action,
  countFrom,
}: ShopPointsCardProps) {
  const have = member?.balance ?? 0;
  // Read once, when the card shows: Rewards saves the new number right after.
  const [from] = useState(countFrom === undefined ? undefined : Math.min(countFrom, have));
  const next = nextPrize(points, have);
  const best = points.prizes.filter((p) => p.points <= have).at(-1);
  const first = points.prizes[0];
  const paused = card.status === 'paused';
  const waiting = Boolean(member?.welcomeWaiting) && !best && !paused;
  const left = next ? next.points - have : 0;

  let title: string = next ? W.more(left, next.title) : W.all;
  let body: string = W.rule(everyText(points));
  if (paused && !best) {
    title = W.pausedTitle;
    body = W.paused;
  } else if (!member) {
    title = first ? W.guestTitle(first.title, first.points) : W.all;
    body = W.guestBody(everyText(points), card.rule.welcomeStamps * points.perStamp);
  } else if (best) {
    title = next ? W.ready(best.title) : W.all;
    body = next ? W.saveUp(left, next.title) : W.rule(everyText(points));
  } else if (waiting) {
    title = W.waitingTitle;
    body = W.waitingBody;
  }

  const button =
    action ??
    (waiting ? (
      <Button
        nativeButton={false}
        render={<Link href={`/${slug}/app`} />}
        className="h-11 rounded-full bg-card text-card-foreground hover:bg-card/90"
      >
        {W.getPoints}
      </Button>
    ) : !member && !paused ? (
      <div className="flex flex-col gap-1">
        <Button
          id={place === 'rewards' ? 'rewards-join' : undefined}
          nativeButton={false}
          render={<Link href={`/${slug}/join`} />}
          className="h-12 rounded-full bg-shop-10 text-base font-semibold text-shop-10-foreground hover:bg-shop-10-hover"
        >
          {W.join}
        </Button>
        {place === 'rewards' ? <LoginLink slug={slug} /> : null}
      </div>
    ) : place === 'home' ? (
      <Button
        nativeButton={false}
        render={<Link href={`/${slug}/rewards`} />}
        className="h-11 rounded-full bg-card text-card-foreground hover:bg-card/90"
      >
        {W.seePrizes}
      </Button>
    ) : undefined);

  return (
    <PointsCard
      points={have}
      count={from === undefined ? undefined : <CountUp value={have} from={from} />}
      pending={member?.pendingStamps ?? 0}
      pointsLabel={W.unit(have)}
      pendingLabel={W.pending(member?.pendingStamps ?? 0)}
      prizes={points.prizes}
      ready={best !== undefined}
      progressLabel={W.points(have)}
      title={title}
      body={body}
      action={button}
    />
  );
}
