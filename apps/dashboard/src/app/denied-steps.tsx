import { useSyncExternalStore } from 'react';
import { ownerAppWords } from '@smartapp/core';
import { deniedGuide, type DeniedGuide } from './device-alerts.js';

const W = ownerAppWords.denied;

function noSubscribe() {
  return () => {};
}

/** After Don't Allow (T149, T153): the steps for this device; the page checks again when the person returns. */
export function DeniedSteps() {
  const guide = useSyncExternalStore<DeniedGuide>(noSubscribe, deniedGuide, () => 'computer');
  const steps = guide === 'iphone' ? W.iphone : guide === 'android' ? W.android : W.computer;
  return (
    <div role="status" className="flex flex-col gap-2 rounded-lg bg-muted p-3 text-sm">
      <p className="font-medium">{W.title}</p>
      <ol className="flex list-decimal flex-col gap-1 pl-5">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {guide === 'iphone' ? <p className="text-muted-foreground">{W.iphoneElse}</p> : null}
    </div>
  );
}
