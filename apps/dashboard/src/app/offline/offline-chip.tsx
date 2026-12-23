// The top bar's "3 not sent" (T180): only on a phone that sells offline, only while sales wait on it.
// A tap opens the list of sales on this phone.
import { CloudOffIcon, CircleAlertIcon } from 'lucide-react';
import { newOrderWords, offlineWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@smartapp/ui/components/popover';
import { cn } from 'cn';
import { useOnlineStatus } from '../use-online-status.js';
import { useOfflineSales } from './offline-context.js';

const W = offlineWords.unsent;
const S = offlineWords.sale;

export function OfflineChip({
  always = false,
  className,
}: {
  // New order (T201): every owner sees the sign there, also one whose phone doesn't sell offline.
  always?: boolean | undefined;
  className?: string | undefined;
}) {
  const { unsent, needsCheck, openList, armed, view } = useOfflineSales();
  const online = useOnlineStatus();
  const label = view?.identity?.label ?? null;
  if (unsent === 0) {
    // T190: a phone selling offline shows a small Offline sign; a tap gives what works and what doesn't.
    const sells = armed && label !== null;
    if (online || !(sells || always)) return null;
    return (
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              data-testid="offline-sign"
              aria-label={sells ? S.chipOfflineAria(label) : newOrderWords.offline.sign}
              className={cn(
                'h-11 shrink-0 gap-1.5 rounded-full border-warning/30 bg-warning-soft px-3 text-warning-text md:h-8 dark:bg-warning-soft',
                className,
              )}
            />
          }
        >
          <CloudOffIcon aria-hidden="true" />
          {S.chipOffline}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 gap-2 p-3 text-sm">
          <p className="font-semibold">{sells ? S.banner(label) : newOrderWords.offline.title}</p>
          <p className="text-muted-foreground">
            {sells ? S.needsInternet : newOrderWords.offline.note}
          </p>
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
