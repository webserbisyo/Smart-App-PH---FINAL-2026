import { useState, useSyncExternalStore } from 'react';
import { DownloadIcon, ExternalLinkIcon } from 'lucide-react';
import { inAppName, manualGuide, ownerAppWords, type InstallGuide } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
} from '@smartapp/ui/components/reui/stepper';
import { Tabs, TabsContent, TabBar, TabBarItem } from '@smartapp/ui/compositions/tab-bar';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { promptInstall } from './install.js';

const W = ownerAppWords.add;
type StepList = readonly { readonly title: string; readonly hint: string }[];

function noSubscribe() {
  return () => {};
}

function useUserAgent(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => navigator.userAgent,
    () => '',
  );
}

/** The Settings › Notifications address on this dashboard: what the phone QR and Copy link open. */
export function alertsPageUrl(): string {
  return `${window.location.origin}/settings/notifications`;
}

/** Settings › Get the app on this dashboard: what a phone copies to open it on the laptop (T201). */
export function appPageUrl(): string {
  return `${window.location.origin}/settings/app`;
}

/** Numbered steps in the c-stepper-13 look the storefront's install guide uses (T141). */
function Steps({ steps }: { steps: StepList }) {
  return (
    <Stepper value={0} orientation="vertical" role="group" aria-label={W.stepsLabel}>
      <StepperNav>
        {steps.map((step, index) => (
          <StepperItem key={step.title} step={index + 1} className="relative items-start">
            <div className="flex items-start gap-3 pb-4 group-last/step:pb-0">
              <StepperIndicator className="size-7 rounded-full bg-muted text-xs font-semibold text-foreground">
                {index + 1}
              </StepperIndicator>
              <div className="flex min-w-0 flex-col pt-0.5">
                <StepperTitle className="text-sm font-semibold">{step.title}</StepperTitle>
                <StepperDescription className="text-sm text-muted-foreground">
                  {step.hint}
                </StepperDescription>
              </div>
            </div>
            {index < steps.length - 1 ? (
              <StepperSeparator className="absolute top-8 left-3.5 m-0 h-full-less-8 w-px -translate-x-1/2 bg-border" />
            ) : null}
          </StepperItem>
        ))}
      </StepperNav>
    </Stepper>
  );
}

/**
 * How to add Smart App to the Home Screen on this phone (T153): Chrome's own Install pop-up with the menu steps
 * behind it, Safari on iOS 26 and older, Chrome on iPhone, Samsung Internet, and "open in your browser" for
 * Facebook, Messenger and the like. Computers get the phone QR instead (`PhoneQr`).
 */
export function InstallGuideSteps({ guide }: { guide: InstallGuide }) {
  const userAgent = useUserAgent();
  const [opening, setOpening] = useState(false);

  switch (guide) {
    case 'installed':
    case 'desktop':
      return null;
    case 'prompt':
      return (
        <div className="flex flex-col gap-3">
          <Button
            disabled={opening}
            onClick={() => {
              setOpening(true);
              void promptInstall().finally(() => setOpening(false));
            }}
            className="h-11 gap-2 self-start px-5"
          >
            <DownloadIcon aria-hidden="true" />
            {opening ? W.installing : W.install}
          </Button>
          <p className="text-sm text-muted-foreground">{W.noPopup}</p>
          <Steps steps={W.steps[manualGuide(userAgent)]} />
        </div>
      );
    case 'in_app':
    case 'ios_other': {
      const inApp = guide === 'in_app';
      return (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3 rounded-lg bg-warning-soft p-3 text-warning-soft-foreground">
            <ExternalLinkIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-sm font-semibold">{inApp ? W.inAppTitle : W.otherBrowserTitle}</p>
              <p className="text-sm">
                {inApp ? W.inAppBody(inAppName(userAgent) ?? W.someApp) : W.otherBrowserBody}
              </p>
            </div>
          </div>
          <CopyButton value={alertsPageUrl()} label={W.copy} className="h-11 self-start" />
        </div>
      );
    }
    case 'ios_safari':
      return <Steps steps={W.steps.iosSafari} />;
    case 'ios_old':
      return <Steps steps={W.steps.iosOld} />;
    case 'ios_chrome':
      return <Steps steps={W.steps.iosChrome} />;
    case 'android':
      return <Steps steps={W.steps.android} />;
    case 'samsung':
      return <Steps steps={W.steps.samsung} />;
  }
}

const P = ownerAppWords.phone;

/** On a computer (T153): a QR that opens Settings › Notifications on the phone, then that phone's steps. */
export function PhoneQr() {
  const url = useSyncExternalStore(noSubscribe, alertsPageUrl, () => '');
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
      {url ? (
        <figure className="flex shrink-0 flex-col items-center self-center rounded-xl bg-paper p-3 text-paper-foreground ring-1 ring-foreground/8 sm:self-start">
          <QRCode value={url} size={144}>
            <QRCodeSvg role="img" aria-label={P.qr} className="rounded-sm" />
          </QRCode>
        </figure>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="text-sm text-muted-foreground">{P.body}</p>
        <Tabs defaultValue="iphone" className="gap-3">
          <TabBar aria-label={P.tabs} className="grid w-full max-w-xs grid-cols-2">
            <TabBarItem value="iphone">{P.iphone}</TabBarItem>
            <TabBarItem value="android">{P.android}</TabBarItem>
          </TabBar>
          <TabsContent value="iphone">
            <Steps steps={W.steps.iosSafari} />
          </TabsContent>
          <TabsContent value="android">
            <Steps steps={W.steps.android} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
