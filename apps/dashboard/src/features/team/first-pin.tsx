import * as React from 'react';
import { QrCodeIcon, SmartphoneIcon, TabletIcon } from 'lucide-react';
import {
  callName,
  errorWords,
  teamWords,
  type DeviceLink,
  type FirstPin,
  type Team,
} from '@smartapp/core';
import { errorCodeOf, useLinkDevice } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { Spinner } from '@smartapp/ui/components/spinner';
import { dayInLine } from '@/app/team/when';
import { StaffFace } from '@/app/team/staff-face';
import { DeviceQr } from './device-qr.js';

const W = teamWords.firstPin;

/** The first PIN, to hand over: it shows only here, once, with the two ways in. */
export function FirstPinView({
  made,
  devices,
  onDone,
}: {
  made: FirstPin;
  devices: Team['devices'];
  onDone: () => void;
}) {
  const { person, pin, until } = made;
  const name = callName(person.name, []);
  const link = useLinkDevice();
  const [phone, setPhone] = React.useState<DeviceLink | null>(null);
  const [now] = React.useState(() => new Date());
  const tablet = devices.some((d) => d.kind === 'shared' && d.waitingUntil === null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4 rounded-2xl bg-primary-soft p-4">
        <StaffFace person={person} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-sm font-semibold text-muted-foreground">{W.pin}</p>
          <p
            className="flex gap-1.5 text-3xl font-extrabold tabular-nums"
            aria-label={pin.split('').join(' ')}
          >
            {pin.split('').map((n, i) => (
              <span
                key={i}
                aria-hidden="true"
                className="flex h-13 w-11 items-center justify-center rounded-xl border bg-card"
              >
                {n}
              </span>
            ))}
          </p>
        </div>
      </div>
      <p className="text-sm text-balance text-muted-foreground">
        {W.until(dayInLine(until, now))} {W.once}
      </p>
      <section className="flex items-start gap-3 rounded-2xl border p-3.5">
        <Tile icon={TabletIcon} />
        <span className="flex min-w-0 flex-1 flex-col text-sm">
          <span className="font-bold">{W.tablet}</span>
          <span className="text-muted-foreground">{tablet ? W.tabletLine(name) : W.noTablet}</span>
        </span>
      </section>
      <section className="flex flex-col gap-3 rounded-2xl border p-3.5">
        <div className="flex items-start gap-3">
          <Tile icon={SmartphoneIcon} />
          <span className="flex min-w-0 flex-1 flex-col text-sm">
            <span className="font-bold">{W.phone(name)}</span>
            <span className="text-muted-foreground">{W.phoneLine}</span>
          </span>
        </div>
        {phone ? (
          <DeviceQr made={phone} label={W.phone(name)} person={name} />
        ) : (
          <Button
            variant="outline"
            className="h-11 gap-2 font-bold"
            disabled={link.isPending}
            onClick={() =>
              link.mutate({ kind: 'own', staffId: person.id }, { onSuccess: setPhone })
            }
          >
            {link.isPending ? <Spinner aria-hidden="true" /> : <QrCodeIcon aria-hidden="true" />}
            {W.phoneButton}
          </Button>
        )}
        {link.isError ? (
          <p role="alert" className="text-sm font-semibold text-destructive-text">
            {errorWords(errorCodeOf(link.error))}
          </p>
        ) : null}
      </section>
      <ResponsiveDialogFooter>
        <Button className="h-12 w-full text-base font-bold" onClick={onDone}>
          {W.done}
        </Button>
      </ResponsiveDialogFooter>
    </div>
  );
}

function Tile({ icon: Icon }: { icon: typeof TabletIcon }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
    >
      <Icon className="size-5" />
    </span>
  );
}
