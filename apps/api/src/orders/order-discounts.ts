import { Inject, Injectable } from '@nestjs/common';
import {
  askStatus,
  AskStateEnum,
  CARD_DISCOUNT_PERCENT,
  cardEnding,
  CardKindEnum,
  discountOff,
  discountSum,
  DiscountWhyEnum,
  formatPeso,
  keptDownpayment,
  orderChangeWords,
  paidStatusFor,
  TAKES_CARDS,
  type DiscountCard,
  type DiscountInput,
  type DiscountSum,
  type DiscountWhy,
  type ShopKind,
} from '@smartapp/core';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { Actors } from '../activity/actors.js';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import {
  asks,
  orderDiscountCards,
  orderDiscounts,
  orderMessages,
  orders,
} from '../db/generated/schema.js';
import { shopTier } from '../platform/plan-columns.js';
import { GiveBackLimit } from './give-back-limit.js';
import type { OrderView } from './order-reader.js';

interface GivenBase {
  id: string;
  amount: number;
  at: string;
  staffId: string;
}
/** The discount that is on an order, with the cards or the yes it was given on. */
export type Given = GivenBase &
  (
    | { kind: 'cards'; percent: number; people: number; cards: DiscountCard[] }
    | {
        kind: 'pesos';
        why: DiscountWhy;
        yes: { askId: string; by: string; amount: number; from: number } | null;
      }
  );

/** A discount that was checked, on its way to an order. */
export interface NewDiscount {
  input: DiscountInput;
  sum: DiscountSum;
}

const sumOf = (given: Given): DiscountSum =>
  given.kind === 'cards'
    ? { kind: 'cards', percent: given.percent, people: given.people, cards: given.cards.length }
    : {
        kind: 'pesos',
        amount: given.yes?.amount ?? given.amount,
        from: given.yes?.from ?? null,
      };

/**
 * The discount somebody at the counter gives on an order (T231). An order has one at a time, beside the member's
 * prize: `orders.discount` is the two together, so what the prize takes off is that less this. Whoever changes it holds
 * the order first. Nothing is ever deleted: another one, or none, ends the row before.
 */
@Injectable()
export class OrderDiscounts {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(GiveBackLimit) private readonly limit: GiveBackLimit,
  ) {}

  /** The discount that is on each of these orders now. */
  async on(orderIds: readonly string[]): Promise<ReadonlyMap<string, Given>> {
    if (orderIds.length === 0) return new Map();
    const rows = await this.db.tx
      .select({ row: orderDiscounts, ask: asks })
      .from(orderDiscounts)
      .leftJoin(asks, eq(asks.id, orderDiscounts.askId))
      .where(
        and(
          eq(orderDiscounts.tenantId, this.db.shopId),
          inArray(orderDiscounts.orderId, [...orderIds]),
          isNull(orderDiscounts.endedAt),
        ),
      );
    const cards = await this.cards(
      rows.flatMap(({ row }) => (row.kind === 'cards' ? [row.id] : [])),
    );
    return new Map(
      rows.map(({ row, ask }): [string, Given] => {
        const base = { id: row.id, amount: row.amount, at: row.at, staffId: row.staffId };
        if (row.kind === 'cards') {
          return [
            row.orderId,
            {
              ...base,
              kind: 'cards',
              percent: row.percent ?? CARD_DISCOUNT_PERCENT,
              people: row.people ?? 1,
              cards: cards.get(row.id) ?? [],
            },
          ];
        }
        return [
          row.orderId,
          {
            ...base,
            kind: 'pesos',
            why: DiscountWhyEnum.parse(row.why),
            yes: ask?.answeredBy
              ? {
                  askId: ask.id,
                  by: ask.answeredBy,
                  amount: ask.amount,
                  from: ask.basketTotal ?? ask.amount,
                }
              : null,
          },
        ];
      }),
    );
  }

  /** What an order's discount takes off once its items cost `left` (Edit order). */
  resized(given: Given | null, left: number): number {
    return given === null ? 0 : discountOff(sumOf(given), left);
  }

  /** The sums of a discount on the screen. A yes that can't be used changes nothing here; `check` refuses it. */
  async sum(input: DiscountInput): Promise<DiscountSum> {
    if (input.kind === 'cards' || input.askId === null) return discountSum(input);
    const ask = await this.ask(input.askId);
    return discountSum(input, ask?.basketTotal ?? null);
  }

  /**
   * Whether this person may give it now (Pro, never in help mode, cards only where the law has them), and takes the yes
   * it needs. `order` is null for a sale that is not an order yet.
   */
  async check(
    input: DiscountInput,
    kind: ShopKind,
    left: number,
    order: string | null,
  ): Promise<NewDiscount> {
    if (this.db.helping) throw new ApiFailure('not_allowed', 403);
    if ((await shopTier(this.db, this.db.shopId)) !== 'pro') {
      throw new ApiFailure('plan_needed', 403);
    }
    if (input.kind === 'cards') {
      if (!TAKES_CARDS[kind]) throw new ApiFailure('invalid_input', 422);
      return { input, sum: discountSum(input) };
    }
    if (input.askId === null) {
      const sum = discountSum(input);
      await this.limit.check(discountOff(sum, left));
      return { input, sum };
    }
    const ask = await this.ask(input.askId, true);
    if (
      ask === null ||
      ask.cause !== 'discount' ||
      ask.askedBy !== this.db.staff?.id ||
      ask.orderId !== order ||
      ask.amount !== input.amount ||
      ask.why !== input.why ||
      askStatus({ ...ask, state: AskStateEnum.parse(ask.state) }, new Date()) !== 'yes'
    ) {
      throw new ApiFailure('ask_ended', 409);
    }
    return { input, sum: discountSum(input, ask.basketTotal) };
  }

  /**
   * Writes a checked discount on its order, with its cards, and uses up its yes. `at`: when it was given, for a sale
   * made without internet (T248).
   */
  async give(
    orderId: string,
    { input }: Pick<NewDiscount, 'input'>,
    amount: number,
    at?: string,
  ): Promise<void> {
    if (amount <= 0) return;
    const shopId = this.db.shopId;
    const askId = input.kind === 'pesos' ? input.askId : null;
    if (askId !== null) {
      await this.db.tx
        .update(asks)
        .set({ orderId, usedAt: new Date().toISOString() })
        .where(and(eq(asks.tenantId, shopId), eq(asks.id, askId)));
    }
    const [row] = await this.db.tx
      .insert(orderDiscounts)
      .values({
        tenantId: shopId,
        orderId,
        kind: input.kind,
        amount,
        staffId: await this.me(),
        ...(at === undefined ? {} : { at }),
        ...(input.kind === 'cards'
          ? { percent: CARD_DISCOUNT_PERCENT, people: input.people }
          : { why: input.why, askId }),
      })
      .returning({ id: orderDiscounts.id });
    if (!row) throw new ApiFailure('unknown', 500);
    if (input.kind === 'cards') {
      await this.db.tx
        .insert(orderDiscountCards)
        .values(input.cards.map((card) => ({ ...card, tenantId: shopId, discountId: row.id })));
    }
  }

  /** The order's items changed: its discount follows, and ends when nothing is left to take it off. */
  async resize(given: Given | null, amount: number): Promise<void> {
    if (given === null || given.amount === amount) return;
    if (amount <= 0) return this.end(given);
    await this.db.tx.update(orderDiscounts).set({ amount }).where(this.is(given.id));
  }

  /**
   * Puts a checked discount on an open order, or takes the one it has off. The items keep the prices they were sold at;
   * the customer's chat says what the order costs now.
   */
  async change(view: OrderView, next: NewDiscount | null): Promise<void> {
    const { subtotal, deliveryFee, paidAmount, version } = view.row;
    const prize = view.row.discount - (view.given?.amount ?? 0);
    const off = next ? discountOff(next.sum, subtotal - prize) : 0;
    if (view.given) await this.end(view.given);
    if (next) await this.give(view.id, next, off);
    const total = subtotal - prize - off + deliveryFee;
    await this.db.tx
      .update(orders)
      .set({
        discount: prize + off,
        total,
        downpayment: keptDownpayment(view.row.downpayment, total),
        ...(view.receipt.paymentStatus === 'refunded'
          ? {}
          : { paymentStatus: paidStatusFor(total, paidAmount) }),
        version: version + 1,
        editedAt: new Date().toISOString(),
      })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
    await this.db.tx.insert(orderMessages).values({
      tenantId: this.db.shopId,
      orderId: view.id,
      kind: 'changed',
      from: 'shop',
      via: 'app',
      text: orderChangeWords.changedLine(
        off > 0 ? orderChangeWords.discount(formatPeso(off)) : orderChangeWords.discountOff,
        formatPeso(total),
      ),
    });
  }

  private async end(given: Given): Promise<void> {
    await this.db.tx
      .update(orderDiscounts)
      // The database's own clock, like the row's `at`.
      .set({ endedAt: sql`now()`, endedBy: await this.me() })
      .where(this.is(given.id));
  }

  private is(id: string) {
    return and(eq(orderDiscounts.tenantId, this.db.shopId), eq(orderDiscounts.id, id));
  }

  private async ask(id: string, lock = false) {
    const query = this.db.tx
      .select()
      .from(asks)
      .where(and(eq(asks.tenantId, this.db.shopId), eq(asks.id, id)));
    const [row] = lock ? await query.for('update') : await query;
    return row ?? null;
  }

  private async cards(ids: readonly string[]): Promise<ReadonlyMap<string, DiscountCard[]>> {
    const out = new Map<string, DiscountCard[]>();
    if (ids.length === 0) return out;
    const rows = await this.db.tx
      .select()
      .from(orderDiscountCards)
      .where(
        and(
          eq(orderDiscountCards.tenantId, this.db.shopId),
          inArray(orderDiscountCards.discountId, [...ids]),
        ),
      )
      .orderBy(asc(orderDiscountCards.name), asc(orderDiscountCards.idNo));
    for (const row of rows) {
      const list = out.get(row.discountId) ?? [];
      list.push({ kind: CardKindEnum.parse(row.kind), idNo: row.idNo, name: row.name });
      out.set(row.discountId, list);
    }
    return out;
  }

  private async me(): Promise<string> {
    return this.db.staff?.id ?? (await this.actors.ownerId());
  }
}

/** The cards of a discount as every screen shows them: the last numbers only. */
export const shownCards = (cards: readonly DiscountCard[]) =>
  cards.map((card) => ({ kind: card.kind, ending: cardEnding(card.idNo), name: card.name }));
