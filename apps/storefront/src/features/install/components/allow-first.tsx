'use client';

import { useSyncExternalStore } from 'react';
import { allowWords } from '@smartapp/core';
import { deniedGuide, type DeniedGuide } from '../push';

const W = allowWords;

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
