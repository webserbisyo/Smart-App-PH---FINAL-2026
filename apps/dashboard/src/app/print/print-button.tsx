import * as React from 'react';
import { BluetoothIcon, CircleAlertIcon, CircleCheckIcon, PrinterIcon } from 'lucide-react';
import { receiptWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import type { PrinterState } from './printer.js';
import { printerWays } from './printer-link.js';
import { PrinterSetup } from './printer-setup.js';

const W = receiptWords.print;

/** One print button with what became of its paper under it, and where to connect a printer when there is none (T234). */
export function PrintButton({
  label,
  jobKey,
  printer,
  primary = false,
  onPrint,
}: {
  label: string;
  jobKey: string;
  printer: PrinterState;
  // The one thing to do on this screen.
  primary?: boolean;
  onPrint: () => void;
}) {
  const [setup, setSetup] = React.useState(false);
  const job = printer.job?.key === jobKey ? printer.job.state : null;
  return (
    <>
      <Button
        type="button"
        variant={primary ? 'default' : 'outline'}
        className={cn('h-11 w-full gap-2', primary ? 'font-bold' : 'font-semibold')}
        disabled={job === 'printing'}
        onClick={onPrint}
      >
        {job === 'printing' ? <Spinner /> : <PrinterIcon aria-hidden="true" />}
        {job === 'printing' ? W.printing : job ? W.again : label}
      </Button>
      <p role="status" className="flex items-center justify-center gap-1.5 text-sm empty:hidden">
        {job === 'sent' ? (
          <>
            <CircleCheckIcon aria-hidden="true" className="size-4 text-success-text" />
            <span className="font-semibold text-success-text">{W.sent}</span>
          </>
        ) : job === 'failed' ? (
          <>
            <CircleAlertIcon aria-hidden="true" className="size-4 text-destructive-text" />
            <span className="font-semibold text-destructive-text">{W.failed}</span>
          </>
        ) : null}
      </p>
      {printer.status === 'none' && printerWays().length > 0 ? (
        <Button
          type="button"
          variant="ghost"
          className="h-11 w-full gap-2 text-muted-foreground md:h-9"
          onClick={() => setSetup(true)}
        >
          <BluetoothIcon aria-hidden="true" />
          {W.connect}
        </Button>
      ) : null}
      <ResponsiveDialog
        open={setup}
        onOpenChange={setSetup}
        title={receiptWords.printer.title}
        scroll
      >
        <PrinterSetup />
      </ResponsiveDialog>
    </>
  );
}
