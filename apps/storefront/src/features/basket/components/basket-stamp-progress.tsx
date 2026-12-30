'use client';

import { CheckIcon, CoinsIcon, StampIcon } from 'lucide-react';
import type { PublicStampCard } from '@smartapp/core';
import { useMyAccount, useNow } from '@smartapp/data';
import { Progress } from '@smartapp/ui/components/progress';
import { earnedInPeriod } from '../../rewards/rewards-rules';
import { PESOS_A_POINT, useProtoPoints } from '../../rewards/proto';
import { useShop } from '../../shell/components/shop-context';
import { stampProgressDecision } from '../basket-rules';

export interface BasketStampProgressProps {
  stampCard: PublicStampCard;
  subtotal: number;
}

/**
 * What this order does for the stamp card, right under the basket's title: a filled stamp when it earns
 * one, or how far it still is with a bar.
 */
export function BasketStampProgress({ stampCard, subtotal }: BasketStampProgressProps) {
  const { slug } = useShop();
  const history = useMyAccount(slug).data?.history ?? [];
  const now = useNow();
  const earned = earnedInPeriod(stampCard.rule, history, now);
  const decision = stampProgressDecision(stampCard, subtotal, earned);
  const proto = useProtoPoints();
  if (proto !== null) {
    const n = Math.floor(subtotal / 100 / PESOS_A_POINT);
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-xl bg-member-soft px-3 py-2 text-sm font-semibold text-member-text"
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-member text-member-foreground"
        >
          <CoinsIcon className="size-4" />
        </span>
        This order gives you {n} points
      </div>
    );
  }
  if (!decision) return null;

  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-xl bg-member-soft px-3 py-2 text-sm font-semibold text-member-text"
    >
      <span
        aria-hidden="true"
        className={`relative flex size-8 shrink-0 items-center justify-center rounded-full ${
          decision.earns
            ? 'bg-member text-member-foreground'
            : 'border-2 border-dashed border-member'
        }`}
      >
        {decision.earns ? <CheckIcon className="size-4" /> : <StampIcon className="size-4" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        {decision.text}
        {decision.progress !== null && !decision.earns ? (
          <Progress
            value={Math.round(decision.progress * 100)}
            aria-label={decision.text}
            className="progress-member"
          />
        ) : null}
      </span>
    </div>
  );
}
