'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { artPath, words, type OrderReceipt, type StampRule } from '@smartapp/core';
import { useMyAccount, useNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { capReached } from '../../rewards/rewards-rules';
import { receiptStamp } from '../receipt-rules';

/**
 * What this order does for the customer's stamp card: read from the member's own history (T199), so it says
 * "earned" only when a stamp was really given. A guest sees why to join.
 */
export function StampLine({
  slug,
  order,
  rule,
  completed,
}: {
  slug: string;
  order: OrderReceipt;
  rule: StampRule;
  completed: boolean;
}) {
  const { data: account, refetch } = useMyAccount(slug);
  const now = useNow();
  const W = words.receipt.stamps;

  // The stamp is given when the order is finished: ask for the card again at that moment (T199).
  useEffect(() => {
    if (completed) void refetch({ cancelRefetch: false });
  }, [completed, refetch]);

  if (account) {
    const stamp = receiptStamp(
      order.orderNo,
      completed,
      account.history,
      capReached(rule, account.history, now),
    );
    if (!stamp) return null;
    return (
      <div className="flex items-center gap-3 rounded-3xl bg-member-soft p-4 text-member-soft-foreground">
        <img
          src={artPath('gift')}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          className="size-10 shrink-0 object-contain"
        />
        <p className="text-sm font-semibold">
          {stamp === 'earned'
            ? W.earned
            : stamp === 'pending'
              ? W.pending
              : words.basket.capReached(rule)}
        </p>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-3xl bg-member-soft p-4 text-member-soft-foreground">
      <img
        src={artPath('gift')}
        alt=""
        width={48}
        height={48}
        loading="lazy"
        className="size-12 shrink-0 object-contain"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-base font-semibold">{W.joinTitle}</p>
        <p className="text-sm opacity-90">
          {order.totals.subtotal >= rule.minOrderTotal ? W.joinText : W.joinTextNext}
        </p>
      </div>
      <Button
        nativeButton={false}
        render={<Link href={`/${slug}/join`} />}
        className="h-11 shrink-0 rounded-full bg-shop-10 px-5 text-shop-10-foreground hover:bg-shop-10-hover"
      >
        {W.join}
      </Button>
    </div>
  );
}
