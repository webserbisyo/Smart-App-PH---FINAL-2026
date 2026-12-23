import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  BellRingIcon,
  CircleCheckIcon,
  DownloadIcon,
  LaptopIcon,
  MonitorDownIcon,
  MonitorIcon,
  SmartphoneIcon,
} from 'lucide-react';
import { ownerAppWords } from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import {
  computerBrowser,
  isPhoneDevice,
  promptInstall,
  useInstallGuide,
  type ComputerBrowser,
} from '@/app/install';
import { appPageUrl, InstallGuideSteps, PhoneQr } from '@/app/install-guide';
import { useAlertsHere } from '@/app/use-alerts-here';
import { SettingsCard, SettingsPage } from '../settings-ui.js';

const W = ownerAppWords.getApp;
const noSubscribe = () => () => {};

/**
 * Get the app (T201): Smart App on this computer with the browser's own Install, then on the phone by QR, then
 * where new orders ring. Opened on a phone it starts with that phone's steps and points to the laptop instead.
 */
export function GetAppSettingsScreen() {
  const phone = useSyncExternalStore(noSubscribe, isPhoneDevice, () => false);
  return (
    <SettingsPage id="app">
      {phone ? <ThisPhone /> : <ThisComputer />}
      {phone ? null : (
        <SettingsCard title={W.phoneTitle} description={W.phoneBody}>
          <PhoneQr />
        </SettingsCard>
      )}
      <SettingsCard title={W.alertsTitle} description={W.alertsBody}>
        <AlertsHere phone={phone} />
      </SettingsCard>
      {phone ? (
        <Row
          icon={<LaptopIcon />}
          title={W.laptopTitle}
          line={W.laptopBody}
          boxed
          end={<CopyButton value={appPageUrl()} label={W.copyPage} className="h-11" />}
        />
      ) : null}
    </SettingsPage>
  );
}

function Row({
  icon,
  title,
  line,
  end,
  boxed = false,
}: {
  icon: ReactNode;
  title: string;
  line: string;
  end?: ReactNode;
  // A card of its own, instead of a line inside one.
  boxed?: boolean;
}) {
  return (
    <Item
      className={
        boxed ? 'gap-3 rounded-xl border-border bg-card p-4' : 'min-h-14 flex-nowrap gap-3 p-0'
      }
    >
      <ItemMedia className="size-10 translate-y-0! self-center! rounded-xl bg-muted text-muted-foreground [&_svg]:size-5">
        {icon}
      </ItemMedia>
      <ItemContent className="min-w-0 gap-0.5">
        <ItemTitle className="font-bold">{title}</ItemTitle>
        <ItemDescription>{line}</ItemDescription>
      </ItemContent>
      {end ? <ItemActions>{end}</ItemActions> : null}
    </Item>
  );
}

function ThisComputer() {
  const guide = useInstallGuide();
  const browser = useSyncExternalStore<ComputerBrowser>(
    noSubscribe,
    computerBrowser,
    () => 'chrome',
  );
  const [opening, setOpening] = useState(false);
  const installed = guide === 'installed';
  const help = W.how[browser];
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs md:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <MonitorDownIcon aria-hidden="true" className="size-6" />
        </span>
        <div className="flex min-w-48 flex-1 flex-col gap-0.5">
          <h3 className="text-base font-bold">{installed ? W.computerDone : W.computerTitle}</h3>
          <p className="text-sm text-muted-foreground">
            {installed ? W.computerDoneBody : W.computerBody}
          </p>
        </div>
        {installed ? <DoneBadge /> : null}
        {guide === 'prompt' ? (
          <Button
            disabled={opening}
            onClick={() => {
              setOpening(true);
              void promptInstall().finally(() => setOpening(false));
            }}
            className="h-11 gap-2 px-5 text-base font-bold"
          >
            <DownloadIcon aria-hidden="true" />
            {opening ? W.installing : W.install}
          </Button>
        ) : null}
      </div>
      {installed || guide === 'prompt' ? null : (
        <p className="rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
          <span className="font-bold text-foreground">{help.lead}</span> {help.body}
        </p>
      )}
    </section>
  );
}

function ThisPhone() {
  const guide = useInstallGuide();
  if (guide === 'installed')
    return (
      <Row
        icon={<SmartphoneIcon />}
        title={W.herePhone}
        line={W.hereDone}
        boxed
        end={<DoneBadge />}
      />
    );
  return (
    <SettingsCard title={W.herePhone} description={W.hereBody}>
      <InstallGuideSteps guide={guide} />
    </SettingsCard>
  );
}

function DoneBadge() {
  return (
    <Badge variant="success-light" size="lg" radius="full" className="gap-1 font-semibold">
      <CircleCheckIcon aria-hidden="true" />
      {W.alertsOn}
    </Badge>
  );
}

/** This device's order alerts, in one line; the steps to turn them on or test them are in Notifications. */
function AlertsHere({ phone }: { phone: boolean }) {
  const here = useAlertsHere();
  if (!here.known) return <Skeleton className="h-14 w-full rounded-xl" />;
  return (
    <Row
      icon={phone ? <SmartphoneIcon /> : <MonitorIcon />}
      title={phone ? W.thisPhone : W.thisComputer}
      line={here.on ? W.alertsOnLine : W.alertsOff}
      end={
        <>
          {here.on ? <DoneBadge /> : null}
          <Button
            variant={here.on ? 'outline' : 'default'}
            className="h-11 gap-2 md:h-9"
            nativeButton={false}
            render={<Link to="/settings/notifications" />}
          >
            {here.on ? null : <BellRingIcon aria-hidden="true" />}
            {here.on ? W.change : W.turnOn}
          </Button>
        </>
      }
    />
  );
}
