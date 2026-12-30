// Vouchers on sample data (T241): the rules from core, and what OrderVouchers, VoucherPicks and VouchersService do in the API.
import {
  addDays,
  formatPeso,
  freePrice,
  keptDownpayment,
  manilaDate,
  MemberVouchersSchema,
  mostItCosts,
  orderChangeWords,
  OwnerVouchersSchema,
  paidStatusFor,
  usedVoucher,
  voucherLabel,
  voucherCode,
  VoucherInputSchema,
  voucherOff,
  voucherState,
  voucherTitle,
  type ErrorCode,
  type MemberVoucher,
  type OwnerVoucher,
  type OwnerVouchers,
  type PlanTier,
  type Quote,
  type Voucher,
  type VoucherAsk,
  type VoucherGives,
  type VoucherInput,
  type VoucherOnOrder,
} from '@smartapp/core';
import type { OwnerVouchersAdapter } from '../adapters/types';
import { askOrder } from './asks';
import { isOver, paidOf, savePaid, type OrderRecord, type ShopState } from './state';
import { logVoucher } from './team';
import { hasSampleTeam } from './team-sample';

export interface VoucherRecord extends Voucher {
  createdAt: string;
  removed: boolean;
}

/** Who asks: their member card's email, their mobile. */
export interface VoucherAsker {
  email: string | null;
  phone: string | null;
}

const listOf = (s: ShopState) => (s.vouchers ??= []);

/** The orders that use this voucher now. A cancelled or expired one gave it back. */
const usesOf = (s: ShopState, id: string) =>
  s.orders.filter((o) => o.voucher?.id === id && !isOver(o));

const theirs = (o: OrderRecord, { email, phone }: VoucherAsker) =>
  (email !== null && o.memberEmail === email) || (phone !== null && o.customerPhone === phone);

const orderedBefore = (s: ShopState, who: VoucherAsker) =>
  s.orders.some((o) => !isOver(o) && theirs(o, who));

/** What the rules need to say yes or no to a code. */
export function askVoucher(
  s: ShopState,
  typed: string | null | undefined,
  who: VoucherAsker,
): VoucherAsk | null {
  const code = voucherCode(typed ?? '');
  if (code === '') return null;
  const voucher = listOf(s).find((v) => v.code === code && !v.removed) ?? null;
  const uses = voucher ? usesOf(s, voucher.id) : [];
  return {
    voucher,
    facts: {
      used: uses.length,
      usedByThem: uses.filter((o) => theirs(o, who)).length,
      member: who.email !== null,
      unknown: who.email === null && who.phone === null,
      ordered: orderedBefore(s, who),
    },
  };
}

const photoOf = (s: ShopState, gives: VoucherGives) =>
  (gives.kind === 'item' && s.shop.catalog.items.find((i) => i.id === gives.itemId)?.photos[0]) ||
  null;

/** The vouchers somebody can pick without typing: every one that is on, or what this member can still use. */
export function readyVouchers(
  s: ShopState,
  member: VoucherAsker | null,
  now: Date,
): MemberVoucher[] {
  const list = listOf(s).filter((v) => {
    if (v.removed) return false;
    const uses = usesOf(s, v.id);
    if (voucherState(v, uses.length, now) !== 'on') return false;
    if (!member) return true;
    const mine = uses.filter((o) => theirs(o, member)).length;
    return (
      (v.who !== 'first' || !orderedBefore(s, member)) && (v.eachMax === null || mine < v.eachMax)
    );
  });
  return MemberVouchersSchema.parse(list.map((v) => ({ ...v, photo: photoOf(s, v.gives) })));
}

/** Whether checkout has a place for a code. */
export const hasVoucher = (s: ShopState, now: Date): boolean =>
  listOf(s).some((v) => !v.removed && ['on', 'all_used'].includes(voucherState(v, 0, now)));

/** Puts the voucher of a checked quote on its new order. */
export function putVoucher(s: ShopState, o: OrderRecord, voucher: Quote['voucher']): void {
  const found = voucher && listOf(s).find((v) => v.id === voucher.id);
  if (!found) return;
  const { id, code, gives, title, minOrder } = found;
  showVoucher(o, { id, code, gives, title, minOrder, amount: voucher.amount });
}

/** The voucher as the order and its receipt carry it. */
export function showVoucher(o: OrderRecord, on: VoucherOnOrder | null): void {
  o.voucher = on ?? undefined;
  o.receipt.voucher = on && usedVoucher(on);
  o.receipt.discountLabel = on && on.gives.kind !== 'delivery' ? voucherLabel(on.code) : null;
}

/** Takes the voucher off an open order: its items or its delivery cost what they did before. */
export function dropVoucher(o: OrderRecord, now: Date): void {
  const on = o.voucher;
  if (!on) return;
  const r = o.receipt;
  const at = now.toISOString();
  const { subtotal } = r.totals;
  const deliveryFee = r.totals.deliveryFee + (on.gives.kind === 'delivery' ? on.amount : 0);
  const total = subtotal + deliveryFee;
  const paidAmount = paidOf(o);
  showVoucher(o, null);
  r.totals = { subtotal, discount: 0, deliveryFee, total };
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
    text: orderChangeWords.changedLine(orderChangeWords.voucherOff(on.code), formatPeso(total)),
    from: 'shop',
    via: 'app',
    seenAt: null,
  });
}

/** The items and sizes vouchers give away: they stay on the menu until the voucher is removed. */
export const voucherGifts = (s: ShopState): { itemId: string; variantId: string }[] =>
  listOf(s).flatMap((v) =>
    !v.removed && v.gives.kind === 'item'
      ? [{ itemId: v.gives.itemId, variantId: v.gives.variantId }]
      : [],
  );

export interface VouchersMockDeps {
  run: <T>(area: 'members', fn: () => T) => Promise<T>;
  ownerShop: () => Promise<string | null>;
  requireShop: (slug: string) => ShopState;
  tier: (slug: string) => Promise<PlanTier>;
  now: () => Date;
  fail: (code: ErrorCode, status: number) => never;
}

const LATELY = 6;

export function createVouchersMock(deps: VouchersMockDeps): OwnerVouchersAdapter {
  const { fail } = deps;

  const inShop = <T>(fn: (s: ShopState) => T): Promise<T> =>
    deps.ownerShop().then(async (slug) => {
      const tier = slug === null ? null : await deps.tier(slug);
      return deps.run('members', () => {
        if (slug === null) return fail('not_found', 404);
        if (tier !== 'pro') fail('plan_needed', 403);
        return fn(deps.requireShop(slug));
      });
    });

  function shown(s: ShopState, v: VoucherRecord): OwnerVoucher {
    const uses = usesOf(s, v.id);
    const { delivery } = s.shop.storefront;
    return {
      ...v,
      photo: photoOf(s, v.gives),
      used: uses.length,
      sales: uses.reduce((n, o) => n + o.receipt.totals.total, 0),
      gave: uses.reduce((n, o) => n + (o.voucher?.amount ?? 0), 0),
      most: mostItCosts(v, uses.length, {
        item: freePrice(v.gives, s.shop.catalog.items, () => true) ?? 0,
        delivery: Math.max(
          0,
          ...delivery.distance.map((d) => d.fee),
          ...delivery.zones.map((z) => z.fee),
        ),
      }),
    };
  }

  function page(s: ShopState): OwnerVouchers {
    const vouchers = listOf(s)
      .filter((v) => !v.removed)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((v) => shown(s, v));
    const lately = s.orders
      .filter((o) => o.voucher && !isOver(o))
      .sort((a, b) => b.receipt.placedAt.localeCompare(a.receipt.placedAt))
      .slice(0, LATELY)
      .map((o) => ({
        orderId: o.id,
        orderNo: o.receipt.orderNo,
        code: o.voucher?.code,
        name: o.receipt.customerName,
        total: o.receipt.totals.total,
        saved: o.voucher?.amount,
        at: o.receipt.placedAt,
      }));
    return OwnerVouchersSchema.parse({ vouchers, lately });
  }

  function checked(s: ShopState, input: VoucherInput, except: string | null) {
    const parsed = VoucherInputSchema.safeParse(input);
    if (!parsed.success) return fail('invalid_input', 422);
    const { gives, ...rest } = parsed.data;
    if (listOf(s).some((v) => v.code === rest.code && !v.removed && v.id !== except))
      fail('voucher_code_taken', 409);
    const item =
      gives.kind === 'item'
        ? s.shop.catalog.items.find(
            (i) =>
              i.id === gives.itemId &&
              i.status === 'active' &&
              i.variants.some((v) => v.id === gives.variantId),
          )
        : null;
    if (item === undefined) fail('item_unavailable', 409);
    return { ...rest, gives, title: voucherTitle(gives, item?.name ?? null) };
  }

  const dayAhead = (day: string | null) => {
    if (day !== null && day < manilaDate(deps.now())) fail('invalid_input', 422);
  };
  const one = (s: ShopState, id: string): VoucherRecord =>
    listOf(s).find((v) => v.id === id && !v.removed) ?? fail('not_found', 404);
  const log = (s: ShopState, action: Parameters<typeof logVoucher>[1], code: string) =>
    logVoucher(s, action, code, deps.now().toISOString());

  return {
    listVouchers: () => inShop(page),
    listReady: () => inShop((s) => readyVouchers(s, null, deps.now())),
    createVoucher: ({ input }) =>
      inShop((s) => {
        const next = checked(s, input, null);
        dayAhead(next.lastDay);
        const createdAt = deps.now().toISOString();
        const id = `voucher-${listOf(s).length + 1}-${Date.parse(createdAt)}`;
        listOf(s).push({ ...next, id, on: true, createdAt, removed: false });
        log(s, 'voucher_added', next.code);
        return page(s);
      }),
    changeVoucher: ({ id, input }) =>
      inShop((s) => {
        const v = one(s, id);
        const next = checked(s, input, id);
        if (next.lastDay !== v.lastDay) dayAhead(next.lastDay);
        const fixed = (x: VoucherInput) =>
          JSON.stringify([x.code, Object.entries(x.gives).sort(), x.minOrder, x.who, x.eachMax]);
        if (usesOf(s, id).length > 0 && fixed(next) !== fixed(v)) fail('voucher_locked', 409);
        Object.assign(v, next);
        log(s, 'voucher_changed', v.code);
        return page(s);
      }),
    turnVoucher: ({ id, on }) =>
      inShop((s) => {
        const v = one(s, id);
        if (v.on !== on) {
          v.on = on;
          log(s, on ? 'voucher_on' : 'voucher_off', v.code);
        }
        return page(s);
      }),
    removeVoucher: ({ id }) =>
      inShop((s) => {
        const v = one(s, id);
        v.removed = true;
        log(s, 'voucher_removed', v.code);
        return page(s);
      }),
  };
}

/** Finished, paid sales that nothing else of the sample data uses, newest first. */
export const untouchedSales = (s: ShopState): OrderRecord[] =>
  s.orders
    .filter(
      (o) =>
        o.receipt.status === 'completed' &&
        o.receipt.paymentStatus === 'paid' &&
        o.receipt.totals.discount === 0 &&
        o.receipt.returnedAmount === 0 &&
        !o.payments &&
        !s.asks?.some((a) => askOrder(a) === o.id),
    )
    .sort((a, b) => b.receipt.placedAt.localeCompare(a.receipt.placedAt));

/** Three vouchers of a shop that has been on Pro for a while, on orders it has. */
export function sampleVouchers(s: ShopState, now: Date): void {
  if (!hasSampleTeam()) return;
  const at = (days: number) => `${addDays(manilaDate(now), -days)}T02:00:00.000Z`;
  const free = s.shop.catalog.items.filter((i) => i.status === 'active')[1];
  const size = free?.variants[0];
  const base = { on: true, removed: false, eachMax: 1 };
  const pesos: VoucherRecord = {
    ...base,
    id: 'voucher-suki',
    code: 'SUKI50',
    gives: { kind: 'pesos', amount: 5_000 },
    title: '₱50 off',
    minOrder: 30_000,
    who: 'members',
    totalMax: 100,
    lastDay: addDays(manilaDate(now), 30),
    createdAt: at(20),
  };
  const percent: VoucherRecord = {
    ...base,
    id: 'voucher-ten',
    code: 'SAMPU',
    gives: { kind: 'percent', percent: 10, most: 10_000 },
    title: voucherTitle({ kind: 'percent', percent: 10, most: 10_000 }, null),
    minOrder: 50_000,
    who: 'all',
    totalMax: 8,
    lastDay: addDays(manilaDate(now), 2),
    createdAt: at(40),
  };
  s.vouchers = [pesos, percent];
  if (free && size) {
    s.vouchers.push({
      ...base,
      id: 'voucher-first',
      code: 'LIBRE',
      gives: { kind: 'item', itemId: free.id, variantId: size.id },
      title: voucherTitle({ kind: 'item', itemId: free.id, variantId: size.id }, free.name),
      minOrder: 0,
      who: 'first',
      totalMax: 50,
      lastDay: addDays(manilaDate(now), 14),
      createdAt: at(10),
    });
  }
  const plain = untouchedSales(s);
  // One use for each customer, on orders that are old enough and big enough for it.
  const put = (v: VoucherRecord, most: number) => {
    const seen = new Set<string>();
    for (const o of plain) {
      const { totals, placedAt } = o.receipt;
      if (seen.size >= most) return;
      if (v.gives.kind !== 'pesos' && v.gives.kind !== 'percent') return;
      if (o.voucher || seen.has(o.customerPhone) || totals.subtotal < v.minOrder) continue;
      if (placedAt < v.createdAt || (v.who === 'members' && !o.memberEmail)) continue;
      seen.add(o.customerPhone);
      const amount = voucherOff(v.gives, totals.subtotal);
      const total = totals.total - amount;
      const { id, code, gives, title, minOrder } = v;
      showVoucher(o, { id, code, gives, title, minOrder, amount });
      o.receipt.totals = { ...totals, discount: amount, total };
      o.paidAmount = total;
      o.receipt.paidAmount = total;
      if (o.receipt.payment) o.receipt.payment = { ...o.receipt.payment, amount: total };
    }
  };
  put(pesos, 18);
  put(percent, 8);
}
