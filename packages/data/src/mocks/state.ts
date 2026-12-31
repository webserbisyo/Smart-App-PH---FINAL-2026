// Mock server state and the one builder that turns basket lines into an order record.
import {
  prizeLine,
  sharedOff,
  formatPeso,
  isTransfer,
  paymentAccountFor,
  manilaDate,
  timelineSteps,
  unitPrice,
  variantLabel,
  words,
  type BasketLine,
  type ClaimCancelReason,
  type CustomerAddress,
  type CustomerSession,
  type LedgerEntry,
  type MemberChange,
  type MemberChangeBy,
  type OrderEvent,
  type OrderMessage,
  type OrderReceipt,
  type OrderSource,
  type OrderStatus,
  type OrderType,
  type OwnerAvatar,
  type PaymentMethod,
  type PaymentStatus,
  type PinTries,
  type OrderPayment,
  type Proof,
  type PublicShop,
  type ReceiptLine,
  type RewardClaim,
  type Rider,
  type Tick,
  type OwnerOfflineInfo,
  type VariantTemplate,
  amountDueNow,
  defaultMemberPicture,
  dueTimes,
  pickupCode,
  type VoucherOnOrder,
} from '@smartapp/core';
import type { AskRecord, ReturnRecord } from './asks';
import type { DrawerRecord } from './drawers';
import type { VoucherRecord } from './vouchers';
import type { StockState } from './stock';
import type { GivenRecord } from './discounts';
import type { ShopLogEntry } from './team';
import type { DeletedSetRecord } from './deleted-sets';

export interface OrderRecord {
  id: string;
  slug: string;
  clientKey: string | null;
  businessDate: string;
  receipt: OrderReceipt;
  customerPhone: string;
  customerEmail: string | null;
  proofs: Proof[];
  isFirstOrder: boolean;
  memberEmail: string | null;
  // Stamps taken at placement for a reward; given back if the order is cancelled or expires.
  redeemed: number;
  stamp: 'none' | 'pending' | 'earned' | 'reversed';
  // Created on this phone: kept in device storage (decision N29).
  byCustomer: boolean;
  seenAt: string | null;
  ownerNote: string | null;
  // T111: who made it, what is paid so far, the edit version and when the shop last changed it. Left
  // out on older records: storefront, the whole total when paid, version 1, never changed.
  source?: OrderSource | undefined;
  paidAmount?: number | undefined;
  version?: number | undefined;
  editedAt?: string | null | undefined;
  // A sale sent from a phone that sold without internet (T180).
  offline?: OwnerOfflineInfo | null | undefined;
  // Each amount that came in or went back (T226); left out, paymentsOf reads them from the numbers above.
  payments?: OrderPayment[] | undefined;
  // The kitchen's tick on each line, in the order of the receipt's lines (T228).
  made?: (Tick | null)[] | undefined;
  // Items that came back and were paid for (T230).
  returns?: ReturnRecord[] | undefined;
  // What the counter took off (T231): the one that is on it now, and the ones it had before.
  discounts?: GivenRecord[] | undefined;
  // The voucher that is on it, and what it saves now (T241).
  voucher?: VoucherOnOrder | undefined;
  // Cancelled with its items used up (T235): the made ones, or all of a finished order. Left out, they go back.
  itemsGone?: 'made' | 'all' | undefined;
}

/** A line's id: the same on the kitchen's screen and in the order. */
export const lineIdOf = (o: OrderRecord, index: number) => `${o.id}:${o.version ?? 1}:${index}`;

/** The discount from the counter that is on the order now (T231). */
export const givenOn = (o: OrderRecord): GivenRecord | undefined =>
  o.discounts?.find((d) => d.ended === null);

/** What the member's prize takes off: the order's discount without the one from the counter. */
export const prizeOff = (o: OrderRecord): number =>
  o.voucher ? 0 : o.receipt.totals.discount - (givenOn(o)?.amount ?? 0);

/** What an open order's items cost before a discount from the counter: a voucher makes place for one, a prize stays. */
export const leftForDiscount = (o: OrderRecord): number => o.receipt.totals.subtotal - prizeOff(o);

/** The part of the discount every item of the order shares, for money back (T230). */
export const sharedOn = (o: OrderRecord): number =>
  sharedOff(givenOn(o), o.voucher && { kind: o.voucher.gives.kind, amount: o.voucher.amount });

/** Cancelled or expired: it counts for nothing. */
export const isOver = (o: OrderRecord): boolean =>
  o.receipt.status === 'cancelled' || o.receipt.status === 'expired';

/** The prize an order used: a points prize by its name, else the stamp card's. */
const prizeOf = (s: ShopState, o: OrderRecord) => {
  const { points, reward } = s.shop.storefront.stampCard;
  return points?.prizes.find((p) => p.title === o.receipt.rewardTitle) ?? reward;
};

/** The line whose one piece was free: the member's prize, or a voucher's item. */
export const prizeLineOf = (s: ShopState, o: OrderRecord): ReceiptLine | undefined => {
  const gives = o.voucher?.gives;
  if (gives)
    return gives.kind === 'item' && o.voucher?.amount
      ? o.receipt.lines.find((l) => l.variantId === gives.variantId)
      : undefined;
  return o.receipt.rewardTitle === null
    ? undefined
    : prizeLine(o.receipt.lines, prizeOff(o), prizeOf(s, o));
};

/** What the customer paid so far (T111): the stored amount, else all of it once the order is paid. */
export function paidOf(o: Pick<OrderRecord, 'paidAmount' | 'receipt'>): number {
  if (o.paidAmount !== undefined) return o.paidAmount;
  const status = o.receipt.paymentStatus;
  return status === 'paid' || status === 'refunded' ? o.receipt.totals.total : 0;
}

/** Saves what a payment changed (T195), on the order and on the customer's receipt. */
export function savePaid(
  o: OrderRecord,
  next: Pick<OrderReceipt, 'paidAmount' | 'paymentStatus' | 'downpayment'> &
    Partial<Pick<OrderReceipt, 'paymentMethod' | 'balanceMethod'>>,
): void {
  const r = o.receipt;
  o.paidAmount = next.paidAmount;
  r.paidAmount = next.paidAmount;
  r.paymentStatus = next.paymentStatus;
  r.downpayment = next.downpayment;
  if (next.paymentMethod) r.paymentMethod = next.paymentMethod;
  if (next.balanceMethod !== undefined) r.balanceMethod = next.balanceMethod;
  // A pay-by time and the shop's account belong to a transfer that still waits for money.
  if (next.paidAmount > 0) r.expiresAt = null;
  if (!isTransfer(r.paymentMethod)) r.payment = null;
  else if (r.payment)
    r.payment = { ...r.payment, amount: amountDueNow({ ...r, total: r.totals.total }) };
}

// A stamp history line as stored. The extra fields are the owner's (D4) and optional, so a plain line still fits.
export type StoredLedgerEntry = LedgerEntry & {
  id?: string | undefined;
  note?: string | null | undefined;
  byOwner?: boolean | undefined;
  undone?: boolean | undefined;
  // The one-time key of a counter tap, so a retry never adds two (D2).
  clientKey?: string | undefined;
};

export type StoredClaim = RewardClaim & {
  id?: string | undefined;
  givenAt?: string | null | undefined;
  cancelledAt?: string | null | undefined;
  cancelReason?: ClaimCancelReason | null | undefined;
};

// A past order kept only for member numbers (visits, spent, usually buys); the Orders page never lists it.
export interface ArchivedOrder {
  id: string;
  orderNo: number;
  placedAt: string;
  status: 'completed' | 'cancelled';
  subtotal: number;
  total: number;
  lines: { name: string; qty: number }[];
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
}

export interface MemberRecord {
  slug: string;
  // The key sample data finds a member by; memberEmail() is the one people see.
  email: string;
  name: string;
  phone: string;
  memberCode: string;
  joinedAt: string;
  ledger: StoredLedgerEntry[];
  addresses: CustomerAddress[];
  claims: StoredClaim[];
  byCustomer: boolean;
  // The owner's note for the counter ("less ice").
  note?: string | null | undefined;
  // The face they picked (T95); null or missing shows defaultMemberPicture.
  avatar?: OwnerAvatar | null | undefined;
  // Members the shop adds and PIN login (T216).
  addedByShop?: boolean | undefined;
  contactEmail?: string | null | undefined;
  pin?: StoredPin | undefined;
  changes?: { what: MemberChange; by: MemberChangeBy; at: string }[] | undefined;
}

export interface StoredPin {
  kind: 'starter' | 'own';
  value: string;
  until: string | null;
  tries: PinTries;
}

/** The member's own email, or null when the shop added them without one (T216). */
export function memberEmail(m: MemberRecord): string | null {
  return m.contactEmail === undefined ? m.email : m.contactEmail;
}

/** The member's face on the shop's side (T95): the one they picked, else their first letter. */
export function memberFace(m: MemberRecord): OwnerAvatar {
  return m.avatar ?? defaultMemberPicture(m.name);
}

export interface ShopState {
  shop: PublicShop;
  orders: OrderRecord[];
  members: MemberRecord[];
  archive?: ArchivedOrder[];
  variantTemplates?: VariantTemplate[];
  // Add-ons and variants deleted lately (T245).
  deletedSets?: DeletedSetRecord[];
  // What only the shop's log keeps (T226): menu, ways to pay and changed orders.
  log?: ShopLogEntry[];
  // Questions for big money, and money promised for later (T230).
  asks?: AskRecord[];
  // The cash drawers, open and closed (T232).
  drawers?: DrawerRecord[];
  // The owner's vouchers (T241); a removed one keeps its place for its orders.
  vouchers?: VoucherRecord[];
  // How many are left of each size that is counted (T235).
  stock?: StockState;
}

export interface CodeRecord {
  issuedAt: string;
  sends: string[];
}

export interface MockState {
  shops: Map<string, ShopState>;
  session: CustomerSession | null;
  codes: Record<string, CodeRecord>;
}

const MINUTE = 60_000;

export const addMinutes = (iso: string | Date, minutes: number): string =>
  new Date(new Date(iso).getTime() + minutes * MINUTE).toISOString();

export function receiptLines(shop: PublicShop, lines: readonly BasketLine[]): ReceiptLine[] {
  const { items, optionGroups } = shop.catalog;
  return lines.flatMap((line) => {
    const item = items.find((i) => i.id === line.itemId);
    const variant = item?.variants.find((v) => v.id === line.variantId);
    if (!item || !variant) return [];
    const price = unitPrice(item, optionGroups, line);
    return [
      {
        name: item.name,
        variantLabel: variantLabel(variant),
        optionLabels: optionGroups
          .flatMap((g) => g.options)
          .filter((o) => line.optionIds.includes(o.id))
          .map((o) => o.name),
        note: line.note,
        qty: line.qty,
        unitPrice: price,
        lineTotal: price * line.qty,
        itemId: item.id,
        variantId: variant.id,
        optionIds: [...line.optionIds],
      },
    ];
  });
}

/** Status events up to `status`, 10 minutes apart from placement. */
export function eventsFor(
  type: OrderType,
  status: OrderStatus,
  placedAt: string,
  endedAt?: string,
): OrderEvent[] {
  if (status === 'cancelled' || status === 'expired') {
    return [
      { status: 'placed', at: placedAt },
      { status, at: endedAt ?? addMinutes(placedAt, 30) },
    ];
  }
  const steps = timelineSteps(type);
  const upto = steps.indexOf(status);
  return steps.slice(0, upto + 1).map((s, i) => ({ status: s, at: addMinutes(placedAt, i * 10) }));
}

export interface OrderSpec {
  id: string;
  slug: string;
  token: string;
  orderNo: number;
  placedAt: string;
  type: OrderType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  // Which of the shop's accounts (T84); left out, the first account for the method.
  paymentAccountId?: string | null;
  lines: readonly BasketLine[];
  customer: { name: string; phone: string; email: string | null };
  scheduledAt?: string | null;
  deliveryAddress?: string | null;
  deliveryFee?: number;
  discount?: number;
  rewardTitle?: string | null;
  proofs?: Proof[];
  rider?: Rider | null;
  trackingUrl?: string | null;
  // T195: the part asked ahead; left out, the whole total at once.
  downpayment?: number | null;
  refundReason?: string | null;
  cancelReason?: string | null;
  rating?: OrderReceipt['rating'];
  expiresAt?: string | null;
  note?: string | null;
  clientKey?: string | null;
  isFirstOrder?: boolean;
  memberEmail?: string | null;
  redeemed?: number;
  stamp?: OrderRecord['stamp'];
  byCustomer?: boolean;
  seenAt?: string | null;
  ownerNote?: string | null;
  dueAt?: string;
  startBy?: string;
  pickupCode?: string;
}

// When the shop saw a sample proof (T87): checked ones a minute after they came in; a waiting one only
// once the owner has opened the order since.
function proofSeenAt(spec: OrderSpec, proof: Proof): string | null {
  if (proof.status !== 'pending') return addMinutes(proof.uploadedAt, 1);
  return spec.seenAt && spec.seenAt >= proof.uploadedAt ? spec.seenAt : null;
}

export function threadFor(spec: OrderSpec, events: OrderEvent[]): OrderMessage[] {
  const messages: OrderMessage[] = [];
  for (const proof of spec.proofs ?? []) {
    messages.push({
      id: `${proof.id}-m`,
      kind: 'proof',
      at: proof.uploadedAt,
      status: null,
      proof,
      text: null,
      from: 'customer',
      via: 'app',
      seenAt: proofSeenAt(spec, proof),
    });
    if (proof.status === 'rejected' && proof.rejectReason) {
      messages.push({
        id: `${proof.id}-r`,
        kind: 'status',
        at: addMinutes(proof.uploadedAt, 4),
        status: null,
        proof: null,
        text: words.shop.thread.paymentRejected(proof.rejectReason),
        from: 'shop',
        via: 'app',
        seenAt: null,
      });
    }
    if (proof.status === 'approved') {
      messages.push({
        id: `${proof.id}-a`,
        kind: 'status',
        at: addMinutes(proof.uploadedAt, 3),
        status: null,
        proof: null,
        text: words.shop.thread.paymentApproved,
        from: 'shop',
        via: 'app',
        seenAt: null,
      });
    }
  }
  for (const event of events.slice(1)) {
    messages.push({
      id: `${spec.id}-${event.status}`,
      kind: 'status',
      at: event.at,
      status: event.status,
      proof: null,
      text: null,
      from: 'system',
      via: 'app',
      seenAt: null,
    });
  }
  if (spec.rider) {
    const at = events.find((e) => e.status === 'out_for_delivery')?.at ?? spec.placedAt;
    messages.push({
      id: `${spec.id}-rider`,
      kind: 'rider',
      at,
      status: null,
      proof: null,
      text: words.shop.thread.rider(spec.rider.name),
      from: 'shop',
      via: 'app',
      seenAt: null,
    });
  }
  if (spec.trackingUrl) {
    const at = events.find((e) => e.status === 'out_for_delivery')?.at ?? spec.placedAt;
    messages.push({
      id: `${spec.id}-track`,
      kind: 'tracking',
      at,
      status: null,
      proof: null,
      text: words.shop.thread.tracking,
      from: 'shop',
      via: 'app',
      seenAt: null,
    });
  }
  return messages.sort((a, b) => a.at.localeCompare(b.at));
}

export function buildOrder(shop: PublicShop, spec: OrderSpec): OrderRecord {
  const lines = receiptLines(shop, spec.lines);
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  const discount = Math.min(spec.discount ?? 0, subtotal);
  const deliveryFee = spec.type === 'delivery' ? (spec.deliveryFee ?? 0) : 0;
  const total = subtotal - discount + deliveryFee;
  const endedAt = spec.status === 'expired' ? (spec.expiresAt ?? undefined) : undefined;
  const events = eventsFor(spec.type, spec.status, spec.placedAt, endedAt);
  const account = paymentAccountFor(
    shop.storefront.payments,
    spec.paymentMethod,
    spec.paymentAccountId,
  );
  const times = dueTimes({
    placedAt: spec.placedAt,
    scheduledAt: spec.scheduledAt ?? null,
    prepMinutes: shop.storefront.prepMinutes ?? 20,
  });
  const code = spec.pickupCode ?? pickupCode(spec.token);
  const refund =
    spec.paymentStatus === 'refunded'
      ? {
          amount: total,
          reason: spec.refundReason ?? spec.cancelReason ?? '',
          at: events[events.length - 1]?.at ?? spec.placedAt,
        }
      : null;
  const receipt: OrderReceipt = {
    slug: spec.slug,
    orderNo: spec.orderNo,
    token: spec.token,
    type: spec.type,
    status: spec.status,
    paymentStatus: spec.paymentStatus,
    paymentMethod: spec.paymentMethod,
    placedAt: spec.placedAt,
    scheduledAt: spec.scheduledAt ?? null,
    customerName: spec.customer.name,
    deliveryAddress: spec.type === 'delivery' ? (spec.deliveryAddress ?? null) : null,
    events,
    messages: threadFor(spec, events),
    lines,
    totals: { subtotal, discount, deliveryFee, total },
    paidAmount: spec.paymentStatus === 'paid' || spec.paymentStatus === 'refunded' ? total : 0,
    downpayment: spec.downpayment ?? null,
    balanceMethod: null,
    rewardTitle: spec.rewardTitle ?? null,
    discountLabel: null,
    returnedAmount: 0,
    payment: isTransfer(spec.paymentMethod)
      ? {
          method: spec.paymentMethod,
          accountId: account?.id ?? null,
          bank: account?.bank ?? null,
          accountName: account?.accountName ?? null,
          accountNumber: account?.accountNumber ?? null,
          qr: account?.qr ?? null,
          amount: spec.downpayment ?? total,
        }
      : null,
    rider: spec.rider ?? null,
    trackingUrl: spec.trackingUrl ?? null,
    refund,
    rating: spec.rating ?? null,
    cancelReason: spec.cancelReason ?? null,
    expiresAt: spec.expiresAt ?? null,
    note: spec.note ?? null,
    dueAt: spec.dueAt ?? times.dueAt,
    startBy: spec.startBy ?? times.startBy,
    pickupCode: code,
    voucher: null,
    paper: null,
    memberStamps: null,
  };
  if (refund) {
    receipt.messages.push({
      id: `${spec.id}-refund`,
      kind: 'status',
      at: refund.at,
      status: null,
      proof: null,
      text: words.shop.thread.refunded(formatPeso(refund.amount), refund.reason),
      from: 'shop',
      via: 'app',
      seenAt: null,
    });
  }
  return {
    id: spec.id,
    slug: spec.slug,
    clientKey: spec.clientKey ?? null,
    businessDate: manilaDate(spec.placedAt),
    receipt,
    customerPhone: spec.customer.phone,
    customerEmail: spec.customer.email,
    proofs: spec.proofs ?? [],
    isFirstOrder: spec.isFirstOrder ?? false,
    memberEmail: spec.memberEmail ?? null,
    redeemed: spec.redeemed ?? 0,
    stamp: spec.stamp ?? 'none',
    byCustomer: spec.byCustomer ?? false,
    seenAt: spec.seenAt ?? null,
    ownerNote: spec.ownerNote ?? null,
  };
}

/** Next gap-free order number for a shop on a Manila business date. */
export function nextOrderNo(state: ShopState, businessDate: string): number {
  return (
    state.orders
      .filter((o) => o.businessDate === businessDate)
      .reduce((max, o) => Math.max(max, o.receipt.orderNo), 0) + 1
  );
}

export function memberBalance(member: MemberRecord): number {
  return member.ledger.filter((e) => e.kind !== 'pending').reduce((sum, e) => sum + e.delta, 0);
}

/** Stable ids from data that is unique per shop: one member per email, one guest per mobile number. */
export const memberId = (m: Pick<MemberRecord, 'email'>): string =>
  `m-${m.email.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`.slice(0, 64);
export const guestId = (phone: string): string => `g-${phone.replace(/\D/g, '')}`;
