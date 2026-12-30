import { BellRingIcon, CircleCheckIcon, SendIcon } from 'lucide-react';
import { ownerAppWords, ringWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { DeniedSteps } from '../denied-steps.js';
import { InstallGuideSteps } from '../install-guide.js';
import { useInstallGuide } from '../install.js';
import { useAlertSwitch } from '../use-alert-switch.js';
import type { useAlertsHere } from '../use-alerts-here.js';

const W = ringWords;

/** A manager's own phone rings when a cashier needs a yes (T246): turn it on, try it, turn it off. */
export function RingSheet({
  here,
  open,
  onOpenChange,
}: {
  here: ReturnType<typeof useAlertsHere>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const alerts = useAlertSwitch(here, {
    turnedOn: W.turnedOn,
    turnedOff: W.turnedOff,
    testSent: ownerAppWords.test.sent,
    sampleTitle: W.sampleTitle,
    sampleBody: W.sampleBody,
  });
  const guide = useInstallGuide();
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={W.title}
      header={
        <div className="flex items-start gap-3 px-4 pt-3 pb-4 md:pt-5 md:pr-14">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
          >
            <BellRingIcon className="size-5.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold">{W.title}</h2>
            <p className="text-sm text-muted-foreground">{W.line}</p>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4 px-4 pb-6">
        {here.state === 'needs_install' ? (
          <>
            <p className="font-bold">{W.iphone.title}</p>
            <section className="flex flex-col gap-3">
              <h3 className="text-sm font-bold">{W.iphone.first}</h3>
              <InstallGuideSteps guide={guide} />
            </section>
            <section className="flex flex-col gap-1">
              <h3 className="text-sm font-bold">{W.iphone.then}</h3>
              <p className="text-sm text-muted-foreground">{W.iphone.thenLine}</p>
            </section>
          </>
        ) : here.state === 'unsupported' ? (
          <p className="text-sm">{W.unsupported}</p>
        ) : here.state === 'denied' ? (
          <DeniedSteps />
        ) : here.on ? (
          <>
            <div role="status" className="flex items-start gap-3 rounded-xl bg-success-soft p-3.5">
              <CircleCheckIcon
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-success-text"
              />
              <div>
                <p className="font-bold text-success-text">{W.on}</p>
                <p className="text-sm text-muted-foreground">{W.onLine}</p>
              </div>
            </div>
            <Button
              className="h-12 gap-2 text-base font-bold"
              disabled={alerts.testing}
              onClick={() => void alerts.sendTest()}
            >
              <SendIcon aria-hidden="true" />
              {alerts.testing ? ownerAppWords.test.busy : W.test}
            </Button>
            {alerts.tested ? (
              <p className="text-sm text-muted-foreground">{ownerAppWords.test.sentHelp}</p>
            ) : null}
            <Button
              variant="outline"
              className="h-12 text-base font-bold"
              disabled={alerts.busy}
              onClick={() => void alerts.change(false)}
            >
              {W.turnOff}
            </Button>
          </>
        ) : (
          <>
            <Button
              className="h-12 gap-2 text-base font-bold"
              disabled={!here.known || alerts.busy}
              // The phone's Allow comes straight from this tap (T155).
              onClick={() => void alerts.change(true)}
            >
              <BellRingIcon aria-hidden="true" />
              {alerts.busy ? W.turningOn : W.turnOn}
            </Button>
            <p className="text-sm text-muted-foreground">{W.allow}</p>
          </>
        )}
        {alerts.failed ? (
          <p role="alert" className="text-sm font-medium text-destructive-text">
            {W.failed}
          </p>
        ) : null}
      </div>
    </ResponsiveSheet>
  );
}
