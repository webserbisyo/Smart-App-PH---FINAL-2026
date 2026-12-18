// The top bar's "3 not sent" (T180): only on a phone that sells offline, only while sales wait on it.
// A tap opens the list of sales on this phone.
import { CloudOffIcon, CircleAlertIcon } from 'lucide-react';
import { offlineWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@smartapp/ui/components/popover';
import { cn } from 'cn';
import { useOnlineStatus } from '../use-online-status.js';
import { useOfflineSales } from './offline-context.js';

const W = offlineWords.unsent;
const S = offlineWords.sale;

export function OfflineChip({ className }: { className?: string | undefined }) {
  const { unsent, needsCheck, openList, armed, view } = useOfflineSales();
  const online = useOnlineStatus();
  const label = view?.identity?.label ?? null;
  if (unsent === 0) {
    // T190: a phone selling offline shows a small Offline sign; a tap gives what works and what doesn't.
    if (online || !armed || label === null) return null;
    return (
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              data-testid="offline-sign"
              aria-label={S.chipOfflineAria(label)}
              className={cn(
                'h-11 shrink-0 gap-1.5 rounded-full border-warning/30 px-3 text-warning-text md:h-8',
                className,
              )}
            />
          }
        >
          <CloudOffIcon aria-hidden="true" />
          {S.chipOffline}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 gap-2 p-3 text-sm">
          <p className="font-semibold">{S.banner(label)}</p>
          <p className="text-muted-foreground">{S.needsInternet}</p>
        </PopoverContent>
      </Popover>
    );
  }
  const check = needsCheck > 0;
  return (
    <Button
      variant="outline"
      size="sm"
      data-testid="offline-chip"
      aria-label={W.chipAria(unsent)}
      onClick={openList}
      className={cn(
        'h-11 shrink-0 gap-1.5 rounded-full px-3 tabular-nums md:h-8',
        check
          ? 'border-destructive/30 text-destructive-text'
          : 'border-warning/30 text-warning-text',
        className,
      )}
    >
      {check ? <CircleAlertIcon aria-hidden="true" /> : <CloudOffIcon aria-hidden="true" />}
      {check ? W.chipCheck(needsCheck) : W.chip(unsent)}
    </Button>
  );
}
