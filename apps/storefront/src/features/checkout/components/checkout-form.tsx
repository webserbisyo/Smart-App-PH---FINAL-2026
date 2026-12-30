'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  shopErrorWords,
  availabilityAt,
  downpaymentFor,
  formatPeso,
  goesWellWith,
  lineIdentity,
  normalisePhPhone,
  prizeFor,
  quickAddLine,
  resolvePaymentOptions,
  rewardState,
  variantAvailability,
  words,
  type BasketLine as SavedLine,
  type Item,
  type OrderPayload,
  type PaymentMethod,
  type PointPrize,
  type Reward,
  orderFlowWords,
  closedShopWords,
} from '@smartapp/core';
import {
  errorCodeOf,
  getDeviceStorage,
  useBasket,
  useCheckoutDraft,
  useMyAccount,
  useOnline,
  usePlaceOrder,
  useQuote,
  useRefreshShop,
  useSaveAddress,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Pending } from '@smartapp/ui/components/pending';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Spinner } from '@smartapp/ui/components/spinner';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { useReducedMotion } from '@smartapp/ui/hooks/use-reduced-motion';
import { AlertTriangleIcon } from 'lucide-react';
import { useBasketView, type BasketRow } from '../../basket/components/use-basket-view';
import { removeRowsWithUndo } from '../../basket/remove-lines';
import { closeAddedToast } from '../../menu/use-added-toast';
import { useShop } from '../../shell/components/shop-context';
import { useWhenIdle } from '../../shell/use-when-idle';
import { useLocationChoice } from '../../location/components/use-location-choice';
import {
  checkPlaceOrderEligibility,
  emailOk,
  startDetails,
  type WhoDetails,
  type WhoField,
  generateClientKey,
} from '../checkout-rules';
import { CheckoutExtras } from './checkout-extras';
import { CheckoutHow } from './checkout-how';
import { CheckoutPay } from './checkout-pay';
import { CheckoutSummary } from './checkout-summary';
import { CheckoutWho } from './checkout-who';
import type { PrinterSlip, PrinterState } from './order-printer';

// The printer (a dialog) loads when the page is idle, or when Place order is pressed before that
// (decision R49).
const KeepDetails = dynamic(() => import('./keep-details'));
const OrderPrinter = dynamic(() => import('./order-printer').then((m) => m.OrderPrinter), {
  ssr: false,
});

// The empty basket view loads only when shown (T173, JS budget).
const CheckoutEmpty = dynamic(() => import('./checkout-empty'), { ssr: false });

// Lines that can't be ordered and the Goes well pairings load only when shown (T127, JS budget).
const CheckoutFixLines = dynamic(() => import('./checkout-fix-lines'), { ssr: false });
const BasketGoesWellWith = dynamic(
  () => import('../../basket/components/basket-goes-well-with').then((m) => m.BasketGoesWellWith),
  { ssr: false },
);

// Edit a line, or a pairing with choices, opens the item sheet over checkout (T127).
const ItemSheet = dynamic(
  () => import('../../menu/item-sheet/item-sheet').then((m) => m.ItemSheet),
  {
    ssr: false,
  },
);

// Order errors that mean a line can't be ordered any more: the menu is read again and the jam offers to
// remove those lines (T127).
const STOCK_CODES: ReadonlySet<string> = new Set([
  'out_of_stock',
  'item_unavailable',
  'invalid_options',
  'few_left',
]);

// The printer's slip takes 1.6 s to feed out (decision R32); the receipt opens once it has, or at
// once on Skip or under reduced motion.
const PRINT_MS = 1600;

function DrawnCheck() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      aria-hidden="true"
      className="size-5"
    >
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        pathLength={1}
        className="draw-check"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface CheckoutFormProps {
  now: string;
  /** Called when the page is hidden after an order went through, so the next visit starts a fresh checkout. */
  onSpent: () => void;
}

export function CheckoutForm({ now, onSpent }: CheckoutFormProps) {
  const router = useRouter();
  const laptop = useFormFactor() === 'desktop';
  const { slug, shop } = useShop();
  const sf = shop.storefront;
  const catalog = shop.catalog;

  const isOnline = useOnline();
  const basket = useBasket(slug);
  const { choice, address, save: saveLocation } = useLocationChoice(slug);
  const { draft } = useCheckoutDraft(slug);
  const { data: member, isPending: accountPending } = useMyAccount(slug);
  const saveAddress = useSaveAddress(slug);
  const refreshShop = useRefreshShop(slug);
  const [sheet, setSheet] = useState<{ itemId: string; edit: SavedLine | null } | null>(null);
  const [sheetLoaded, setSheetLoaded] = useState(false);
  const openSheet = (next: { itemId: string; edit: SavedLine | null }) => {
    setSheetLoaded(true);
    setSheet(next);
  };
  // The "added · View basket" toast sat on Place order (T127).
  useEffect(() => closeAddedToast(), []);

  // Customer details (T215): what was typed here, else the account's or what this phone remembers. Only
  // typed boxes are kept in state, so an account that arrives late still fills in the rest.
  const [firstDraft, setFirstDraft] = useState(draft);
  const memberCode = member?.memberCode ?? null;
  const [typed, setTyped] = useState<Partial<WhoDetails>>({});
  const [editing, setEditing] = useState(false);
  const [seenMember, setSeenMember] = useState(memberCode);
  if (memberCode !== seenMember) {
    setSeenMember(memberCode);
    setEditing(false);
    if (seenMember) setFirstDraft(null);
    // Logging in keeps what a guest typed; after Sign out or another member's login it goes.
    setTyped(
      seenMember
        ? {}
        : Object.fromEntries(Object.entries(typed).filter(([, value]) => value.trim())),
    );
  }
  const start = startDetails(firstDraft, member);
  const { name, phone, email } = { ...start, ...typed };
  const [rememberMe, setRememberMe] = useState(draft?.rememberMe ?? true);

  // Payment method
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(
    draft?.paymentMethod ?? null,
  );
  // Which account (T84): a shop can take up to three banks.
  const [paymentAccountId, setPaymentAccountId] = useState<string | null>(
    draft?.paymentAccountId ?? null,
  );

  // Reward and Note
  const [useReward, setUseReward] = useState(draft?.useReward ?? false);
  // Which prize, in a shop with points (T240).
  const [prizeId, setPrizeId] = useState(draft?.prizeId ?? null);
  // One prize or voucher for each order (T241).
  const [voucherCode, setVoucherCode] = useState(draft?.voucherCode ?? null);
  const [note, setNote] = useState(draft?.note ?? '');

  // Order type: the customer's pick, or the only way this shop takes orders. Never a silent default.
  const pickedType =
    choice.type ?? (sf.orderTypes.length === 1 ? (sf.orderTypes[0] ?? null) : null);
  // The booked time is the customer's pick, and only that (T129): the basket saves its time as the pick
  // instead of putting it in the link, where it beat every later pick. A walk-in is never booked.
  const scheduledAt = pickedType === 'walk_in' ? null : choice.scheduledAt;
  // Stock is judged at the booked time (T127), as the server does.
  const stockAt = availabilityAt(scheduledAt, now);

  // The quote still needs a type before the pick; Place order waits for the pick.
  const orderType = pickedType ?? sf.orderTypes[0] ?? 'pickup';
  // Each new value opens the How and where sheet (Place order tapped before a pick), at the box that is
  // missing (T173).
  const [askKey, setAskKey] = useState(0);
  const [askFocus, setAskFocus] = useState<'address' | 'zone' | null>(null);

  // Client idempotency key (stable across manual retries)
  const clientKeyRef = useRef<string>(generateClientKey());
  // Saves a new name to the account too, when the member ticked it (T217).
  const keepRef = useRef<(() => void) | null>(null);

  // Error feedback state
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [rejected, setRejected] = useState<{ at: string | null; key: number; full: boolean }>({
    at: null,
    key: 0,
    full: false,
  });
  const [placedOk, setPlacedOk] = useState(false);
  // The order was turned away because a line can't be ordered any more (T127).
  const [stockJam, setStockJam] = useState(false);
  const [printer, setPrinter] = useState<PrinterState | null>(null);
  const [printerLoaded, loadPrinter] = useWhenIdle();
  if (printer !== null && !printerLoaded) loadPrinter();
  const printStartRef = useRef(0);
  const skipRef = useRef(false);
  const placedTokenRef = useRef<string | null>(null);
  const openedRef = useRef(false);
  const reducedMotion = useReducedMotion();
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<WhoField, string>>>({});
  // What is wrong with one detail box, or undefined (shown when the box is left, or on tap, T173).
  const whoError = (field: WhoField, value: string): string | undefined =>
    field === 'name'
      ? value.trim()
        ? undefined
        : words.checkout.enterName
      : field === 'phone'
        ? normalisePhPhone(value).ok
          ? undefined
          : words.shop.phoneInvalid
        : emailOk(value)
          ? undefined
          : words.join.emailInvalid;
  const who = { name, phone, email };
  const summary =
    Boolean(member) &&
    !editing &&
    !whoError('name', name) &&
    !whoError('phone', phone) &&
    !whoError('email', email);
  const showWhoError = (field: WhoField, value = who[field]) =>
    setFieldErrors((prev) => ({ ...prev, [field]: whoError(field, value) }));
  // Typing clears a shown error once the box is right; a new error waits until the box is left.
  const changeWho = (field: WhoField, value: string) => {
    setTyped((prev) => ({ ...prev, [field]: value }));
    setEditing(true);
    if (fieldErrors[field] && !whoError(field, value)) showWhoError(field, value);
  };

  // Next keeps a page alive, hidden, when the customer moves on (React Activity). Once an order went
  // through, hiding the page asks for a fresh checkout: no old printer, a new order key, the saved details
  // read again. A failed try keeps everything as typed.
  useLayoutEffect(
    () => () => {
      if (placedOk) onSpent();
    },
    [placedOk, onSpent],
  );

  // What the phone keeps. A member's boxes keep only what they typed for this order: the rest is on the
  // account, so a change there is never hidden by an old copy (T215).
  const onAccount = member ? startDetails(null, member) : null;
  const keptName = name === onAccount?.name ? '' : name;
  const keptPhone = phone === onAccount?.phone ? '' : phone;
  const keptEmail = email === onAccount?.email ? '' : email;
  // Until the account answers, a member's saved changes would be taken for a guest's.
  const whoKnown = !accountPending || !isOnline;

  // Track serialized state to only write when actual values change
  const lastSavedJsonRef = useRef<string | null>(null);

  // Auto-save draft on changes if rememberMe is enabled
  useEffect(() => {
    if (!whoKnown) return;
    const storage = getDeviceStorage();
    if (!rememberMe) {
      if (lastSavedJsonRef.current !== '__cleared__') {
        storage.checkoutDraft.remove(slug);
        lastSavedJsonRef.current = '__cleared__';
      }
      return;
    }

    const payload = {
      name: keptName,
      phone: keptPhone,
      email: keptEmail,
      memberCode,
      rememberMe: true,
      paymentMethod,
      paymentAccountId,
      note,
      scheduledAt,
      useReward,
      prizeId,
      voucherCode,
    };
    const serialized = JSON.stringify(payload);
    if (serialized === lastSavedJsonRef.current) return;
    lastSavedJsonRef.current = serialized;
    storage.checkoutDraft.write(slug, payload);
  }, [
    keptName,
    keptPhone,
    keptEmail,
    memberCode,
    whoKnown,
    rememberMe,
    paymentMethod,
    paymentAccountId,
    note,
    scheduledAt,
    useReward,
    prizeId,
    voucherCode,
    slug,
  ]);

  // Evaluate member reward availability
  const readyReward = useMemo(() => {
    const card = sf.stampCard;
    if (card.status === 'off' || card.points || !member) return null;
    const reward = card.reward;
    if (reward.kind === 'custom') return null;

    let freeItemAvailable = false;
    let soldOutToday = false;
    let title = '';
    // Part E: the free item must be in the basket, so the card says which one to add.
    let missing: { itemId: string; name: string } | null = null;

    if (reward.kind === 'free_item') {
      const freeItem = catalog.items.find((i) => i.id === reward.itemId);
      const freeVariant = freeItem?.variants.find((v) => v.id === reward.variantId);
      if (freeItem && freeVariant) {
        title = words.checkout.rewardFree(freeItem.name);
        const avail = variantAvailability(freeVariant, now);
        freeItemAvailable = avail === 'available';
        soldOutToday = avail === 'sold_out_today' || avail === 'sold_out';
        if (!basket.lines.some((l) => l.variantId === reward.variantId))
          missing = { itemId: freeItem.id, name: freeItem.name };
      }
    } else if (reward.kind === 'discount') {
      title = words.checkout.rewardOff(formatPeso(reward.amount ?? 0));
      freeItemAvailable = true;
    }

    const state = rewardState({ card, member, freeItemAvailable });
    if (state !== 'ready') return null;

    return {
      kind: reward.kind,
      title,
      soldOutToday,
      missing,
    };
  }, [sf.stampCard, member, catalog.items, now, basket.lines]);

  // A shop with points (T240): the prize picked for this order, while the member still has enough for it.
  const points = sf.stampCard.status === 'off' || !member ? null : (sf.stampCard.points ?? null);
  const prize = points ? prizeFor(points, prizeId, member?.balance ?? 0) : null;
  const prizeItem =
    prize?.kind === 'free_item' && !basket.lines.some((l) => l.variantId === prize.variantId)
      ? catalog.items.find((i) => i.id === prize.itemId)
      : undefined;
  const usesPrize = prize !== null && !voucherCode;
  // The free item to add first, for either kind of card.
  const missingName = voucherCode
    ? undefined
    : points
      ? prizeItem?.name
      : useReward
        ? readyReward?.missing?.name
        : undefined;

  const pickPrize = (next: PointPrize | null) => {
    setPrizeId(next?.id ?? null);
    setVoucherCode(null);
    // Its free item goes in the basket at once.
    if (next?.kind === 'free_item' && !basket.lines.some((l) => l.variantId === next.variantId))
      addRewardItem(next);
  };
  const pickReward = (on: boolean) => {
    setUseReward(on);
    if (on) setVoucherCode(null);
  };

  /** Puts the free item in the basket: straight in when it needs no choice, else its sheet opens. */
  const addRewardItem = (
    reward: Pick<Reward, 'kind' | 'itemId' | 'variantId'> = prize ?? sf.stampCard.reward,
  ) => {
    const item = catalog.items.find((i) => i.id === reward.itemId);
    if (!item || reward.kind !== 'free_item') return;
    pickReward(true);
    addFree(item, reward.variantId);
  };
  const addFree = (item: Item, variantId: string | null) => {
    const line = quickAddLine(item, catalog.optionGroups, stockAt);
    if (line && line.variantId === variantId) basket.add(line);
    else openSheet({ itemId: item.id, edit: null });
  };

  // Construct quote payload
  const quotePayload: OrderPayload | null = useMemo(() => {
    if (basket.lines.length === 0) return null;
    const phoneRes = normalisePhPhone(phone);
    return {
      type: orderType,
      scheduledAt,
      lines: basket.lines,
      customer: {
        name: name.trim() || 'Guest',
        phone: phoneRes.ok ? phoneRes.e164 : '+639000000000',
        // A half-typed email never breaks the price check (T173: the server turned the quote away).
        email: emailOk(email) ? email.trim() || null : null,
      },
      delivery:
        orderType === 'delivery'
          ? {
              spot: address.spot ?? null,
              zoneId: address.zoneId ?? null,
              addressLine: address.addressLine || 'Address',
              houseNo: address.houseNo || null,
              floor: address.floor || null,
              landmark: address.landmark || null,
            }
          : null,
      paymentMethod: paymentMethod ?? (orderType === 'delivery' ? 'cod' : 'cash'),
      paymentAccountId,
      note: note.trim() || null,
      useReward:
        usesPrize || (!voucherCode && readyReward && !readyReward.soldOutToday ? useReward : false),
      prizeId: usesPrize ? prizeId : null,
      voucherCode,
    };
  }, [
    basket.lines,
    orderType,
    scheduledAt,
    name,
    phone,
    email,
    address,
    paymentMethod,
    paymentAccountId,
    note,
    readyReward,
    useReward,
    usesPrize,
    prizeId,
    voucherCode,
  ]);

  const quoteQuery = useQuote(slug, quotePayload);
  const quote = quoteQuery.data;
  // A quote kept on screen while a newer one loads is not the order as it is now (T127): Place order
  // waits for the current one.
  const isQuoteLoading = quotePayload !== null && !quoteQuery.isCurrent && !quoteQuery.isError;
  const { goodRows, flaggedRows, goodCount } = useBasketView(shop, quote ?? null, stockAt);
  const placeOrder = usePlaceOrder(slug);

  // Totals
  const localSubtotal = goodRows.reduce((sum, row) => sum + row.lineTotal, 0);
  const subtotal = quote?.subtotal ?? localSubtotal;
  const discount = quote?.discount ?? 0;
  const deliveryFee = orderType === 'delivery' ? (quote?.deliveryFee ?? null) : null;
  const total = quote?.total ?? Math.max(0, subtotal - discount) + (deliveryFee ?? 0);

  // The part to send now when the shop asks for a downpayment on booked orders (T195).
  const downpayment = quote ? quote.downpayment : downpaymentFor(sf, scheduledAt, total);

  // Payment options
  const paymentOptions = useMemo(
    () => resolvePaymentOptions(sf, orderType, total, scheduledAt),
    [sf, orderType, total, scheduledAt],
  );

  // Effective payment: the picked account if still offered, else the picked method, else the first one.
  const selectedOption = useMemo(() => {
    const enabled = paymentOptions.filter((o) => !o.disabled);
    return (
      enabled.find((o) => o.accountId === paymentAccountId) ??
      enabled.find((o) => o.method === paymentMethod) ??
      enabled[0] ??
      null
    );
  }, [paymentOptions, paymentMethod, paymentAccountId]);
  const selectedPaymentMethod = selectedOption?.method ?? null;
  // The price check follows the way to pay the screen shows: when the picked one drops out (over the COD
  // limit, a bank removed) or none was picked yet, the shown one becomes the pick.
  if (
    selectedOption &&
    (selectedOption.method !== paymentMethod || selectedOption.accountId !== paymentAccountId)
  ) {
    setPaymentMethod(selectedOption.method);
    setPaymentAccountId(selectedOption.accountId);
  }

  // Flagged lines, judged on this phone as well as by the last quote (T127).
  const flaggedCount = flaggedRows.length;
  const flaggedIds = new Set(flaggedRows.map((r) => r.identity));

  // The quote says the picked time can't be taken (full or not open): open the picker at that day once
  // per time.
  const slotProblem = quote?.problems.find(
    (p) => p.code === 'slot_unavailable' || p.code === 'slot_full',
  );
  const quoteRejectedAt = scheduledAt && slotProblem ? scheduledAt : null;
  if (quoteRejectedAt && rejected.at !== quoteRejectedAt) {
    const full = slotProblem?.code === 'slot_full';
    setRejected((prev) => ({ at: quoteRejectedAt, key: prev.key + 1, full }));
  }

  // Eligibility evaluation
  const eligibility = checkPlaceOrderEligibility({
    online: isOnline,
    sf,
    now,
    linesCount: basket.lines.length,
    flaggedCount,
    orderType: pickedType,
    scheduledAt,
    name,
    phone,
    email,
    addressLine: address.addressLine,
    spot: address.spot,
    zoneId: address.zoneId,
    paymentMethod: selectedPaymentMethod,
    quote: isQuoteLoading ? null : quote,
    quoteLoading: isQuoteLoading,
    quoteFailed: quoteQuery.isError,
    submitting: placeOrder.isPending,
  });

  async function handlePlaceOrder() {
    setSubmitError(null);
    setFieldErrors({});

    // Name, phone and email were checked before the button could place (checkPlaceOrderEligibility):
    // while one is missing the button takes the customer to it instead (T173).
    if (!quotePayload) return;

    skipRef.current = false;
    printStartRef.current = Date.now();
    setStockJam(false);
    setPrinter('printing');

    try {
      const phoneRes = normalisePhPhone(phone);
      const cleanPhone = phoneRes.ok ? phoneRes.e164 : phone;

      const placed = await placeOrder.mutateAsync({
        payload: {
          ...quotePayload,
          customer: {
            name: name.trim(),
            phone: cleanPhone,
            email: email.trim() || null,
          },
          paymentMethod: selectedPaymentMethod ?? 'cash',
          paymentAccountId: selectedOption?.accountId ?? null,
        },
        clientKey: clientKeyRef.current,
      });

      // The slip finishes printing, then the receipt opens (already in the cache, so no skeleton).
      placedTokenRef.current = placed.token;
      keepRef.current?.();
      // The address goes on the account for the next phone (T215). It never holds up the order.
      if (member && orderType === 'delivery')
        void import('../save-address').then(({ addressToSave }) => {
          const next = addressToSave(member.addresses, address, generateClientKey());
          if (next) saveAddress.mutate(next);
        });
      setPlacedOk(true);
      setPrinter('printed');
      const left = printStartRef.current + PRINT_MS - Date.now();
      setTimeout(
        () => openReceipt(placed.token),
        skipRef.current || reducedMotion ? 0 : Math.max(0, left),
      );
    } catch (err: unknown) {
      const errCode = errorCodeOf(err);
      setPrinter(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'jam');
      if (STOCK_CODES.has(errCode)) {
        // Read the menu again so the lines that can't be ordered show as such, here and in the jam.
        setStockJam(true);
        void refreshShop();
      }
      switch (errCode) {
        case 'rate_limited':
          setSubmitError(words.checkout.rateLimited);
          break;
        case 'pickup_time_invalid':
          setSubmitError(words.checkout.pickupTimeInvalid);
          break;
        case 'slot_unavailable':
        case 'slot_full':
          // The time can't be taken (filled up meanwhile, or not open): the picker opens at that day,
          // everything else stays filled in. Each says which (T129: "filled up" was said for both).
          setSubmitError(
            errCode === 'slot_full' ? closedShopWords.slotFull : closedShopWords.slotNotOpen,
          );
          setRejected((prev) => ({
            at: scheduledAt,
            key: prev.key + 1,
            full: errCode === 'slot_full',
          }));
          break;
        case 'out_of_range':
          setSubmitError(words.checkout.outOfRange);
          break;
        case 'cod_limit':
          setSubmitError(words.checkout.codLimitReached);
          break;
        case 'unknown':
          setSubmitError(words.checkout.placeFailed);
          break;
        default:
          setSubmitError(shopErrorWords(errCode));
          break;
      }
    }
  }

  // Tap to fix (T173): the button names what is missing and takes the customer to it: the box gets the
  // cursor and its error, or the How and where sheet opens at the address or area.
  function goTo(id: string, focus?: boolean) {
    const el = document.getElementById(id);
    el?.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
    if (focus) el?.focus({ preventScroll: true });
  }
  function fixMissing(field: NonNullable<typeof eligibility.missingField>) {
    switch (field) {
      case 'type':
      case 'address':
      case 'zone':
        setAskFocus(field === 'type' ? null : field);
        setAskKey((k) => k + 1);
        return;
      case 'name':
      case 'phone':
      case 'email':
        showWhoError(field);
        goTo(`checkout-${field}`, true);
        return;
      default:
        // The way to pay, or the basket lines at the top.
        goTo(
          field === 'payment'
            ? 'checkout-pay-title'
            : field === 'voucher'
              ? 'checkout-voucher'
              : 'checkout-summary',
        );
    }
  }

  function openReceipt(token: string) {
    if (openedRef.current) return;
    openedRef.current = true;
    basket.clear();
    const storage = getDeviceStorage();
    if (!rememberMe) storage.checkoutDraft.remove(slug);
    else {
      // Name, phone and payment stay for next time; the time, note and reward were for this order only.
      const saved = storage.checkoutDraft.read(slug).value;
      if (saved) {
        storage.checkoutDraft.write(slug, {
          ...saved,
          // A member's changes were for this order only; the account fills in the next one (T215).
          ...(member ? { name: '', phone: '', email: '' } : null),
          scheduledAt: null,
          note: '',
          useReward: false,
          prizeId: null,
          voucherCode: null,
        });
      }
    }
    // Replace, not push: back from the receipt goes to the shop, never to a spent checkout (decision R45).
    router.replace(`/${slug}/o/${token}?new=1`);
  }

  function skipPrinting() {
    skipRef.current = true;
    if (placedTokenRef.current) openReceipt(placedTokenRef.current);
  }

  // Quote lines for collapsible
  const allLines =
    quote?.lines ??
    basket.lines.map((l) => ({
      identity: lineIdentity(l),
      itemId: l.itemId,
      variantId: l.variantId,
      optionIds: l.optionIds,
      qty: l.qty,
      name: catalog.items.find((i) => i.id === l.itemId)?.name ?? '',
      variantLabel: null,
      optionLabels: [],
      note: l.note,
      unitPrice: 0,
      lineTotal: 0,
      photo: catalog.items.find((i) => i.id === l.itemId)?.photos[0] ?? null,
      problems: [],
    }));
  // The summary lists what will be ordered; lines that can't be sit in their own box above it (T127).
  const quoteLines = allLines.filter((l) => !flaggedIds.has(l.identity));
  const editRow = (row: BasketRow) => openSheet({ itemId: row.itemId, edit: row.line });

  // Up to 3 pairings under Your order (T127): "+" adds at once, an item with choices opens over checkout.
  const basketItemIds = new Set(basket.lines.map((l) => l.itemId));
  const pairings = goesWellWith(
    catalog,
    catalog.items.filter((i) => basketItemIds.has(i.id)),
    stockAt,
    { exclude: basketItemIds, limit: 3 },
  );

  // The item that needs the most notice, so picking Pickup asks for its day (T220).
  const noticeItem = catalog.items
    .filter((i) => basketItemIds.has(i.id) && i.noticeDays > 0)
    .reduce<{ name: string; noticeDays: number } | null>(
      (most, i) => (most && most.noticeDays >= i.noticeDays ? most : i),
      null,
    );

  // The jam names what sold out and removes it in one tap, back to checkout with the new total (T127).
  const goneRows = flaggedRows.filter((r) => !r.fit);
  const jamFix =
    stockJam && flaggedRows.length > 0
      ? {
          label:
            goneRows.length > 0
              ? orderFlowWords.removeSoldOut(goneRows.length)
              : orderFlowWords.takeLeft,
          onClick: () => {
            removeRowsWithUndo(basket, goneRows);
            for (const r of flaggedRows) if (r.fit) basket.setQty(r.identity, r.fit);
            setStockJam(false);
            setPrinter(null);
          },
        }
      : null;
  const jamError =
    stockJam && flaggedRows.length > 0
      ? goneRows.length > 0
        ? orderFlowWords.soldOutHint(goneRows.map((r) => r.name).join(', '))
        : orderFlowWords.fewHint(flaggedRows.map((r) => r.name).join(', '))
      : submitError;

  const slip: PrinterSlip = { storeName: sf.info.name, now, lines: quoteLines, subtotal, total };

  const busy = placeOrder.isPending || placedOk;
  // Every reason with a place to go keeps the button tappable (T173); only sending, offline, a paused
  // shop or a failed price check leave it greyed.
  const fixField = busy ? null : eligibility.missingField;
  const placeLabel = placedOk
    ? words.checkout.placed
    : placeOrder.isPending
      ? words.checkout.placing
      : eligibility.canPlace
        ? words.checkout.placeOrder
        : missingName && quote?.problems.some((p) => p.code === 'reward_unavailable')
          ? words.checkout.rewardAddItem(missingName)
          : (eligibility.reason ?? words.checkout.placeOrder);

  // Nothing to check out (and no order just placed): one way back to the menu.
  if (basket.lines.length === 0 && !placedOk) {
    return <CheckoutEmpty slug={slug} kind={sf.info.kind} />;
  }

  // The total and Place order (c-button-9 large + c-button-44 states in DiceUI Pending). A phone keeps it in the bar at
  // the bottom; a laptop puts it in the order card on the right, so no bar runs across the empty width (T256).
  const placeOrderParts = (
    <>
      <div className="flex shrink-0 flex-col">
        <span className="text-xs text-muted-foreground">
          {downpayment === null ? words.checkout.totals.total : words.shop.downpayment.payNow}
        </span>
        <span className="text-xl font-extrabold tabular">{formatPeso(downpayment ?? total)}</span>
      </div>
      <Pending isPending={placeOrder.isPending} className="min-w-0 flex-1">
        <Button
          id="checkout-place-order"
          type="button"
          size="lg"
          className="h-auto min-h-12 w-full rounded-full px-5 py-2 text-base font-bold whitespace-normal shadow-md"
          disabled={!placedOk && !fixField && (!eligibility.canPlace || placeOrder.isPending)}
          onClick={busy ? undefined : fixField ? () => fixMissing(fixField) : handlePlaceOrder}
          aria-busy={placeOrder.isPending}
        >
          {placedOk ? <DrawnCheck /> : placeOrder.isPending ? <Spinner aria-hidden="true" /> : null}
          <span
            className={
              eligibility.canPlace || busy || fixField ? undefined : 'text-sm font-semibold'
            }
          >
            {placeLabel}
          </span>
        </Button>
      </Pending>
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 pt-2 pb-40 lg:grid lg:max-w-5xl lg:grid-cols-5 lg:items-start lg:gap-x-6 lg:pb-12">
      <CheckoutSummary
        slug={slug}
        lines={quoteLines}
        count={goodCount}
        total={total}
        action={
          laptop ? (
            <div className="flex items-center gap-4 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8">
              {placeOrderParts}
            </div>
          ) : null
        }
        footer={
          // While a line can't be ordered, the page is about fixing that, not adding more.
          pairings.length > 0 && flaggedRows.length === 0 ? (
            <BasketGoesWellWith
              items={pairings}
              onOpenItem={(itemId) => openSheet({ itemId, edit: null })}
              compact
              className="rounded-3xl px-4 py-4 sm:px-5"
            />
          ) : null
        }
      />

      <div className="flex min-w-0 flex-col gap-4 lg:col-span-3 lg:row-start-2">
        {flaggedRows.length > 0 ? (
          <CheckoutFixLines basket={basket} rows={flaggedRows} onEdit={editRow} />
        ) : null}

        <CheckoutHow
          sf={sf}
          choice={choice}
          now={now}
          rejectedAt={rejected.at}
          rejectedFull={rejected.full}
          rejectKey={rejected.key}
          askKey={askKey}
          askFocus={askFocus}
          address={address}
          noticeItem={noticeItem}
          onPickType={(type) => saveLocation({ type, scheduledAt: null })}
          onAsk={(focus) => {
            setAskFocus(focus);
            setAskKey((k) => k + 1);
          }}
        />

        <CheckoutWho
          slug={slug}
          member={Boolean(member)}
          summary={summary}
          onEdit={() => setEditing(true)}
          offerLogin={!member && !accountPending && !start.name && !start.phone}
          name={name}
          onNameChange={(v) => changeWho('name', v)}
          phone={phone}
          onPhoneChange={(v) => changeWho('phone', v)}
          email={email}
          onEmailChange={(v) => changeWho('email', v)}
          onLeave={showWhoError}
          rememberMe={rememberMe}
          onRememberMeChange={setRememberMe}
          keep={
            member && (keptName || keptPhone || keptEmail) ? (
              <KeepDetails
                slug={slug}
                member={member}
                name={keptName}
                contact={Boolean(keptPhone || keptEmail)}
                placedRef={keepRef}
              />
            ) : null
          }
          errors={fieldErrors}
        />

        <CheckoutPay
          sf={sf}
          options={paymentOptions}
          selected={selectedOption?.accountId ?? null}
          onSelect={(option) => {
            setPaymentMethod(option.method);
            setPaymentAccountId(option.accountId);
          }}
          totalCentavos={total}
          downpaymentCentavos={downpayment}
          orderType={orderType}
        />

        <CheckoutExtras
          sf={sf}
          items={catalog.items}
          readyReward={readyReward}
          useReward={useReward && !voucherCode}
          onUseRewardChange={pickReward}
          onAddRewardItem={() => addRewardItem()}
          prizes={
            points && member
              ? {
                  points,
                  balance: member.balance,
                  items: catalog.items,
                  now: stockAt,
                  value: prize,
                  missing: prizeItem?.name ?? null,
                  onChange: pickPrize,
                  onAddItem: () => addRewardItem(),
                }
              : null
          }
          vouchers={
            sf.vouchers || voucherCode
              ? {
                  slug,
                  member: Boolean(member),
                  items: catalog.items,
                  payload: quotePayload,
                  quote,
                  loading: isQuoteLoading,
                  code: voucherCode,
                  onCode: (code, gift) => {
                    setVoucherCode(code);
                    if (code) setUseReward(false);
                    const item = gift && catalog.items.find((i) => i.id === gift.itemId);
                    if (item) addFree(item, gift.variantId);
                  },
                }
              : null
          }
          earns={sf.stampCard.status === 'on' ? points : null}
          discountName={quote?.voucher?.code ?? (points ? (quote?.prize?.title ?? null) : null)}
          note={note}
          onNoteChange={setNote}
          subtotalCentavos={subtotal}
          discountCentavos={discount}
          deliveryFeeCentavos={deliveryFee}
          totalCentavos={total}
          downpaymentCentavos={downpayment}
          orderType={orderType}
        />

        {/* A failed price check never passes for "no problems" (T129): it says so, with Try again. */}
        {quotePayload && quoteQuery.isError && isOnline ? (
          <Alert variant="destructive" role="alert">
            <AlertTriangleIcon aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>{closedShopWords.priceCheckFailed}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 rounded-full px-4"
                onClick={() => void quoteQuery.refetch()}
              >
                {closedShopWords.tryAgain}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {submitError ? (
          <Alert variant="destructive" role="alert">
            <AlertTriangleIcon aria-hidden="true" />
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        ) : null}
      </div>

      {printerLoaded ? (
        <OrderPrinter
          state={printer}
          slip={slip}
          error={jamError}
          fix={jamFix}
          onSkip={skipPrinting}
          onRetry={() => {
            setPrinter(null);
            void handlePlaceOrder();
          }}
          onClose={() => {
            setStockJam(false);
            setPrinter(null);
          }}
        />
      ) : null}

      {sheetLoaded ? (
        <ItemSheet
          slug={slug}
          catalog={catalog}
          itemId={sheet?.itemId ?? null}
          edit={sheet?.edit ?? null}
          onClose={() => setSheet(null)}
          now={now}
          nested
          inBasket
        />
      ) : null}

      {/* Phone and tablet: the fixed bar. The page fades into it, so a cut-off step says there is more below. */}
      {laptop ? null : (
        <div className="fixed inset-x-0 bottom-0 z-basket border-t glass pb-safe before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-12 before:bg-linear-to-t before:from-background before:to-transparent">
          <div className="mx-auto flex w-full max-w-160 items-center gap-4 px-4 py-3">
            {placeOrderParts}
          </div>
        </div>
      )}
    </div>
  );
}
