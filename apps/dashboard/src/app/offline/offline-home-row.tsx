// Home's "Check offline sales" row (T180): only on a phone that sells offline, only while sales on it wait
// to send or need a look. Open shows the list of sales on this phone.
import { CircleAlertIcon, CloudOffIcon } from 'lucide-react';
import { offlineWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Notice } from '../notice.js';
import { useOfflineSales } from './offline-context.js';

export function OfflineHomeRow() {
  const { unsent, needsCheck, openList } = useOfflineSales();
  if (unsent === 0) return null;
  const check = needsCheck > 0;
  return (
    <Notice
      tone={check ? 'error' : 'warning'}
      icon={check ? <CircleAlertIcon className="size-4" /> : <CloudOffIcon className="size-4" />}
      action={
        <Button variant="outline" className="h-11 w-full sm:w-auto md:h-8" onClick={openList}>
          {offlineWords.home.open}
        </Button>
      }
    >
      {check ? offlineWords.home.title(needsCheck) : offlineWords.home.waiting(unsent)}
    </Notice>
  );
}
