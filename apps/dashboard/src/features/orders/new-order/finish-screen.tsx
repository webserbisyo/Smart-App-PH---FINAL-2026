import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  CopyIcon,
  ImageDownIcon,
  PlusIcon,
  PrinterIcon,
  ReceiptTextIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import {
  formatManila,
  formatPeso,
  newOrderWords,
  type OrderType,
  type OwnerOrderCreated,
  receiptWords,
} from '@smartapp/core';
import { useOrderDetail } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { notify } from '@smartapp/ui/compositions/notify';
import { copyText } from '@smartapp/ui/lib/copy-text';
import { cn } from 'cn';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { PrintTicket, receiptLink, usePrintTicket } from '@/app/orders/print-ticket';
import { useShop } from '@/app/shop';
import { useIsPro } from '@/app/use-is-pro';
import { FinishPrint, FinishReceipt, SaveReceipt } from './finish-receipt.js';

const W = newOrderWords;

/** What the composer knew when the order was made: enough to say what happened before the order loads. */
export interface FinishFacts {
  made: OwnerOrderCreated;
  type: OrderType;
  total: number;
  paidKind: 'paid' | 'part' | 'unpaid';
  partAmount: number;
  method: string;
  // Cash handed over (Charge only); 0 when not typed. Kept on this screen only, never saved.
  received: number;
  handedOver: boolean;
  customer: string;
  scheduledAt: string | null;
  // What the discount at the counter took off (T231), and its name.
  given: { label: string; amount: number } | null;
}

/**
 * After New order makes an order (T185, T186): a green check that draws itself, what happened (sale
 * complete, or pickup saved for a time), the change to give, and the slip as the customer and the kitchen
 * see it, with Print, Save picture and Copy link. New order starts the next one; View order opens it in
 * Orders.
 */
export function FinishScreen({ facts, onNext }: { facts: FinishFacts; onNext: () => void }) {
  const shop = useShop();
  const { pro } = useIsPro();
  const navigate = useNavigate();
  const printer = usePrintTicket(shop.slug);
  const detail = useOrderDetail(shop.slug, facts.made.orderId);
  const now = React.useMemo(() => new Date(), []);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const no = orderNoLabel(facts.made.orderNo);
  const later = facts.type !== 'walk_in';
  const paid =
    facts.paidKind === 'paid' ? facts.total : facts.paidKind === 'part' ? facts.partAmount : 0;
  const collect = Math.max(0, facts.total - paid);
  const change = facts.received > 0 ? facts.received - facts.total : null;
  const title = later
    ? W.done.scheduled(W.how[facts.type], no)
    : facts.paidKind === 'paid'
      ? W.done.sale(no)
      : W.done.made(no);
  const sub = later
    ? W.done.when(
        facts.scheduledAt ? formatManila(facts.scheduledAt, 'datetime') : W.schedule.soonestWhen,
      )
    : facts.handedOver
      ? W.done.handed
      : W.done.preparing;
  const code = detail.data?.pickupCode;
  const showCode = Boolean(code) && !facts.handedOver;

  React.useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, []);

  const rows: { key: string; label: string; value: string; strong?: boolean }[] = [
    { key: 'total', label: W.done.total, value: formatPeso(facts.total), strong: true },
    ...(facts.given
      ? [
          {
            key: 'given',
            label: facts.given.label,
            value: `−${formatPeso(facts.given.amount)}`,
          },
        ]
      : []),
    ...(paid > 0 ? [{ key: 'method', label: W.done.paidWith, value: facts.method }] : []),
    ...(facts.received > 0
      ? [{ key: 'received', label: W.done.received, value: formatPeso(facts.received) }]
      : []),
    ...(collect > 0 ? [{ key: 'collect', label: W.done.collect, value: formatPeso(collect) }] : []),
    { key: 'customer', label: W.done.customer, value: facts.customer },
    ...(showCode && code ? [{ key: 'code', label: W.done.code, value: code }] : []),
  ];

  const link = receiptLink(shop.slug, facts.made.token);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 pt-6 pb-10 md:px-6 lg:grid-cols-2 lg:items-start">
      <section
        aria-labelledby="new-order-done"
        className="flex flex-col items-center gap-4 rounded-2xl border bg-card p-5 text-center elevation-sm md:p-6"
      >
        <span className="animate-in zoom-in-50 fade-in-0 flex size-16 items-center justify-center rounded-full bg-success text-success-foreground duration-slow motion-reduce:animate-none">
          <DrawnCheckIcon className="size-9" />
        </span>
        <div className="flex flex-col gap-1">
          <h1
            id="new-order-done"
            ref={heading}
            tabIndex={-1}
            className="text-xl font-bold outline-none"
          >
            {title}
          </h1>
          <p className="text-sm text-muted-foreground">{sub}</p>
        </div>

        {change !== null && change > 0 ? (
          <div
            role="status"
            className="flex w-full items-center justify-between gap-3 rounded-xl bg-success-soft px-4 py-3 text-success-text"
          >
            <span className="text-sm font-semibold">{W.done.change}</span>
            <span className="text-3xl font-bold tabular-nums">{formatPeso(change)}</span>
          </div>
        ) : null}
        {collect > 0 ? (
          <p className="w-full rounded-xl bg-warning-soft px-4 py-2 text-sm font-semibold text-warning-text tabular-nums">
            {paid > 0
              ? W.dot(
                  W.money.paidOf(formatPeso(paid), formatPeso(facts.total)),
                  W.money.collect(formatPeso(collect)),
                )
              : W.done.unpaid(formatPeso(collect))}
          </p>
        ) : null}

        <dl className="flex w-full flex-col divide-y text-left text-sm">
          {rows.map((r) => (
            <div key={r.key} className="flex items-center justify-between gap-3 py-2">
              <dt className="text-muted-foreground">{r.label}</dt>
              <dd
                className={cn(
                  'min-w-0 truncate text-right tabular-nums',
                  r.strong ? 'text-base font-bold' : 'font-semibold',
                  r.key === 'code' && 'text-lg tracking-widest',
                )}
              >
                {r.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="flex w-full flex-col gap-2">
          <Button
            type="button"
            className="h-12 w-full gap-2 text-base font-semibold"
            onClick={onNext}
          >
            <PlusIcon aria-hidden="true" />
            {W.done.next}
          </Button>
          {pro ? (
            <FinishPrint orderId={facts.made.orderId} received={facts.received} paid={paid > 0} />
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-2 md:h-9"
              onClick={() => printer.print(facts.made.orderId)}
            >
              <PrinterIcon aria-hidden="true" />
              {pro ? receiptWords.print.ticket : W.done.print}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-2 md:h-9"
              onClick={() =>
                void navigate({ to: '/orders', search: { order: facts.made.orderId } })
              }
            >
              <ReceiptTextIcon aria-hidden="true" />
              {W.done.view}
            </Button>
            {pro ? (
              <SaveReceipt orderId={facts.made.orderId} received={facts.received} />
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="h-11 gap-2 md:h-9"
                onClick={() => printer.save(facts.made.orderId)}
              >
                <ImageDownIcon aria-hidden="true" />
                {W.done.save}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              className="h-11 gap-2 md:h-9"
              onClick={() =>
                void copyText(link).then((ok) => {
                  if (ok) notify({ title: W.linkCopied, tone: 'info' });
                })
              }
            >
              <CopyIcon aria-hidden="true" />
              {W.done.copy}
            </Button>
          </div>
        </div>
      </section>

      <section
        aria-label={pro ? receiptWords.print.paper : W.done.slip}
        className="flex flex-col items-center gap-2"
      >
        {detail.data ? (
          pro ? (
            <FinishReceipt order={detail.data} received={facts.received} />
          ) : (
            <div className="w-full max-w-sm">
              <PrintTicket
                order={detail.data}
                shopName={shop.name}
                receiptUrl={receiptLink(detail.data.slug, detail.data.token)}
                now={now}
              />
            </div>
          )
        ) : detail.isError ? (
          <p className="flex w-full max-w-sm items-start gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {W.done.slipError}
          </p>
        ) : (
          <Skeleton className="h-96 w-full max-w-sm rounded-2xl" />
        )}
      </section>
      {printer.node}
    </div>
  );
}
