'use client';

import { useState } from 'react';
import { CheckCircle2Icon, ChevronRightIcon, GiftIcon } from 'lucide-react';
import {
  pointsFor,
  pointsShopWords,
  words,
  type Item,
  type PointPrize,
  type PointsCard,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from '@smartapp/ui/lib/utils';
import { PrizePhoto } from '../../rewards/components/prize-photo';
import { freeItemOf } from '../checkout-rules';

const W = pointsShopWords;

export interface CheckoutPrizesProps {
  points: PointsCard;
  balance: number;
  items: readonly Item[];
  now: string | Date;
  value: PointPrize | null;
  // The free item of the picked prize, while it is not in the basket.
  missing: string | null;
  onChange: (prize: PointPrize | null) => void;
  onAddItem: () => void;
}

interface PrizeChoice {
  prize: PointPrize;
  soldOut: boolean;
}

/** The prizes this member has enough points for. */
export const prizesFor = ({
  points,
  balance,
  items,
  now,
}: Pick<CheckoutPrizesProps, 'points' | 'balance' | 'items' | 'now'>): PrizeChoice[] =>
  points.prizes
    .filter((p) => p.points <= balance)
    .map((prize) => ({
      prize,
      soldOut: prize.kind === 'free_item' && freeItemOf(prize, items, now) === null,
    }));

/** One prize to a row; tapping the picked one takes it off. */
export function PrizePicks({
  prizes,
  balance,
  value,
  onPick,
}: {
  prizes: readonly PrizeChoice[];
  balance: number;
  value: PointPrize | null;
  onPick: (prize: PointPrize | null) => void;
}) {
  return (
    <ul className="flex flex-col gap-2.5">
      {prizes.map(({ prize, soldOut }) => {
        const on = value?.id === prize.id;
        return (
          <li key={prize.id}>
            <button
              type="button"
              disabled={soldOut}
              aria-pressed={on}
              onClick={() => {
                onPick(on ? null : prize);
              }}
              className={cn(
                'flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                on && 'border-member bg-member-soft',
              )}
            >
              <PrizePhoto
                prize={prize}
                sizes="56px"
                className={cn('size-14 rounded-xl', soldOut && 'opacity-60')}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{prize.title}</span>
                <span className="text-sm text-muted-foreground">
                  {soldOut ? W.soldOut : W.pick.uses(prize.points, balance)}
                </span>
              </span>
              {on ? (
                <CheckCircle2Icon aria-hidden="true" className="size-6 shrink-0 text-member-text" />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The member's prizes in one card: tap it, then pick one for this order (T240). */
export function CheckoutPrizes({
  points,
  balance,
  items,
  now,
  value,
  missing,
  onChange,
  onAddItem,
}: CheckoutPrizesProps) {
  const [open, setOpen] = useState(false);
  const prizes = prizesFor({ points, balance, items, now });
  const usable = prizes.filter((p) => !p.soldOut).length;
  if (prizes.length === 0) return null;
  return (
    <div className="flex w-full flex-col gap-2">
      <button
        type="button"
        id="checkout-prizes"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex min-h-18 w-full items-center gap-3 rounded-3xl bg-member-soft p-4 text-left text-member-soft-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-member text-member-foreground">
          {value ? (
            <CheckCircle2Icon aria-hidden="true" className="size-6" />
          ) : (
            <GiftIcon aria-hidden="true" className="size-5" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-bold">{value ? value.title : W.pick.title}</span>
          <span className="text-sm">
            {value ? W.pick.uses(value.points, balance) : W.pick.count(usable)}
          </span>
        </span>
        {value ? (
          <span className="text-sm font-bold underline underline-offset-4">{W.pick.change}</span>
        ) : (
          <ChevronRightIcon aria-hidden="true" className="size-5" />
        )}
      </button>
      {missing ? (
        <Alert role="status">
          <GiftIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{words.checkout.rewardAddItem(missing)}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 rounded-full px-4"
              onClick={onAddItem}
            >
              {words.checkout.rewardAddItemButton}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={W.pick.title}
        description={W.pick.ask}
        scroll
      >
        <div className="flex flex-col gap-4">
          <PrizePicks
            prizes={prizes}
            balance={balance}
            value={value}
            onPick={(prize) => {
              onChange(prize);
              setOpen(false);
            }}
          />
          {value ? (
            <ResponsiveDialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-12 w-full rounded-full font-bold"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                {W.pick.none}
              </Button>
            </ResponsiveDialogFooter>
          ) : null}
        </div>
      </ResponsiveDialog>
    </div>
  );
}

/** Under the total: what this order earns. */
export function CheckoutEarns({ points, paid }: { points: PointsCard; paid: number }) {
  const earns = pointsFor(points, paid);
  if (earns === 0) return null;
  return (
    <p className="rounded-xl bg-member-soft px-3 py-2 font-semibold text-member-text">
      {W.earn(earns)}
    </p>
  );
}
