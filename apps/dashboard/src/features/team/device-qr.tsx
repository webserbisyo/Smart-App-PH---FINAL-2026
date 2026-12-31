import * as React from 'react';
import { teamWords, type DeviceLink } from '@smartapp/core';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { cn } from 'cn';
import { dayInLine } from '@/app/team/when';
import { joinLink } from './join-link.js';
import { TeamCode } from './team-code.js';

export function DeviceQr({
  made,
  label,
  className,
}: {
  made: DeviceLink;
  label: string;
  className?: string | undefined;
}) {
  const link = joinLink(made.teamCode);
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
        {teamWords.device.qrLine(until)}
      </p>
      <CopyButton value={link} label={teamWords.device.copy} className="h-11 font-semibold" />
      <TeamCode code={made.teamCode} name={label} className="w-full max-w-xs" />
    </div>
  );
}
