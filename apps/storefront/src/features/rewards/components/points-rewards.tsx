'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { GiftIcon, LockIcon } from 'lucide-react';
import {
  pointsShopWords,
  variantAvailability,
  type Catalog,
  type MemberAccount,
  type PointPrize,
  type PointsCard,
  type PublicStampCard,
} from '@smartapp/core';
import { useNow, useSeenStamps } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Progress } from '@smartapp/ui/components/progress';
import { usePrizePick } from '../use-prize-pick';
import { MyVouchers } from './my-vouchers';
import { PrizePhoto } from './prize-photo';
import { ShopPointsCard } from './shop-points-card';

const W = pointsShopWords;

function PrizeRow({
  prize,
  member,
  soldOut,
  onUse,
}: {
  prize: PointPrize;
  member: MemberAccount | null;
  soldOut: boolean;
  onUse: () => void;
}) {
  const have = member?.balance ?? 0;
  const ready = member !== null && have >= prize.points;
  return (
    <li className="flex items-center gap-4 rounded-3xl bg-card p-3 shadow-xs ring-1 ring-foreground/8">
      <PrizePhoto prize={prize} sizes="80px" className="size-20 rounded-2xl" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h3 className="leading-snug font-bold text-balance">{prize.title}</h3>
        {soldOut ? (
          <p className="text-sm text-muted-foreground">{W.soldOut}</p>
        ) : ready ? (
          <p className="text-sm font-semibold text-muted-foreground tabular-nums">
            {W.points(prize.points)}
          </p>
        ) : member ? (
          <>
            <Progress
              value={(have / prize.points) * 100}
              aria-label={W.of(have, prize.points)}
              className="progress-member"
            />
            <p className="text-sm text-muted-foreground tabular-nums">
              {W.short(prize.points - have)}
            </p>
          </>
        ) : (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
            <LockIcon aria-hidden="true" className="size-3.5" />
            {W.points(prize.points)}
          </p>
        )}
      </div>
      {ready && !soldOut ? (
        <Button
          onClick={onUse}
          aria-label={W.pickAria(prize.title)}
          className="h-11 shrink-0 rounded-full bg-member px-5 font-bold text-member-foreground hover:bg-member-hover"
        >
          <GiftIcon aria-hidden="true" />
          {W.use}
        </Button>
      ) : null}
    </li>
  );
}

/** Rewards in a shop that gives points (T240): the card, then every prize and how far it is. */
export function PointsRewards({
  slug,
  catalog,
  card,
  points,
  member,
}: {
  slug: string;
  catalog: Catalog;
  card: PublicStampCard;
  points: PointsCard;
  member: MemberAccount | null;
}) {
  const router = useRouter();
  const now = useNow();
  // Points since the last visit count up once (T259). Saved here, not in the screen: this part loads later.
  const { seen, remember } = useSeenStamps(slug);
  const balance = member?.balance;
  useEffect(() => {
    if (balance !== undefined && seen !== balance) remember(balance);
  }, [balance, seen, remember]);
  const pick = usePrizePick(slug);
  const soldOut = (prize: PointPrize) => {
    if (prize.kind !== 'free_item' || !now) return false;
    const item = catalog.items.find((i) => i.id === prize.itemId);
    const variant = item?.variants.find((v) => v.id === prize.variantId);
    return !variant || variantAvailability(variant, now) !== 'available';
  };
  return (
    <div className="flex flex-col gap-6">
      <ShopPointsCard
        slug={slug}
        card={card}
        points={points}
        member={member}
        place="rewards"
        countFrom={member ? (seen ?? member.balance) : undefined}
      />
      {member ? <MyVouchers slug={slug} /> : null}
      <section aria-labelledby="prizes-title" className="flex flex-col gap-3">
        <h2 id="prizes-title" className="text-lg font-bold">
          {W.prizes}
        </h2>
        <ul className="flex flex-col gap-3">
          {points.prizes.map((prize) => (
            <PrizeRow
              key={prize.id}
              prize={prize}
              member={member}
              soldOut={soldOut(prize)}
              onUse={() => {
                // Checkout starts with this prize picked.
                pick(prize.id);
                router.push(`/${slug}/menu`);
              }}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
