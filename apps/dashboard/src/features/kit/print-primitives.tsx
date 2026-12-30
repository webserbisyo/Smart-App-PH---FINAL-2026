import * as React from 'react';
import { RECEIPT_START } from '@smartapp/core';
import { PrintPaper } from '@/app/print/print-paper';
import { PrinterSetup } from '@/app/print/printer-setup';
import { receiptDoc, type ReceiptOrder } from '@/app/print/receipt-doc';
import { KitSection } from './kit-section.js';

const AT = '2026-12-30T05:05:00.000Z';
const ORDER: ReceiptOrder = {
  orderNo: 42,
  type: 'pickup',
  status: 'preparing',
  placedAt: AT,
  dueAt: AT,
  scheduledAt: '2027-01-02T07:00:00.000Z',
  customerName: 'Maria Concepcion Dela Rosa Villanueva',
  lines: [
    {
      name: 'Mushroom Swiss Smash with everything on top',
      variantLabel: 'Double',
      optionLabels: ['Kanto sauce', 'Jalapeño'],
      note: 'no onions',
      qty: 12,
      lineTotal: 1_234_500,
    },
  ],
  totals: { subtotal: 1_234_500, discount: 50_000, deliveryFee: 0, total: 1_184_500 },
  discountLabel: 'Suki discount',
  voucher: null,
  rewardTitle: null,
  paymentMethod: 'cash',
  balanceMethod: null,
  paymentStatus: 'unpaid',
  paidAmount: 500_000,
  returnedAmount: 0,
  pickupCode: 'K7QX',
  takenBy: { kind: 'staff', person: { id: 'kit', role: 'cashier', name: 'Mika', avatar: null } },
  memberStamps: { have: 12, goal: 12 },
};

/** The shop's printed receipt and this device's printer (T234). */
export function PrintPrimitiveSections() {
  const doc = React.useMemo(
    () =>
      receiptDoc({
        order: ORDER,
        shopName: 'Kanto Smash Burgers',
        logo: `${import.meta.env.BASE_URL}brand/smartappph-mark-gradient.webp`,
        shopUrl: 'https://example.com',
        settings: {
          look: RECEIPT_START,
          address: '28 Bayan-Bayanan Ave., Marikina City',
          reviewUrl: null,
          facebookUrl: null,
        },
      }),
    [],
  );
  return (
    <>
      <KitSection
        title="The shop's receipt (T234)"
        library="composition, with DiceUI QR Code"
        path="apps/dashboard/src/app/print/print-paper.tsx"
        usedIn="Settings › Receipt, after a sale, an order's Receipt window; the same blocks go to the printer and the saved picture"
      >
        <div className="flex flex-wrap items-start justify-center gap-6 rounded-2xl border bg-muted/50 p-4">
          <PrintPaper doc={doc} paper="58" className="mx-0" />
          <PrintPaper doc={doc} paper="80" className="mx-0" />
        </div>
      </KitSection>
      <KitSection
        title="This device's printer (T234)"
        library="composition of Button, Switch and Toggle Group"
        path="apps/dashboard/src/app/print/printer-setup.tsx"
        usedIn="Settings › Receipt, and Connect a printer after a sale"
      >
        <div className="max-w-xl">
          <PrinterSetup />
        </div>
      </KitSection>
    </>
  );
}
