import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowLeftIcon,
  CalendarClockIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleXIcon,
  ExternalLinkIcon,
  HandCoinsIcon,
  ImageDownIcon,
  MessageSquareTextIcon,
  MoreHorizontalIcon,
  PackageXIcon,
  PencilIcon,
  PrinterIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  TruckIcon,
  XIcon,
} from 'lucide-react';
import type { BoardOrder, OrderStatus, OwnerOrder, ShopKind } from '@smartapp/core';
import {
  askWords,
  canCancel,
  canReturnItems,
  editBlock,
  newOrderWords,
  canReschedule,
  errorWords,
  formatClock,
  formatPeso,
  giveBackWords,
  isFinal,
  manilaDate,
  moveTargets,
  ORDER_REASON_MAX,
  ordersWords,
  OWNER_NOTE_MAX,
  statusStage,
  stockSellWords,
  timelineSteps,
  words,
  receiptWords,
} from '@smartapp/core';
import {
  errorCodeOf,
  useAskForYes,
  useCancelOrder,
  useMarkSeen,
  useOrderDetail,
  useOwnerItems,
  useSaveDeliveryInfo,
  useSaveOwnerNote,
} from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@smartapp/ui/components/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
} from '@smartapp/ui/components/reui/stepper';
import { Switch } from '@smartapp/ui/components/switch';
import { Textarea } from '@smartapp/ui/components/textarea';
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
} from '@smartapp/ui/components/reui/timeline';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { useMoneyRule } from '@/app/asks/use-money-rule';
import { cardAction } from '@/app/orders/step-button';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { boardShape } from '@/app/orders/board-shape';
import { CustomerAvatar, OrderMeta, customerTitle } from '@/app/orders/customer-avatar';
import { usePrintTicket } from '@/app/orders/print-ticket';
import { STAGE_LOOK, stageLabel } from '@/app/orders/stage';
import { StageIcon } from '@/app/orders/stage-icon';
import { stepLabels } from '@/app/orders/step-labels';
import { useNow } from '@/app/orders/use-now';
import { useStepChange } from '@/app/orders/use-step-change';
import { useReceiptPrinter } from '@/app/print/use-receipt';
import { useSupport } from '@/app/support';
import { useIsPro } from '@/app/use-is-pro';
import { useOnlineStatus } from '@/app/use-online-status';
import { AskDialog } from './ask-dialog.js';
import { GiveBack } from './give-back.js';
import { OpenAsk } from './given-back.js';
import {
  ChangeTimeBody,
  ChangeTimeFooter,
  ChangeTimeHeader,
  useChangeTime,
} from './change-time.js';
import { RecordPayment } from './record-payment.js';
import { WhenRow } from './when-row.js';
import { CustomerSection, ItemsSection, PaymentSection, PayBy, Section } from './order-sections.js';
import { ChatFooter, ChatHeader, ChatThread, chatWaits, scrollBox } from '@/app/orders/order-chat';

const CANCEL_REASON_KEYS = [
  'sold_out',
  'closing_early',
  'customer_asked',
  'no_show',
  'other',
] as const;
type CancelReasonKey = (typeof CANCEL_REASON_KEYS)[number];

/** What the board and the full order must agree on: a difference means the panel is behind. */
function liveKey(o: BoardOrder): string {
  return [o.status, o.paymentStatus, o.lastStepAt, o.paidAmount, o.total].join('|');
}

export interface OrderPanelProps {
  orderId: string | undefined;
  // The board's live copy of the order (moves show at once); it wins over the full order.
  seed: BoardOrder | undefined;
  // The card the owner tapped: shown only until the full order loads. Once an order leaves the board
  // (Done), this old copy must not win, or the panel snaps back to New (staging test, 12-08).
  placeholder?: BoardOrder | undefined;
  slug: string;
  kind: ShopKind;
  shopName: string;
  // The Calendar asked for Change time on a day (an order dropped where its time isn't open, T86).
  timeRequest?: { orderId: string; day: string } | null | undefined;
  // Order or Chat (T87); the address keeps it, so a link can open an order on its chat.
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  onClose: () => void;
  // Beside the List on a wide laptop (T193): drawn in place, with nothing to close.
  docked?: boolean | undefined;
  // On screen because it is next, not because the owner opened it: it does not count as seen.
  auto?: boolean | undefined;
}

export type PanelTab = 'order' | 'chat';

/**
 * A walk-in made in the shop and paid in full has no customer thread to follow, so it has no Chat tab
 * (T188). Pickup, delivery, storefront orders and anything not fully paid keep it.
 */
function hasChat(order: BoardOrder): boolean {
  return !(
    order.source === 'owner' &&
    order.type === 'walk_in' &&
    order.paymentStatus === 'paid' &&
    !chatWaits(order)
  );
}

/**
 * The order page (D5, T193): a right Sheet from 768 px, a bottom Drawer below, or docked beside the List on
 * a wide laptop. The header, steps and payment come from the card the owner tapped, so it opens at once and
 * the rest loads into its own sections. What it shows follows the kind of order: a sale paid at the counter
 * has no chat, photo or pickup code; a payment photo shows on the order with Approve in the bottom bar.
 */
export function OrderPanel({
  orderId,
  seed,
  placeholder,
  slug,
  kind,
  shopName,
  timeRequest,
  tab,
  onTabChange,
  onClose,
  docked = false,
  auto = false,
}: OrderPanelProps) {
  // Keep the last order while the panel slides away.
  const [lastId, setLastId] = React.useState(orderId);
  // The panel shows the order, or slides to Change time in place (T85).
  const [mode, setMode] = React.useState<'order' | 'time'>('order');
  if (orderId && orderId !== lastId) {
    setLastId(orderId);
    setMode('order');
  }
  const [seenRequest, setSeenRequest] = React.useState(timeRequest ?? null);
  if (timeRequest && timeRequest !== seenRequest && timeRequest.orderId === orderId) {
    setSeenRequest(timeRequest);
    setMode('time');
  }
  const id = orderId ?? lastId ?? '';
  const open = orderId !== undefined;
  const detailQuery = useOrderDetail(slug, id);
  const detail = detailQuery.data && detailQuery.data.id === id ? detailQuery.data : undefined;
  // The full order has no stamps; the tapped card does, so a done order keeps them too (T191).
  const tapped = placeholder && placeholder.id === id ? placeholder : undefined;
  const stamps = tapped?.memberStamps ?? null;
  const fromDetail = React.useMemo(
    () => (detail ? { ...boardShape(detail), memberStamps: stamps } : undefined),
    [detail, stamps],
  );
  const base = (seed && seed.id === id ? seed : undefined) ?? fromDetail ?? tapped;
  // The card copy is optimistic (moves show at once); the full order fills in what the card lacks.
  const order: BoardOrder | undefined =
    base && fromDetail && base !== fromDetail
      ? {
          ...fromDetail,
          ...base,
          lines: base.lines.some((l) => l.photo) ? base.lines : fromDetail.lines,
        }
      : base;

  // The board asks every few seconds; when its row for this order moves (a payment photo, a step), the
  // panel asks for the full order at once, so the photo shows without a reload (T147). Once per change.
  const seedKey = seed && seed.id === id ? liveKey(seed) : '';
  const detailKey = fromDetail ? liveKey(fromDetail) : '';
  const refetchDetail = detailQuery.refetch;
  const followed = React.useRef('');
  React.useEffect(() => {
    if (!open || !seedKey || !detailKey || seedKey === detailKey) return;
    if (followed.current === seedKey) return;
    followed.current = seedKey;
    void refetchDetail();
  }, [open, seedKey, detailKey, refetchDetail]);

  const today = manilaDate(useNow(60_000));
  const ct = useChangeTime({
    slug,
    order,
    active: open && mode === 'time',
    shopName,
    today,
    startDay: timeRequest && timeRequest.orderId === id ? timeRequest.day : undefined,
    onMoved: () => setMode('order'),
  });
  const timeMode = mode === 'time' && ct !== null && order !== undefined && canReschedule(order);
  const openTime = () => setMode('time');

  const title = timeMode
    ? ordersWords.changeTime.dialogTitle
    : order
      ? ordersWords.panel.title(orderNoLabel(order.orderNo))
      : ordersWords.panel.close;

  const chatOn = order ? hasChat(order) : true;
  const chat = tab === 'chat' && !timeMode && chatOn;

  const closeButton = docked ? null : <CloseButton onClose={onClose} />;
  const header = timeMode ? (
    <ChangeTimeHeader ct={ct} onBack={() => setMode('order')} />
  ) : order && chat ? (
    <div className="flex items-center gap-1 border-b bg-muted py-2 pr-2 pl-1 md:pr-3">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onTabChange('order')}
        aria-label={ordersWords.panel.backToOrder}
        className="size-11 shrink-0"
      >
        <ArrowLeftIcon aria-hidden="true" />
      </Button>
      <ChatHeader order={order} detail={detail} close={closeButton} className="flex-1" />
    </div>
  ) : order ? (
    <PanelHeader order={order} close={closeButton} />
  ) : (
    <HeaderSkeleton close={closeButton} />
  );
  const footer = timeMode ? (
    <ChangeTimeFooter ct={ct} />
  ) : order && !detailQuery.isError && chat ? (
    <ChatFooter order={order} detail={detail} slug={slug} />
  ) : order && !detailQuery.isError ? (
    <PanelFooter
      order={order}
      detail={detail}
      slug={slug}
      kind={kind}
      onClose={onClose}
      onChangeTime={openTime}
    />
  ) : undefined;
  const body = timeMode ? (
    <ChangeTimeBody ct={ct} />
  ) : order && chat ? (
    <ChatThread order={order} detail={detail} slug={slug} kind={kind} active={open && chat} />
  ) : order ? (
    <PanelBody
      key={order.id}
      order={order}
      detail={detail}
      slug={slug}
      kind={kind}
      shopName={shopName}
      loading={detailQuery.isLoading}
      failed={detailQuery.isError}
      quiet={auto}
      onRetry={() => void detailQuery.refetch()}
      onChangeTime={openTime}
      onOpenChat={chatOn ? () => onTabChange('chat') : undefined}
    />
  ) : detailQuery.isError ? (
    <div className="flex flex-col items-center gap-3 p-8 text-center">
      <p className="text-sm text-muted-foreground">{ordersWords.panel.notFound}</p>
      <Button variant="outline" onClick={onClose}>
        {ordersWords.panel.close}
      </Button>
    </div>
  ) : (
    <div className="space-y-4 p-4">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );

  if (docked) {
    return (
      <section aria-label={title} className="flex min-h-0 flex-1 flex-col">
        {header}
        <ScrollHint>{body}</ScrollHint>
        {footer ? <div className="shrink-0 border-t px-4 py-3">{footer}</div> : null}
      </section>
    );
  }
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(next) => {
        if (next) return;
        // The phone's back gesture (and Escape) steps back from Change time or the chat before closing.
        if (timeMode) {
          setMode('order');
          return;
        }
        if (chat) {
          onTabChange('order');
          return;
        }
        setMode('order');
        onClose();
      }}
      title={title}
      header={header}
      footer={footer}
    >
      {body}
    </ResponsiveSheet>
  );
}

// ---------------------------------------------------------------- header

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClose}
      aria-label={ordersWords.panel.close}
      className="size-11 shrink-0 md:size-9"
    >
      <XIcon />
    </Button>
  );
}

function HeaderSkeleton({ close }: { close: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b bg-muted px-4 py-3">
      <Skeleton className="size-11 rounded-full" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-24" />
      </div>
      {close}
    </div>
  );
}

/**
 * Who, what kind and how much (T93, T193), on a band of its own like the Board's cards. When it is due and
 * how far along it is come right below, so nothing is said twice.
 */
function PanelHeader({ order, close }: { order: BoardOrder; close: React.ReactNode }) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 border-b bg-muted py-2.5 pl-4',
        close ? 'pr-1.5' : 'pr-4',
      )}
    >
      <CustomerAvatar order={order} size="lg" withType className="size-11" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-base font-bold">{customerTitle(order)}</p>
        <OrderMeta order={order} className="text-sm" />
      </div>
      <p className="shrink-0 text-xl font-extrabold tabular-nums">{formatPeso(order.total)}</p>
      {close}
    </div>
  );
}

// ---------------------------------------------------------------- body

interface PanelBodyProps {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  slug: string;
  kind: ShopKind;
  shopName: string;
  loading: boolean;
  failed: boolean;
  quiet: boolean;
  onRetry: () => void;
  onChangeTime: () => void;
  // Undefined for a sale made and paid at the counter: it has no chat.
  onOpenChat: (() => void) | undefined;
}

function PanelBody({
  order,
  detail,
  slug,
  kind,
  shopName,
  loading,
  failed,
  quiet,
  onRetry,
  onChangeTime,
  onOpenChat,
}: PanelBodyProps) {
  const markSeen = useMarkSeen(slug).mutate;
  const sentFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!quiet && order.seenAt === null && sentFor.current !== order.id) {
      sentFor.current = order.id;
      markSeen({ orderId: order.id });
    }
  }, [quiet, order.id, order.seenAt, markSeen]);

  // Back from the Chat tab, the order reads from the top again.
  const top = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    // After the sheet's own layout pass, which would keep the chat's scroll.
    const frame = requestAnimationFrame(() => {
      const box = scrollBox(top.current);
      if (box) box.scrollTop = 0;
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div ref={top}>
      {detail ? <OpenAsk detail={detail} /> : null}
      <WhenRow order={order} onChange={onChangeTime} />
      <StepsSection order={order} detail={detail} kind={kind} />
      {failed ? (
        <div className="m-4 flex flex-col items-start gap-2 rounded-xl border border-destructive/30 bg-destructive-soft p-3 text-sm text-destructive-soft-foreground">
          {ordersWords.states.errorDetail}
          <Button variant="outline" onClick={onRetry}>
            {ordersWords.states.tryAgain}
          </Button>
        </div>
      ) : null}
      <PaymentSection
        order={order}
        detail={detail}
        slug={slug}
        loading={loading}
        onOpenChat={onOpenChat}
      />
      <ItemsSection
        order={order}
        detail={detail}
        slug={slug}
        shopName={shopName}
        loading={loading}
      />
      <CustomerSection order={order} detail={detail} loading={loading} onOpenChat={onOpenChat} />
      {order.type === 'delivery' ? (
        <DeliverySection detail={detail} slug={slug} loading={loading} />
      ) : null}
      <NoteSection order={order} slug={slug} />
      <ActivitySection detail={detail} />
    </div>
  );
}

function StepsSection({
  order,
  detail,
  kind,
}: {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  kind: ShopKind;
}) {
  if (order.status === 'cancelled' || order.status === 'expired') {
    return (
      <div className="m-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive-soft p-3 text-sm text-destructive-soft-foreground">
        <CircleXIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">{words.shop.orderStatus[order.status]}</p>
          {detail?.cancelReason ? (
            <p>{ordersWords.panel.cancelReason(detail.cancelReason)}</p>
          ) : null}
        </div>
      </div>
    );
  }
  const steps = timelineSteps(order.type);
  const current = steps.indexOf(order.status);
  // When each step happened: from the full order's events, else the card's last step time.
  const at = (step: OrderStatus): string | null => {
    const event = [...(detail?.events ?? [])].reverse().find((e) => e.status === step);
    if (event) return event.at;
    if (step === order.status) return order.lastStepAt;
    if (step === 'placed') return order.placedAt;
    return null;
  };
  return (
    <section className="@container border-b px-4 pt-2 pb-3" aria-label={ordersWords.panel.steps}>
      <Stepper value={current + 1} indicators={{}} className="w-full">
        <StepperNav>
          {steps.map((step, index) => {
            const stage = statusStage(step) ?? 'new';
            const look = STAGE_LOOK[stage];
            const time = at(step);
            const prev = index > 0 ? at(steps[index - 1] ?? 'placed') : null;
            const gap =
              time && prev && index <= current
                ? Math.max(
                    0,
                    Math.round((new Date(time).getTime() - new Date(prev).getTime()) / 60_000),
                  )
                : null;
            const reached = index <= current;
            return (
              <StepperItem
                key={step}
                step={index + 1}
                completed={index < current}
                className="relative"
              >
                <div className="flex flex-col items-center gap-1.5">
                  <StepperIndicator className={cn('size-8', reached && cn('ring-2', look.ring))}>
                    <span
                      className={cn(
                        'flex size-8 items-center justify-center rounded-full',
                        reached ? cn(look.soft, look.text) : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <StageIcon stage={stage} kind={kind} className="size-4" />
                    </span>
                  </StepperIndicator>
                  <StepperTitle
                    className={cn(
                      'text-xs whitespace-nowrap',
                      index === current ? cn('font-bold', look.text) : 'text-muted-foreground',
                    )}
                  >
                    {stageLabel(stage, kind)}
                  </StepperTitle>
                  <span className="h-4 text-xs text-muted-foreground tabular-nums">
                    {time && reached ? formatClock(time) : ''}
                  </span>
                </div>
                {index < steps.length - 1 ? (
                  <div className="relative mx-1 mb-10 flex flex-1 flex-col items-center">
                    <StepperSeparator className={cn('w-full', index < current && look.dot)} />
                    {(() => {
                      const nextTime = at(steps[index + 1] ?? 'completed');
                      const mins =
                        index < current && time && nextTime
                          ? Math.max(
                              0,
                              Math.round(
                                (new Date(nextTime).getTime() - new Date(time).getTime()) / 60_000,
                              ),
                            )
                          : null;
                      return mins !== null ? (
                        <span
                          className={cn(
                            'absolute top-1.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums',
                            // A delivery's 5 steps leave no room beside a list; the times below say it.
                            steps.length > 4 && 'hidden @md:block',
                          )}
                        >
                          {ordersWords.time.minutesBetween(mins)}
                        </span>
                      ) : null;
                    })()}
                  </div>
                ) : null}
                {gap === null ? null : (
                  <span className="sr-only">{ordersWords.time.minutesBetween(gap)}</span>
                )}
              </StepperItem>
            );
          })}
        </StepperNav>
      </Stepper>
    </section>
  );
}

function DeliverySection({
  detail,
  slug,
  loading,
}: {
  detail: OwnerOrder | undefined;
  slug: string;
  loading: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const save = useSaveDeliveryInfo(slug);
  const action = useAsyncAction();
  const [form, setForm] = React.useState({ name: '', phone: '', provider: '', url: '' });
  const w = ordersWords.detail;
  // A phone number or delivery service belongs to a rider, so it needs the rider's name (T199).
  const nameMissing =
    form.name.trim() === '' && (form.phone.trim() !== '' || form.provider.trim() !== '');

  const startEdit = () => {
    setForm({
      name: detail?.rider?.name ?? '',
      phone: detail?.rider?.phone ?? '',
      provider: detail?.rider?.provider ?? '',
      url: detail?.trackingUrl ?? '',
    });
    setOpen(true);
  };

  return (
    <Section
      title={ordersWords.panel.deliverySection}
      action={
        detail ? (
          <Button variant="ghost" onClick={startEdit} className="h-9 gap-1.5 text-primary">
            <TruckIcon aria-hidden="true" />
            {detail.rider || detail.trackingUrl ? w.editRider : w.addRider}
          </Button>
        ) : null
      }
    >
      {detail ? (
        <>
          {detail.deliveryAddress ? (
            <p className="text-sm break-words">{detail.deliveryAddress}</p>
          ) : null}
          {detail.rider ? (
            <div className="rounded-xl bg-muted/60 p-3 text-sm">
              <p className="font-semibold">{detail.rider.name}</p>
              <p className="text-muted-foreground">
                {[detail.rider.provider, detail.rider.phone].filter(Boolean).join(' · ')}
              </p>
            </div>
          ) : null}
          {/* The link shows with or without a rider's name (T199). */}
          {detail.trackingUrl ? (
            <a
              href={detail.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline md:min-h-9"
            >
              {w.trackDelivery}
              <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </>
      ) : loading ? (
        <Skeleton className="h-12 w-full rounded-xl" />
      ) : null}

      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={w.deliveryDetails}
        description={w.deliveryDesc}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!detail || nameMissing) return;
            action
              .run(async () => {
                // All four go every time: an emptied box takes that detail off (T199).
                await save.mutateAsync({
                  orderId: detail.id,
                  riderName: form.name.trim(),
                  riderPhone: form.phone.trim(),
                  provider: form.provider.trim(),
                  trackingUrl: form.url.trim(),
                });
                notify({ title: w.deliverySaved, tone: 'success' });
                setOpen(false);
              })
              .catch((err: unknown) =>
                notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
              );
          }}
        >
          {(
            [
              ['name', w.riderName, w.riderNamePlaceholder, 'text', 60],
              ['phone', w.riderPhone, w.riderPhonePlaceholder, 'tel', 20],
              ['provider', w.provider, w.providerPlaceholder, 'text', 40],
              ['url', w.trackingUrl, w.trackingUrlPlaceholder, 'url', 500],
            ] as const
          ).map(([key, label, placeholder, type, max]) => (
            <Field key={key} data-invalid={(key === 'name' && nameMissing) || undefined}>
              <FieldLabel htmlFor={`rider-${key}`}>{label}</FieldLabel>
              <Input
                id={`rider-${key}`}
                type={type}
                value={form[key]}
                placeholder={placeholder}
                maxLength={max}
                aria-invalid={(key === 'name' && nameMissing) || undefined}
                aria-describedby={key === 'name' && nameMissing ? 'rider-name-error' : undefined}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                className="h-11 text-base md:h-9 md:text-sm"
              />
              {key === 'name' && nameMissing ? (
                <FieldError id="rider-name-error">{w.riderNameMissing}</FieldError>
              ) : null}
            </Field>
          ))}
          <ResponsiveDialogFooter>
            <AsyncButton
              type="submit"
              status={action.status}
              busyLabel={w.savingDelivery}
              doneLabel={w.deliverySaved}
              className="h-11 w-full font-semibold md:h-9"
            >
              {w.saveDelivery}
            </AsyncButton>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialog>
    </Section>
  );
}

function NoteSection({ order, slug }: { order: BoardOrder; slug: string }) {
  const save = useSaveOwnerNote(slug);
  const action = useAsyncAction();
  const [note, setNote] = React.useState(order.ownerNote ?? '');
  // Another order, or a note saved elsewhere: start from the saved note again.
  const source = `${order.id}|${order.ownerNote ?? ''}`;
  const [noteSource, setNoteSource] = React.useState(source);
  if (noteSource !== source) {
    setNoteSource(source);
    setNote(order.ownerNote ?? '');
  }
  const changed = note.trim() !== (order.ownerNote ?? '').trim();
  const w = ordersWords.detail;
  return (
    <Section title={ordersWords.panel.noteSection}>
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={w.ownerNotePlaceholder}
        aria-label={ordersWords.panel.noteSection}
        maxLength={OWNER_NOTE_MAX}
        rows={2}
        className="text-base md:text-sm"
      />
      {changed || action.status !== 'idle' ? (
        <AsyncButton
          variant="outline"
          status={action.status}
          busyLabel={w.savingOwnerNote}
          doneLabel={w.ownerNoteSaved}
          onClick={() =>
            action
              .run(async () => {
                await save.mutateAsync({ orderId: order.id, note: note.trim() || null });
              })
              .catch((err: unknown) =>
                notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
              )
          }
          className="h-11 w-full font-semibold md:h-9"
        >
          {w.saveOwnerNote}
        </AsyncButton>
      ) : null}
    </Section>
  );
}

function ActivitySection({ detail }: { detail: OwnerOrder | undefined }) {
  if (!detail || detail.messages.length === 0) return null;
  const messages = [...detail.messages].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <Collapsible className="border-b px-4 py-2 last:border-b-0">
      <CollapsibleTrigger
        render={
          <Button
            variant="ghost"
            className="group/activity h-11 w-full justify-between px-0 text-sm font-bold hover:bg-transparent"
          >
            {ordersWords.panel.activitySection}
            <ChevronDownIcon className="transition-transform duration-base group-aria-expanded/activity:rotate-180" />
          </Button>
        }
      />
      <CollapsibleContent>
        <Timeline value={messages.length} className="pt-2 pb-4">
          {messages.map((message, index) => (
            <TimelineItem
              key={message.id}
              step={index + 1}
              className="group-orientation-vertical/timeline:ms-8"
            >
              <TimelineHeader>
                <TimelineSeparator className="group-orientation-vertical/timeline:-left-6 group-orientation-vertical/timeline:h-full-less-5 group-orientation-vertical/timeline:translate-y-5" />
                <TimelineDate className="tabular-nums">{formatClock(message.at)}</TimelineDate>
                <TimelineIndicator className="size-3 border-none bg-muted-foreground/40 group-data-completed/timeline-item:bg-primary group-orientation-vertical/timeline:-left-6" />
              </TimelineHeader>
              <TimelineContent className="text-sm text-foreground">
                {message.text ??
                  (message.status
                    ? words.shop.orderStatus[message.status]
                    : ordersWords.detail.viewProof)}
              </TimelineContent>
            </TimelineItem>
          ))}
        </Timeline>
      </CollapsibleContent>
    </Collapsible>
  );
}

// ---------------------------------------------------------------- footer

function PanelFooter({
  order,
  detail,
  slug,
  kind,
  onClose,
  onChangeTime,
}: {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  slug: string;
  kind: ShopKind;
  onClose: () => void;
  onChangeTime: () => void;
}) {
  const online = useOnlineStatus();
  const { advance, payAndComplete } = useStepChange({ slug, kind });
  const step = useAsyncAction();
  const printer = usePrintTicket(slug);
  // Pro: the shop's own receipt, beside the kitchen's ticket (T234).
  const receipt = useReceiptPrinter();
  const cancel = useCancelOrder(slug);
  // Made already, and in the stock count: is it still there to sell, or used up (T235)?
  const items = useOwnerItems();
  const [itemsGone, setItemsGone] = React.useState(false);
  const counted = new Set(
    (items.data ?? [])
      .flatMap((i) => i.variants)
      .flatMap((v) => (v.left === undefined ? [] : v.id)),
  );
  const mayBeGone =
    order.status !== 'placed' && (detail?.lines.some((l) => counted.has(l.variantId)) ?? false);
  const askForYes = useAskForYes();
  const [cancelOpen, setCancelOpen] = React.useState(false);
  // Cancelling a paid order gives everything back, so a cashier may have to ask first (T230).
  const rule = useMoneyRule(order.paidAmount, cancelOpen);
  const [asked, setAsked] = React.useState<{ id: string; since: number } | null>(null);
  const [asking, setAsking] = React.useState(false);
  const { pro } = useIsPro();
  const helping = useSupport() !== null;
  const [giving, setGiving] = React.useState(false);
  const now = useNow(60_000);
  // Not while their question about it is open: that one goes on first, on the order itself.
  const mayGiveBack =
    pro && !helping && detail !== undefined && detail.askId === null && canReturnItems(detail, now);
  const [reasonKey, setReasonKey] = React.useState<CancelReasonKey>('sold_out');
  const [otherText, setOtherText] = React.useState('');
  const [collecting, setCollecting] = React.useState(false);
  const action = cardAction(order);
  const targets = moveTargets(order);
  const w = ordersWords.detail;
  const navigate = useNavigate();
  const block = editBlock(order);

  let main: React.ReactNode = null;
  if (action.kind === 'advance') {
    const to = action.to;
    const labels = stepLabels(to, order.type, kind);
    main = (
      <AsyncButton
        status={step.status}
        busyLabel={labels.busy}
        doneLabel={labels.done}
        disabled={!online}
        onClick={() => step.run(() => advance(order, to)).catch(() => undefined)}
        className="h-12 flex-1 gap-2 text-base font-semibold md:h-11"
      >
        <StageIcon stage={statusStage(to) ?? 'done'} kind={kind} />
        {labels.idle}
      </AsyncButton>
    );
  } else if (action.kind === 'pay_and_complete') {
    main = (
      <AsyncButton
        status={step.status}
        busyLabel={ordersWords.buttons.completing}
        doneLabel={ordersWords.buttons.completed}
        disabled={!online}
        onClick={() => step.run(() => payAndComplete(order)).catch(() => undefined)}
        className="h-12 flex-1 text-base font-semibold md:h-11"
      >
        {ordersWords.buttons.paidAndDone}
      </AsyncButton>
    );
  }
  if (action.kind === 'collect') {
    main = (
      <Button
        disabled={!online}
        onClick={() => setCollecting(true)}
        className="h-12 flex-1 gap-2 text-base font-semibold tabular-nums md:h-11"
      >
        <HandCoinsIcon aria-hidden="true" />
        {w.record.collect(formatPeso(action.due))}
      </Button>
    );
  }
  const waits = chatWaits(order);
  if (action.kind === 'check_payment' && !waits) {
    // Nothing to check yet: the photo has not come, so the bar says what the order waits for.
    main = (
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">
        <span className="block font-semibold text-foreground">
          {ordersWords.panel.waitingPhoto}
        </span>
        <PayBy expiresAt={order.expiresAt} />
      </p>
    );
  }

  // A finished order's bar has no next step, so giving money back takes the empty place.
  if (mayGiveBack && main === null) {
    main = (
      <Button
        variant="outline"
        disabled={!online}
        onClick={() => setGiving(true)}
        className="h-12 flex-1 gap-2 text-base font-semibold md:h-11"
      >
        <HandCoinsIcon aria-hidden="true" />
        {giveBackWords.title}
      </Button>
    );
  }

  const reason =
    reasonKey === 'other' ? otherText.trim() || w.cancelReasons.other : w.cancelReasons[reasonKey];
  const failed = (err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
  const cancelled = () => {
    notify({ title: w.orderCancelled, tone: 'info' });
    onClose();
  };
  const confirmCancel = () => {
    cancel
      .mutateAsync({ orderId: order.id, reason, itemsGone: mayBeGone && itemsGone })
      .then(() => {
        setCancelOpen(false);
        cancelled();
      })
      .catch(failed);
  };
  const askToCancel = () => {
    const since = Date.now();
    askForYes
      .mutateAsync({ cause: 'cancelled', orderId: order.id, amount: order.paidAmount, reason })
      .then((ask) => {
        setCancelOpen(false);
        setAsked({ id: ask.id, since });
        setAsking(true);
      })
      .catch(failed);
  };

  const cancelButton = rule.asks ? (
    <Button className="h-11 md:h-9" disabled={askForYes.isPending || !online} onClick={askToCancel}>
      <ShieldCheckIcon aria-hidden="true" />
      {askWords.askFor(formatPeso(order.paidAmount))}
    </Button>
  ) : (
    <Button
      variant="destructive"
      className="h-11 md:h-9"
      disabled={cancel.isPending}
      onClick={confirmCancel}
    >
      {w.cancelOrder}
    </Button>
  );

  const more = (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            aria-label={ordersWords.panel.actions}
            className="size-12 shrink-0 md:size-11"
          >
            <MoreHorizontalIcon />
          </Button>
        }
      />
      <DropdownMenuContent align="end" side="top" className="w-56">
        {targets.length > 0 && !isFinal(order.status) ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger disabled={!online}>
              {ordersWords.panel.moveTo}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {targets.map((to) => {
                const stage = statusStage(to) ?? 'done';
                return (
                  <DropdownMenuItem
                    key={to}
                    onClick={() => {
                      advance(order, to).catch(() => undefined);
                    }}
                  >
                    <StageIcon stage={stage} kind={kind} className={STAGE_LOOK[stage].text} />
                    {stageLabel(stage, kind)}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
        {block !== 'order_locked' ? (
          <DropdownMenuItem
            disabled={block !== null || !online}
            onClick={() =>
              void navigate({ to: '/orders/$orderId/edit', params: { orderId: order.id } })
            }
          >
            <PencilIcon />
            {newOrderWords.edit.button}
          </DropdownMenuItem>
        ) : null}
        {canReschedule(order) ? (
          <DropdownMenuItem onClick={onChangeTime}>
            <CalendarClockIcon />
            {w.changeTime}
          </DropdownMenuItem>
        ) : null}
        {pro ? (
          <DropdownMenuItem onClick={() => void receipt.print(order.id)}>
            <ReceiptTextIcon />
            {receiptWords.print.receipt}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onClick={() => printer.print(order.id, order.memberStamps)}>
          <PrinterIcon />
          {w.printTicket}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={printer.isPrinting}
          onClick={() => printer.save(order.id, order.memberStamps)}
        >
          <ImageDownIcon />
          {w.saveTicket}
        </DropdownMenuItem>
        {mayGiveBack ? (
          <DropdownMenuItem disabled={!online} onClick={() => setGiving(true)}>
            <HandCoinsIcon />
            {giveBackWords.title}
          </DropdownMenuItem>
        ) : null}
        {canCancel(order.status) ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setCancelOpen(true)}>
              <CircleXIcon />
              {w.cancelOrder}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className={cn('flex gap-2', waits ? 'items-start' : 'items-center')}>
      {waits ? (
        <ChatFooter order={order} detail={detail} slug={slug} onOrder more={more} />
      ) : (
        <>
          {main ?? <span className="flex-1" />}
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={w.printTicket}
            title={w.printTicket}
            onClick={() => printer.print(order.id, order.memberStamps)}
            className="size-12 shrink-0 md:size-11"
          >
            <PrinterIcon aria-hidden="true" />
          </Button>
          {more}
        </>
      )}

      {printer.node}
      {receipt.node}
      <RecordPayment order={order} slug={slug} open={collecting} onOpenChange={setCollecting} />
      {detail && pro ? (
        <GiveBack order={order} detail={detail} open={giving} onOpenChange={setGiving} />
      ) : null}
      <AskDialog
        open={asking}
        askId={asked?.id ?? null}
        since={asked?.since}
        title={w.cancelDialogTitle}
        detail={detail}
        first={{ icon: MessageSquareTextIcon, label: askWords.steps.reason }}
        onAgain={() => {
          setAsking(false);
          setCancelOpen(true);
        }}
        onClose={() => setAsking(false)}
        onDone={() => {
          setAsking(false);
          cancelled();
        }}
      />

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{w.cancelDialogTitle}</AlertDialogTitle>
            <AlertDialogDescription>{w.cancelDialogDesc}</AlertDialogDescription>
          </AlertDialogHeader>
          <RadioGroup
            value={reasonKey}
            onValueChange={(value) => {
              const key = CANCEL_REASON_KEYS.find((k) => k === value);
              if (key) setReasonKey(key);
            }}
            className="gap-2"
          >
            {CANCEL_REASON_KEYS.map((key) => (
              <label
                key={key}
                htmlFor={`cancel-${key}`}
                className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-sm font-medium"
              >
                <RadioGroupItem value={key} id={`cancel-${key}`} />
                {w.cancelReasons[key]}
              </label>
            ))}
          </RadioGroup>
          {reasonKey === 'other' ? (
            <Textarea
              value={otherText}
              onChange={(e) => setOtherText(e.target.value)}
              placeholder={w.cancelOtherPlaceholder}
              aria-label={w.cancelOther}
              maxLength={ORDER_REASON_MAX}
              rows={2}
              className="text-base md:text-sm"
            />
          ) : null}
          {/* A yes from somebody else puts them back in the count. */}
          {mayBeGone && !rule.asks ? (
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <PackageXIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <label htmlFor="cancel-items-gone" className="text-sm font-bold">
                  {stockSellWords.gone}
                </label>
                <p id="cancel-items-gone-line" className="text-sm text-muted-foreground">
                  {stockSellWords.goneLine}
                </p>
              </div>
              <Switch
                id="cancel-items-gone"
                aria-describedby="cancel-items-gone-line"
                checked={itemsGone}
                onCheckedChange={setItemsGone}
              />
            </div>
          ) : null}
          {rule.line ? (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {rule.asks ? (
                <ShieldCheckIcon aria-hidden="true" className="size-4 shrink-0" />
              ) : (
                <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-success-text" />
              )}
              {rule.line}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{w.keepOrder}</AlertDialogCancel>
            {cancelButton}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
