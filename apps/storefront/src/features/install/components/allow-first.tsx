'use client';

import { useSyncExternalStore } from 'react';
import { allowWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { deniedGuide, type DeniedGuide } from '../push';

const W = allowWords;

/**
 * Our note before the phone's question (T149), in place of the switch while `useAllowFirst` waits: phones
 * never ask again after Don't Allow. Continue asks on that same tap (iPhone needs the tap); Not now asks
 * nothing.
 */
export function AllowNote({
  shopName,
  onAllow,
  onLater,
}: {
  shopName: string;
  onAllow: () => void;
  onLater: () => void;
}) {
  return (
    <div
      role="group"
      aria-labelledby="allow-note-title"
      className="flex flex-col gap-3 rounded-xl bg-shop-10-soft p-3 text-shop-10-soft-foreground"
    >
      <p id="allow-note-title" className="font-semibold">
        {W.allowTitle}
      </p>
      <p className="text-sm">{W.allowBody(shopName)}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          autoFocus
          onClick={onAllow}
          className="h-11 flex-1 rounded-full bg-shop-10 text-shop-10-foreground hover:bg-shop-10-hover sm:flex-none sm:px-6"
        >
          {W.allowGo}
        </Button>
        <Button
          variant="outline"
          onClick={onLater}
          className="h-11 flex-1 rounded-full sm:flex-none sm:px-6"
        >
          {W.allowLater}
        </Button>
      </div>
    </div>
  );
}

function noSubscribe() {
  return () => {};
}

/**
 * After Don't Allow (T149): the steps for this phone. The page reads the phone again when the customer comes
 * back, so the switch returns by itself once they allow it.
 */
export function DeniedSteps({ shopName }: { shopName: string }) {
  const guide = useSyncExternalStore<DeniedGuide>(noSubscribe, deniedGuide, () => 'computer');
  const steps =
    guide === 'iphone'
      ? W.steps.iphone(shopName)
      : guide === 'android'
        ? W.steps.android
        : W.steps.computer;
  return (
    <div role="status" className="flex flex-col gap-2 rounded-xl bg-muted p-3 text-sm">
      <p className="font-medium">{W.deniedTitle}</p>
      <ol className="flex list-decimal flex-col gap-1 pl-5">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {guide === 'iphone' ? (
        <p className="text-muted-foreground">{W.iphoneElse(shopName)}</p>
      ) : null}
    </div>
  );
}
