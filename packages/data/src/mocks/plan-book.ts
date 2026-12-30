// One shop's plan in sample data (T225), shared by the owner's Plan and Super Admin so a change on one side shows
// on the other. The rules are packages/core's; this only keeps the facts a database row would.
import {
  addDays,
  manilaDate,
  planApprovalCovers,
  planCoversFrom,
  planCoversUntil,
  planMove,
  planMoveCovers,
  planNext,
  planNextFromAfter,
  planPrice,
  planPrices,
  planRenewal,
  planTierOn,
  type BillingMessage,
  type PlanBook,
  type PlanMove,
  type PlanPayment,
  type PlanTier,
} from '@smartapp/core';
import type { MockScenario } from './scenario-state';

const DAY = 86_400_000;

export interface ShopPlan extends Omit<PlanBook, 'priceMonthly'> {
  history: PlanPayment[];
  thread: BillingMessage[];
  // The plan before a payment moved it, by payment id (the database keeps it on the payment).
  tierBefore: Record<string, PlanTier>;
  // True when the owner may pay for Pro: Super Admin's test shop, or a Pro preview state.
  proOpen: boolean;
  // The Pro preview state already set up, so what the owner does in it stays.
  shown: string | null;
}

export const newShopPlan = (): ShopPlan => ({
  tier: 'starter',
  proPriceMonthly: null,
  nextTier: null,
  nextTierFrom: null,
  trialEndsAt: null,
  paidUntil: null,
  history: [],
  thread: [],
  tierBefore: {},
  proOpen: false,
  shown: null,
});

/** The rules' view of a book: the Starter price lives with the shop. */
export function factsOf(book: ShopPlan, priceMonthly: number): PlanBook {
  return { ...book, priceMonthly };
}

export function planView(book: ShopPlan, priceMonthly: number, at: Date) {
  const facts = factsOf(book, priceMonthly);
  const renewal = planRenewal(facts, at);
  return {
    tier: planTierOn(facts, at),
    next: planNext(facts, at),
    payFor: renewal.tier,
    priceMonthly: renewal.priceMonthly,
    prices: planPrices(facts),
  };
}

export function moveBill(book: ShopPlan, priceMonthly: number, bonus: boolean, at: Date): PlanMove {
  return planMove(factsOf(book, priceMonthly), book.history, bonus, at);
}

/** What a payment buys, from its months: the move to Pro, or the plan after the paid days. */
export function paymentFacts(
  book: ShopPlan,
  priceMonthly: number,
  months: number,
  at: Date,
  move: PlanMove | null,
): Pick<PlanPayment, 'tier' | 'credit' | 'coversFrom' | 'coversUntil'> {
  if (move) {
    const days = planMoveCovers(book, book.history, months, at);
    return { tier: move.tier, credit: move.credit, coversFrom: days.from, coversUntil: days.until };
  }
  return {
    tier: planView(book, priceMonthly, at).payFor,
    credit: 0,
    coversFrom: planCoversFrom(book, at),
    coversUntil: planCoversUntil(book.paidUntil, months, at, book.trialEndsAt),
  };
}

/** An approved payment's days, as the API counts them; paying for Pro on Starter moves the shop up. */
export function approvedDays(book: ShopPlan, p: PlanPayment, at: Date) {
  const moves = p.tier !== 'starter' && planTierOn(book, at) === 'starter';
  const days = planApprovalCovers(
    book,
    book.history.filter((x) => x.id !== p.id),
    { months: p.months, sentAt: p.submittedAt, coversFrom: p.coversFrom, moves },
    at,
  );
  return { moves, days };
}

export function setTier(book: ShopPlan, tier: PlanTier): void {
  if (tier === 'pro') book.proPriceMonthly = planPrice(factsOf(book, 0), 'pro');
  book.tier = tier;
  book.nextTier = null;
  book.nextTierFrom = null;
}

/** Changes the dates; a planned move goes with them (extra days, Undo, Void). */
export function setDates(
  book: ShopPlan,
  dates: { paidUntil: string | null; trialEndsAt: string | null },
  days: 'pro' | 'starter' | 'extra',
  at: Date,
): void {
  book.nextTierFrom = planNextFromAfter(book, dates, days, at);
  book.paidUntil = dates.paidUntil;
  book.trialEndsAt = dates.trialEndsAt;
}

type ProState = Extract<
  MockScenario['plan'],
  'pro-open' | 'pro-checking' | 'pro' | 'pro-leaving' | 'pro-fresh'
>;
const PRO_STATES: readonly string[] = [
  'pro-open',
  'pro-checking',
  'pro',
  'pro-leaving',
  'pro-fresh',
];
export const isProState = (plan: MockScenario['plan']): plan is ProState =>
  PRO_STATES.includes(plan);

export type BillingLine = (
  from: BillingMessage['from'],
  kind: BillingMessage['kind'],
  at: string,
  extra?: Partial<Omit<BillingMessage, 'from' | 'kind' | 'at' | 'id'>>,
) => BillingMessage;

/** Sets a shop up for a Pro preview state (?mock=pro-open and its sisters), once. */
export function showProState(
  book: ShopPlan,
  state: ProState,
  shop: { slug: string; priceMonthly: number; bonus: boolean },
  at: Date,
  line: BillingLine,
): void {
  if (book.shown === state) return;
  const today = manilaDate(at);
  const sent = (daysAgo: number) => new Date(at.getTime() - daysAgo * DAY).toISOString();
  const payment = (part: Partial<PlanPayment> & Pick<PlanPayment, 'id' | 'coversUntil'>) => ({
    months: 1 as const,
    amount: shop.priceMonthly,
    method: 'gcash' as const,
    reference: '7034 551 902118',
    status: 'approved' as const,
    submittedAt: sent(17),
    rejectReason: null,
    proofUrl: null,
    receiptNo: null,
    voidReason: null,
    tier: 'starter' as const,
    credit: 0,
    coversFrom: null,
    ...part,
  });
  const starterMonth = payment({
    id: `${shop.slug}-starter-month`,
    coversFrom: addDays(today, -17),
    coversUntil: addDays(today, 14),
  });
  Object.assign(book, newShopPlan(), {
    paidUntil: starterMonth.coversUntil,
    history: [starterMonth],
    proOpen: true,
    shown: state,
  });
  const talk = (p: PlanPayment) => {
    book.thread.push(line('owner', 'payment', p.submittedAt, { paymentId: p.id }));
    if (p.status !== 'approved') return;
    const checked = new Date(new Date(p.submittedAt).getTime() + 3 * 3_600_000).toISOString();
    book.thread.push(line('admin', 'approved', checked, { paymentId: p.id }));
  };
  talk(starterMonth);
  if (state === 'pro-open') return;
  // The same bill as a real move, sent a few hours ago or 8 days ago.
  const daysAgo = state === 'pro-checking' || state === 'pro-fresh' ? 0 : 8;
  const billDay = new Date(at.getTime() - daysAgo * DAY - (daysAgo === 0 ? 2 * 3_600_000 : 0));
  const bill = moveBill(book, shop.priceMonthly, shop.bonus, billDay);
  const move = payment({
    id: `${shop.slug}-pro-month`,
    reference: '9012 448 175530',
    submittedAt: billDay.toISOString(),
    status: state === 'pro-checking' ? 'pending' : 'approved',
    amount: bill.choices[0]?.amount ?? bill.priceMonthly,
    ...paymentFacts(book, shop.priceMonthly, 1, billDay, bill),
  });
  book.history.push(move);
  talk(move);
  if (state === 'pro-checking') return;
  setTier(book, 'pro');
  book.paidUntil = move.coversUntil;
  book.tierBefore[move.id] = 'starter';
  if (state === 'pro-leaving') {
    book.nextTier = 'starter';
    book.nextTierFrom = addDays(move.coversUntil, 1);
  }
}
