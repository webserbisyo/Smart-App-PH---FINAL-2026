import { formatClock, teamWords, type DeviceLink } from '@smartapp/core';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { cn } from 'cn';

/** The link of a new device, once, for 15 minutes. Its code is behind the #, which no server ever sees. */
const joinLink = (code: string) => `${window.location.origin}/join#${code}`;

export function DeviceQr({
  made,
  label,
  className,
}: {
  made: DeviceLink;
  label: string;
  className?: string | undefined;
}) {
  const link = joinLink(made.code);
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
        {teamWords.device.qrLine(formatClock(made.until))}
      </p>
      <CopyButton value={link} label={teamWords.device.copy} className="h-11 font-semibold" />
    </div>
  );
}
