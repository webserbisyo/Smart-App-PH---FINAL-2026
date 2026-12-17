// The top bar's "3 not sent" (T180): only on a phone that sells offline, only while sales wait on it.
// A tap opens the list of sales on this phone.
import { CloudOffIcon, CircleAlertIcon } from 'lucide-react';
import { offlineWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { useOfflineSales } from './offline-context.js';

const W = offlineWords.unsent;

export function OfflineChip({ className }: { className?: string | undefined }) {
  const { unsent, needsCheck, openList } = useOfflineSales();
  if (unsent === 0) return null;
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
