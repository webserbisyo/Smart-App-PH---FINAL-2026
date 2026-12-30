import * as React from 'react';
import { createPortal } from 'react-dom';
import type { BoardOrder, OwnerOrder } from '@smartapp/core';
import {
  freeDeliveryLabel,
  errorWords,
  formatPeso,
  formatPhPhone,
  ordersWords,
  receiptWords,
} from '@smartapp/core';
import { slipStateWords } from '@smartapp/core/rules/order-summary';
import { errorCodeOf, useFetchOrder, useOrderDetail } from '@smartapp/data';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ThermalReceiptCard,
  type ThermalReceiptItem,
} from '@smartapp/ui/vendor/opensource-ui/thermal-receipt';
import { printDirect, usePrinter } from '../print/printer.js';
import { ticketDoc } from '../print/ticket-doc.js';
import { storefrontUrl } from '../shop-link.js';
import { useShop } from '../shop.js';
import { useIsPro } from '../use-is-pro.js';
import { useTicketPaper } from './ticket-paper.js';
import { orderNoLabel } from './order-ticket-label.js';
import {
  clockOrDay,
  lineDetails,
  ticketPaymentLine,
  ticketShowsCode,
  ticketStateLine,
  ticketWho,
} from './ticket-lines.js';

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
    const free = freeDeliveryLabel(order.voucher);
    if (order.totals.deliveryFee > 0 || free) {
      rows.push({
        key: 'delivery-fee',
        name: free ?? ordersWords.print.deliveryFee,
        price: formatPeso(order.totals.deliveryFee),
      });
    }
    return rows;
  }, [order.lines, order.totals.deliveryFee, order.voucher]);

  const paymentLine = ticketPaymentLine(order);
  const stateLine = ticketStateLine(order);
  const who = ticketWho(order, memberStamps);
  const note = order.note?.trim();
  const discountProps =
    totals.discount > 0
      ? { taxLabel: order.discountLabel ?? P.discount, tax: formatPeso(-totals.discount) }
      : {};

  const header = (
    <div data-slot="print-ticket-header">
      <p className="text-center text-sm font-bold tracking-widest uppercase">{shopName}</p>
      <Divider />
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-3xl font-bold tabular-nums">{orderNoLabel(order.orderNo)}</p>
        <p className="text-base font-bold uppercase">{ordersWords.types[order.type]}</p>
      </div>
      {/* What the order and its payment are now (T170): a thick box the kitchen can't miss. */}
      <p
        data-slot="print-ticket-state"
        className="mt-2 border-2 border-border-strong px-2 py-1 text-center text-sm font-bold"
      >
        {stateLine}
      </p>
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
          {order.returnedAmount > 0 ? (
            <p className="flex w-full justify-between text-sm">
              <span>{slipStateWords.givenBack}</span>
              <span>{formatPeso(-order.returnedAmount)}</span>
            </p>
          ) : null}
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
              {ticketShowsCode(order) ? (
                <>
                  <p className="text-xs">{P.code(order.type)}</p>
                  <p className="text-3xl font-bold tracking-widest">{order.pickupCode}</p>
                </>
              ) : null}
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
 * Save one order's ticket as a picture (T170): the full order loads (usually already there from the open
 * panel), the picture is drawn on a canvas at the roll's width, then the phone's share sheet (Save Image)
 * or, on a computer, a download.
 */
function SaveJob({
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
  const started = React.useRef(false);

  React.useEffect(() => {
    if (!isError) return;
    notify({ title: errorWords(errorCodeOf(error)), tone: 'error' });
    onDone();
  }, [isError, error, onDone]);

  React.useEffect(() => {
    if (!data || started.current) return;
    started.current = true;
    void (async () => {
      try {
        const [{ drawTicketPicture }, { savePicture }] = await Promise.all([
          import('./ticket-picture.js'),
          import('@smartapp/ui/lib/save-qr'),
        ]);
        const blob = await drawTicketPicture({
          order: data,
          shopName: shop.name,
          receiptUrl: receiptLink(data.slug, data.token),
          now: new Date(),
          memberStamps,
          paper,
        });
        await savePicture(blob, `ticket-${orderNoLabel(data.orderNo).replace('#', '')}`, {
          phoneOnly: true,
        });
      } catch {
        notify({ title: ordersWords.detail.saveTicketFailed, tone: 'error' });
      } finally {
        onDone();
      }
    })();
  }, [data, shop.name, memberStamps, paper, onDone]);

  return null;
}

type TicketJob = {
  kind: 'print' | 'save';
  orderId: string;
  memberStamps: BoardOrder['memberStamps'] | undefined;
  n: number;
};

/**
 * Print one order's ticket through the browser print dialog, or save it as a picture (T170). For print the
 * full order loads first (every line), then the ticket mounts at the end of <body> and the dialog opens
 * once its QR is drawn. On Pro with a printer of its own on this device (T234) the ticket goes straight to it.
 */
export function usePrintTicket(slug: string) {
  const [job, setJob] = React.useState<TicketJob | null>(null);
  const shop = useShop();
  const { pro } = useIsPro();
  const direct = usePrinter().status === 'ready' && pro;
  const fetchOrder = useFetchOrder(slug);
  const start = React.useCallback(
    (kind: TicketJob['kind'], orderId: string, memberStamps?: BoardOrder['memberStamps']) => {
      setJob((prev) => ({ kind, orderId, memberStamps, n: (prev?.n ?? 0) + 1 }));
    },
    [],
  );
  const print = React.useCallback(
    (orderId: string, memberStamps?: BoardOrder['memberStamps']) => {
      if (!direct) return start('print', orderId, memberStamps);
      void printDirect(`ticket:${orderId}`, async () => {
        const order = await fetchOrder(orderId);
        return ticketDoc({
          order,
          shopName: shop.name,
          receiptUrl: receiptLink(order.slug, order.token),
          now: new Date(),
          memberStamps,
        });
      }).then((sent) => {
        if (sent) notify({ title: receiptWords.print.sent, tone: 'success' });
      });
    },
    [start, direct, fetchOrder, shop.name],
  );
  const save = React.useCallback(
    (orderId: string, memberStamps?: BoardOrder['memberStamps']) =>
      start('save', orderId, memberStamps),
    [start],
  );
  const done = React.useCallback(() => setJob(null), []);
  const Job = job?.kind === 'save' ? SaveJob : PrintJob;
  const node =
    job && typeof document !== 'undefined'
      ? createPortal(
          <Job
            key={job.n}
            slug={slug}
            orderId={job.orderId}
            memberStamps={job.memberStamps}
            onDone={done}
          />,
          document.body,
        )
      : null;
  return { print, save, isPrinting: job !== null, node };
}
