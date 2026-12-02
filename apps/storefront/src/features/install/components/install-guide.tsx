'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { CheckCircle2Icon, DownloadIcon, ExternalLinkIcon } from 'lucide-react';
import { getAppWords } from '@smartapp/core';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@smartapp/ui/components/tabs';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { inAppName, manualGuide, type InstallGuide as Guide } from '../install-rules';
import { promptInstall, warmLaunchPicture } from '../install-store';

const W = getAppWords.guide;

type StepList = readonly { readonly title: string; readonly hint: string }[];

const STEPS: Record<'ios_safari' | 'ios_old' | 'ios_chrome' | 'android' | 'samsung', StepList> = {
  ios_safari: W.iosSafari,
  ios_old: W.iosOld,
  ios_chrome: W.iosChrome,
  android: W.android,
  samsung: W.samsung,
};

function noSubscribe() {
  return () => {};
}

/** This page's own link (copy and QR), read in the browser only. */
function usePageUrl(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => window.location.href,
    () => '',
  );
}

function useUserAgent(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => navigator.userAgent,
    () => '',
  );
}

/** Numbered steps in the c-stepper-13 look the install card had (T13). */
function Steps({ steps, label }: { steps: StepList; label: string }) {
  return (
    <Stepper value={0} orientation="vertical" role="group" aria-label={label}>
      <StepperNav>
        {steps.map((step, index) => (
          <StepperItem key={step.title} step={index + 1} className="relative items-start">
            <div className="flex items-start gap-3 pb-5 group-last/step:pb-0">
              <StepperIndicator className="size-8 rounded-full bg-muted text-sm font-semibold text-foreground">
                {index + 1}
              </StepperIndicator>
              <div className="flex min-w-0 flex-col pt-1">
                <StepperTitle className="text-sm font-semibold">{step.title}</StepperTitle>
                <StepperDescription className="text-sm text-muted-foreground">
                  {step.hint}
                </StepperDescription>
              </div>
            </div>
            {index < steps.length - 1 ? (
              <StepperSeparator className="absolute top-9 left-4 m-0 h-full-less-8 w-px -translate-x-1/2 bg-border" />
            ) : null}
          </StepperItem>
        ))}
      </StepperNav>
    </Stepper>
  );
}

/**
 * How to add the shop to the home screen on this phone (T141): the browser's own Install pop-up with the menu
 * steps behind it, Safari 26 and older Safari, Chrome on iPhone, Samsung Internet, "open in your browser" for
 * Facebook, Messenger and the like, and a QR code with both phones' steps on a computer.
 */
export function InstallGuide({ guide, shopName }: { guide: Guide; shopName: string }) {
  const pageUrl = usePageUrl();
  const userAgent = useUserAgent();
  const [opening, setOpening] = useState(false);
  // iPhone Safari: fetch the launch picture while the steps are read (T123).
  useEffect(() => {
    if (guide === 'ios_safari' || guide === 'ios_old') warmLaunchPicture();
  }, [guide]);

  if (guide === 'installed') {
    return (
      <p className="flex items-start gap-2 text-sm font-medium text-success-text">
        <CheckCircle2Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          {W.installed(shopName)}. {W.installedBody}
        </span>
      </p>
    );
  }

  if (guide === 'prompt') {
    return (
      <div className="flex flex-col gap-4">
        <Button
          id="install-guide-install"
          disabled={opening}
          onClick={() => {
            setOpening(true);
            void promptInstall().finally(() => setOpening(false));
          }}
          className="h-12 gap-2 rounded-full text-base font-semibold"
        >
          <DownloadIcon aria-hidden="true" className="size-5" />
          {opening ? W.installing : W.install}
        </Button>
        <p className="text-sm text-muted-foreground">{W.noPopup}</p>
        <Steps steps={STEPS[manualGuide(userAgent)]} label={W.stepsLabel} />
      </div>
    );
  }

  if (guide === 'in_app' || guide === 'ios_other') {
    const app = inAppName(userAgent) ?? W.inApp.someApp;
    const inApp = guide === 'in_app';
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-2xl bg-warning-soft p-4 text-warning-soft-foreground">
          <ExternalLinkIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-semibold">{inApp ? W.inApp.title : W.otherBrowser.title}</p>
            <p className="text-sm">{inApp ? W.inApp.body(app) : W.otherBrowser.body}</p>
          </div>
        </div>
        {inApp ? <Steps steps={W.inApp.steps} label={W.stepsLabel} /> : null}
        {pageUrl ? (
          <CopyButton value={pageUrl} label={W.copy} className="h-11 self-start rounded-full" />
        ) : null}
      </div>
    );
  }

  if (guide === 'desktop') {
    return (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
        {pageUrl ? (
          <figure className="flex shrink-0 flex-col items-center gap-2 self-center rounded-2xl bg-paper p-3 text-paper-foreground ring-1 ring-foreground/8 sm:self-start">
            <QRCode value={pageUrl} size={144}>
              <QRCodeSvg role="img" aria-label={W.desktop.qr} className="rounded-sm" />
            </QRCode>
          </figure>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="font-semibold">{W.desktop.title}</p>
          <p className="text-sm text-muted-foreground">{W.desktop.body}</p>
          <Tabs defaultValue="iphone" className="gap-4">
            <TabsList
              aria-label={W.desktop.tabs}
              className="grid w-full grid-cols-2 rounded-full p-1 group-data-horizontal/tabs:h-auto"
            >
              <TabsTrigger value="iphone" className="h-11 rounded-full text-base">
                {W.desktop.iphone}
              </TabsTrigger>
              <TabsTrigger value="android" className="h-11 rounded-full text-base">
                {W.desktop.android}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="iphone">
              <Steps steps={W.iosSafari} label={W.stepsLabel} />
            </TabsContent>
            <TabsContent value="android">
              <Steps steps={W.android} label={W.stepsLabel} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    );
  }

  return <Steps steps={STEPS[guide]} label={W.stepsLabel} />;
}
