import * as React from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  CalendarClockIcon,
  ChevronDownIcon,
  CircleXIcon,
  CloudOffIcon,
  HandCoinsIcon,
  PencilIcon,
  StoreIcon,
  ExternalLinkIcon,
  ImageIcon,
  MessageCircleIcon,
  MessageSquareTextIcon,
  MoreHorizontalIcon,
  PhoneIcon,
  PrinterIcon,
  ImageDownIcon,
  TriangleAlertIcon,
  TruckIcon,
  XIcon,
} from 'lucide-react';
import type {
  BoardOrder,
  OrderStatus,
  OwnerOfflineInfo,
  OwnerOrder,
  ShopKind,
  Totals,
} from '@smartapp/core';
import { slipTotals } from '@smartapp/core/rules/order-summary';
import {
  PROOFS_PER_ORDER,
  balanceOf,
  canCancel,
  editBlock,
  newOrderWords,
  offlineWords,
  canReschedule,
  errorWords,
  formatClock,
  formatManila,
  formatPeso,
  formatPhPhone,
  isFinal,
  isStillOpenPast,
  manilaDate,
  isPayLater,
  moveTargets,
  ordersWords,
  statusStage,
  timelineSteps,
  words,
} from '@smartapp/core';
import {
  errorCodeOf,
  useCancelOrder,
  useMarkSeen,
  useOrderDetail,
  useRecordGiveBack,
  useRecordPayment,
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
import { Badge } from '@smartapp/ui/components/reui/badge';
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
import { Field, FieldLabel } from '@smartapp/ui/components/field';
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
import { Tabs, TabBar, TabBarItem } from '@smartapp/ui/compositions/tab-bar';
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
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import {
  ThermalReceiptCard,
  type ThermalReceiptItem,
} from '@smartapp/ui/vendor/opensource-ui/thermal-receipt';
import { cn } from 'cn';
import { cardAction, ItemPhotos, PaymentChip } from '@/app/orders/order-card';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { CustomerAvatar, customerTitle } from '@/app/orders/customer-avatar';
import { ORDER_TYPE_ICON } from '@/app/orders/order-type-icons';
import { TYPE_LOOK } from '@/app/orders/type-look';
import { usePrintTicket } from '@/app/orders/print-ticket';
import { STAGE_LOOK, stageLabel } from '@/app/orders/stage';
import { StageIcon } from '@/app/orders/stage-icon';
import { stepLabels } from '@/app/orders/step-labels';
import { TimeChip } from '@/app/orders/time-chip';
import { useNow } from '@/app/orders/use-now';
import { useStepChange } from '@/app/orders/use-step-change';
import { useOnlineStatus } from '@/app/use-online-status';
import {
  ChangeTimeBody,
  ChangeTimeFooter,
  ChangeTimeHeader,
  useChangeTime,
} from './change-time.js';
import { WhenCard } from './when-card.js';
import { MessengerOrderButton } from '@/app/orders/messenger-inbox';
import {
  BackToChatsButton,
  ChatFooter,
  ChatHeader,
  ChatThread,
  NextWaitingChat,
  chatWaits,
  scrollBox,
  type ChatNav,
} from '@/app/orders/order-chat';

const CANCEL_REASON_KEYS = [
  'sold_out',
  'closing_early',
  'customer_asked',
  'no_show',
  'other',
] as const;
type CancelReasonKey = (typeof CANCEL_REASON_KEYS)[number];

/** The board's card shape from the full order, for an order opened from a link (no card loaded yet). */
/** What the board and the full order must agree on: a difference means the panel is behind. */
function liveKey(o: BoardOrder): string {
  return [o.status, o.paymentStatus, o.lastStepAt, o.paidAmount].join('|');
}

function boardShape(o: OwnerOrder): BoardOrder {
  return {
    id: o.id,
    token: o.token,
    orderNo: o.orderNo,
    type: o.type,
    status: o.status,
    paymentStatus: o.paymentStatus,
    paymentMethod: o.paymentMethod,
    scheduledAt: o.scheduledAt,
    placedAt: o.placedAt,
    customerName: o.customerName,
    isFirstOrder: o.isFirstOrder,
    isMember: o.isMember,
    hasReward: o.rewardTitle !== null,
    itemsSummary: o.lines.map((l) => `${l.qty} × ${l.name}`).join(', '),
    total: o.totals.total,
    dueAt: o.dueAt,
    startBy: o.startBy,
    pickupCode: o.pickupCode,
    seenAt: o.seenAt,
    lines: o.lines.slice(0, 8).map((l) => ({
      qty: l.qty,
      name: l.name,
      variantLabel: l.variantLabel,
      optionLabels: l.optionLabels,
      note: l.note || null,
      photo: null,
    })),
    moreLines: Math.max(0, o.lines.length - 8),
    note: o.note,
    ownerNote: o.ownerNote,
    deliveryArea: null,
    lastStepAt: o.lastStepAt,
    expiresAt: o.expiresAt,
    memberStamps: null,
    // The face shows once the card loads; the link opens with initials.
    customerAvatar: null,
    source: o.source,
    paidAmount: o.paidAmount,
  };
}

/** The one money row after Subtotal on the panel's slip: the delivery fee, else the discount (12-08). */
function slipAfter(
  totals: Totals,
  w: { discount: string; deliveryFee: string },
): { taxLabel: string; tax: string } | Record<string, never> {
  const after = slipTotals(totals).after;
  if (!after) return {};
  return {
    taxLabel: after.kind === 'deliveryFee' ? w.deliveryFee : w.discount,
    tax: after.kind === 'deliveryFee' ? formatPeso(after.amount) : `−${formatPeso(-after.amount)}`,
  };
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
  // Order or Chat (T87); the address keeps it, so the Chats list can open an order on its chat.
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  onClose: () => void;
  // Set when the chat was opened from the Chats list: Back to chats and the next waiting chat (T112).
  chatNav?: ChatNav | null | undefined;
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

/** The pickup code is for collecting the order; once a walk-in is Done there is nothing left to collect. */
function showsPickupCode(order: BoardOrder): boolean {
  return !(order.type === 'walk_in' && order.status === 'completed');
}

/**
 * The order panel (D5): a right Sheet from 768 px, a bottom Drawer below. The header, steps and payment
 * state come from the card the owner tapped, so it opens instantly; the rest loads into its own sections.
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
  chatNav,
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
  // The full order has no face or stamps; the tapped card does, so a done order keeps them too (T191).
  const tapped = placeholder && placeholder.id === id ? placeholder : undefined;
  const face = tapped?.customerAvatar ?? null;
  const stamps = tapped?.memberStamps ?? null;
  const fromDetail = React.useMemo(
    () =>
      detail ? { ...boardShape(detail), customerAvatar: face, memberStamps: stamps } : undefined,
    [detail, face, stamps],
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

  return (
    // The tabs wrap the whole panel (header, body and footer reach it through the portal); `contents`
    // keeps the wrapper out of the page's layout.
    <Tabs
      value={tab}
      onValueChange={(next) => onTabChange(next === 'chat' ? 'chat' : 'order')}
      className="contents"
    >
      <ResponsiveSheet
        open={open}
        onOpenChange={(next) => {
          if (next) return;
          // The phone's back gesture (and Escape) steps back from Change time before closing.
          if (timeMode) {
            setMode('order');
            return;
          }
          setMode('order');
          onClose();
        }}
        title={title}
        header={
          timeMode ? (
            <ChangeTimeHeader ct={ct} onBack={() => setMode('order')} />
          ) : order && chat ? (
            <>
              <ChatHeader
                order={order}
                detail={detail}
                close={<CloseButton onClose={onClose} />}
                back={chatNav ? <BackToChatsButton onBack={chatNav.onBack} /> : undefined}
              />
              {chatNav?.next ? (
                <NextWaitingChat next={chatNav.next} onNext={chatNav.onNext} />
              ) : null}
              <PanelTabs order={order} />
            </>
          ) : order ? (
            <>
              <PanelHeader order={order} onClose={onClose} />
              {chatOn ? <PanelTabs order={order} /> : null}
            </>
          ) : (
            <HeaderSkeleton onClose={onClose} />
          )
        }
        footer={
          timeMode ? (
            <ChangeTimeFooter ct={ct} />
          ) : order && !detailQuery.isError && chat ? (
            <ChatFooter order={order} detail={detail} slug={slug} />
          ) : order && !detailQuery.isError ? (
            <PanelFooter
              order={order}
              slug={slug}
              kind={kind}
              onClose={onClose}
              onChangeTime={openTime}
              onOpenChat={() => onTabChange('chat')}
            />
          ) : undefined
        }
      >
        {timeMode ? (
          <ChangeTimeBody ct={ct} />
        ) : order && chat ? (
          <ChatThread order={order} detail={detail} slug={slug} kind={kind} active={open && chat} />
        ) : order ? (
          <PanelBody
            order={order}
            detail={detail}
            slug={slug}
            kind={kind}
            shopName={shopName}
            loading={detailQuery.isLoading}
            failed={detailQuery.isError}
            onRetry={() => void detailQuery.refetch()}
            onChangeTime={openTime}
            onOpenChat={() => onTabChange('chat')}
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
        )}
      </ResponsiveSheet>
    </Tabs>
  );
}

/** Order | Chat under the header (T87): a red dot on Chat while a payment photo waits. */
function PanelTabs({ order }: { order: BoardOrder }) {
  const waits = chatWaits(order);
  return (
    <div className="border-b px-4 py-2">
      <TabBar className="grid w-full grid-cols-2">
        <TabBarItem value="order">{ordersWords.chat.orderTab}</TabBarItem>
        <TabBarItem value="chat" className="gap-1.5">
          <MessageCircleIcon aria-hidden="true" />
          {ordersWords.chat.chatTab}
          {waits ? (
            <>
              <span className="size-2 rounded-full bg-destructive" aria-hidden="true" />
              <span className="sr-only">{ordersWords.chat.photoWaiting}</span>
            </>
          ) : null}
        </TabBarItem>
      </TabBar>
    </div>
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

function HeaderSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-start gap-3 border-b px-4 pt-3 pb-4">
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-4 w-40" />
      </div>
      <CloseButton onClose={onClose} />
    </div>
  );
}

/**
 * The Order tab's header (T93): number, type and total on one line, then the due time and the pickup code.
 * The stage and the placed time live in the steps right below, so they are not said twice.
 */
function PanelHeader({ order, onClose }: { order: BoardOrder; onClose: () => void }) {
  const now = useNow(30_000);
  const TypeIcon = ORDER_TYPE_ICON[order.type];
  return (
    <div className="border-b px-4 pt-1 pb-3 md:pt-3">
      <div className="flex items-center gap-2">
        <p className="text-2xl font-bold tracking-tight tabular-nums">
          {orderNoLabel(order.orderNo)}
        </p>
        <span
          className={cn(
            'inline-flex h-7 min-w-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold',
            TYPE_LOOK[order.type].soft,
          )}
        >
          <TypeIcon className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{ordersWords.types[order.type]}</span>
        </span>
        <p className="ml-auto text-2xl font-bold tabular-nums">{formatPeso(order.total)}</p>
        <CloseButton onClose={onClose} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        <TimeChip order={order} now={now} />
        {order.source === 'owner' ? (
          <Badge variant="secondary" size="lg" radius="full" className="gap-1 font-semibold">
            <StoreIcon aria-hidden="true" />
            {newOrderWords.madeInShop}
          </Badge>
        ) : null}
        {showsPickupCode(order) ? (
          <span className="ml-auto inline-flex items-center gap-1.5">
            <span className="text-xs">{ordersWords.panel.pickupCode(order.type)}</span>
            <span className="font-mono text-base font-bold tracking-widest text-foreground">
              {order.pickupCode}
            </span>
            <CopyButton value={order.pickupCode} iconOnly className="size-9" />
          </span>
        ) : null}
      </div>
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
  onRetry: () => void;
  onChangeTime: () => void;
  onOpenChat: () => void;
}

function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('space-y-3 border-b px-4 py-4 last:border-b-0', className)}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function PanelBody({
  order,
  detail,
  slug,
  kind,
  shopName,
  loading,
  failed,
  onRetry,
  onChangeTime,
  onOpenChat,
}: PanelBodyProps) {
  const markSeen = useMarkSeen(slug).mutate;
  const sentFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (order.seenAt === null && sentFor.current !== order.id) {
      sentFor.current = order.id;
      markSeen({ orderId: order.id });
    }
  }, [order.id, order.seenAt, markSeen]);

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

  const waits = chatWaits(order);
  const payment = (
    <PaymentSection
      order={order}
      detail={detail}
      slug={slug}
      loading={loading}
      onOpenChat={onOpenChat}
    />
  );

  return (
    <div ref={top}>
      {/* Booked orders, and any order from an earlier day still open (T95), show when they are due. */}
      {order.scheduledAt || isStillOpenPast(order, manilaDate(new Date())) ? (
        <WhenCard order={order} onChange={onChangeTime} />
      ) : null}
      <StepsSection order={order} detail={detail} kind={kind} />
      {failed ? (
        <div className="m-4 flex flex-col items-start gap-2 rounded-xl border border-destructive/30 bg-destructive-soft p-3 text-sm text-destructive-soft-foreground">
          {ordersWords.states.errorDetail}
          <Button variant="outline" onClick={onRetry}>
            {ordersWords.states.tryAgain}
          </Button>
        </div>
      ) : null}
      {/* Items come first; the payment goes above them only while a photo waits for the check (T93). */}
      {waits ? payment : null}
      <ItemsSection order={order} detail={detail} shopName={shopName} loading={loading} />
      {waits ? null : payment}
      <CustomerSection order={order} detail={detail} loading={loading} />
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
    <section className="border-b px-4 py-4" aria-label={ordersWords.panel.steps}>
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
                        <span className="absolute top-1.5 text-xs text-muted-foreground tabular-nums">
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

/**
 * Payment on the Order tab (T87): how it is paid and where it stands. The photos and the checks live on
 * the Chat tab, the way the customer sees them; a photo waiting says so here with a way across.
 */
function PaymentSection({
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
  onOpenChat: () => void;
}) {
  const now = useNow(1_000);
  const online = useOnlineStatus();
  const record = useRecordPayment(slug);
  const recordAction = useAsyncAction();
  const giveBack = useRecordGiveBack(slug);
  const giveBackAction = useAsyncAction();
  const proofs = detail?.proofs ?? [];
  const M = newOrderWords.money;
  // After an edit (T111): part paid means there is more to collect; paid over the total means change back.
  const { due, back } = balanceOf({ total: order.total, paidAmount: order.paidAmount });
  const partPaid = order.paidAmount > 0 && due > 0;
  const canRecord =
    !isFinal(order.status) &&
    order.paymentStatus === 'unpaid' &&
    (isPayLater(order.paymentMethod) || order.source === 'owner' || partPaid);
  const waits = chatWaits(order);
  const C = ordersWords.chat;

  const fail = (err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });

  return (
    <Section
      title={ordersWords.panel.paymentSection}
      action={<PaymentChip order={order} now={now} />}
    >
      {loading && !detail ? <Skeleton className="h-12 w-full rounded-xl" /> : null}
      {/* A waiting photo is said by the chip, and the footer's main button checks it (T93). */}
      {!waits && proofs.length > 0 ? (
        <div className="flex items-center gap-2 text-sm">
          <ImageIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-muted-foreground tabular-nums">
            {C.used(proofs.length, PROOFS_PER_ORDER)}
          </span>
          <Button variant="outline" onClick={onOpenChat} className="h-11 gap-1.5 md:h-9">
            <MessageCircleIcon aria-hidden="true" />
            {C.openChat}
          </Button>
        </div>
      ) : null}

      {partPaid ? (
        <p className="flex items-center justify-between gap-2 text-sm tabular-nums">
          <span className="text-muted-foreground">
            {M.paidOf(formatPeso(order.paidAmount), formatPeso(order.total))}
          </span>
          <span className="font-semibold text-warning-text">{M.collect(formatPeso(due))}</span>
        </p>
      ) : null}

      {canRecord ? (
        <AsyncButton
          variant="outline"
          status={recordAction.status}
          busyLabel={ordersWords.detail.recordingCash}
          doneLabel={ordersWords.detail.cashRecorded}
          disabled={!online}
          onClick={() =>
            recordAction
              .run(async () => {
                await record.mutateAsync({
                  orderId: order.id,
                  method: order.paymentMethod,
                  amount: due,
                });
                notify({ title: ordersWords.detail.cashRecorded, tone: 'success' });
              })
              .catch(fail)
          }
          className="h-11 w-full font-semibold md:h-9"
        >
          {partPaid || !isPayLater(order.paymentMethod)
            ? M.markRest(formatPeso(due))
            : ordersWords.detail.recordCash}
        </AsyncButton>
      ) : null}

      {back > 0 && order.status !== 'cancelled' ? (
        <div className="flex flex-col gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning-soft-foreground">
          <p className="flex items-center gap-1.5 font-semibold tabular-nums">
            <HandCoinsIcon className="size-4 shrink-0" aria-hidden="true" />
            {M.giveBack(formatPeso(back))}
          </p>
          <AsyncButton
            variant="outline"
            status={giveBackAction.status}
            busyLabel={ordersWords.detail.recordingCash}
            doneLabel={M.gaveBackDone}
            disabled={!online}
            onClick={() =>
              giveBackAction
                .run(async () => {
                  await giveBack.mutateAsync({ orderId: order.id });
                  notify({ title: M.gaveBackDone, tone: 'success' });
                })
                .catch(fail)
            }
            className="h-11 w-full bg-card font-semibold md:h-9"
          >
            {M.gaveBack}
          </AsyncButton>
        </div>
      ) : null}
    </Section>
  );
}

function ItemsSection({
  order,
  detail,
  shopName,
  loading,
}: {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  shopName: string;
  loading: boolean;
}) {
  const w = ordersWords.panel;
  const items: ThermalReceiptItem[] = detail
    ? [
        ...detail.lines.map((line, index) => ({
          key: `${index}`,
          name: `${line.qty}× ${[line.name, line.variantLabel, ...line.optionLabels].filter(Boolean).join(' · ')}`,
          price: formatPeso(line.lineTotal),
        })),
        ...(slipTotals(detail.totals).discountRow > 0
          ? [{ key: 'discount', name: w.discount, price: `−${formatPeso(detail.totals.discount)}` }]
          : []),
      ]
    : [];
  const notes = detail ? detail.lines.filter((l) => l.note.trim() !== '') : [];
  const block = editBlock(order);
  const E = newOrderWords.edit;
  return (
    <Section
      title={w.itemsSection}
      action={
        <div className="flex items-center gap-2">
          <ItemPhotos order={order} />
          {block !== 'order_locked' ? (
            <Button
              variant="outline"
              disabled={block !== null}
              nativeButton={block !== null}
              render={
                block === null ? (
                  <Link to="/orders/$orderId/edit" params={{ orderId: order.id }} />
                ) : undefined
              }
              className="h-11 gap-1.5 font-semibold md:h-9"
            >
              <PencilIcon aria-hidden="true" />
              {E.short}
            </Button>
          ) : null}
        </div>
      }
    >
      {block === 'proof_waiting' ? (
        <p className="text-sm text-muted-foreground">{E.proofWaiting}</p>
      ) : null}
      {detail?.editedAt ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <PencilIcon className="size-3.5 shrink-0" aria-hidden="true" />
          {E.editedAt(formatManila(detail.editedAt, 'time'))}
        </p>
      ) : null}
      {detail?.offline ? <OfflineInfoNote info={detail.offline} /> : null}
      {order.note ? (
        <p className="flex items-start gap-1.5 rounded-lg bg-warning-soft px-2.5 py-2 text-sm text-warning-soft-foreground">
          <MessageSquareTextIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="break-words">{order.note}</span>
        </p>
      ) : null}
      {detail ? (
        <div className="px-1 pt-2 pb-3 [&_[data-slot=thermal-receipt-card-divider]]:hidden [&_[data-slot=thermal-receipt-card-header]]:hidden">
          <ThermalReceiptCard
            storeName={shopName}
            orderId={orderNoLabel(detail.orderNo)}
            date={formatManila(detail.placedAt, 'datetime')}
            items={items}
            subtotalLabel={w.subtotal}
            subtotal={formatPeso(slipTotals(detail.totals).subtotal)}
            {...slipAfter(detail.totals, w)}
            totalLabel={w.total}
            total={formatPeso(detail.totals.total)}
            code={false}
          />
        </div>
      ) : loading ? (
        <Skeleton className="h-56 w-full rounded-xl" />
      ) : (
        <ul className="space-y-1 text-sm">
          {order.lines.map((line, index) => (
            <li key={index}>
              <span className="font-semibold tabular-nums">{line.qty}×</span> {line.name}
            </li>
          ))}
        </ul>
      )}
      {notes.map((line, index) => (
        <p key={index} className="flex items-start gap-1.5 text-xs text-warning-soft-foreground">
          <MessageSquareTextIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            <strong>{line.name}:</strong> {line.note}
          </span>
        </p>
      ))}
    </Section>
  );
}

function CustomerSection({
  order,
  detail,
  loading,
}: {
  order: BoardOrder;
  detail: OwnerOrder | undefined;
  loading: boolean;
}) {
  return (
    <Section title={ordersWords.panel.customerSection}>
      <div className="flex items-center gap-3">
        <CustomerAvatar order={order} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{customerTitle(order)}</p>
          {detail?.customerPhone ? (
            <p className="text-sm text-muted-foreground tabular-nums">
              {formatPhPhone(detail.customerPhone)}
            </p>
          ) : loading && !detail ? (
            <Skeleton className="mt-1 h-4 w-28" />
          ) : null}
        </div>
        {order.memberStamps ? (
          <Badge
            variant="secondary"
            size="xl"
            radius="full"
            className="bg-member-soft font-semibold text-member-soft-foreground tabular-nums"
            aria-label={ordersWords.ticket.memberAria(
              order.memberStamps.have,
              order.memberStamps.goal,
            )}
          >
            {ordersWords.ticket.member}{' '}
            {ordersWords.ticket.memberStamps(order.memberStamps.have, order.memberStamps.goal)}
          </Badge>
        ) : order.isFirstOrder ? (
          <Badge variant="info-light" size="xl" radius="full" className="font-semibold">
            {ordersWords.ticket.firstOrder}
          </Badge>
        ) : null}
      </div>
      {detail ? (
        <div className={cn('grid gap-2', detail.customerPhone ? 'grid-cols-3' : 'grid-cols-1')}>
          {detail.customerPhone ? (
            <>
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={`tel:${detail.customerPhone}`} />}
                className="h-11 gap-1.5 font-semibold md:h-9"
              >
                <PhoneIcon aria-hidden="true" />
                {ordersWords.detail.callCustomer}
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={`sms:${detail.customerPhone}`} />}
                className="h-11 gap-1.5 font-semibold md:h-9"
              >
                <MessageSquareTextIcon aria-hidden="true" />
                {ordersWords.detail.openMessenger}
              </Button>
            </>
          ) : null}
          <MessengerOrderButton order={order} detail={detail} />
        </div>
      ) : null}
    </Section>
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
            {detail.rider ? w.editRider : w.addRider}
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
              {detail.trackingUrl ? (
                <a
                  href={detail.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  {w.trackDelivery}
                  <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                </a>
              ) : null}
            </div>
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
            if (!detail) return;
            action
              .run(async () => {
                await save.mutateAsync({
                  orderId: detail.id,
                  ...(form.name.trim() ? { riderName: form.name.trim() } : {}),
                  ...(form.phone.trim() ? { riderPhone: form.phone.trim() } : {}),
                  ...(form.provider.trim() ? { provider: form.provider.trim() } : {}),
                  ...(form.url.trim() ? { trackingUrl: form.url.trim() } : {}),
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
              ['name', w.riderName, w.riderNamePlaceholder, 'text'],
              ['phone', w.riderPhone, w.riderPhonePlaceholder, 'tel'],
              ['provider', w.provider, w.providerPlaceholder, 'text'],
              ['url', w.trackingUrl, w.trackingUrlPlaceholder, 'url'],
            ] as const
          ).map(([key, label, placeholder, type]) => (
            <Field key={key}>
              <FieldLabel htmlFor={`rider-${key}`}>{label}</FieldLabel>
              <Input
                id={`rider-${key}`}
                type={type}
                value={form[key]}
                placeholder={placeholder}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                className="h-11 text-base md:h-9 md:text-sm"
              />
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
            className="group/activity h-11 w-full justify-between px-0 text-xs font-bold tracking-wide text-muted-foreground uppercase hover:bg-transparent"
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
  slug,
  kind,
  onClose,
  onChangeTime,
  onOpenChat,
}: {
  order: BoardOrder;
  slug: string;
  kind: ShopKind;
  onClose: () => void;
  onChangeTime: () => void;
  onOpenChat: () => void;
}) {
  const online = useOnlineStatus();
  const { advance, payAndComplete } = useStepChange({ slug, kind });
  const step = useAsyncAction();
  const printer = usePrintTicket(slug);
  const cancel = useCancelOrder(slug);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [reasonKey, setReasonKey] = React.useState<CancelReasonKey>('sold_out');
  const [otherText, setOtherText] = React.useState('');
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
  if (action.kind === 'check_payment') {
    // Nothing can start before the payment is checked, and the check lives in the chat (T87).
    main = (
      <Button onClick={onOpenChat} className="h-12 flex-1 gap-2 text-base font-semibold md:h-11">
        <MessageCircleIcon aria-hidden="true" />
        {ordersWords.chat.checkPayment}
      </Button>
    );
  }

  const confirmCancel = () => {
    const reason =
      reasonKey === 'other'
        ? otherText.trim() || w.cancelReasons.other
        : w.cancelReasons[reasonKey];
    cancel
      .mutateAsync({ orderId: order.id, reason })
      .then(() => {
        setCancelOpen(false);
        notify({ title: w.orderCancelled, tone: 'info' });
        onClose();
      })
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };

  return (
    <div className="flex items-center gap-2">
      {main ?? <span className="flex-1" />}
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

      {printer.node}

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
              rows={2}
              className="text-base md:text-sm"
            />
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>{w.keepOrder}</AlertDialogCancel>
            <Button variant="destructive" disabled={cancel.isPending} onClick={confirmCancel}>
              {w.cancelOrder}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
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
