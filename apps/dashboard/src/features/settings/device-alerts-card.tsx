import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { BellRingIcon, CheckIcon, SendIcon } from 'lucide-react';
import { errorWords, ownerAppWords, settingsWords } from '@smartapp/core';
import { errorCodeOf, useSetDeviceAlerts, useTestDeviceAlert } from '@smartapp/data';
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
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import {
  deniedGuide,
  notYetAsked,
  SAMPLE_DEVICE,
  showSampleAlert,
  subscribeDevice,
  unsubscribeDevice,
  type DeniedGuide,
} from '@/app/device-alerts';
import { isIosDevice, isPhoneDevice, useInstallGuide } from '@/app/install';
import { InstallGuideSteps, PhoneQr } from '@/app/install-guide';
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
 * (needed on iPhone, optional elsewhere), turn alerts on with our note before the phone asks, then a test
 * alert. Computers also get a QR to set up the phone. The email switches below stay as they are.
 */
export function DeviceAlertsCard() {
  const here = useAlertsHere();
  const guide = useInstallGuide();
  const phone = useSyncExternalStore(noSubscribe, isPhoneDevice, () => false);
  const iphone = useSyncExternalStore(noSubscribe, isIosDevice, () => false);
  const denied = useSyncExternalStore<DeniedGuide>(noSubscribe, deniedGuide, () => 'computer');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [tested, setTested] = useState(false);
  const save = useSetDeviceAlerts();
  const test = useTestDeviceAlert();

  const installed = guide === 'installed';
  const on = here.on;

  async function change(next: boolean) {
    setAsking(false);
    setBusy(true);
    setFailed(false);
    try {
      if (next) {
        const made = await subscribeDevice(here.key.data?.key ?? null);
        if (!made.ok) return;
        here.setEndpoint(made.endpoint === SAMPLE_DEVICE ? null : made.endpoint);
        await save.mutateAsync({
          on: true,
          endpoint: made.endpoint,
          subscription: made.subscription,
        });
        notify({ title: S.deviceTurnedOn, tone: 'success' });
      } else {
        const had = here.sampleData
          ? SAMPLE_DEVICE
          : ((await unsubscribeDevice()) ?? here.endpoint);
        if (had) await save.mutateAsync({ on: false, endpoint: had });
        setTested(false);
        notify({ title: S.deviceTurnedOff, tone: 'success' });
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    const device = here.device;
    if (!device) return;
    try {
      await test.mutateAsync(device);
      if (here.sampleData) await showSampleAlert(W.test.sampleTitle, W.test.sampleBody);
      setTested(true);
      notify({ title: W.test.sent, tone: 'success' });
    } catch (err) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  }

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
        {asking ? (
          <div
            role="group"
            aria-labelledby="alerts-allow-title"
            className="flex flex-col gap-3 rounded-lg bg-info-soft p-3 text-info-soft-foreground"
          >
            <p id="alerts-allow-title" className="font-semibold">
              {phone ? W.allow.title : W.allow.titleComputer}
            </p>
            <p className="text-sm">{phone ? W.allow.body : W.allow.bodyComputer}</p>
            <div className="flex flex-wrap gap-2">
              <Button autoFocus className="h-11 px-5" onClick={() => void change(true)}>
                {W.allow.go}
              </Button>
              <Button variant="outline" className="h-11 px-5" onClick={() => setAsking(false)}>
                {W.allow.later}
              </Button>
            </div>
          </div>
        ) : (
          <SwitchRow
            id="notify-device"
            icon={<BellRingIcon />}
            label={W.turnOn.label}
            help={switchLine}
            checked={on}
            disabled={
              here.state !== 'ready' || busy || here.key.isPending || here.alerts.isFetching
            }
            onCheckedChange={(next) => {
              // Our note first: a Don't Allow can't be asked again (T149, T153).
              if (next && notYetAsked()) setAsking(true);
              else void change(next);
            }}
          />
        )}
        {here.state === 'denied' ? <DeniedSteps guide={denied} /> : null}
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
          disabled={!on || test.isPending}
          onClick={() => void sendTest()}
        >
          <SendIcon aria-hidden="true" />
          {test.isPending ? W.test.busy : W.test.action}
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

/** After Don't Allow (T149, T153): the steps for this device; the page checks again when the owner returns. */
function DeniedSteps({ guide }: { guide: DeniedGuide }) {
  const steps =
    guide === 'iphone'
      ? W.denied.iphone
      : guide === 'android'
        ? W.denied.android
        : W.denied.computer;
  return (
    <div role="status" className="flex flex-col gap-2 rounded-lg bg-muted p-3 text-sm">
      <p className="font-medium">{W.denied.title}</p>
      <ol className="flex list-decimal flex-col gap-1 pl-5">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {guide === 'iphone' ? <p className="text-muted-foreground">{W.denied.iphoneElse}</p> : null}
    </div>
  );
}
