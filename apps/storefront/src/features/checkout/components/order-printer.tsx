'use client';

import { artPath, formatPeso, words } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@smartapp/ui/components/dialog';
import { ThermalReceiptCard } from '@smartapp/ui/vendor/opensource-ui/thermal-receipt';
import { formatManilaDateTime } from '../../receipt/receipt-rules';

export type PrinterState = 'printing' | 'printed' | 'jam' | 'offline';

// The slip shows the first few lines and "+ N more".
const SLIP_LINES = 4;

export interface PrinterSlip {
  storeName: string;
  now: string;
  lines: readonly { identity: string; qty: number; name: string; lineTotal: number }[];
  subtotal: number;
  total: number;
}

function slipItems(lines: PrinterSlip['lines']) {
  const more = lines.length > SLIP_LINES ? lines.length - SLIP_LINES + 1 : 0;
  const items = lines.slice(0, lines.length - more).map((line) => ({
    key: line.identity,
    name: `${line.qty}x ${line.name}`,
    price: formatPeso(line.lineTotal),
  }));
  if (more > 0) items.push({ key: 'more', name: words.checkout.printer.more(more), price: '' });
  return items;
}

export interface OrderPrinterProps {
  state: PrinterState | null;
  slip: PrinterSlip;
  // The error in words (paper jam), from the error code.
  error: string | null;
  onSkip: () => void;
  onRetry: () => void;
  onClose: () => void;
  // A jam the customer can fix here instead of trying again, e.g. "Remove sold-out item" (T127).
  fix?: { label: string; onClick: () => void } | null | undefined;
}

/**
 * Place order (decision R32): a Fluent printer feeds the order slip out line by line (Thermal Receipt)
 * while the order is sent, then the receipt opens. Skip opens it at once; an error is a paper jam with
 * Try again; offline says so. Composes the installed Dialog, so focus and Escape work as usual.
 */
export function OrderPrinter({
  state,
  slip,
  error,
  onSkip,
  onRetry,
  onClose,
  fix = null,
}: OrderPrinterProps) {
  const P = words.checkout.printer;
  const stuck = state === 'jam' || state === 'offline';
  const title =
    state === 'jam'
      ? P.jamTitle
      : state === 'offline'
        ? P.offlineTitle
        : state === 'printed'
          ? P.printed
          : P.printing;
  const hint =
    state === 'jam'
      ? (error ?? words.checkout.placeFailed)
      : state === 'offline'
        ? P.offlineHint
        : state === 'printed'
          ? P.printedHint
          : P.printingHint;

  return (
    <Dialog
      open={state !== null}
      onOpenChange={(open) => {
        // Only a stuck printer can be closed; a sending order can't be dismissed half way.
        if (!open && stuck) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-label={P.label}
        data-printer={state === 'offline' ? 'jam' : (state ?? undefined)}
        className="flex flex-col items-center gap-5 rounded-3xl p-6 text-center sm:max-w-sm"
      >
        <div aria-hidden="true" className="flex w-full flex-col items-center">
          <img
            src={artPath(state === 'offline' ? 'offline' : 'printer')}
            alt=""
            width={176}
            height={176}
            decoding="async"
            className="relative z-10 size-36 print-head object-contain drop-shadow-md"
          />
          {state === 'offline' ? null : (
            <div className="-mt-12 w-48 overflow-hidden px-2 pt-6 pb-3">
              <ThermalReceiptCard
                className="print-feed"
                storeName={slip.storeName}
                orderId={P.newOrder}
                date={formatManilaDateTime(slip.now)}
                items={slipItems(slip.lines)}
                subtotalLabel={words.basket.subtotal}
                subtotal={formatPeso(slip.subtotal)}
                totalLabel={words.basket.total}
                total={formatPeso(slip.total)}
              />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5" role="status" aria-live="polite">
          <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
          <DialogDescription className="text-pretty">{hint}</DialogDescription>
        </div>

        {stuck ? (
          <div className="flex w-full flex-col gap-2">
            {fix && state === 'jam' ? (
              <Button size="lg" className="h-11 rounded-full" onClick={fix.onClick}>
                {fix.label}
              </Button>
            ) : (
              <Button size="lg" className="h-11 rounded-full" onClick={onRetry}>
                {P.tryAgain}
              </Button>
            )}
            <Button variant="outline" size="lg" className="h-11 rounded-full" onClick={onClose}>
              {P.back}
            </Button>
          </div>
        ) : (
          <Button variant="ghost" size="lg" className="h-11 rounded-full px-6" onClick={onSkip}>
            {P.skip}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
