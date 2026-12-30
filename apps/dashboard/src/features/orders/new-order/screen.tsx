import * as React from 'react';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  BanknoteIcon,
  CircleAlertIcon,
  CirclePauseIcon,
  HistoryIcon,
  LockIcon,
  PackageOpenIcon,
  PlusIcon,
  ShoppingBasketIcon,
  StampIcon,
  UserRoundPlusIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  discountLabel,
  discountWords,
  voucherLabel,
  voucherNo,
  isVoucherProblem,
  voucherProblemOf,
  editBlock,
  errorWords,
  formatClock,
  formatManila,
  formatPeso,
  manilaDate,
  newOrderWords,
  normalisePhPhone,
  withoutCounts,
  words,
  type BasketLine,
  type Item,
  type OwnerOrder,
  type OwnerOrderCreated,
  type PublicShop,
  type Quote,
  startWords,
} from '@smartapp/core';
import {
  browserTabId,
  errorCodeOf,
  planSavedNewOrder,
  refusedForSure,
  useCreateOwnerOrder,
  useCustomers,
  useEditOrder,
  useOrderDetail,
  useOwnerQuote,
  useOwnerSchedule,
  useStorefront,
} from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@smartapp/ui/components/empty';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Spinner } from '@smartapp/ui/components/spinner';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';
import { copyText } from '@smartapp/ui/lib/copy-text';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { useLeaveGuard } from '@/app/use-leave-guard';
import type { SaleCost } from '@/app/asks/ask-flow';
import { useStepBack } from '@/app/back';
import { useCan } from '@/app/me';
import { Notice } from '@/app/notice';
import { PhotoStack } from '@/app/orders/item-photo';
import { ORDER_TYPE_ICON as TYPE_ICON } from '@/app/orders/order-type-icons';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { receiptLink } from '@/app/orders/print-ticket';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { StartPage } from '@/app/start-page';
import { useShop } from '@/app/shop';
import { useOfflineSales } from '@/app/offline/offline-context';
import { useOnlineStatus } from '@/app/use-online-status';
import { SaleDiscountRow, useDiscountWaits, useDropAsking } from '../discount-row.js';
import { CartStep } from './cart-step.js';
import { ChargeFields } from './charge-fields.js';
import { ChoicesSheet } from './choices-sheet.js';
import { CustomerFields, RECENT_MEMBERS } from './customer-fields.js';
import {
  ADDRESS_MAX,
  addLine,
  addressKept,
  draftFromOrder,
  emptied,
  emptyDraft,
  finalStepOf,
  itemCount,
  memberUnpicked,
  needsCustomer,
  partValid,
  payloadOf,
  payOf,
  qtyOfItem,
  type Draft,
  type Step,
} from './draft.js';
import { FinishScreen, type FinishFacts } from './finish-screen.js';
import { CountsContext, countsOf } from './counts.js';
import { ItemGrid } from './item-grid.js';
import { OfflineSale } from './offline-sale.js';
import { OrderLines } from './order-lines.js';
import {
  clearKey,
  clearUnsent,
  freshStart,
  scheduledStart,
  readSaved,
  saveProgress,
  useCartKey,
  writeSaved,
  type ComposerStart,
} from './saved.js';
import { choiceKey, MethodTiles, payChoices, Totals } from './pay-fields.js';
import { DeliveryFields, PaidSoFar, WhenPicker } from './schedule-fields.js';
import { StepBar } from './step-bar.js';
import { ownerTypes, typePatch } from './type-tiles.js';

const W = newOrderWords;

function ComposerSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-7xl p-4 md:p-6 lg:grid lg:grid-cols-2 lg:gap-6 xl:grid-cols-5"
      aria-busy="true"
    >
      <div className="flex flex-col gap-3 xl:col-span-3">
        <Skeleton className="h-11 w-full rounded-xl" />
        <Skeleton className="h-9 w-2/3 rounded-full" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="aspect-square w-full rounded-2xl" />
          ))}
        </div>
      </div>
      <Skeleton className="hidden h-96 w-full rounded-2xl lg:block xl:col-span-2" />
    </div>
  );
}

/** New order (T111): the owner's simple POS for walk-ins and Messenger orders. */
export function NewOrderScreen() {
  const { slug } = useShop();
  const shop = useStorefront(slug);
  const offline = useOfflineSales();
  const online = useOnlineStatus();
  // Asked for now, so Member shows the recent members at once (T158).
  useCustomers(RECENT_MEMBERS);
  // A phone that sells offline uses its saved menu copy only with no internet (T180); online sales stay as
  // they are, so a sale never changes path halfway.
  if (offline.armed && (!online || (shop.isError && errorCodeOf(shop.error) === 'offline'))) {
    return <OfflineSale />;
  }
  if (shop.isPending) return <ComposerSkeleton />;
  if (shop.isError || !shop.data) {
    return (
      <PageError
        title={W.items.errorTitle}
        message={W.items.errorBody}
        retryLabel={W.items.tryAgain}
        onRetry={() => void shop.refetch()}
        className="m-4 md:m-6"
      />
    );
  }
  return <ShopGate shop={shop.data} editing={null} />;
}

/** Edit order (T111): the same screen, started from an order that is New, Preparing or Ready. */
export function EditOrderScreen() {
  const { slug } = useShop();
  const { orderId } = useParams({ strict: false });
  const shop = useStorefront(slug);
  const detail = useOrderDetail(slug, orderId ?? '');
  if (shop.isPending || detail.isPending) return <ComposerSkeleton />;
  if (shop.isError || detail.isError || !shop.data) {
    return (
      <PageError
        title={W.items.errorTitle}
        message={W.items.errorBody}
        retryLabel={W.items.tryAgain}
        onRetry={() => {
          void shop.refetch();
          void detail.refetch();
        }}
        className="m-4 md:m-6"
      />
    );
  }
  const block = editBlock(detail.data);
  if (block) {
    return (
      <PageEmpty
        variant="box"
        icon={<LockIcon />}
        title={W.editTitle(orderNoLabel(detail.data.orderNo))}
        description={block === 'proof_waiting' ? W.edit.proofWaiting : W.edit.locked}
        action={
          <Button
            variant="outline"
            className="h-11 md:h-9"
            nativeButton={false}
            render={<Link to="/orders" search={{ order: detail.data.id }} />}
          >
            {W.back}
          </Button>
        }
        className="m-4 md:m-6"
      />
    );
  }
  return <ShopGate key={detail.data.id} shop={shop.data} editing={detail.data} />;
}

const SELL_ICONS = [ShoppingBasketIcon, BanknoteIcon, StampIcon] as const;

function ShopGate({ shop, editing }: { shop: PublicShop; editing: OwnerOrder | null }) {
  const { kind } = useShop();
  const mayEditMenu = useCan('menu:manage');
  if (shop.catalog.items.length === 0) {
    const catalogName = words.screens.catalog.title(kind);
    return (
      <StartPage
        picture="sell"
        page={words.nav.newOrder}
        title={startWords.sell.title}
        body={startWords.sell.body}
        steps={startWords.sell.steps}
        icons={SELL_ICONS}
        action={
          mayEditMenu ? (
            <Button
              className="h-11 gap-2 font-bold"
              nativeButton={false}
              render={<Link to="/catalog" />}
            >
              <PackageOpenIcon aria-hidden="true" />
              {W.items.openMenu(catalogName)}
            </Button>
          ) : undefined
        }
        className="p-4 md:p-6"
      />
    );
  }
  return editing ? <Composer shop={shop} editing={editing} /> : <SavedStart shop={shop} />;
}

/** The toast after New order made the order, with Copy link (T111). */
function notifyMade(slug: string, made: OwnerOrderCreated) {
  const label = orderNoLabel(made.orderNo);
  notify({
    title: made.status === 'completed' ? W.createdDone(label) : W.created(label),
    tone: 'success',
    durationMs: 10_000,
    action: {
      label: W.copyLink,
      onClick: () =>
        void copyText(receiptLink(slug, made.token)).then((ok) => {
          if (ok) notify({ title: W.linkCopied, tone: 'info' });
        }),
    },
  });
}

type SavedPhase = 'ready' | 'sending' | 'failed' | 'expired';

/**
 * New order opens with the copy kept on this phone (T175): an order still being made comes back, and one
 * whose send was cut off (a reload, a closed app) goes again once with the same key, so the server makes
 * it at most once. A copy it can't settle waits for the owner: Check Orders, then Clear. A new order
 * can't start over a copy still marked sending.
 */
function SavedStart({ shop }: { shop: PublicShop }) {
  const { slug } = useShop();
  const cart = useCartKey();
  const navigate = useNavigate();
  const create = useCreateOwnerOrder(slug);
  const [plan] = React.useState(() =>
    planSavedNewOrder(readSaved(cart), browserTabId(), new Date()),
  );
  const pending = plan.kind === 'resend' || plan.kind === 'expired' ? plan.saved : null;
  // "+ Schedule" on a Calendar day (T190) starts a fresh order for later on that day.
  const { day: startDay, from: startFrom } = useSearch({ strict: false });
  const laterType = shop.storefront.orderTypes.includes('pickup') ? 'pickup' : 'delivery';
  const canLater =
    shop.storefront.orderTypes.includes('pickup') ||
    shop.storefront.orderTypes.includes('delivery');
  const [start, setStart] = React.useState<ComposerStart>(() => {
    if (plan.kind === 'fresh') {
      return startDay && canLater ? scheduledStart(startDay, laterType, startFrom) : freshStart();
    }
    const { saved } = plan;
    const keep = plan.kind !== 'restore' || plan.keepKey;
    return {
      draft: saved.draft,
      step: saved.step,
      clientKey: keep ? saved.clientKey : crypto.randomUUID(),
      restored: true,
    };
  });
  // The order just made (T185): the finish screen shows until New order starts the next one.
  const [finished, setFinished] = React.useState<FinishFacts | null>(null);
  const [phase, setPhase] = React.useState<SavedPhase>(
    plan.kind === 'resend' ? 'sending' : plan.kind === 'expired' ? 'expired' : 'ready',
  );

  React.useEffect(() => {
    // A day-old copy that was never sent goes quietly.
    if (plan.kind === 'fresh' && plan.drop) clearUnsent(cart, readSaved(cart)?.clientKey ?? '');
  }, [plan, cart]);

  const resend = React.useCallback(() => {
    if (!pending) return;
    const payload = payloadOf(pending.draft);
    if (!payload) {
      clearKey(cart, pending.clientKey);
      setStart(freshStart());
      setPhase('ready');
      return;
    }
    setPhase('sending');
    create
      .mutateAsync({
        payload,
        pay: payOf(pending.draft),
        handedOver: pending.draft.type === 'walk_in' && pending.draft.handedOver,
        clientKey: pending.clientKey,
      })
      .then((made) => {
        clearKey(cart, pending.clientKey);
        notifyMade(slug, made);
        void navigate({ to: '/orders', search: { order: made.orderId } });
      })
      .catch((err: unknown) => {
        if (refusedForSure(err)) {
          // The server said no, so nothing was made: back to the order to fix it, with the same key.
          const code = errorCodeOf(err);
          const ended = code === 'ask_ended' && pending.draft.discount !== null;
          const back = {
            clientKey: pending.clientKey,
            // The yes to its discount ran out: it comes off, and the owner sees the new total (T231).
            draft: ended ? withoutDiscount(pending.draft) : pending.draft,
            step: 'final' as const,
          };
          writeSaved(cart, back, 'editing');
          setStart({ ...back, restored: true });
          setPhase('ready');
          notify({ title: ended ? discountWords.ended : errorWords(code), tone: 'error' });
          return;
        }
        setPhase('failed');
      });
  }, [create, navigate, pending, slug, cart]);

  const sent = React.useRef(false);
  React.useEffect(() => {
    if (plan.kind !== 'resend' || sent.current) return;
    sent.current = true;
    resend();
  }, [plan.kind, resend]);

  const box = 'border border-dashed border-border bg-card/50 py-12 md:py-16';

  if (finished) {
    return (
      <FinishScreen
        facts={finished}
        onNext={() => {
          setFinished(null);
          setStart(freshStart());
        }}
      />
    );
  }

  if (phase === 'sending') {
    return (
      <div className="p-4 md:p-6">
        <Empty className={box}>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Spinner aria-hidden="true" className="motion-reduce:animate-none" />
            </EmptyMedia>
            <EmptyTitle role="status">{W.saved.finishing}</EmptyTitle>
            <EmptyDescription>{W.saved.finishingBody}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  if (pending && (phase === 'failed' || phase === 'expired')) {
    const who = pending.draft.customer;
    const customer = who.kind === 'member' ? who.name : who.name.trim() || W.customer.walkIn;
    return (
      <div className="p-4 md:p-6">
        <Empty className={box}>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CircleAlertIcon />
            </EmptyMedia>
            <EmptyTitle>{W.saved.stuckTitle}</EmptyTitle>
            <EmptyDescription className="font-medium text-foreground tabular-nums">
              {W.saved.stuckWhat(W.basket.count(itemCount(pending.draft.lines)), customer)}
            </EmptyDescription>
            <EmptyDescription>
              {phase === 'failed' ? W.saved.stuckFailed : W.saved.stuckExpired}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row flex-wrap justify-center">
            {phase === 'failed' ? (
              <Button className="h-11 md:h-9" onClick={resend}>
                {W.saved.tryAgain}
              </Button>
            ) : null}
            <Button
              variant={phase === 'failed' ? 'outline' : 'default'}
              className="h-11 md:h-9"
              nativeButton={false}
              render={<Link to="/orders" />}
            >
              {W.saved.checkOrders}
            </Button>
            <Button
              variant="outline"
              className="h-11 md:h-9"
              onClick={() => {
                clearKey(cart, pending.clientKey);
                setStart(freshStart());
                setPhase('ready');
              }}
            >
              {W.saved.clear}
            </Button>
            <p className="w-full text-center text-sm text-muted-foreground">{W.saved.clearNote}</p>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <Composer
      key={start.clientKey}
      shop={shop}
      editing={null}
      start={start}
      onStartOver={() => {
        clearUnsent(cart, start.clientKey);
        setStart(freshStart());
      }}
      onMade={setFinished}
    />
  );
}

/** The same sale at the full price. */
const withoutDiscount = (draft: Draft): Draft =>
  draft.discount ? { ...draft, discount: null, asking: null } : draft;

/** Every other problem of the price check; the voucher's own is said beside it (T241). */

function problemWords(quote: Quote | undefined): string[] {
  return (quote?.problems ?? []).flatMap((p) =>
    isVoucherProblem(p.code) ? [] : [W.problems[p.code]],
  );
}

function Composer({
  shop,
  editing,
  start,
  onStartOver,
  onMade,
}: {
  shop: PublicShop;
  editing: OwnerOrder | null;
  // New order only: the fresh order or the copy kept on this phone (T175).
  start?: ComposerStart;
  onStartOver?: () => void;
  // New order only: the order was made, so the finish screen takes over (T185).
  onMade?: (facts: FinishFacts) => void;
}) {
  const { slug } = useShop();
  const cart = useCartKey();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const now = useNow(60_000);
  const today = manilaDate(now);
  const { storefront } = shop;
  // Only "Sold out" by hand stops a sale here; how many are left is shown beside it (T235).
  const catalog = React.useMemo(() => withoutCounts(shop.catalog), [shop.catalog]);

  const initial = React.useMemo(
    () =>
      editing ? draftFromOrder(editing, null) : (start?.draft ?? emptyDraft('walk_in', 'cash')),
    [editing, start],
  );
  const [draft, setDraft] = React.useState<Draft>(initial);
  const counts = React.useMemo(
    () => countsOf(shop.catalog.items, editing ? initial.lines : []),
    [shop.catalog, editing, initial],
  );
  const [step, setStep] = React.useState<Step>(start?.step ?? 'items');
  const [picking, setPicking] = React.useState<{ item: Item; index: number | null } | null>(null);
  const [tried, setTried] = React.useState(false);
  const desktop = useFormFactor() === 'desktop';
  const [phoneError, setPhoneError] = React.useState<string | null>(null);
  // Cash handed over on Charge (T185): for the change only, never saved.
  const [received, setReceived] = React.useState(0);
  const [clientKey] = React.useState(() => start?.clientKey ?? crypto.randomUUID());
  const leaving = React.useRef(false);
  // While the order is going out, the copy on this phone stays marked sending (T175).
  const sending = React.useRef(false);
  const action = useAsyncAction();
  const create = useCreateOwnerOrder(slug);
  const edit = useEditOrder(slug);
  const heading = React.useRef<HTMLHeadingElement>(null);

  const change = (patch: Partial<Draft>) => setDraft((d) => emptied({ ...d, ...patch }));
  const placedAddress = editing?.deliveryAddress ?? null;
  const payload = payloadOf(draft, placedAddress);
  const quoted = useOwnerQuote(slug, payload, editing?.id);
  const quote = payload ? quoted.data : undefined;
  const schedule = useOwnerSchedule(slug, draft.lines, draft.type !== 'walk_in', editing?.id);
  const count = itemCount(draft.lines);
  const total = quote?.total ?? 0;
  // A discount at the counter (T231): what it comes off, and the question that has to be answered first.
  const cost: SaleCost = {
    items: quote?.voucher
      ? quote.subtotal
      : (quote?.subtotal ?? 0) - ((quote?.discount ?? 0) - (quote?.given ?? 0)),
    fee: quote?.deliveryFee ?? 0,
  };
  const voucher = quote?.voucher ?? null;
  const noVoucher = voucherProblemOf(quote?.problems ?? []);
  const gift = catalog.items.find((i) => i.id === noVoucher?.item?.itemId)?.name ?? null;
  const voucherLine =
    noVoucher && draft.voucherCode ? voucherNo(noVoucher, draft.voucherCode, gift, true) : null;
  const discountWaits = useDiscountWaits(draft.asking);
  const dropAsking = useDropAsking();
  const from = draft.discount ?? editing?.given;
  const givenLabel =
    discountLabel(from?.kind === 'cards' ? from.cards.map((card) => card.kind) : [], 0) ??
    discountWords.title;
  const summary = quote ? W.basket.summary(count, formatPeso(total)) : W.basket.count(count);
  const startPayload = JSON.stringify(payloadOf(initial, placedAddress));
  const dirty = editing
    ? JSON.stringify(payload) !== startPayload
    : draft.lines.length > 0 ||
      draft.customer.kind === 'member' ||
      draft.customer.name.trim() !== '';
  const final = finalStepOf(draft.type, editing !== null);
  // A laptop keeps the items beside the cart, so Items and Cart are one pane there.
  const hasItems = draft.lines.length > 0;
  const shown: Step = desktop && step === 'items' && hasItems ? 'cart' : step;

  const blocker = useLeaveGuard(() => dirty && !leaving.current, editing === null);

  // New order keeps a copy on this phone as it changes (T175), so a reload brings it back with its key.
  React.useEffect(() => {
    if (editing || sending.current || leaving.current) return;
    if (dirty) saveProgress(cart, { clientKey, draft, step });
    else clearUnsent(cart, clientKey);
  }, [editing, dirty, draft, step, cart, clientKey]);

  // Step changes on a phone move focus to the step's heading, so a screen reader hears where it is.
  React.useEffect(() => {
    if (desktop) return;
    if (step !== 'items') heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step, desktop]);

  // The phone header's back arrow goes one step back before it leaves the page (T185).
  useStepBack(() => {
    if (shown === 'items' || (desktop && shown === 'cart')) return false;
    setStep(shown === 'final' ? 'cart' : 'items');
    return true;
  });

  // An unpaid plan paused the shop (T174): no New orders until the owner pays. Edit order still works.
  const paysPlan = useCan('settings:manage');
  const planPaused = editing === null && storefront.pause.plan === true;
  const lineProblems = (quote?.lines ?? []).some((l) => l.problems.length > 0);
  const quoteProblems = problemWords(quote);
  // Edit order keeps the name it has, so only a half-made switch to Member stops it.
  const customerMissing = editing === null ? needsCustomer(draft) : memberUnpicked(draft);
  const finalProblem = !hasItems
    ? W.problems.empty_basket
    : draft.type !== 'walk_in' && draft.later && !draft.scheduledAt
      ? W.when.pickTime
      : draft.type === 'delivery' && draft.addressLine.trim() === ''
        ? W.delivery.addressMissing
        : draft.type === 'delivery' &&
            draft.addressLine.trim().length > ADDRESS_MAX &&
            !addressKept(draft, placedAddress)
          ? W.delivery.addressLong(ADDRESS_MAX)
          : customerMissing
            ? W.schedule.needCustomer(W.how[draft.type])
            : !partValid(draft, total)
              ? W.pay.partInvalid(formatPeso(total))
              : null;
  const blocked =
    !online ||
    planPaused ||
    !payload ||
    !quote ||
    quoted.isFetching ||
    lineProblems ||
    quoteProblems.length > 0 ||
    voucherLine !== null ||
    finalProblem !== null ||
    discountWaits ||
    (editing !== null && !dirty);

  const checkPhone = (): boolean => {
    if (draft.customer.kind !== 'guest' || draft.customer.phone.trim() === '') {
      setPhoneError(null);
      return true;
    }
    const ok = normalisePhPhone(draft.customer.phone).ok;
    setPhoneError(ok ? null : W.customer.phoneInvalid);
    return ok;
  };

  // Adding an item on a laptop while on the last step shows the cart again, so the owner sees it land.
  const added = () => {
    if (step === 'final') setStep('cart');
  };

  const pick = (item: Item) => {
    const simple = item.variants.length === 1 && item.optionGroupIds.length === 0;
    const variant = item.variants[0];
    if (simple && variant) {
      change({
        lines: addLine(draft.lines, {
          itemId: item.id,
          variantId: variant.id,
          optionIds: [],
          note: '',
          qty: 1,
        }),
      });
      added();
      return;
    }
    setPicking({ item, index: null });
  };

  const doneChoices = (line: BasketLine) => {
    if (picking?.index !== null && picking?.index !== undefined) {
      const index = picking.index;
      const rest = draft.lines.filter((_, i) => i !== index);
      change({ lines: addLine(rest, line) });
    } else {
      change({ lines: addLine(draft.lines, line) });
      added();
    }
    setPicking(null);
  };

  const goTo = (next: Step) => {
    if (next !== 'items' && !hasItems) return;
    if (next === 'final' && !checkPhone()) {
      setStep('cart');
      return;
    }
    setStep(next);
  };

  const customerName =
    draft.customer.kind === 'member'
      ? draft.customer.name || W.customer.walkIn
      : draft.customer.name.trim() || W.customer.walkIn;
  const payLabel =
    payChoices(storefront, draft.type).find((c) => c.key === choiceKey(draft))?.label ??
    words.shop.paymentMethod[draft.paymentMethod];

  const submit = () => {
    setTried(true);
    if (!checkPhone()) {
      setStep('cart');
      return;
    }
    if (blocked || !payload) return;
    const no = editing ? orderNoLabel(editing.orderNo) : '';
    if (editing) {
      action
        .run(() =>
          edit.mutateAsync({ orderId: editing.id, input: { version: editing.version, payload } }),
        )
        .then((order) => {
          leaving.current = true;
          notify({ title: W.edit.saved(no), tone: 'success' });
          void navigate({ to: '/orders', search: { order: order.id } });
        })
        .catch((err: unknown) => {
          const code = errorCodeOf(err);
          notify({
            title: errorWords(code),
            tone: 'error',
            action:
              code === 'order_changed'
                ? {
                    label: W.edit.loadNewest,
                    onClick: () => {
                      leaving.current = true;
                      window.location.reload();
                    },
                  }
                : undefined,
          });
        });
      return;
    }
    const handedOver = draft.type === 'walk_in' && draft.paidKind === 'paid' && draft.handedOver;
    const facts: Omit<FinishFacts, 'made'> = {
      type: draft.type,
      total,
      paidKind: draft.paidKind,
      partAmount: draft.partAmount,
      method: payLabel,
      received:
        draft.type === 'walk_in' && draft.paidKind === 'paid' && draft.paymentMethod === 'cash'
          ? received
          : 0,
      handedOver,
      customer: customerName,
      scheduledAt: draft.type !== 'walk_in' && draft.later ? draft.scheduledAt : null,
      given: quote?.given
        ? { label: givenLabel, amount: quote.given }
        : voucher
          ? { label: voucherLabel(voucher.code), amount: voucher.amount }
          : null,
    };
    // Saved as sending before it goes out: a reload now sends this same order again, never a second one.
    sending.current = true;
    writeSaved(cart, { clientKey, draft, step }, 'sending');
    action
      .run(() => create.mutateAsync({ payload, pay: payOf(draft), handedOver, clientKey }))
      .then((made) => {
        leaving.current = true;
        clearKey(cart, clientKey);
        if (onMade) {
          onMade({ ...facts, made });
          return;
        }
        notifyMade(slug, made);
        void navigate({ to: '/orders', search: { order: made.orderId } });
      })
      .catch((err: unknown) => {
        sending.current = false;
        // Refused by the server: nothing was made, so it is back to a copy being made. Otherwise it stays
        // marked sending (it may have been made) and a retry uses the same key.
        const code = errorCodeOf(err);
        // The yes to a discount ran out: it comes off, so the total on the screen is what they pay (T231).
        const left = code === 'ask_ended' ? withoutDiscount(draft) : draft;
        if (refusedForSure(err)) writeSaved(cart, { clientKey, draft: left, step }, 'editing');
        if (left !== draft) {
          setDraft(left);
          notify({ title: discountWords.ended, tone: 'error' });
          return;
        }
        notify({
          title: errorWords(code),
          tone: 'error',
          action:
            code === 'plan_paused' && paysPlan
              ? {
                  label: W.planPaused.pay,
                  onClick: () => void navigate({ to: '/settings/plan' }),
                }
              : undefined,
        });
      });
  };

  const whenWord =
    draft.later && draft.scheduledAt
      ? formatManila(draft.scheduledAt, 'datetime')
      : W.schedule.soonestWhen;
  const finalLabel = editing
    ? quote && quote.total !== editing.totals.total
      ? W.edit.save(formatPeso(editing.totals.total), formatPeso(quote.total))
      : W.edit.saveSame
    : planPaused
      ? paysPlan
        ? W.planPaused.button
        : W.planPaused.buttonTeam
      : !hasItems
        ? W.problems.empty_basket
        : discountWaits
          ? discountWords.finishFirst
          : final === 'charge'
            ? draft.paidKind === 'paid'
              ? W.charge.complete(formatPeso(total))
              : draft.paidKind === 'part'
                ? W.charge.savePart(formatPeso(draft.partAmount))
                : W.charge.saveUnpaid(formatPeso(total))
            : draft.later && !draft.scheduledAt
              ? W.schedule.pickTime
              : W.schedule.save(W.how[draft.type], whenWord);
  const cartLabel = !hasItems
    ? W.problems.empty_basket
    : final === 'charge'
      ? quote
        ? W.cart.toCharge(formatPeso(total))
        : W.steps.charge
      : final === 'schedule'
        ? W.cart.toSchedule
        : W.cart.toSave;
  const subs: Record<Step, string> = {
    items: hasItems ? W.basket.count(count) : W.stepTapToAdd,
    cart: quote ? formatPeso(total) : W.basket.count(count),
    final:
      draft.type !== 'walk_in' && draft.later && draft.scheduledAt
        ? W.dot(W.how[draft.type], formatClock(draft.scheduledAt))
        : W.how[draft.type],
  };
  const TypeIcon = TYPE_ICON[draft.type];

  const basketPhotos = draft.lines.map((l) => {
    const item = catalog.items.find((i) => i.id === l.itemId);
    return { name: item?.name ?? '', photo: item?.photos[0] ?? null };
  });

  const lines = (
    <OrderLines
      lines={draft.lines}
      catalog={catalog}
      quoted={quote?.lines}
      onQty={(index, qty) =>
        change({ lines: draft.lines.map((l, i) => (i === index ? { ...l, qty } : l)) })
      }
      onRemove={(index) => {
        const left = draft.lines.filter((_, i) => i !== index);
        if (left.length === 0) dropAsking(draft.asking);
        change({ lines: left });
      }}
      onEdit={(index) => {
        const line = draft.lines[index];
        const item = catalog.items.find((it) => it.id === line?.itemId);
        if (item) setPicking({ item, index });
      }}
    />
  );
  const customerFields = (
    <>
      <CustomerFields
        value={draft.customer}
        onChange={(customer) => {
          setPhoneError(null);
          // Another member has other stamps or points, so a prize is picked again.
          change({ customer, useReward: false, prizeId: null });
        }}
        useReward={draft.useReward}
        onUseReward={(on, prizeId) => change({ useReward: on, prizeId: prizeId ?? null })}
        prizeId={draft.prizeId ?? null}
        card={storefront.stampCard}
        lockMember={editing !== null && editing.memberId !== null}
      />
      {phoneError ? <p className="text-sm text-destructive">{phoneError}</p> : null}
    </>
  );
  const cartStep = (
    <CartStep
      draft={draft}
      onChange={change}
      onType={(type) => change(typePatch(draft, type))}
      types={ownerTypes(storefront)}
      lines={lines}
      linesLabel={W.basket.count(count)}
      customer={customerFields}
      customerNeeded={customerMissing}
      headingRef={desktop ? undefined : heading}
      linesAction={
        desktop ? (
          hasItems && !editing ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 shrink-0 text-muted-foreground"
              onClick={() => {
                dropAsking(draft.asking);
                change({ lines: [] });
              }}
            >
              {W.basket.clear}
            </Button>
          ) : null
        ) : (
          <Button
            type="button"
            variant="outline"
            className="h-11 gap-1.5 rounded-full px-3"
            onClick={() => setStep('items')}
          >
            <PlusIcon aria-hidden="true" />
            {W.cart.addItems}
          </Button>
        )
      }
    />
  );

  // The last step opens with what is being charged or booked, and Edit cart to go back (T185).
  const contextCard = (
    <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-primary ring-1 ring-border">
        <TypeIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-sm font-semibold tabular-nums">
          {W.dot(W.how[draft.type], summary)}
        </p>
        {customerMissing ? null : (
          <p className="truncate text-xs text-muted-foreground">{customerName}</p>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        className="h-11 shrink-0 px-2 text-primary md:h-9"
        onClick={() => setStep('cart')}
      >
        {W.schedule.editCart}
      </Button>
    </div>
  );
  const discountRow =
    editing === null && payload && quote ? (
      <SaleDiscountRow
        value={draft}
        onChange={change}
        cost={cost}
        off={quote.given}
        voucher={voucher}
        voucherNo={voucherLine}
        sale={{ ...payload, discount: null, voucherCode: null }}
      />
    ) : null;
  const finalFields = (
    <div className="flex flex-col gap-6">
      <h2 ref={desktop ? undefined : heading} tabIndex={-1} className="sr-only outline-none">
        {W.steps[final]}
      </h2>
      {contextCard}
      {final === 'charge' ? (
        <>
          {quote ? (
            <div className="flex flex-col items-center gap-0.5 py-1">
              <span className="text-sm font-medium text-muted-foreground">{W.totals.total}</span>
              <span className="text-4xl font-bold tracking-tight tabular-nums">
                {formatPeso(total)}
              </span>
            </div>
          ) : null}
          {discountRow}
          <ChargeFields
            draft={draft}
            onChange={change}
            storefront={storefront}
            total={total}
            received={received}
            onReceived={setReceived}
          />
        </>
      ) : (
        <>
          {customerMissing ? (
            <Notice
              tone="warning"
              icon={<UserRoundPlusIcon className="size-4" />}
              action={
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-full sm:w-auto md:h-8"
                  onClick={() => setStep('cart')}
                >
                  {W.schedule.addCustomer}
                </Button>
              }
            >
              {W.schedule.needCustomer(W.how[draft.type])}
            </Notice>
          ) : null}
          {draft.type !== 'walk_in' ? (
            <section className="flex flex-col gap-3" aria-labelledby="new-order-when">
              <h3 id="new-order-when" className="text-base font-bold">
                {W.when.title}
              </h3>
              <WhenPicker
                draft={draft}
                onChange={change}
                schedule={schedule.data}
                loading={schedule.isPending}
                today={today}
                startDay={start?.startDay}
                startFrom={start?.startFrom}
              />
            </section>
          ) : null}
          {draft.type === 'delivery' ? (
            <section className="flex flex-col gap-3" aria-labelledby="new-order-address-title">
              <h3 id="new-order-address-title" className="text-base font-bold">
                {W.delivery.address}
              </h3>
              <DeliveryFields draft={draft} onChange={change} storefront={storefront} />
            </section>
          ) : null}
          {discountRow}
          {final === 'schedule' ? (
            <PaidSoFar draft={draft} onChange={change} total={total} storefront={storefront} />
          ) : null}
          <MethodTiles draft={draft} onChange={change} storefront={storefront} />
        </>
      )}
    </div>
  );
  // Offline (T201): the small sign sits in the top bar; here, beside the greyed button, what happens next.
  const offlineNote =
    !online && hasItems && shown !== 'items' ? (
      <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
        {W.offline.note}
      </Notice>
    ) : null;
  const problemList =
    quoteProblems.length > 0 || (tried && shown === 'final' && finalProblem) ? (
      <ul className="flex flex-col gap-1 text-sm text-destructive">
        {quoteProblems.map((p) => (
          <li key={p}>{p}</li>
        ))}
        {tried && shown === 'final' && finalProblem && !quoteProblems.includes(finalProblem) ? (
          <li>{finalProblem}</li>
        ) : null}
      </ul>
    ) : null;
  const totals = (className?: string) =>
    shown === 'items' ? null : (
      <Totals
        quote={quote}
        givenLabel={givenLabel}
        draft={draft}
        editing={editing !== null}
        className={className}
      />
    );
  const primaryButton = (className: string) =>
    shown === 'final' ? (
      <AsyncButton
        type="button"
        status={action.status}
        busyLabel={editing ? W.edit.saving : W.creating}
        doneLabel={editing ? W.edit.saveSame : W.title}
        disabled={blocked}
        onClick={submit}
        className={className}
      >
        {finalLabel}
      </AsyncButton>
    ) : (
      <Button
        type="button"
        className={cn('gap-2', className)}
        disabled={!hasItems}
        onClick={() => {
          setTried(true);
          goTo('final');
        }}
      >
        {cartLabel}
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    );

  // Above the items on a laptop, not above both sides: the cart then still ends at the bottom of the screen.
  const keptNotice =
    start?.restored && onStartOver ? (
      <Notice
        tone="info"
        icon={<HistoryIcon className="size-4" />}
        className="mb-4"
        action={
          <Button
            variant="outline"
            className="h-11 w-full sm:w-auto md:h-8"
            onClick={() => {
              dropAsking(draft.asking);
              onStartOver();
            }}
          >
            {W.saved.startOver}
          </Button>
        }
      >
        {W.saved.restored}
      </Notice>
    ) : null;

  return (
    <CountsContext value={counts}>
      <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-6 md:px-6 md:pt-6">
        <h1 className="sr-only">
          {editing ? W.editTitle(orderNoLabel(editing.orderNo)) : W.title}
        </h1>

        {desktop ? null : (
          <StepBar
            step={step}
            final={final}
            canMove={hasItems}
            subs={subs}
            onStep={goTo}
            className="mb-4"
          />
        )}

        {desktop ? null : keptNotice}

        {planPaused ? (
          <Notice
            tone="error"
            icon={<CirclePauseIcon className="size-4" />}
            className="mb-4"
            action={
              paysPlan ? (
                <Button
                  className="h-11 w-full sm:w-auto md:h-8"
                  nativeButton={false}
                  render={<Link to="/settings/plan" />}
                >
                  {W.planPaused.pay}
                </Button>
              ) : undefined
            }
          >
            {paysPlan ? W.planPaused.body : W.planPaused.bodyTeam}
          </Notice>
        ) : null}

        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 xl:grid-cols-5">
          <div
            className={cn(
              desktop || step === 'items' ? 'flex' : 'hidden',
              'min-w-0 flex-col xl:col-span-3',
            )}
          >
            {desktop ? keptNotice : null}
            <ItemGrid
              catalog={catalog}
              now={now}
              countOf={(id) => qtyOfItem(draft.lines, id)}
              onPick={pick}
            />
          </div>

          {desktop ? (
            /* Laptop (T185): the steps on top, the cart or the last step in the middle (only it scrolls),
             and the total with the next button at the bottom. */
            <aside
              aria-label={W.basket.title}
              className="sticky top-20 flex max-h-fill-24 flex-col overflow-hidden rounded-2xl border bg-card elevation-sm xl:col-span-2"
            >
              <div className="shrink-0 border-b px-3 pt-3 pb-2">
                <StepBar step={shown} final={final} canMove={hasItems} subs={subs} onStep={goTo} />
              </div>
              {/* The bottom fades while more waits below, so nobody misses the customer or the note. */}
              <ScrollHint key={shown} className="min-h-24 px-4 py-4">
                {shown === 'final' ? finalFields : cartStep}
              </ScrollHint>
              <div className="flex shrink-0 flex-col gap-3 border-t bg-card px-4 py-3">
                {totals()}
                {problemList}
                {offlineNote}
                {primaryButton('h-11 w-full text-base font-semibold')}
                {editing && !dirty ? (
                  <p className="text-center text-sm text-muted-foreground">{W.edit.noChanges}</p>
                ) : null}
              </div>
            </aside>
          ) : step === 'cart' ? (
            <div className="flex flex-col gap-6">
              {cartStep}
              {totals('pt-1')}
              {problemList}
              {offlineNote}
            </div>
          ) : step === 'final' ? (
            <div className="flex flex-col gap-6">
              {finalFields}
              {totals('pt-1')}
              {problemList}
              {offlineNote}
            </div>
          ) : null}
        </div>

        {/* Phone and tablet: the step's bar on the bottom edge (the dock steps aside on this page). The
          Preview pill sits above it (globals.css reads the mark, T171). After Items the button takes the
          whole bar, so a long label never gets cut (iPhone, T185). */}
        <RootMark mark="step-bar" on={!desktop} />
        <div
          className={cn(
            'pointer-events-none sticky bottom-4 z-30 mt-6 flex justify-center pb-safe',
            desktop && 'hidden',
          )}
        >
          <div
            role="region"
            data-slot="new-order-bar"
            aria-label={W.stepsLabel}
            className="pointer-events-auto flex w-full items-center gap-2 rounded-full border border-border bg-card p-1.5 elevation-md"
          >
            {step === 'items' ? (
              <>
                {hasItems ? (
                  <PhotoStack
                    lines={basketPhotos}
                    label={W.basket.photosAria(count)}
                    className="pl-1.5"
                  />
                ) : null}
                {/* The hint takes two lines on a small phone; it used to be cut (T199). */}
                <span
                  className={cn(
                    'min-w-0 flex-1 text-sm font-semibold tabular-nums',
                    hasItems ? 'truncate pl-1' : 'line-clamp-2 pl-3 leading-tight',
                  )}
                >
                  {hasItems ? summary : W.basket.empty}
                </span>
                <Button
                  type="button"
                  className="h-11 shrink-0 gap-1.5 rounded-full px-5 font-semibold"
                  disabled={!hasItems}
                  onClick={() => goTo('cart')}
                >
                  {W.next}
                  <ArrowRightIcon aria-hidden="true" />
                </Button>
              </>
            ) : (
              primaryButton('h-12 w-full min-w-0 rounded-full px-5 text-base font-semibold')
            )}
          </div>
        </div>

        <ChoicesSheet
          item={picking?.item ?? null}
          catalog={catalog}
          now={now}
          line={picking && picking.index !== null ? (draft.lines[picking.index] ?? null) : null}
          onClose={() => setPicking(null)}
          onDone={doneChoices}
        />

        <AlertDialog
          open={blocker.status === 'blocked'}
          onOpenChange={(open) => {
            if (!open && blocker.status === 'blocked') blocker.reset();
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{W.leave.title}</AlertDialogTitle>
              <AlertDialogDescription>{W.leave.body}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => blocker.reset?.()}>
                {W.leave.stay}
              </AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (!editing) clearUnsent(cart, clientKey);
                  blocker.proceed?.();
                }}
              >
                {W.leave.leave}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </CountsContext>
  );
}
