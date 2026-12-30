import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { BellRingIcon, CheckIcon, SendIcon } from 'lucide-react';
import { ownerAppWords, settingsWords } from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
} from '@smartapp/ui/components/reui/stepper';
import { cn } from 'cn';
import { DeniedSteps } from '@/app/denied-steps';
import { isIosDevice, isPhoneDevice, useInstallGuide } from '@/app/install';
import { InstallGuideSteps, PhoneQr } from '@/app/install-guide';
import { useAlertSwitch } from '@/app/use-alert-switch';
import { useAlertsHere } from '@/app/use-alerts-here';
import { SettingsCard, SwitchRow } from './settings-ui.js';

const W = ownerAppWords;
const S = settingsWords.notifications;

function noSubscribe() {
  return () => {};
}

interface Step {
  id: 'add' | 'on' | 'test';
  title: string;
  hint: string;
  done: boolean;
  optional: boolean;
  body: ReactNode;
}

/**
 * Order alerts on this phone or computer (launch phase 5 Q2, guided in T153): add Smart App to the Home Screen
 * (needed on iPhone, optional elsewhere), turn alerts on (the phone asks straight away, T155), then a test
 * alert. Computers also get a QR to set up the phone. The email switches below stay as they are.
 */
export function DeviceAlertsCard() {
  const here = useAlertsHere();
  const guide = useInstallGuide();
  const phone = useSyncExternalStore(noSubscribe, isPhoneDevice, () => false);
  const iphone = useSyncExternalStore(noSubscribe, isIosDevice, () => false);
  const [showSteps, setShowSteps] = useState(false);
  const { busy, failed, tested, testing, change, sendTest } = useAlertSwitch(here, {
    turnedOn: S.deviceTurnedOn,
    turnedOff: S.deviceTurnedOff,
    testSent: W.test.sent,
    sampleTitle: W.test.sampleTitle,
    sampleBody: W.test.sampleBody,
  });

  const installed = guide === 'installed';
  const on = here.on;

  const switchLine =
    here.state === 'needs_install'
      ? W.turnOn.needsAdd
      : here.state === 'unsupported'
        ? W.turnOn.unsupported
        : failed
          ? S.deviceFailed
          : undefined;

  const steps: Step[] = [];
  // Computers skip the Home Screen step: alerts work in the browser there, and the phone QR comes next.
  if (phone) {
    steps.push({
      id: 'add',
      title: installed ? W.add.done : W.add.title,
      hint: iphone ? W.add.iphoneHint : W.add.hint,
      done: installed,
      optional: !iphone,
      body: iphone ? (
        <div className="flex flex-col gap-3">
          <InstallGuideSteps guide={guide} />
          <p className="text-sm font-medium">{W.add.openApp}</p>
        </div>
      ) : guide === 'prompt' || showSteps ? (
        <InstallGuideSteps guide={guide} />
      ) : (
        <Button variant="outline" className="h-11 self-start" onClick={() => setShowSteps(true)}>
          {W.add.show}
        </Button>
      ),
    });
  }
  steps.push({
    id: 'on',
    title: on ? W.turnOn.done : W.turnOn.title,
    hint: W.turnOn.help,
    done: on,
    optional: false,
    body: (
      <div className="flex flex-col gap-3">
        <SwitchRow
          id="notify-device"
          icon={<BellRingIcon />}
          label={W.turnOn.label}
          help={switchLine}
          checked={on}
          disabled={here.state !== 'ready' || busy || here.key.isPending || here.alerts.isFetching}
          // The phone's Allow comes straight from this tap (T155: no note first; the hint above says
          // to choose Allow).
          onCheckedChange={(next) => void change(next)}
        />
        {here.state === 'denied' ? <DeniedSteps /> : null}
      </div>
    ),
  });
  steps.push({
    id: 'test',
    title: W.test.title,
    hint: W.test.hint,
    done: tested,
    optional: false,
    body: (
      <div className="flex flex-col gap-2">
        <Button
          variant={on ? 'default' : 'outline'}
          className="h-11 gap-2 self-start px-5"
          disabled={!on || testing}
          onClick={() => void sendTest()}
        >
          <SendIcon aria-hidden="true" />
          {testing ? W.test.busy : W.test.action}
        </Button>
        {tested ? <p className="text-sm text-muted-foreground">{W.test.sentHelp}</p> : null}
      </div>
    ),
  });

  const doneCount = steps.filter((s) => s.done).length;
  const current = steps.findIndex((s) => !s.done && !s.optional);

  return (
    <>
      <SettingsCard
        title={phone ? W.titlePhone : W.titleComputer}
        description={W.intro}
        action={
          <Badge variant="secondary" className="tabular-nums">
            {W.progress(doneCount, steps.length)}
          </Badge>
        }
      >
        <Stepper
          value={0}
          orientation="vertical"
          role="group"
          aria-label={W.stepsLabel}
          indicators={{ completed: <CheckIcon aria-label={W.doneAria} className="size-4" /> }}
        >
          <StepperNav>
            {steps.map((step, index) => (
              <StepperItem
                key={step.id}
                step={index + 1}
                completed={step.done}
                className="relative items-start"
              >
                <div className="flex w-full items-start gap-3 pb-6 group-last/step:pb-0">
                  <StepperIndicator
                    className={cn(
                      'size-8 rounded-full text-sm font-semibold',
                      // Done steps take the stepper's own completed look (primary with a check).
                      index === current && !step.done
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-foreground',
                    )}
                  >
                    {index + 1}
                  </StepperIndicator>
                  <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1">
                    <div className="flex flex-col gap-0.5">
                      <StepperTitle className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {step.title}
                        {step.optional && !step.done ? (
                          <Badge variant="outline">{W.optional}</Badge>
                        ) : null}
                      </StepperTitle>
                      {step.done && step.id !== 'test' ? null : (
                        <StepperDescription className="text-sm text-muted-foreground">
                          {step.hint}
                        </StepperDescription>
                      )}
                    </div>
                    {/* The switch and the test stay reachable once done (turn off, test again). */}
                    {!step.done || step.id !== 'add' ? step.body : null}
                  </div>
                </div>
                {index < steps.length - 1 ? (
                  <StepperSeparator className="absolute top-9 left-4 m-0 h-full-less-8 w-px -translate-x-1/2 bg-border" />
                ) : null}
              </StepperItem>
            ))}
          </StepperNav>
        </Stepper>
      </SettingsCard>
      {phone ? null : (
        <SettingsCard title={W.phone.title}>
          <PhoneQr />
        </SettingsCard>
      )}
    </>
  );
}
