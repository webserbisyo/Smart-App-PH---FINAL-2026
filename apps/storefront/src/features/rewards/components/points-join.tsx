'use client';

import { CoinsIcon } from 'lucide-react';
import {
  pointsShopWords,
  type MemberAccount,
  type PointsCard,
  type PublicStampCard,
} from '@smartapp/core';
import { everyText } from './shop-points-card';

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

/** Joined: the line above the points card. */
export function PointsJoined({ member }: { member: MemberAccount }) {
  return member.welcomeWaiting ? W.doneWaiting : W.doneBody(member.balance);
}
