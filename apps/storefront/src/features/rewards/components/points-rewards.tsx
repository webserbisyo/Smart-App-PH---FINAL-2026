'use client';

import Link from 'next/link';
import { GiftIcon, LockIcon, TicketPercentIcon } from 'lucide-react';
import { imageSources, type Catalog, type MemberAccount } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Progress } from '@smartapp/ui/components/progress';
import { PointsCard } from '@smartapp/ui/compositions/points-card';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { VoucherTicket } from '@smartapp/ui/compositions/voucher-ticket';
import { PESOS_A_POINT, PROTO_VOUCHERS, protoPrizes, type ProtoPrize } from '../proto';
import { LoginLink } from './login-link';

export function ProtoPointsCard({
  slug,
  catalog,
  points,
  member,
  pending = 0,
  home = false,
}: {
  slug: string;
  catalog: Catalog;
  points: number;
  member: boolean;
  pending?: number;
  home?: boolean;
}) {
  const prizes = protoPrizes(catalog);
  const next = prizes.find((p) => p.points > points);
  const best = [...prizes].reverse().find((p) => p.points <= points);
  const first = prizes[0];
  return (
    <PointsCard
      points={member ? points : 0}
      pending={pending}
      pointsLabel="points"
      pendingLabel={`+${pending} on the way`}
      prizes={prizes}
      ready={member && best !== undefined}
      progressLabel={`${points} points`}
      title={
        !member
          ? `${first?.name ?? 'A prize'} from ${first?.points ?? 0} points`
          : best
            ? `${best.name} is ready`
            : next
              ? `${next.points - points} more for ${next.name}`
              : ''
      }
      body={
        !member
          ? `Every ₱${PESOS_A_POINT} you order is 1 point. Join free.`
          : best && next
            ? `Or save up: ${next.points - points} more for ${next.name}`
            : `Every ₱${PESOS_A_POINT} you order is 1 point`
      }
      action={
        !member ? (
          <div className="flex flex-col gap-1">
            <Button
              nativeButton={false}
              render={<Link href={`/${slug}/join`} />}
              className="h-12 rounded-full bg-shop-10 text-base font-semibold text-shop-10-foreground hover:bg-shop-10-hover"
            >
              Join and start earning
            </Button>
            {home ? null : <LoginLink slug={slug} />}
          </div>
        ) : home ? (
          <Button
            nativeButton={false}
            render={<Link href={`/${slug}/rewards`} />}
            className="h-11 rounded-full bg-card text-card-foreground hover:bg-card/90"
          >
            See prizes
          </Button>
        ) : undefined
      }
    />
  );
}

function PrizeRow({
  slug,
  prize,
  points,
  member,
}: {
  slug: string;
  prize: ProtoPrize;
  points: number;
  member: boolean;
}) {
  const ready = member && points >= prize.points;
  return (
    <li className="flex items-center gap-4 rounded-3xl bg-card p-3 shadow-xs ring-1 ring-foreground/8">
      {prize.photo ? (
        <ShopImage
          src={imageSources(prize.photo)}
          alt=""
          ratio="1:1"
          sizes="80px"
          className="size-20 shrink-0 rounded-2xl"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-member-soft text-member-text"
        >
          <TicketPercentIcon className="size-9" />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h3 className="leading-snug font-bold text-balance">{prize.name}</h3>
        {ready ? (
          <p className="text-sm font-semibold text-muted-foreground tabular-nums">
            {prize.points} points
          </p>
        ) : member ? (
          <>
            <Progress
              value={(points / prize.points) * 100}
              aria-label={`${points} of ${prize.points} points`}
              className="progress-member"
            />
            <p className="text-sm text-muted-foreground tabular-nums">
              {prize.points - points} more points
            </p>
          </>
        ) : (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
            <LockIcon aria-hidden="true" className="size-3.5" />
            {prize.points} points
          </p>
        )}
      </div>
      {ready ? (
        <Button
          nativeButton={false}
          render={<Link href={`/${slug}/menu`} />}
          className="h-11 shrink-0 rounded-full bg-member px-5 font-bold text-member-foreground hover:bg-member-hover"
        >
          <GiftIcon aria-hidden="true" />
          Use
        </Button>
      ) : null}
    </li>
  );
}

/** Rewards for a points shop: the card, every prize, then the member's vouchers. */
export function PointsRewards({
  slug,
  catalog,
  points,
  account,
}: {
  slug: string;
  catalog: Catalog;
  points: number;
  account: MemberAccount | null;
}) {
  const member = account !== null;
  return (
    <div className="flex flex-col gap-6">
      <ProtoPointsCard
        slug={slug}
        catalog={catalog}
        points={points}
        member={member}
        pending={member ? 7 : 0}
      />
      <section aria-labelledby="prizes-title" className="flex flex-col gap-3">
        <h2 id="prizes-title" className="text-lg font-bold">
          Prizes
        </h2>
        <ul className="flex flex-col gap-3">
          {protoPrizes(catalog).map((p) => (
            <PrizeRow key={p.id} slug={slug} prize={p} points={points} member={member} />
          ))}
        </ul>
      </section>
      {member ? (
        <section aria-labelledby="vouchers-title" className="flex flex-col gap-3">
          <h2 id="vouchers-title" className="text-lg font-bold">
            Your vouchers
          </h2>
          <ul className="flex flex-col gap-3">
            {PROTO_VOUCHERS.map((v) => (
              <li key={v.code}>
                <VoucherTicket {...v} />
              </li>
            ))}
          </ul>
          <p className="px-1 text-sm text-muted-foreground">Pick one at checkout.</p>
        </section>
      ) : null}
    </div>
  );
}
