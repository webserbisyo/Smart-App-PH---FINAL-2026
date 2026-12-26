'use client';

import { words } from '@smartapp/core';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from '@smartapp/ui/components/field';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Button } from '@smartapp/ui/components/button';
import { Switch } from '@smartapp/ui/components/switch';
import { GiftIcon } from 'lucide-react';

export interface ReadyReward {
  kind: 'discount' | 'free_item';
  title: string;
  soldOutToday: boolean;
  missing: { itemId: string; name: string } | null;
}

interface CheckoutRewardProps {
  readyReward: ReadyReward;
  useReward: boolean;
  onUseRewardChange: (val: boolean) => void;
  onAddRewardItem: () => void;
}

/** The reward switch in a member-coloured card (c-switch-2), for a member with a reward ready. */
export function CheckoutReward({
  readyReward,
  useReward,
  onUseRewardChange,
  onAddRewardItem,
}: CheckoutRewardProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      <FieldLabel
        htmlFor="checkout-reward-switch"
        className="w-full cursor-pointer rounded-3xl bg-member-soft p-4 text-member-soft-foreground sm:p-5"
      >
        <Field orientation="horizontal" className="items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-member text-member-foreground">
            <GiftIcon aria-hidden="true" className="size-5" />
          </span>
          <FieldContent>
            <FieldTitle className="text-base">
              {words.checkout.rewardUse(readyReward.title)}
            </FieldTitle>
            <FieldDescription className="text-member-soft-foreground">
              {readyReward.soldOutToday
                ? words.checkout.rewardSoldOutToday
                : words.checkout.rewardHint}
            </FieldDescription>
          </FieldContent>
          <Switch
            id="checkout-reward-switch"
            checked={readyReward.soldOutToday ? false : useReward}
            disabled={readyReward.soldOutToday}
            onCheckedChange={onUseRewardChange}
          />
        </Field>
      </FieldLabel>
      {/* Part E: the reward is on but its free item is not in the basket yet. */}
      {useReward && !readyReward.soldOutToday && readyReward.missing ? (
        <Alert role="status">
          <GiftIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{words.checkout.rewardAddItem(readyReward.missing.name)}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 rounded-full px-4"
              onClick={onAddRewardItem}
            >
              {words.checkout.rewardAddItemButton}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
