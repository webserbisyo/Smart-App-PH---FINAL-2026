import * as React from 'react';
import { teamWords, type DeviceLink } from '@smartapp/core';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { cn } from 'cn';
import { dayInLine } from '@/app/team/when';

/** The link of a new device, shown once. Its code is behind the #, which no server ever sees. */
const joinLink = (code: string) => `${window.location.origin}/join#${code}`;

export function DeviceQr({
  made,
  label,
  person,
  className,
}: {
  made: DeviceLink;
  label: string;
  // Whose own phone it is for.
  person?: string | undefined;
  className?: string | undefined;
}) {
  const link = joinLink(made.code);
  const [now] = React.useState(() => new Date());
  const until = dayInLine(made.until, now);
  return (
    <div
      className={cn(
        'motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 flex flex-col items-center gap-3 motion-safe:duration-300',
        className,
      )}
    >
      {/* Black on white, so any phone camera reads it. */}
      <QRCode value={link} size={512}>
        <div className="rounded-2xl bg-paper p-3 ring-1 ring-foreground/8">
          <QRCodeSvg
            role="img"
            aria-label={label}
            className="size-48! overflow-hidden rounded-sm *:size-full"
          />
        </div>
      </QRCode>
      <p className="max-w-xs text-center text-sm text-balance text-muted-foreground">
        {person ? teamWords.device.qrLineOwn(person, until) : teamWords.device.qrLine(until)}
      </p>
      <CopyButton value={link} label={teamWords.device.copy} className="h-11 font-semibold" />
    </div>
  );
}
