import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { MonitorIcon, QrCodeIcon, TabletIcon, TriangleAlertIcon } from 'lucide-react';
import { actionWords, errorWords, teamWords, type DeviceLink, type Team } from '@smartapp/core';
import { errorCodeOf, useLinkDevice, useThisDeviceForTeam } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { leaveOwnerHere } from '@/app/guards';
import { Notice } from '@/app/notice';
import { unsentNow } from '@/app/offline/unsent-count';
import { DeviceQr } from './device-qr.js';

const W = teamWords.device;
const NAME_MAX = 40;

/**
 * A shared tablet or laptop for the team (T227): this one, where the owner is logged out right after, or another
 * one that scans a QR.
 */
export function DeviceForm({
  here,
  team,
  onDone,
}: {
  here: boolean;
  team: Team;
  onDone: () => void;
}) {
  const id = React.useId();
  const navigate = useNavigate();
  const [name, setName] = React.useState<string>(
    () => W.names.find((n) => !team.devices.some((d) => d.name === n)) ?? '',
  );
  const [made, setMade] = React.useState<DeviceLink | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const useHere = useThisDeviceForTeam();
  const link = useLinkDevice();
  const save = useAsyncAction();
  const clean = name.trim();
  // Without a PIN nobody could open it again; and sales made offline are only on this device.
  const stop = !team.people.some((p) => !p.offAt && p.pin !== 'none')
    ? W.needPerson
    : here && unsentNow() > 0
      ? W.unsent
      : null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!clean || stop || save.busy) return;
    setProblem(null);
    try {
      if (!here)
        return setMade(await save.run(() => link.mutateAsync({ kind: 'shared', name: clean })));
      await save.run(() => useHere.mutateAsync({ name: clean }));
      await leaveOwnerHere();
      await navigate({ to: '/lock', replace: true });
    } catch (error) {
      setProblem(errorWords(errorCodeOf(error)));
    }
  };

  if (made)
    return (
      <div className="flex flex-col gap-4">
        <DeviceQr made={made} label={W.otherLine} />
        <ResponsiveDialogFooter>
          <Button className="h-12 w-full text-base font-bold" onClick={onDone}>
            {teamWords.firstPin.done}
          </Button>
        </ResponsiveDialogFooter>
      </div>
    );
  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <div
        aria-hidden="true"
        className="flex h-32 items-center justify-center gap-3 rounded-2xl bg-primary-soft text-primary"
      >
        <TabletIcon className="size-16" strokeWidth={1.25} />
        <MonitorIcon className="size-20" strokeWidth={1.25} />
      </div>
      {stop ? (
        <Notice tone="warning" icon={<TriangleAlertIcon aria-hidden="true" />}>
          {stop}
        </Notice>
      ) : null}
      <Field>
        <FieldLabel htmlFor={`${id}-name`}>{W.name}</FieldLabel>
        <Input
          id={`${id}-name`}
          value={name}
          maxLength={NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          placeholder={W.namePlaceholder}
          autoComplete="off"
          className="h-11 text-base"
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        {W.names.map((n) => (
          <Button
            key={n}
            type="button"
            variant="outline"
            aria-pressed={clean === n}
            className="h-11 rounded-full aria-pressed:border-primary aria-pressed:bg-primary-soft md:h-9"
            onClick={() => setName(n)}
          >
            {n}
          </Button>
        ))}
      </div>
      <ResponsiveDialogFooter>
        {problem ? (
          <p role="alert" className="pb-2 text-center text-sm font-semibold text-destructive-text">
            {problem}
          </p>
        ) : null}
        <AsyncButton
          type="submit"
          status={save.status}
          busyLabel={actionWords.saving}
          doneLabel={actionWords.applied}
          disabled={!clean || stop !== null}
          className="h-12 w-full gap-2 text-base font-bold"
        >
          {here ? <TabletIcon aria-hidden="true" /> : <QrCodeIcon aria-hidden="true" />}
          {here ? W.hereButton : W.otherButton}
        </AsyncButton>
      </ResponsiveDialogFooter>
    </form>
  );
}
