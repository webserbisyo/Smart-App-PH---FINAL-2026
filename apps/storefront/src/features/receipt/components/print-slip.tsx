'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { OrderReceipt, Storefront } from '@smartapp/core';
import { ThermalSlip } from './thermal-slip';

// How long to wait at most for the slip's QR to draw before the print dialog opens anyway.
const QR_WAIT_MS = 2000;
const QR_POLL_MS = 100;

export interface PrintSlipProps {
  readonly order: OrderReceipt;
  readonly storefront: Storefront;
  readonly receiptUrl: string;
  readonly onDone: () => void;
}

/**
 * Print or save as PDF (T154): only the paper slip prints, the same one as on the page, with its QR. It
 * mounts at the end of <body> as the print ticket, so the shared print rules (globals.css) hide the rest
 * of the page (the header, the dock, toasts, the open menu) and print it 100 mm wide at the top of an A4
 * or Letter page. The dialog opens once the QR is drawn, and the slip leaves after printing.
 */
export function PrintSlip({ order, storefront, receiptUrl, onDone }: PrintSlipProps) {
  useEffect(() => {
    let waited = 0;
    let timer = 0;
    const tryPrint = () => {
      const drawn = document.querySelector("[data-slot='print-ticket'] svg");
      if (drawn || waited >= QR_WAIT_MS) {
        window.addEventListener('afterprint', onDone, { once: true });
        window.print();
        return;
      }
      waited += QR_POLL_MS;
      timer = window.setTimeout(tryPrint, QR_POLL_MS);
    };
    // A frame first, so the menu that opened this has closed before the page is printed.
    timer = window.setTimeout(tryPrint, QR_POLL_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', onDone);
    };
  }, [onDone]);

  return createPortal(
    <div data-slot="print-ticket" data-paper="a4" className="hidden print:block">
      <ThermalSlip order={order} storefront={storefront} receiptUrl={receiptUrl} forPrint />
    </div>,
    document.body,
  );
}
