'use client';

import Link from 'next/link';
import { CoinsIcon } from 'lucide-react';
import {
  pointsShopWords,
  type MemberAccount,
  type PointsCard,
  type PublicStampCard,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { everyText, ShopPointsCard } from './shop-points-card';

const W = pointsShopWords;

/** Why to join, above the boxes (T240). */
export function PointsPerk({ card, points }: { card: PublicStampCard; points: PointsCard }) {
  return (
    <>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-member text-member-foreground">
        <CoinsIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="font-semibold">{W.joinPerk(everyText(points))}</p>
        <p className="text-sm">
          {W.welcome(card.rule.welcomeStamps * points.perStamp, points.prizes[0]?.title ?? '')}
        </p>
      </div>
    </>
  );
}

/** Joined: how many points they have and their card. */
export function PointsJoined({
  slug,
  card,
  points,
  member,
}: {
  slug: string;
  card: PublicStampCard;
  points: PointsCard;
  member: MemberAccount;
}) {
  return (
    <>
      <p className="text-muted-foreground">
        {member.welcomeWaiting ? W.doneWaiting : W.doneBody(member.balance)}
      </p>
      <ShopPointsCard
        slug={slug}
        card={card}
        points={points}
        member={member}
        place="join"
        action={
          <Button
            nativeButton={false}
            render={<Link href={`/${slug}/rewards`} />}
            className="h-12 rounded-full bg-card text-base text-card-foreground hover:bg-card/90"
          >
            {W.seeCard}
          </Button>
        }
      />
    </>
  );
}
