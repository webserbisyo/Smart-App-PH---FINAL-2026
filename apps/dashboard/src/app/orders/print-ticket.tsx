import * as React from 'react';
import { createPortal } from 'react-dom';
import type { BoardOrder, OwnerOrder } from '@smartapp/core';
import {
  errorWords,
  formatClock,
  formatManila,
  formatPeso,
  formatPhPhone,
  manilaDate,
  ordersWords,
} from '@smartapp/core';
import { errorCodeOf, useOrderDetail } from '@smartapp/data';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ThermalReceiptCard,
  type ThermalReceiptItem,
} from '@smartapp/ui/vendor/opensource-ui/thermal-receipt';
import { storefrontUrl } from '../shop-link.js';
import { useShop } from '../shop.js';
import { useTicketPaper } from './ticket-paper.js';
import { orderNoLabel } from './order-ticket-label.js';
import { lineDetails, ticketPaymentLine } from './ticket-lines.js';

/** The customer's receipt link, the same one the QR on their phone opens. */
export function receiptLink(slug: string, token: string): string {
  return `${storefrontUrl(slug)}/o/${token}`;
}

export interface PrintTicketProps {
  order: OwnerOrder;
  shopName: string;
  receiptUrl: string;
  now: Date;
  /** The member's stamps toward the prize, from the board card (the full order does not carry them). */
  memberStamps?: BoardOrder['memberStamps'] | undefined;
  /** Called once the QR is drawn (or failed), so printing waits for it. */
  onReady?: (() => void) | undefined;
}

/** "12:04 AM" today, "Sat, Nov 29, 3:30 PM" on any other day. */
function clockOrDay(value: string, now: Date): string {
  return manilaDate(value) === manilaDate(now)
    ? formatClock(value)
    : formatManila(value, 'datetime');
}

function Divider() {
  return <div className="my-3 border-t border-dashed border-border-strong" />;
}

/**
 * The printed kitchen ticket (O5, laid out again in T131): what the kitchen calls first (order number and
 * type), when it is due, who it is for, every line with its size and add-ons on their own lines, the order
 * note and prize apart from the items, the total and what is left to collect, then the receipt QR and the
 * pickup code. Built on the installed Thermal Receipt; globals.css prints it black on white at the width of
 * the paper this device chose (`ticket-paper.ts`) and hides the rest of the page.
 */
export function PrintTicket({
  order,
  shopName,
  receiptUrl,
  now,
  memberStamps,
  onReady,
}: PrintTicketProps) {
  const P = ordersWords.print;
  const { totals } = order;

  const items = React.useMemo<ThermalReceiptItem[]>(() => {
    const rows: ThermalReceiptItem[] = order.lines.map((line, idx) => ({
      key: `line-${idx}`,
      name: `${line.qty}x ${line.name}`,
      price: formatPeso(line.lineTotal),
      details: lineDetails(line),
    }));
    // The delivery fee is a row above the subtotal, so the rows add up to it (like the customer's slip).
    if (order.totals.deliveryFee > 0) {
      rows.push({
        key: 'delivery-fee',
        name: ordersWords.print.deliveryFee,
        price: formatPeso(order.totals.deliveryFee),
      });
    }
    return rows;
  }, [order.lines, order.totals.deliveryFee]);

  const paymentLine = ticketPaymentLine(order);
  const who = memberStamps
    ? P.memberStamps(memberStamps.have, memberStamps.goal)
    : order.isMember
      ? ordersWords.ticket.member
      : order.isFirstOrder
        ? ordersWords.ticket.firstOrder
        : null;
  const note = order.note?.trim();
  const discountProps =
    totals.discount > 0 ? { taxLabel: P.discount, tax: formatPeso(-totals.discount) } : {};

  const header = (
    <div data-slot="print-ticket-header">
      <p className="text-center text-sm font-bold tracking-widest uppercase">{shopName}</p>
      <Divider />
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-3xl font-bold tabular-nums">{orderNoLabel(order.orderNo)}</p>
        <p className="text-base font-bold uppercase">{ordersWords.types[order.type]}</p>
      </div>
      <p className="mt-1 text-sm font-semibold">{P.due(clockOrDay(order.dueAt, now))}</p>
      <p className="text-xs">{P.placed(clockOrDay(order.placedAt, now))}</p>
      <Divider />
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <p className="min-w-0 text-sm font-semibold break-words">{order.customerName}</p>
        {who ? <p className="shrink-0 text-xs font-semibold">{who}</p> : null}
      </div>
      {order.customerPhone ? <p className="text-xs">{formatPhPhone(order.customerPhone)}</p> : null}
      {order.type === 'delivery' && order.deliveryAddress ? (
        <p className="mt-1 text-xs leading-snug break-words">
          {P.deliverTo(order.deliveryAddress)}
        </p>
      ) : null}
    </div>
  );

  const notice =
    note || order.rewardTitle ? (
      <div data-slot="print-ticket-notice" className="flex flex-col gap-1 text-sm font-bold">
        {note ? <p className="break-words">{P.note(note)}</p> : null}
        {order.rewardTitle ? <p className="break-words">{P.prize(order.rewardTitle)}</p> : null}
      </div>
    ) : undefined;

  return (
    <ThermalReceiptCard
      storeName={shopName}
      orderId={orderNoLabel(order.orderNo)}
      date={P.due(clockOrDay(order.dueAt, now))}
      header={header}
      notice={notice}
      items={items}
      subtotalLabel={P.subtotal}
      subtotal={formatPeso(totals.subtotal + totals.deliveryFee)}
      totalLabel={P.total}
      total={formatPeso(totals.total)}
      footer={P.footer}
      {...discountProps}
      code={
        <div className="flex w-full flex-col items-center gap-2">
          <p className="w-full border-y border-dashed border-border-strong py-2 text-center text-sm font-bold uppercase">
            {paymentLine}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <QRCode
              value={receiptUrl}
              size={80}
              {...(onReady ? { onGenerated: onReady, onError: onReady } : {})}
            >
              <QRCodeSvg />
            </QRCode>
            <div className="flex flex-col items-center">
              <p className="text-xs">{P.code(order.type)}</p>
              <p className="text-3xl font-bold tracking-widest">{order.pickupCode}</p>
              <p className="text-xs">{P.scan}</p>
            </div>
          </div>
        </div>
      }
    />
  );
}

// If the QR never reports back, print anyway after this long.
const QR_WAIT_MS = 2000;

function PrintJob({
  slug,
  orderId,
  memberStamps,
  onDone,
}: {
  slug: string;
  orderId: string;
  memberStamps: BoardOrder['memberStamps'] | undefined;
  onDone: () => void;
}) {
  const shop = useShop();
  const paper = useTicketPaper();
  const { data, isError, error } = useOrderDetail(slug, orderId);
  const [qrReady, setQrReady] = React.useState(false);
  const markReady = React.useCallback(() => setQrReady(true), []);
  const now = React.useMemo(() => new Date(), []);

  React.useEffect(() => {
    if (!isError) return;
    notify({ title: errorWords(errorCodeOf(error)), tone: 'error' });
    onDone();
  }, [isError, error, onDone]);

  React.useEffect(() => {
    if (!data) return;
    const id = window.setTimeout(markReady, QR_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [data, markReady]);

  React.useEffect(() => {
    if (!data || !qrReady) return;
    window.addEventListener('afterprint', onDone, { once: true });
    const id = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('afterprint', onDone);
    };
  }, [data, qrReady, onDone]);

  return (
    <div data-slot="print-ticket" data-paper={paper} className="hidden print:block">
      {data && (
        <PrintTicket
          order={data}
          shopName={shop.name}
          receiptUrl={receiptLink(data.slug, data.token)}
          now={now}
          memberStamps={memberStamps}
          onReady={markReady}
        />
      )}
    </div>
  );
}

/**
 * Print one order's ticket through the browser print dialog. The full order loads first (every line),
 * then the ticket mounts at the end of <body> and the dialog opens once its QR is drawn.
 */
export function usePrintTicket(slug: string) {
  const [job, setJob] = React.useState<{
    orderId: string;
    memberStamps: BoardOrder['memberStamps'] | undefined;
    n: number;
  } | null>(null);
  const print = React.useCallback((orderId: string, memberStamps?: BoardOrder['memberStamps']) => {
    setJob((prev) => ({ orderId, memberStamps, n: (prev?.n ?? 0) + 1 }));
  }, []);
  const done = React.useCallback(() => setJob(null), []);
  const node =
    job && typeof document !== 'undefined'
      ? createPortal(
          <PrintJob
            key={job.n}
            slug={slug}
            orderId={job.orderId}
            memberStamps={job.memberStamps}
            onDone={done}
          />,
          document.body,
        )
      : null;
  return { print, isPrinting: job !== null, node };
}
