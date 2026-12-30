import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CloudOffIcon,
  CornerUpLeftIcon,
  HandCoinsIcon,
  ImageDownIcon,
  ImageIcon,
  MessageCircleIcon,
  MessageSquareTextIcon,
  PencilIcon,
  PhoneIcon,
  PrinterIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  StoreIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import type { BoardOrder, OwnerOfflineInfo, OwnerOrder, Totals } from '@smartapp/core';
import { slipTotals, splitRows } from '@smartapp/core/rules/order-summary';
import {
  PROOFS_PER_ORDER,
  askWords,
  balanceOf,
  discountLabel,
  freeDeliveryLabel,
  voucherLabel,
  editBlock,
  errorWords,
  formatManila,
  formatPeso,
  formatPhPhone,
  giveBackWords,
  isFinal,
  isPayLater,
  messagesWords,
  newOrderWords,
  offlineWords,
  orderChangeWords,
  ordersWords,
  receiptWords,
  payCountdown,
  soldFor,
  splitOf,
  words,
} from '@smartapp/core';
import { errorCodeOf, useAskForYes, useRecordGiveBack } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import {
  ThermalReceiptCard,
  type ThermalReceiptItem,
} from '@smartapp/ui/vendor/opensource-ui/thermal-receipt';
import { cn } from 'cn';
import { useMoneyRule } from '@/app/asks/use-money-rule';
import { LinePhoto } from '@/app/orders/item-photo';
import { MessengerOrderButton } from '@/app/orders/messenger-inbox';
import { chatWaits } from '@/app/orders/order-chat';
import { CustomerChip } from '@/app/orders/order-card';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { usePrintTicket } from '@/app/orders/print-ticket';
import { useTicketPaper } from '@/app/orders/ticket-paper';
import { PrintPaper } from '@/app/print/print-paper';
import { rollOf } from '@/app/print/printer';
import { useReceiptPaper, useReceiptPrinter } from '@/app/print/use-receipt';
import { useIsPro } from '@/app/use-is-pro';
import { ProofCard } from '@/app/orders/proof-card';
import { useNow } from '@/app/orders/use-now';
import { useOnlineStatus } from '@/app/use-online-status';
import { AskDialog } from './ask-dialog.js';
import { OrderDiscountRow } from './discount-row.js';
import { GivenBack, StillToSend } from './given-back.js';
import { hasPaymentStory, OrderPayments } from './order-payments.js';
import { RecordPayment } from './record-payment.js';

const P = ordersWords.panel;
const LINK = 'h-11 px-2 font-bold text-primary md:h-9';

/** One part of the order page: a title, what goes beside it, and a line under it. */
export function Section({
  title,
  after,
  action,
  children,
  className,
}: {
  title: string;
  // Right after the title: a count, or who made the order.
  after?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('space-y-3 border-b px-4 py-4 last:border-b-0', className)}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-bold">
          {title}
          {after}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- payment

/** How long a customer still has to send their payment, counting down. */
export function PayBy({ expiresAt }: { expiresAt: string | null }) {
  const now = useNow(1_000);
  if (!expiresAt) return null;
  const left = payCountdown(expiresAt, now);
  return left.expired ? null : (
    <span className="tabular-nums">{P.waitingPhotoLeft(left.label)}</span>
  );
}

/** One line that says how it is paid and how much: "Paid in cash ₱457", "Cash on pickup ₱702". */
function PayRow({ order }: { order: BoardOrder }) {
  const method = order.paymentMethod;
  const name = words.shop.paymentMethod[method];
  const paid = order.paymentStatus === 'paid';
  const { due } = balanceOf(order);
  const part = !paid && order.paidAmount > 0 && due > 0;
  const title = paid ? P.paidWith(method, name) : isPayLater(method) ? P.collect(order.type) : name;
  const split = splitOf(order);
  const line = paid
    ? order.balanceMethod && order.balanceMethod !== method && order.downpayment !== null
      ? P.paidSplit(
          formatPeso(order.downpayment),
          name,
          formatPeso(order.total - order.downpayment),
          words.shop.paymentMethod[order.balanceMethod],
        )
      : null
    : order.paymentStatus === 'refunded'
      ? words.shop.paymentStatus.refunded
      : part
        ? newOrderWords.money.paidOf(formatPeso(order.paidAmount), formatPeso(order.total))
        : split
          ? P.downpaymentFirst(formatPeso(split.first))
          : P.notPaid;
  return (
    <div className="flex items-center gap-3">
      <PayMethodBadge
        method={method}
        className={cn(paid && isPayLater(method) && 'bg-success-soft text-success-soft-foreground')}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{title}</p>
        {line ? <p className="text-xs text-muted-foreground tabular-nums">{line}</p> : null}
      </div>
      <p
        className={cn(
          'shrink-0 text-right text-base font-bold tabular-nums',
          part && 'text-warning-text',
        )}
      >
        {part ? newOrderWords.money.collect(formatPeso(due)) : formatPeso(order.total)}
      </p>
    </div>
  );
}

/**
 * Payment (T87, T193): the customer's photo with its amount and reference while it waits for the check,
 * else one line on how it is paid. Money still to come is marked here, and change to give back.
 */
export function PaymentSection({
  order,
  detail,
  slug,
  loading,
  onOpenChat,
}: {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  slug: string;
  loading: boolean;
  onOpenChat: (() => void) | undefined;
}) {
  const online = useOnlineStatus();
  const [recording, setRecording] = React.useState(false);
  const giveBack = useRecordGiveBack(slug);
  const askForYes = useAskForYes();
  const [asked, setAsked] = React.useState<{ id: string; since: number } | null>(null);
  const [asking, setAsking] = React.useState(false);
  const giveBackAction = useAsyncAction();
  const proofs = detail?.proofs ?? [];
  const M = newOrderWords.money;
  // After an edit (T111): part paid means there is more to collect; paid over the total means change back.
  const { back } = balanceOf(order);
  const owesChange = back > 0 && order.status !== 'cancelled';
  const rule = useMoneyRule(back, owesChange);
  // Any open order, all of it or a part, any way (T195); a waiting photo is answered first.
  const canRecord = !isFinal(order.status) && order.paymentStatus === 'unpaid';
  const waits = chatWaits(order);
  const waiting = proofs.filter((p) => p.status === 'pending').at(-1) ?? proofs.at(-1);

  const fail = (err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
  const askChange = () => {
    const since = Date.now();
    askForYes
      .mutateAsync({ cause: 'smaller_order', orderId: order.id, amount: back })
      .then((ask) => {
        setAsked({ id: ask.id, since });
        setAsking(true);
      })
      .catch(fail);
  };
  const story = (detail?.payments ?? []).filter((p) => p.back === null);

  return (
    <Section title={P.paymentSection}>
      {waits ? (
        <ProofCard slug={slug} order={order} proof={loading ? undefined : waiting} />
      ) : (
        <PayRow order={order} />
      )}
      {hasPaymentStory(story) ? <OrderPayments rows={story} /> : null}
      {detail ? <GivenBack rows={detail.payments} /> : null}
      {detail ? <StillToSend detail={detail} /> : null}
      {/* Earlier photos, and what was answered, stay in the chat. */}
      {onOpenChat && proofs.length > (waits ? 1 : 0) ? (
        <div className="flex items-center gap-2 text-sm">
          <ImageIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-muted-foreground tabular-nums">
            {ordersWords.chat.used(proofs.length, PROOFS_PER_ORDER)}
          </span>
          <Button variant="ghost" onClick={onOpenChat} className={cn(LINK, '-mr-2')}>
            {ordersWords.chat.seeChat}
          </Button>
        </div>
      ) : null}

      {canRecord ? (
        <>
          <Button
            variant="outline"
            disabled={!online}
            onClick={() => setRecording(true)}
            className="h-11 w-full gap-1.5 font-semibold md:h-9"
          >
            <HandCoinsIcon aria-hidden="true" />
            {ordersWords.detail.recordCash}
          </Button>
          <RecordPayment order={order} slug={slug} open={recording} onOpenChange={setRecording} />
        </>
      ) : null}

      {owesChange ? (
        <div className="flex flex-col gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning-soft-foreground">
          <p className="flex items-center gap-1.5 font-semibold tabular-nums">
            <HandCoinsIcon className="size-4 shrink-0" aria-hidden="true" />
            {M.giveBack(formatPeso(back))}
          </p>
          {rule.asks ? (
            <>
              <p className="text-xs">{rule.line}</p>
              <Button
                variant="outline"
                disabled={!online || askForYes.isPending || detail?.askId !== null}
                onClick={askChange}
                className="h-11 w-full gap-1.5 bg-card font-semibold md:h-9"
              >
                <ShieldCheckIcon aria-hidden="true" />
                {askWords.askFor(formatPeso(back))}
              </Button>
            </>
          ) : (
            <AsyncButton
              variant="outline"
              status={giveBackAction.status}
              busyLabel={ordersWords.detail.recordingCash}
              doneLabel={M.gaveBackDone}
              disabled={!online}
              onClick={() =>
                giveBackAction
                  .run(async () => {
                    await giveBack.mutateAsync({ orderId: order.id, paidSoFar: order.paidAmount });
                    notify({ title: M.gaveBackDone, tone: 'success' });
                  })
                  .catch(fail)
              }
              className="h-11 w-full bg-card font-semibold md:h-9"
            >
              {M.gaveBack}
            </AsyncButton>
          )}
        </div>
      ) : null}
      <AskDialog
        open={asking}
        askId={asked?.id ?? null}
        since={asked?.since}
        title={giveBackWords.title}
        detail={detail}
        onAgain={askChange}
        onClose={() => setAsking(false)}
        onDone={() => {
          setAsking(false);
          notify({ title: M.gaveBackDone, tone: 'success' });
        }}
      />
    </Section>
  );
}

// ---------------------------------------------------------------- items

/** The one money row after Subtotal on the panel's slip: the delivery fee, else the discount (12-08). */
function slipAfter(
  totals: Totals,
  w: { discount: string; deliveryFee: string; free: string | null },
): { taxLabel: string; tax: string } | Record<string, never> {
  const after = slipTotals(totals).after;
  if (!after) return w.free ? { taxLabel: w.free, tax: formatPeso(0) } : {};
  return {
    taxLabel: after.kind === 'deliveryFee' ? w.deliveryFee : w.discount,
    tax: after.kind === 'deliveryFee' ? formatPeso(after.amount) : `−${formatPeso(-after.amount)}`,
  };
}

/** On Pro the slip is the shop's own receipt (T234), as its printer prints it. */
function OwnReceipt({ order }: { order: OwnerOrder }) {
  const paper = rollOf(useTicketPaper());
  const { doc } = useReceiptPaper(order);
  const receipt = useReceiptPrinter();
  const [saving, setSaving] = React.useState(false);
  return (
    <>
      <div className="px-1 pt-2 pb-5">
        {doc ? (
          <PrintPaper doc={doc} paper={paper} />
        ) : (
          <Skeleton className="mx-auto h-96 w-64 max-w-full" />
        )}
      </div>
      <div className="mb-2 flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          onClick={() => void receipt.print(order.id)}
          className="h-11 gap-1.5 font-semibold sm:flex-1"
        >
          <PrinterIcon aria-hidden="true" />
          {receiptWords.print.receipt}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={() => {
            setSaving(true);
            void receipt.save(order.id).then(() => setSaving(false));
          }}
          className="h-11 gap-1.5 font-semibold sm:flex-1"
        >
          <ImageDownIcon aria-hidden="true" />
          {receiptWords.print.savePicture}
        </Button>
      </div>
      {receipt.node}
    </>
  );
}

/** The order's slip as the customer sees it (T193), with Print ticket and Save ticket picture. */
function ReceiptDialog({
  open,
  onOpenChange,
  order,
  detail,
  slug,
  shopName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: BoardOrder;
  detail: OwnerOrder;
  slug: string;
  shopName: string;
}) {
  const printer = usePrintTicket(slug);
  const { pro } = useIsPro();
  // Paid in parts, or money given back since: the same lines the customer's slip ends with.
  const split = splitRows(detail);
  const items: ThermalReceiptItem[] = [
    ...detail.lines.map((line, index) => ({
      key: `${index}`,
      name: `${line.qty}× ${[line.name, line.variantLabel, ...line.optionLabels].filter(Boolean).join(' · ')}`,
      price: formatPeso(line.lineTotal),
    })),
    ...(slipTotals(detail.totals).discountRow > 0
      ? [
          {
            key: 'discount',
            name: detail.discountLabel ?? P.discount,
            price: `−${formatPeso(detail.totals.discount)}`,
          },
        ]
      : []),
  ];
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={P.receiptTitle(orderNoLabel(order.orderNo))}
      scroll
    >
      {pro ? (
        <OwnReceipt order={detail} />
      ) : (
        <div className="px-1 pt-2 pb-5">
          <ThermalReceiptCard
            storeName={shopName}
            orderId={orderNoLabel(detail.orderNo)}
            date={formatManila(detail.placedAt, 'datetime')}
            items={items}
            subtotalLabel={P.subtotal}
            subtotal={formatPeso(slipTotals(detail.totals).subtotal)}
            {...slipAfter(detail.totals, {
              discount: detail.discountLabel ?? P.discount,
              deliveryFee: P.deliveryFee,
              free: freeDeliveryLabel(detail.voucher),
            })}
            totalLabel={P.total}
            total={formatPeso(detail.totals.total)}
            code={
              split.length > 0 ? (
                <div className="space-y-1 text-center">
                  {split.map((row) => (
                    <p key={row.label} className="text-xs tabular-nums">
                      {words.receipt.paidWith(row.label, row.amount)}
                    </p>
                  ))}
                </div>
              ) : (
                false
              )
            }
          />
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          onClick={() => printer.print(order.id, order.memberStamps)}
          className="h-11 gap-1.5 font-semibold sm:flex-1"
        >
          <PrinterIcon aria-hidden="true" />
          {ordersWords.detail.printTicket}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={printer.isPrinting}
          onClick={() => printer.save(order.id, order.memberStamps)}
          className="h-11 gap-1.5 font-semibold sm:flex-1"
        >
          <ImageDownIcon aria-hidden="true" />
          {ordersWords.detail.saveTicket}
        </Button>
      </div>
      {printer.node}
    </ResponsiveDialog>
  );
}

function MoneyRow({ label, amount, strong }: { label: string; amount: string; strong?: boolean }) {
  return (
    <p
      className={cn(
        'flex items-center justify-between gap-3 tabular-nums',
        strong ? 'text-base font-extrabold' : 'text-sm text-muted-foreground',
      )}
    >
      <span>{label}</span>
      <span>{amount}</span>
    </p>
  );
}

/** What was ordered (T193): a photo, the choices and the price per line, then the total. */
export function ItemsSection({
  order,
  detail,
  slug,
  shopName,
  loading,
}: {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  slug: string;
  shopName: string;
  loading: boolean;
}) {
  const [receipt, setReceipt] = React.useState(false);
  const block = editBlock(order);
  const E = newOrderWords.edit;
  // The full order has every line with its price and photo; the card has its first 8 lines.
  const lines = (detail?.lines ?? order.lines).map((line, index) => ({
    qty: line.qty,
    name: line.name,
    choices: [line.variantLabel, ...line.optionLabels].filter(Boolean).join(' · '),
    note: line.note?.trim() ?? '',
    photo: detail?.lines[index]?.photo ?? order.lines[index]?.photo ?? null,
    price: detail?.lines[index]?.lineTotal,
    back: detail?.lines[index]?.back ?? 0,
  }));
  const count = lines.reduce((n, l) => n + l.qty, detail ? 0 : order.moreLines);
  // The prize and the discount from the counter (T231) are two rows here; the customer's slip has one.
  const given = detail?.given?.amount ?? 0;
  const { voucher } = detail ?? {};
  const prize = (detail?.totals.discount ?? 0) - given;
  const free = freeDeliveryLabel(voucher);
  const extra = detail
    ? [
        ...(prize > 0
          ? [
              {
                label: voucher
                  ? voucherLabel(voucher.code)
                  : given > 0
                    ? newOrderWords.totals.prize
                    : P.discount,
                amount: `−${formatPeso(prize)}`,
              },
            ]
          : []),
        ...(given > 0
          ? [
              {
                label:
                  discountLabel(
                    detail.given?.kind === 'cards' ? detail.given.cards.map((c) => c.kind) : [],
                    0,
                  ) ?? P.discount,
                amount: `−${formatPeso(given)}`,
              },
            ]
          : []),
        ...(detail.totals.deliveryFee > 0
          ? [{ label: P.deliveryFee, amount: formatPeso(detail.totals.deliveryFee) }]
          : free
            ? [{ label: free, amount: formatPeso(0) }]
            : []),
      ]
    : [];
  return (
    <Section
      title={P.itemsSection}
      after={
        <span className="font-semibold text-muted-foreground tabular-nums">
          {P.itemsCount(count)}
        </span>
      }
      action={
        <div className="-mr-2 flex items-center">
          {block === null ? (
            <Button
              variant="ghost"
              nativeButton={false}
              render={<Link to="/orders/$orderId/edit" params={{ orderId: order.id }} />}
              className={LINK}
            >
              <PencilIcon aria-hidden="true" />
              {E.short}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            disabled={!detail}
            onClick={() => setReceipt(true)}
            className={LINK}
          >
            <ReceiptTextIcon aria-hidden="true" />
            {P.receipt}
          </Button>
        </div>
      }
    >
      {detail?.editedAt ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <PencilIcon className="size-3.5 shrink-0" aria-hidden="true" />
          {E.editedAt(formatManila(detail.editedAt, 'time'))}
        </p>
      ) : null}
      {detail?.offline ? <OfflineInfoNote info={detail.offline} /> : null}
      {order.note ? (
        <p className="flex items-start gap-1.5 rounded-lg bg-muted px-2.5 py-2 text-sm text-foreground">
          <MessageSquareTextIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{order.note}</span>
        </p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {lines.map((line, index) => (
          <li key={index} className="flex items-center gap-3">
            <LinePhoto line={line} className="size-10 rounded-lg after:rounded-lg" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold break-words">
                {messagesWords.line(line.qty, line.name)}
              </span>
              {line.choices ? (
                <span className="block text-xs break-words text-muted-foreground">
                  {line.choices}
                </span>
              ) : null}
              {line.back > 0 ? (
                <span className="flex items-center gap-1 text-xs font-semibold text-warning-text tabular-nums">
                  <CornerUpLeftIcon className="size-3 shrink-0" aria-hidden="true" />
                  {giveBackWords.back(line.back, line.qty)}
                </span>
              ) : null}
              {line.note ? (
                <span className="mt-0.5 flex items-start gap-1 text-xs text-foreground">
                  <MessageSquareTextIcon className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{line.note}</span>
                </span>
              ) : null}
            </span>
            {line.price !== undefined ? (
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {formatPeso(line.price)}
              </span>
            ) : loading ? (
              <Skeleton className="h-4 w-12" />
            ) : null}
          </li>
        ))}
      </ul>
      {!detail && order.moreLines > 0 ? (
        <p className="text-xs text-muted-foreground">
          {ordersWords.ticket.moreLines(order.moreLines)}
        </p>
      ) : null}
      <div className="flex flex-col gap-1.5 border-t border-dashed pt-3">
        {extra.length > 0 ? (
          <MoneyRow label={P.subtotal} amount={formatPeso(detail?.totals.subtotal ?? 0)} />
        ) : null}
        {extra.map((row) => (
          <MoneyRow key={row.label} {...row} />
        ))}
        <MoneyRow label={P.total} amount={formatPeso(order.total)} strong />
        {order.returnedAmount > 0 ? (
          <>
            <MoneyRow
              label={giveBackWords.givenBack}
              amount={`−${formatPeso(order.returnedAmount)}`}
            />
            <MoneyRow label={giveBackWords.sold} amount={formatPeso(soldFor(order))} strong />
          </>
        ) : null}
      </div>
      {detail ? (
        <OrderDiscountRow order={order} detail={detail} slug={slug} open={block === null} />
      ) : null}
      {block === 'proof_waiting' ? (
        <p className="text-xs text-muted-foreground">{E.proofWaiting}</p>
      ) : null}
      {detail ? (
        <ReceiptDialog
          open={receipt}
          onOpenChange={setReceipt}
          order={order}
          detail={detail}
          slug={slug}
          shopName={shopName}
        />
      ) : null}
    </Section>
  );
}

/** A sale made on a phone with no internet (T180): its short number, when it was sold and sent, and flags. */
function OfflineInfoNote({ info }: { info: OwnerOfflineInfo }) {
  const O = offlineWords.order;
  return (
    <div
      data-testid="offline-info"
      className={cn(
        'flex flex-col gap-1 rounded-lg px-2.5 py-2 text-sm',
        info.flags.length > 0 ? 'bg-warning-soft text-warning-soft-foreground' : 'bg-muted',
      )}
    >
      <p className="flex items-center gap-1.5 font-semibold">
        <CloudOffIcon className="size-4 shrink-0" aria-hidden="true" />
        {O.title(info.label)}
      </p>
      {info.soldAt ? <p>{O.soldAt(formatManila(info.soldAt, 'datetime'))}</p> : null}
      {info.sentAt ? <p>{O.sentAt(formatManila(info.sentAt, 'datetime'))}</p> : null}
      {info.flags.length > 0 ? (
        <ul className="mt-1 flex flex-col gap-1">
          {info.flags.map((flag) => (
            <li key={flag} className="flex items-start gap-1.5">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{O.flags[flag]}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- customer

/** The pickup code is for collecting the order; once a walk-in is Done there is nothing left to collect. */
function showsPickupCode(order: BoardOrder): boolean {
  return !(order.type === 'walk_in' && order.status === 'completed');
}

/**
 * Who it is for (T193): their pickup code, their stamps and the ways to reach them. A counter sale nobody
 * named offers one thing, the name or member, because that is what earns the stamp.
 */
export function CustomerSection({
  order,
  detail,
  loading,
  onOpenChat,
}: {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  loading: boolean;
  onOpenChat: (() => void) | undefined;
}) {
  const phone = detail?.customerPhone ?? null;
  const named = order.customerName.trim() !== '' && order.customerName !== orderChangeWords.walkIn;
  const counter = order.type === 'walk_in' && !named;
  const action =
    counter && editBlock(order) === null ? (
      <Button
        variant="ghost"
        nativeButton={false}
        render={<Link to="/orders/$orderId/edit" params={{ orderId: order.id }} />}
        className={cn(LINK, '-mr-2')}
      >
        {P.addName}
      </Button>
    ) : showsPickupCode(order) ? (
      <span className="inline-flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground">{P.pickupCode(order.type)}</span>
        <span className="font-mono text-base font-bold tracking-widest">{order.pickupCode}</span>
        <CopyButton value={order.pickupCode} iconOnly variant="ghost" className="-mr-2 size-9" />
      </span>
    ) : null;
  return (
    <Section
      title={P.customerSection}
      after={
        order.source === 'owner' && !counter ? (
          <Badge variant="secondary" size="lg" radius="full" className="gap-1 font-semibold">
            <StoreIcon aria-hidden="true" />
            {newOrderWords.madeInShop}
          </Badge>
        ) : (
          <CustomerChip order={order} />
        )
      }
      action={action}
    >
      {counter ? <p className="text-sm text-muted-foreground">{P.noName}</p> : null}
      {order.source === 'owner' && !counter ? (
        <div className="empty:hidden">
          <CustomerChip order={order} />
        </div>
      ) : null}
      {loading && !detail ? <Skeleton className="h-11 w-full rounded-lg" /> : null}
      {detail && !counter ? (
        <div className="grid grid-cols-2 gap-2">
          {phone ? (
            <>
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={`tel:${phone}`} aria-label={P.callAria(formatPhPhone(phone))} />}
                className="h-11 gap-1.5 px-2 font-semibold tabular-nums"
              >
                <PhoneIcon aria-hidden="true" />
                {formatPhPhone(phone)}
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={`sms:${phone}`} />}
                className="h-11 gap-1.5 font-semibold"
              >
                <MessageSquareTextIcon aria-hidden="true" />
                {ordersWords.detail.openMessenger}
              </Button>
            </>
          ) : null}
          <MessengerOrderButton
            order={order}
            detail={detail}
            className={cn('md:h-11', !onOpenChat && 'col-span-2')}
          />
          {onOpenChat ? (
            <Button variant="outline" onClick={onOpenChat} className="h-11 gap-1.5 font-semibold">
              <MessageCircleIcon aria-hidden="true" />
              {P.chat}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}
