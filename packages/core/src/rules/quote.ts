// The order quote (T117, phases 4-6 plan section 3): the mock and NestJS price and check an order with this one
// function, so both answer the same.
import type { MemberAccount } from '../schemas/loyalty.js';
import type { OrderPayload, Quote, QuoteLine, QuoteProblem } from '../schemas/order.js';
import type { PaymentMethod } from '../schemas/enums.js';
import type { PublicShop } from '../schemas/storefront.js';
import { deliveryFee } from './delivery.js';
import { asksDownpayment, downpaymentFor } from './downpayment.js';
import {
  availabilityAt,
  openState,
  pastLastOrder,
  pickupSlots,
  readyEstimate,
  variantAvailability,
} from './hours.js';
import { lineIdentity, unitPrice, validateLinePicks, variantLabel } from './options.js';
import { isTransfer } from './order-rules.js';
import { fewLeft } from './stock-left.js';
import { goalOf, prizeFor } from './points.js';
import { rewardState } from './stamps.js';
import { applyVoucher, freePrice, type VoucherAsk } from './vouchers.js';

export interface QuoteContext {
  shop: PublicShop;
  now: Date;
  member: Pick<MemberAccount, 'balance' | 'pendingStamps'> | null;
  // The code on the order, looked up by whoever asks (T241).
  voucher?: VoucherAsk | null | undefined;
}

const NO_VOUCHER: VoucherAsk = {
  voucher: null,
  facts: { used: 0, usedByThem: 0, member: false, unknown: true, ordered: false },
};

const problem = (
  code: QuoteProblem['code'],
  amount: number | null = null,
  km: number | null = null,
): QuoteProblem => ({
  code,
  amount,
  km,
});

/**
 * Methods an order type allows: cash at the counter for walk-in and pickup, COD for delivery only. A booked
 * order that is paid ahead (T195) takes only what can be sent now; the owner's own New order never is.
 */
export function methodsFor(
  shop: PublicShop,
  type: OrderPayload['type'],
  scheduledAt: string | null = null,
): PaymentMethod[] {
  const ahead = asksDownpayment(shop.storefront, scheduledAt);
  const methods = shop.storefront.payments
    .map((p) => p.method)
    .filter((m) => (m === 'cash' ? type !== 'delivery' : m === 'cod' ? type === 'delivery' : true))
    .filter((m) => !ahead || isTransfer(m));
  // A shop can keep more than one bank account (T84); each method is listed once.
  return [...new Set(methods)];
}

export function quote(
  ctx: QuoteContext,
  payload: Pick<
    OrderPayload,
    | 'type'
    | 'scheduledAt'
    | 'lines'
    | 'delivery'
    | 'paymentMethod'
    | 'paymentAccountId'
    | 'useReward'
    | 'prizeId'
    | 'voucherCode'
  >,
): Quote {
  const { shop, now } = ctx;
  const sf = shop.storefront;
  const { items, optionGroups } = shop.catalog;
  const problems: QuoteProblem[] = [];
  // Stock is judged at the booked time (T127), so "Sold out today" can still be booked for tomorrow.
  const stockAt = availabilityAt(payload.scheduledAt, now);

  const few = fewLeft(items, payload.lines);
  const lines: QuoteLine[] = payload.lines.map((line) => {
    const item = items.find((i) => i.id === line.itemId);
    const base = {
      identity: lineIdentity(line),
      itemId: line.itemId,
      variantId: line.variantId,
      optionIds: line.optionIds,
      qty: line.qty,
      note: line.note,
    };
    if (!item) {
      return {
        ...base,
        name: '',
        variantLabel: null,
        optionLabels: [],
        unitPrice: 0,
        lineTotal: 0,
        photo: null,
        problems: [{ code: 'item_missing', groupId: null, groupName: null }],
      };
    }
    const variant = item.variants.find((v) => v.id === line.variantId);
    const options = optionGroups
      .flatMap((g) => g.options)
      .filter((o) => line.optionIds.includes(o.id));
    const price = unitPrice(item, optionGroups, line);
    return {
      ...base,
      name: item.name,
      variantLabel: variant ? variantLabel(variant) : null,
      optionLabels: options.map((o) => o.name),
      unitPrice: price,
      lineTotal: price * line.qty,
      photo: item.photos[0] ?? null,
      problems: [
        ...validateLinePicks(item, optionGroups, line, stockAt),
        ...(few.get(line.variantId) ?? []),
      ],
    };
  });

  const good = lines.filter((l) => l.problems.length === 0);
  const subtotal = good.reduce((sum, l) => sum + l.lineTotal, 0);
  if (good.length === 0) problems.push(problem('empty_basket'));

  const state = openState(sf, now);
  const slots = payload.type === 'walk_in' ? [] : pickupSlots(sf, now);
  if (!sf.orderTypes.includes(payload.type)) problems.push(problem('fulfillment_unavailable'));
  if (state.paused) problems.push(problem('shop_paused'));
  else if (payload.scheduledAt) {
    // Booked days ahead (O6): the store checks the time against scheduleDays (hours, notice, daily
    // and per-slot limits, `bookingProblem`) and adds that problem; here a time already past fails, and
    // a walk-in is never booked (T129).
    if (
      payload.type === 'walk_in' ||
      new Date(payload.scheduledAt).getTime() <= new Date(now).getTime()
    )
      problems.push(problem('slot_unavailable'));
  } else if (state.state === 'closed') problems.push(problem('shop_closed'));
  else if (state.state === 'busy') problems.push(problem('shop_busy'));
  // Open, but an order for now would be ready after closing (T129): only a booked time is left.
  else if (payload.type !== 'walk_in' && pastLastOrder(sf, now))
    problems.push(problem('shop_closed'));
  if (payload.type === 'walk_in' && state.state !== 'open' && !state.paused) {
    if (!problems.some((p) => p.code === 'fulfillment_unavailable'))
      problems.push(problem('fulfillment_unavailable'));
  }

  // A picked account must be one of the shop's accounts for that method (T84).
  const pickedAccount =
    payload.paymentAccountId === undefined ||
    payload.paymentAccountId === null ||
    sf.payments.some(
      (p) => p.id === payload.paymentAccountId && p.method === payload.paymentMethod,
    );
  const methods = methodsFor(
    shop,
    payload.type,
    payload.type === 'walk_in' ? null : payload.scheduledAt,
  );
  if (!methods.includes(payload.paymentMethod) || !pickedAccount)
    problems.push(problem('payment_unavailable'));

  let fee = 0;
  let distance: number | null = null;
  if (payload.type === 'delivery') {
    const result = deliveryFee(
      sf,
      { spot: payload.delivery?.spot ?? null, zoneId: payload.delivery?.zoneId ?? null },
      subtotal,
    );
    if (result.ok) {
      fee = result.fee;
      distance = result.distanceM;
    } else if (result.code === 'out_of_range') {
      problems.push(problem('out_of_range', null, result.maxKm));
    } else if (result.code === 'below_min_order') {
      problems.push(problem('below_min_order', result.minOrder));
    } else {
      problems.push(problem('zone_required'));
    }
  }

  let discount = 0;
  let prize: Quote['prize'] = null;
  if (payload.useReward) {
    const card = sf.stampCard;
    // A shop with points has more than one prize: the member picked this one (T240).
    const picked = card.points && prizeFor(card.points, payload.prizeId, ctx.member?.balance ?? 0);
    const reward = card.points ? picked : card.reward;
    const freeItem =
      reward?.kind === 'free_item' ? items.find((i) => i.id === reward.itemId) : undefined;
    const freeVariant = freeItem?.variants.find((v) => v.id === reward?.variantId);
    const freeAvailable = freeVariant
      ? variantAvailability(freeVariant, stockAt) === 'available'
      : false;
    const rs =
      card.status === 'off'
        ? 'not_ready'
        : rewardState({ card, member: ctx.member, freeItemAvailable: freeAvailable });
    if (!reward || rs !== 'ready' || reward.kind === 'custom') {
      problems.push(problem('reward_unavailable'));
    } else if (reward.kind === 'discount') {
      discount = Math.min(reward.amount ?? 0, subtotal);
    } else {
      const inBasket = good.find((l) => l.variantId === reward.variantId);
      if (!inBasket || !freeVariant || !freeAvailable) problems.push(problem('reward_unavailable'));
      else discount = Math.min(freeVariant.price, subtotal);
    }
    if (reward && discount > 0) {
      prize = { id: picked?.id ?? null, uses: picked?.points ?? goalOf(card), title: reward.title };
    }
  }

  let voucher: Quote['voucher'] = null;
  if (payload.voucherCode) {
    const found = ctx.voucher?.voucher ?? null;
    const answer = payload.useReward
      ? ({ ok: false, code: 'voucher_alone', amount: null, day: null } as const)
      : applyVoucher(ctx.voucher ?? NO_VOUCHER, {
          subtotal,
          lines: good,
          freePrice: freePrice(
            found?.gives,
            items,
            (v) => variantAvailability(v, stockAt) === 'available',
          ),
          deliveryFee: payload.type === 'delivery' ? fee : null,
          now,
        });
    if (!answer.ok) {
      problems.push({
        ...problem(answer.code, answer.amount),
        ...(answer.day === null ? {} : { day: answer.day }),
      });
    } else if (found) {
      discount = answer.off;
      fee -= answer.fee;
      const { id, code, title } = found;
      voucher = { id, code, kind: found.gives.kind, title, amount: answer.off + answer.fee };
    }
  }

  const total = Math.max(0, subtotal - discount) + fee;
  if (payload.paymentMethod === 'cod' && sf.codMaxTotal !== null && total > sf.codMaxTotal) {
    problems.push(problem('cod_limit', sf.codMaxTotal));
  }

  return {
    lines,
    subtotal,
    discount,
    prize,
    voucher,
    deliveryFee: fee,
    total,
    distanceM: distance,
    slots,
    openState: state,
    readyEstimate: payload.scheduledAt ?? readyEstimate(sf, now),
    downpayment: payload.type === 'walk_in' ? null : downpaymentFor(sf, payload.scheduledAt, total),
    problems,
  };
}
