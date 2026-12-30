import * as React from 'react';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleXIcon,
  CloudOffIcon,
  LifeBuoyIcon,
  SmartphoneIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { errorWords, formatManila, offlineWords, type OfflineDevice } from '@smartapp/core';
import {
  errorCodeOf,
  ownerOfflineQk,
  useOfflineDevices,
  usePlan,
  useQueryClient,
  useRevokeOfflineDevice,
} from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Spinner } from '@smartapp/ui/components/spinner';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { isIosDevice, isStandalone } from '@/app/install';
import { Notice } from '@/app/notice';
import { useOfflineSales } from '@/app/offline/offline-context';
import { offlineShellSaved } from '@/app/offline-shell';
import { PageEmpty, PageError } from '@/app/page-state';
import { useShop } from '@/app/shop';
import { useOnlineStatus } from '@/app/use-online-status';
import { SettingsCard, SettingsPage, SettingsSkeleton } from '../settings-ui.js';

const W = offlineWords.devices;

type Check = { key: string; state: 'ok' | 'warn' | 'fail'; words: string };

const CHECK_ICON = {
  ok: <CircleCheckIcon className="size-4 text-success-text" aria-hidden="true" />,
  warn: <TriangleAlertIcon className="size-4 text-warning-text" aria-hidden="true" />,
  fail: <CircleXIcon className="size-4 text-destructive-text" aria-hidden="true" />,
} as const;

/**
 * Settings › Devices (T180, blueprint 6.8): turn this phone on for selling without internet, see every phone
 * that sells offline with how it is doing, and turn one off. Only the owner, never in help mode (17A).
 */
export function DevicesSettingsScreen() {
  const { slug } = useShop();
  const devices = useOfflineDevices(slug);
  if (devices.isPending) return <SettingsSkeleton />;
  if (devices.isError || !devices.data) {
    return (
      <PageError
        title={W.loadError}
        message={errorWords(errorCodeOf(devices.error))}
        retryLabel={W.tryAgain}
        onRetry={() => void devices.refetch()}
      />
    );
  }
  return <DevicesView enabled={devices.data.enabled} devices={devices.data.devices} />;
}

function DevicesView({ enabled, devices }: { enabled: boolean; devices: OfflineDevice[] }) {
  const offline = useOfflineSales();
  const mineId = offline.view?.identity?.deviceId ?? null;
  return (
    <SettingsPage id="devices">
      <p className="text-sm">{W.intro}</p>
      {offline.helping ? (
        <Notice tone="info" icon={<LifeBuoyIcon className="size-4" />}>
          {W.helpMode}
        </Notice>
      ) : null}
      {!enabled && !offline.armed ? (
        <PageEmpty
          variant="box"
          icon={<CloudOffIcon />}
          title={W.offTitle}
          description={W.offBody}
        />
      ) : (
        <>
          {offline.helping ? null : <ThisPhone enabled={enabled} />}
          <SettingsCard title={W.listTitle}>
            {devices.length === 0 ? (
              <p className="text-sm text-muted-foreground">{W.listEmpty}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {devices.map((device) => (
                  <DeviceRow
                    key={device.id}
                    device={device}
                    mine={device.id === mineId}
                    canTurnOff={!offline.helping}
                  />
                ))}
              </ul>
            )}
          </SettingsCard>
        </>
      )}
      <SettingsCard title={W.howTitle}>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
          {W.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </SettingsCard>
    </SettingsPage>
  );
}

/** This phone: on with its letter, or the checks and the button to turn it on. */
function ThisPhone({ enabled }: { enabled: boolean }) {
  const offline = useOfflineSales();
  const online = useOnlineStatus();
  const plan = usePlan();
  const [checks, setChecks] = React.useState<Check[] | null>(null);
  const [name, setName] = React.useState('');
  const action = useAsyncAction();
  const queryClient = useQueryClient();
  const identity = offline.view?.identity ?? null;
  const planPaused = plan.data?.status === 'paused';

  React.useEffect(() => {
    if (offline.armed) return;
    let stale = false;
    void import('@/app/offline/runtime').then(async (m) => {
      const facts = await m.phoneFacts();
      if (stale) return;
      setChecks(
        m.armingChecks({
          installed: isStandalone(),
          iosLike: isIosDevice(),
          storageWorks: facts.storageWorks,
          persisted: facts.persisted,
          freeBytes: facts.freeBytes,
          packSaved: online,
          planPaused,
          shopFlagOn: enabled,
        }),
      );
    });
    return () => {
      stale = true;
    };
  }, [offline.armed, online, planPaused, enabled]);

  if (offline.armed && identity) {
    return (
      <SettingsCard
        title={W.thisPhone}
        description={W.armedBody(formatManila(identity.expiresAt, 'datetime'))}
      >
        <p className="flex items-center gap-2 font-semibold" data-testid="offline-armed">
          <CircleCheckIcon className="size-5 text-success-text" aria-hidden="true" />
          {W.armedTitle(identity.label)}
        </p>
        <FilesLine />
      </SettingsCard>
    );
  }

  const blocked = checks === null || checks.some((c) => c.state === 'fail');
  const arm = () =>
    void action
      .run(() => offline.arm(name.trim()))
      .then((result) => {
        if (result.ok) {
          void queryClient.invalidateQueries({ queryKey: ownerOfflineQk.all });
          notify({ title: W.armedToast(result.identity.label), tone: 'success' });
        } else notify({ title: W.armFailed, tone: 'error' });
      })
      .catch(() => notify({ title: W.armFailed, tone: 'error' }));

  return (
    <SettingsCard title={W.thisPhone} description={W.checksTitle}>
      <ul className="flex flex-col gap-2" aria-busy={checks === null}>
        {(checks ?? []).map((check) => (
          <li key={check.key} className="flex items-start gap-2 text-sm">
            <span className="mt-0.5 shrink-0">{CHECK_ICON[check.state]}</span>
            <span className={cn(check.state === 'fail' && 'text-destructive-text')}>
              {check.words}
            </span>
          </li>
        ))}
      </ul>
      <Field>
        <FieldLabel htmlFor="offline-phone-name">{W.nameLabel}</FieldLabel>
        <Input
          id="offline-phone-name"
          value={name}
          maxLength={60}
          placeholder={W.namePlaceholder}
          onChange={(e) => setName(e.target.value)}
          className="h-11 text-base md:h-9 md:text-sm"
        />
        <FieldDescription>{W.nameHint}</FieldDescription>
      </Field>
      <AsyncButton
        status={action.status}
        busyLabel={W.arming}
        doneLabel={W.armedDone}
        disabled={blocked || !online}
        onClick={arm}
        className="h-11 self-start md:h-9"
      >
        <SmartphoneIcon aria-hidden="true" />
        {W.arm}
      </AsyncButton>
    </SettingsCard>
  );
}

/** Whether the app's files are on this phone yet: until then it can't open a page with no internet (T237). */
function FilesLine() {
  const [saved, setSaved] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    if (saved === true) return;
    let stopped = false;
    const look = () =>
      void offlineShellSaved()
        .catch(() => false)
        .then((now) => {
          if (!stopped) setSaved(now);
        });
    look();
    const timer = window.setInterval(look, 1500);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [saved]);
  if (saved === null) return null;
  return (
    <p role="status" className="flex items-center gap-2 text-sm" data-testid="offline-files">
      {saved ? (
        <CircleCheckIcon className="size-4 shrink-0 text-success-text" aria-hidden="true" />
      ) : (
        <Spinner className="size-4 shrink-0" aria-hidden="true" />
      )}
      {saved ? W.filesReady : W.filesSaving}
    </p>
  );
}

function deviceLine(device: OfflineDevice): { words: string; tone: string; icon: React.ReactNode } {
  if (device.revokedAt) {
    return { words: W.turnedOff, tone: 'text-muted-foreground', icon: null };
  }
  if (device.lastNeedsCheck > 0) {
    return {
      words: W.toCheck(device.lastNeedsCheck),
      tone: 'text-destructive-text',
      icon: <CircleAlertIcon className="size-4" aria-hidden="true" />,
    };
  }
  if (device.lastQueued > 0) {
    return {
      words: W.notSent(device.lastQueued),
      tone: 'text-warning-text',
      icon: <CloudOffIcon className="size-4" aria-hidden="true" />,
    };
  }
  if (new Date(device.expiresAt).getTime() < Date.now()) {
    return { words: W.expired, tone: 'text-warning-text', icon: null };
  }
  return {
    words: W.allSent,
    tone: 'text-success-text',
    icon: <CircleCheckIcon className="size-4" aria-hidden="true" />,
  };
}

function DeviceRow({
  device,
  mine,
  canTurnOff,
}: {
  device: OfflineDevice;
  mine: boolean;
  canTurnOff: boolean;
}) {
  const { slug } = useShop();
  const offline = useOfflineSales();
  const revoke = useRevokeOfflineDevice(slug);
  const queryClient = useQueryClient();
  const [asking, setAsking] = React.useState(false);
  const action = useAsyncAction();
  const line = deviceLine(device);
  const name = device.name || W.thisPhone;
  const blockedHere = mine && offline.unsent > 0;

  const turnOff = () =>
    void action
      .run(async () => {
        if (mine) {
          const result = await offline.turnOffHere();
          if (result !== 'ok') throw new Error(result);
          await queryClient.invalidateQueries({ queryKey: ownerOfflineQk.all });
        } else {
          await revoke.mutateAsync(device.id);
        }
      })
      .then(() => {
        setAsking(false);
        notify({ title: W.turnedOffToast, tone: 'success' });
      })
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));

  // The one action beside Keep on: Send now while sales wait on this phone, else Turn off.
  const confirmAction = blockedHere ? (
    <Button
      className="h-11 md:h-9"
      onClick={() => {
        setAsking(false);
        offline.openList();
      }}
    >
      {offlineWords.logout.sendNow}
    </Button>
  ) : (
    <AsyncButton
      status={action.status}
      busyLabel={W.turningOff}
      doneLabel={W.turnedOff}
      variant="destructive"
      className="h-11 md:h-9"
      onClick={turnOff}
    >
      {W.turnOffConfirm}
    </AsyncButton>
  );

  return (
    <li
      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center"
      data-testid="offline-device"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Badge variant="outline" className="mt-0.5 shrink-0 font-semibold tabular-nums">
          {device.label}
        </Badge>
        <div className="min-w-0 flex-1">
          <p className="font-medium break-words">
            {name}
            {mine ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">· {W.mine}</span>
            ) : null}
          </p>
          <p className="text-sm text-muted-foreground">
            {device.lastSeenAt
              ? W.lastSeen(formatManila(device.lastSeenAt, 'datetime'))
              : W.neverSeen}
          </p>
          <p className={cn('flex items-center gap-1.5 text-sm', line.tone)}>
            {line.icon}
            {line.words}
          </p>
        </div>
      </div>
      {canTurnOff && !device.revokedAt ? (
        <Button
          variant="outline"
          className="h-11 self-start sm:self-center md:h-9"
          onClick={() => setAsking(true)}
        >
          {W.turnOff}
        </Button>
      ) : null}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.turnOffTitle(name)}</AlertDialogTitle>
            <AlertDialogDescription>
              {blockedHere ? W.turnOffBlocked(offline.unsent) : W.turnOffBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{W.turnOffCancel}</AlertDialogCancel>
            {confirmAction}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
