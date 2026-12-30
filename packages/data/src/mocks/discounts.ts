// The discounts from the counter on sample data (T231): a senior or PWD card, or pesos off, with the sums and rules
// from core. The same as OrderDiscounts in the API.
import {
  CARD_DISCOUNT_PERCENT,
  cardEnding,
  discountLabel,
  discountOff,
  discountSum,
  editBlock,
  formatPeso,
  keptDownpayment,
  manilaDate,
  orderChangeWords,
  paidStatusFor,
  SetDiscountInputSchema,
  TAKES_CARDS,
  type Actor,
  type DiscountInput,
  type DiscountSum,
  type ErrorCode,
  type OrderDiscount,
  type OwnerOrder,
  type PlanTier,
  type SetDiscountInput,
  type ShopKind,
} from '@smartapp/core';
import { askOrder } from './asks';
import { paymentsOf } from './order-payments';
import { givenOn, paidOf, prizeOff, savePaid, type OrderRecord, type ShopState } from './state';
import { mockActor } from './team-browser';
import { hasSampleTeam, sampleWho } from './team-sample';

/** A discount that is, or was, on an order. */
export interface GivenRecord {
  id: string;
  input: DiscountInput;
  amount: number;
  at: string;
  by: Actor;
  // The yes it was given on: whose, and what the items cost then.
  yes: { by: Actor; from: number } | null;
  ended: { at: string; by: Actor } | null;
}

/** Every discount on a sale that still stands. */
export const standing = (o: OrderRecord): readonly GivenRecord[] =>
  o.receipt.status === 'cancelled' || o.receipt.status === 'expired'
    ? []
    : (o.discounts ?? []).filter((d) => d.ended === null);

export const sumOf = ({ input, yes }: Pick<GivenRecord, 'input' | 'yes'>): DiscountSum =>
  discountSum(input, yes?.from ?? null);

const cardsOf = (input: DiscountInput) => (input.kind === 'cards' ? input.cards : []);

/** The cards as every screen shows them: the last numbers only. */
export const shownCards = (input: DiscountInput) =>
  cardsOf(input).map((c) => ({ kind: c.kind, ending: cardEnding(c.idNo), name: c.name }));

/** The discount as the order's window shows it. */
export function shownGiven(o: OrderRecord): OrderDiscount | null {
  const given = givenOn(o);
  if (!given) return null;
  const { input, amount, at, by, yes } = given;
  return input.kind === 'cards'
    ? {
        kind: 'cards',
        amount,
        at,
        by,
        percent: CARD_DISCOUNT_PERCENT,
        people: input.people,
        cards: shownCards(input),
      }
    : { kind: 'pesos', amount, at, by, why: input.why, yes: yes?.by ?? null };
}

/** The customer's row says "Senior discount"; anything else is the plain word. */
export function labelDiscount(o: OrderRecord): void {
  const given = givenOn(o);
  o.receipt.discountLabel = discountLabel(
    given ? cardsOf(given.input).map((c) => c.kind) : [],
    prizeOff(o),
  );
}

/** A discount that was checked, on its way to an order. */
export interface NewGiven {
  input: DiscountInput;
  yes: GivenRecord['yes'];
}

/** Puts it on the order. The caller changes the order's own numbers. */
export function putOn(o: OrderRecord, next: NewGiven, amount: number, at: string): void {
  if (amount <= 0) return;
  o.discounts = [
    ...(o.discounts ?? []),
    {
      ...next,
      id: `${o.id}-off-${(o.discounts?.length ?? 0) + 1}`,
      amount,
      at,
      by: mockActor(),
      ended: null,
    },
  ];
}

/** The items changed: the discount follows, and ends when there is nothing left to take it off. */
export function resizeGiven(o: OrderRecord, amount: number, at: string): void {
  const given = givenOn(o);
  if (!given) return;
  if (amount > 0) given.amount = amount;
  else given.ended = { at, by: mockActor() };
}

/** Pesos this person took off today without anybody's yes: they use up the day like money that went back. */
export function takenAlone(s: ShopState, staffId: string, now: Date): number {
  const today = manilaDate(now);
  return s.orders
    .flatMap(standing)
    .filter(
      (d) =>
        d.input.kind === 'pesos' &&
        d.yes === null &&
        d.by.kind === 'staff' &&
        d.by.person.id === staffId &&
        manilaDate(d.at) === today,
    )
    .reduce((n, d) => n + d.amount, 0);
}

/** Pesos off an order that was paid in full: their yes is the yes to exactly that change too, once. */
export function yesOfDiscount(o: OrderRecord, back: number): Actor | null {
  const given = givenOn(o);
  if (given?.input.kind !== 'pesos' || !given.yes || back !== given.amount) return null;
  const rows = paymentsOf(o);
  const before = rows
    .filter((r) => r.at < given.at)
    .reduce((n, r) => n + (r.kind === 'payment' ? r.amount : -r.amount), 0);
  const used = rows.some((r) => r.kind === 'give_back' && r.at >= given.at);
  return before === o.receipt.totals.total + given.amount && !used ? given.yes.by : null;
}

export interface DiscountsMockDeps {
  // Takes the yes of this question for exactly these pesos, or refuses.
  takeYes: (
    s: ShopState,
    input: Extract<DiscountInput, { kind: 'pesos' }>,
    orderId: string | null,
  ) => NonNullable<GivenRecord['yes']>;
  // What the yes was for; null when the question can't be used. Changes nothing.
  peekFrom: (s: ShopState, askId: string) => number | null;
  mayGo: (s: ShopState, slug: string, amount: number) => void;
  helping: () => boolean;
  now: () => Date;
  fail: (code: ErrorCode, status: number) => never;
  ownerOrder: (s: ShopState, o: OrderRecord) => OwnerOrder;
}

export interface DiscountsMock {
  /** What the discount on the screen takes off. */
  off: (s: ShopState, input: DiscountInput, left: number) => number;
  check: (
    s: ShopState,
    tier: PlanTier,
    input: DiscountInput,
    left: number,
    orderId: string | null,
  ) => NewGiven;
  /** Puts a checked discount on an open order, or takes the one it has off. */
  change: (o: OrderRecord, next: NewGiven | null) => void;
  set: (s: ShopState, tier: PlanTier, o: OrderRecord, body: SetDiscountInput) => OwnerOrder;
}

export function createDiscountsMock(deps: DiscountsMockDeps): DiscountsMock {
  const { fail } = deps;
  const kindOf = (s: ShopState): ShopKind => s.shop.storefront.info.kind;

  function check(
    s: ShopState,
    tier: PlanTier,
    input: DiscountInput,
    left: number,
    orderId: string | null,
  ): NewGiven {
    if (deps.helping()) fail('not_allowed', 403);
    if (tier !== 'pro') fail('plan_needed', 403);
    if (input.kind === 'cards') {
      if (!TAKES_CARDS[kindOf(s)]) fail('invalid_input', 422);
      return { input, yes: null };
    }
    if (input.askId !== null) return { input, yes: deps.takeYes(s, input, orderId) };
    deps.mayGo(s, s.shop.storefront.slug, discountOff(discountSum(input), left));
    return { input, yes: null };
  }

  function change(o: OrderRecord, next: NewGiven | null): void {
    const r = o.receipt;
    const at = deps.now().toISOString();
    const prize = prizeOff(o);
    const off = next ? discountOff(sumOf(next), r.totals.subtotal - prize) : 0;
    const before = givenOn(o);
    if (before) before.ended = { at, by: mockActor() };
    if (next) putOn(o, next, off, at);
    const total = r.totals.subtotal - prize - off + r.totals.deliveryFee;
    const paidAmount = paidOf(o);
    r.totals = { ...r.totals, discount: prize + off, total };
    labelDiscount(o);
    savePaid(o, {
      paidAmount,
      paymentStatus: r.paymentStatus === 'refunded' ? 'refunded' : paidStatusFor(total, paidAmount),
      downpayment: keptDownpayment(r.downpayment, total),
    });
    o.version = (o.version ?? 1) + 1;
    o.editedAt = at;
    r.messages.push({
      id: `${o.id}-changed-${o.version}`,
      kind: 'changed',
      at,
      status: null,
      proof: null,
      text: orderChangeWords.changedLine(
        off > 0 ? orderChangeWords.discount(formatPeso(off)) : orderChangeWords.discountOff,
        formatPeso(total),
      ),
      from: 'shop',
      via: 'app',
      seenAt: null,
    });
  }

  return {
    off: (s, input, left) =>
      discountOff(
        discountSum(
          input,
          input.kind === 'pesos' && input.askId !== null ? deps.peekFrom(s, input.askId) : null,
        ),
        left,
      ),
    check,
    change,
    set: (s, tier, o, body) => {
      const parsed = SetDiscountInputSchema.safeParse(body);
      if (!parsed.success) return fail('invalid_input', 422);
      const { version, discount } = parsed.data;
      const block = editBlock(o.receipt);
      if (block) fail(block, 409);
      if ((o.version ?? 1) !== version) fail('order_changed', 409);
      const left = o.receipt.totals.subtotal - prizeOff(o);
      if (discount) change(o, check(s, tier, discount, left, o.id));
      else if (givenOn(o)) change(o, null);
      return deps.ownerOrder(s, o);
    },
  };
}

/** Two finished sales of the last days with a discount on them, so a sample shop's Activity shows how they read. */
export function sampleDiscounts(s: ShopState): void {
  const kind = s.shop.storefront.info.kind;
  if (!hasSampleTeam()) return;
  const plain = s.orders.filter(
    (o) =>
      o.receipt.status === 'completed' &&
      o.receipt.paymentStatus === 'paid' &&
      o.receipt.totals.discount === 0 &&
      o.receipt.returnedAmount === 0 &&
      !o.payments &&
      !s.asks?.some((a) => askOrder(a) === o.id),
  );
  const [first, second] = plain.sort((a, b) =>
    b.receipt.placedAt.localeCompare(a.receipt.placedAt),
  );
  const card: DiscountInput = {
    kind: 'cards',
    people: 2,
    cards: [{ kind: 'senior', idNo: '0419-2217', name: 'Lourdes Reyes' }],
  };
  const suki: DiscountInput = { kind: 'pesos', amount: 5_000, why: 'suki', askId: null };
  const put = (o: OrderRecord | undefined, input: DiscountInput) => {
    if (!o) return;
    const r = o.receipt;
    const amount = discountOff(discountSum(input), r.totals.subtotal);
    if (amount <= 0) return;
    const by = sampleWho(o.slug, o.id, 'anyone');
    o.discounts = [
      { id: `${o.id}-off-1`, input, amount, at: r.placedAt, by, yes: null, ended: null },
    ];
    const total = r.totals.total - amount;
    r.totals = { ...r.totals, discount: amount, total };
    o.paidAmount = total;
    r.paidAmount = total;
    if (r.payment) r.payment = { ...r.payment, amount: total };
    labelDiscount(o);
  };
  put(first, TAKES_CARDS[kind] ? card : { ...suki, why: 'many' });
  put(second, suki);
}
