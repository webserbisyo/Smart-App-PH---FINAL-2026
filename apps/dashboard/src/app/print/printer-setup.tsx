import { BluetoothIcon, CircleCheckIcon, PrinterIcon, ReceiptTextIcon } from 'lucide-react';
import { receiptWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Switch } from '@smartapp/ui/components/switch';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { ChoiceChips } from '../choice-chips.js';
import { saveTicketPaper, useTicketPaper } from '../orders/ticket-paper.js';
import { connectPrinter, forgetPrinter, setAutoPrint, usePrinter, wakePrinter } from './printer.js';
import { printerWays } from './printer-link.js';

const W = receiptWords.printer;

/**
 * This device's receipt printer (T234): connect it, try it, let it print by itself, and the paper in it. In Settings and,
 * for a cashier who can't open Settings, on the screen after a sale. Saves at once and only on this device.
 */
export function PrinterSetup({ onTest }: { onTest?: (() => void) | undefined }) {
  const printer = usePrinter();
  const paper = useTicketPaper();
  const phone = useFormFactor() === 'phone';
  const ways = printerWays();
  const [first] = ways;
  const on = printer.status !== 'none';
  const ready = printer.status === 'ready';

  const connect = (work: Promise<boolean>) =>
    void work.then((done) => {
      if (done) notify({ title: W.connected, tone: 'success' });
    });

  const words = !on
    ? first
      ? { title: phone ? W.none.phone : W.none.computer, line: W.noneLine }
      : { title: W.cannot, line: W.cannotLine }
    : { title: printer.name ?? W.ready, line: ready ? W.readyLine : W.asleep };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-12 shrink-0 items-center justify-center rounded-xl [&_svg]:size-6',
            ready ? 'bg-success-soft text-success-text' : 'bg-accent text-primary',
          )}
        >
          <PrinterIcon />
        </span>
        <div className="flex min-w-40 flex-1 flex-col">
          <p className="flex items-center gap-1.5 font-bold">
            {words.title}
            {ready ? (
              <CircleCheckIcon aria-hidden="true" className="size-4 text-success-text" />
            ) : null}
          </p>
          <p className="text-sm text-muted-foreground">{words.line}</p>
        </div>
        {ready && onTest ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 gap-2 font-bold max-sm:w-full"
            onClick={onTest}
          >
            <ReceiptTextIcon aria-hidden="true" />
            {W.test}
          </Button>
        ) : null}
        {!ready && first ? (
          <Button
            type="button"
            className="h-11 gap-2 font-bold max-sm:w-full"
            disabled={printer.looking}
            onClick={() => connect(on ? wakePrinter() : connectPrinter(first))}
          >
            <BluetoothIcon aria-hidden="true" />
            {printer.looking ? W.looking : W.connect}
          </Button>
        ) : null}
      </div>

      {!on && first === 'serial' && ways.includes('ble') ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2">
          <p className="min-w-40 flex-1 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{W.other}</span> {W.otherLine}
          </p>
          <Button
            type="button"
            variant="outline"
            className="h-11 md:h-9"
            disabled={printer.looking}
            onClick={() => connect(connectPrinter('ble'))}
          >
            {W.otherButton}
          </Button>
        </div>
      ) : null}

      {on ? (
        <div className="flex min-h-11 items-center gap-3">
          <label htmlFor="print-by-itself" className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">{W.auto}</span>
            <span className="text-xs text-muted-foreground">{W.autoHelp}</span>
          </label>
          <Switch id="print-by-itself" checked={printer.auto} onCheckedChange={setAutoPrint} />
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <p id="receipt-paper" className="text-sm font-medium">
          {W.paper}
        </p>
        <ChoiceChips
          label={W.paper}
          labelledBy="receipt-paper"
          value={paper === 'a4' ? null : paper}
          onChange={saveTicketPaper}
          className="grid grid-cols-2"
          itemClassName="justify-center"
          choices={[
            { value: '58', label: W.papers['58'] },
            { value: '80', label: W.papers['80'] },
          ]}
        />
        <p className="text-xs text-muted-foreground">{W.paperHelp}</p>
      </div>

      {on ? (
        <Button
          type="button"
          variant="ghost"
          className="h-11 self-start text-muted-foreground md:h-9"
          onClick={() =>
            void forgetPrinter().then(() => notify({ title: W.forgotten, tone: 'info' }))
          }
        >
          {W.forget}
        </Button>
      ) : null}
    </div>
  );
}
