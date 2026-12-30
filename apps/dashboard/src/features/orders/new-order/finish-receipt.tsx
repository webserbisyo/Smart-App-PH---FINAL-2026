import * as React from 'react';
import { ImageDownIcon } from 'lucide-react';
import { newOrderWords, type OwnerOrder, receiptWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { useTicketPaper } from '@/app/orders/ticket-paper';
import { PrintButton } from '@/app/print/print-button';
import { PrintPaper } from '@/app/print/print-paper';
import { rollOf } from '@/app/print/printer';
import { receiptKey, useReceiptPaper, useReceiptPrinter } from '@/app/print/use-receipt';

/** The shop's own receipt after a sale (T234), as it comes out of the printer. */
export function FinishReceipt({ order, received }: { order: OwnerOrder; received: number }) {
  const paper = rollOf(useTicketPaper());
  const { doc } = useReceiptPaper(order, received);
  return (
    <div className="w-full rounded-2xl border bg-muted/50 px-3 py-6">
      {doc ? (
        <PrintPaper doc={doc} paper={paper} />
      ) : (
        <Skeleton className="mx-auto h-96 w-64 max-w-full rounded-lg" />
      )}
    </div>
  );
}

/** Save picture on Pro: the receipt, as wide as this device's paper. */
export function SaveReceipt({
  orderId,
  received,
}: {
  orderId: OwnerOrder['id'];
  received: number;
}) {
  const { save } = useReceiptPrinter();
  const [saving, setSaving] = React.useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      className="h-11 gap-2 md:h-9"
      disabled={saving}
      onClick={() => {
        setSaving(true);
        void save(orderId, received).then(() => setSaving(false));
      }}
    >
      <ImageDownIcon aria-hidden="true" />
      {newOrderWords.done.save}
    </Button>
  );
}

/**
 * Print receipt after a sale (T234). With a printer ready it comes out by itself, once, when money came in; the button then
 * prints it again. Without one it opens the browser's own print window, and says where to connect one.
 */
export function FinishPrint({
  orderId,
  received,
  paid,
}: {
  orderId: OwnerOrder['id'];
  received: number;
  paid: boolean;
}) {
  const { print, printBySelf, printer, node } = useReceiptPrinter();
  const auto = React.useEffectEvent(() => {
    if (paid) printBySelf(orderId, received);
  });

  React.useEffect(() => {
    if (printer.status === 'ready') auto();
  }, [printer.status]);

  return (
    <>
      <PrintButton
        label={receiptWords.print.receipt}
        jobKey={receiptKey(orderId)}
        printer={printer}
        onPrint={() => void print(orderId, received)}
      />
      {node}
    </>
  );
}
