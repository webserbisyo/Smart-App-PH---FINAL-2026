import type { ReactNode } from 'react';
import { ArrowLeftIcon, KeyRoundIcon, XIcon } from 'lucide-react';
import { addMemberWords, membersWords, type PinSettings } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';

const W = addMemberWords;

/** The top of the Add member and Add a list panels: the step's title, Back on a later step, and Close. */
export function SheetHead({
  title,
  subtitle,
  onBack,
  onClose,
}: {
  title: string;
  subtitle?: ReactNode;
  onBack?: (() => void) | undefined;
  onClose?: (() => void) | undefined;
}) {
  return (
    <div className="flex shrink-0 items-start gap-2 border-b px-4 py-3">
      {onBack ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={W.back}
          className="-ml-2 size-11 shrink-0 md:size-9"
          onClick={onBack}
        >
          <ArrowLeftIcon />
        </Button>
      ) : null}
      <div className="min-w-0 flex-1 py-1">
        <h2 className="text-lg leading-tight font-bold wrap-anywhere">{title}</h2>
        {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {onClose ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={membersWords.panel.close}
          className="size-11 shrink-0 md:size-9"
          onClick={onClose}
        >
          <XIcon />
        </Button>
      ) : null}
    </div>
  );
}

/** Which starter PIN the new members get, and the way to change it. */
export function StarterLine({
  settings,
  online,
  onChange,
}: {
  settings: PinSettings | undefined;
  online: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted px-3 py-2 text-sm">
      <KeyRoundIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{W.starter}</span>
        {settings ? (
          <span className="block text-muted-foreground">
            {W.settingsLine(settings.length, settings.sharedPin !== null)}
          </span>
        ) : null}
      </p>
      <Button
        type="button"
        variant="outline"
        className="h-11 shrink-0 md:h-9"
        disabled={!settings || !online}
        onClick={onChange}
      >
        {W.changeSettings}
      </Button>
    </div>
  );
}
