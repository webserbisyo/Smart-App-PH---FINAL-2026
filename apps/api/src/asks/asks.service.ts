import { Inject, Injectable } from '@nestjs/common';
import {
  askPushWords,
  askWords,
  balanceOf,
  canCancel,
  cashOutFor,
  customerMoneyWords,
  errorWords,
  formatPeso,
  AskCauseEnum,
  DISCOUNT_WHY,
  DiscountWhyEnum,
  editBlock,
  normalisePhPhone,
  PaymentMethodEnum,
  RETURN_WHY,
  type Ask,
  type AskInput,
  type AskReply,
  type OwnerOrderPayload,
  type DiscountInput,
  type GiveBackLimitNow,
  type AskHelper,
  type PaymentMethod,
} from '@smartapp/core';
import { and, eq, isNull, type SQL } from 'drizzle-orm';
import { Actors } from '../activity/actors.js';
import { StaffFaces } from '../activity/staff-faces.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { askLines, asks } from '../db/generated/schema.js';
import { GiveBackLimit } from '../orders/give-back-limit.js';
import { uuidOrNull } from '../orders/order-book.js';
import { OrderDiscounts } from '../orders/order-discounts.js';
import { OrderMoney } from '../orders/order-money.js';
import type { OrderView } from '../orders/order-reader.js';
import { OrderReturns } from '../orders/order-returns.js';
import { OrderSteps, pushOrderOf } from '../orders/order-steps.service.js';
import { OwnerOrdersService } from '../orders/owner-orders.service.js';
import { orderNoText } from '../push/push-messages.js';
import { PushOutbox } from '../push/push-outbox.service.js';
import { AskReader, statusOf, type AskRow } from './ask-reader.js';

/** Every question but one about a sale that is not an order yet, or about cash from the drawer. */
type OrderAsk = Exclude<AskInput, { cause: 'cash_out' }> & { orderId: string };
const onOrder = (input: AskInput): input is OrderAsk =>
  input.cause !== 'cash_out' && input.orderId !== null;

/**
 * A yes for big money (T230). A cashier who may not give this much back alone asks; the owner or a manager answers,
 * and the yes does exactly that act on that order, once. Whoever changes money holds the order first and the question
 * second, so an answer, a second tap or a change of the order at the same moment never pays twice.
 */
@Injectable()
export class AsksService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
    @Inject(AskReader) private readonly reader: AskReader,
    @Inject(OrderSteps) private readonly steps: OrderSteps,
    @Inject(OrderMoney) private readonly money: OrderMoney,
    @Inject(OrderReturns) private readonly returns: OrderReturns,
    @Inject(GiveBackLimit) private readonly limit: GiveBackLimit,
    @Inject(PushOutbox) private readonly push: PushOutbox,
    @Inject(OwnerOrdersService) private readonly sales: OwnerOrdersService,
    @Inject(OrderDiscounts) private readonly discounts: OrderDiscounts,
  ) {}

  waiting(): Promise<Ask[]> {
    return this.reader.waiting();
  }

  helpers(): Promise<AskHelper[]> {
    return this.reader.helpers();
  }

  limitNow(): Promise<GiveBackLimitNow> {
    return this.limit.now();
  }

  /** A cashier sees their own questions; the owner and the managers see all (another one is Not found). */
  async get(id: string): Promise<Ask> {
    return this.show(await this.find(id));
  }

  /** "Can I give back 350 pesos?" The owner's phone rings. Only a cashier has to ask. */
  async ask(input: AskInput): Promise<Ask> {
    const me = this.db.staff;
    if (me?.role !== 'cashier') throw new ApiFailure('not_allowed', 403);
    if (input.cause === 'cash_out') return this.askForCash(input, me.id);
    if (!onOrder(input)) return this.askForSale(input, me.id);
    const view = await this.steps.locked(input.orderId);
    await this.check(view, input);
    await this.makeRoom(eq(asks.orderId, view.id), me.id);
    const returnId =
      input.cause === 'returned' ? await this.returns.write(view.id, input.why, input.picks) : null;
    const [row] = await this.db.tx
      .insert(asks)
      .values({
        tenantId: this.db.shopId,
        orderId: view.id,
        cause: input.cause,
        amount: input.amount,
        returnId,
        method: input.cause === 'returned' ? input.method : null,
        reason: input.cause === 'cancelled' ? input.reason : null,
        ...(input.cause === 'discount' ? { why: input.why, basketTotal: leftOf(view) } : {}),
        askedBy: me.id,
      })
      .returning();
    if (!row) throw new ApiFailure('unknown', 500);
    await this.ring(row, askPushWords.body(orderNoText(view.row.orderNo), whyOf(input)), view);
    return this.show(row);
  }

  /** "Can I take out 500 pesos?" from the drawer (T232). Whether one is open is checked when the cash goes. */
  private async askForCash(
    input: Extract<AskInput, { cause: 'cash_out' }>,
    me: string,
  ): Promise<Ask> {
    await this.makeRoom(loose(me, input.cause), me);
    const [row] = await this.db.tx
      .insert(asks)
      .values({
        tenantId: this.db.shopId,
        cause: input.cause,
        amount: input.amount,
        why: input.why,
        reason: input.note,
        askedBy: me,
      })
      .returning();
    if (!row) throw new ApiFailure('unknown', 500);
    await this.ring(row, askPushWords.drawer(cashOutFor(input.why, input.note)), null);
    return this.show(row);
  }

  /** "Can I take off 300 pesos?" for a sale on the screen (T231). What is in it is written down for whoever answers. */
  private async askForSale(input: AskInput, me: string): Promise<Ask> {
    if (input.cause !== 'discount' || input.sale === null) {
      throw new ApiFailure('invalid_input', 422);
    }
    const sale = await this.saleOf(input.sale, input.amount);
    await this.makeRoom(loose(me, input.cause), me);
    const [row] = await this.db.tx
      .insert(asks)
      .values({
        tenantId: this.db.shopId,
        cause: input.cause,
        amount: input.amount,
        why: input.why,
        basketTotal: sale.left,
        memberId: sale.memberId,
        askedBy: me,
      })
      .returning();
    if (!row) throw new ApiFailure('unknown', 500);
    await this.db.tx.insert(askLines).values(
      sale.lines.map((line, sort) => ({
        askId: row.id,
        sort,
        tenantId: this.db.shopId,
        itemId: line.itemId,
        name: [line.name, line.variantLabel].filter(Boolean).join(' · ').slice(0, 200),
        qty: line.qty,
      })),
    );
    await this.ring(row, askPushWords.sale(formatPeso(sale.left), DISCOUNT_WHY[input.why]), null);
    return this.show(row);
  }

  private async saleOf(payload: OwnerOrderPayload, amount: number) {
    const sale = await this.sales.saleNow(payload);
    if (sale.lines.length === 0 || amount > sale.left) throw new ApiFailure('invalid_input', 422);
    return sale;
  }

  /** The owner's phone rings. */
  private async ring(row: AskRow, body: string, view: OrderView | null): Promise<void> {
    const name = (await this.faces.byId([row.askedBy])).get(row.askedBy)?.name ?? '';
    const title = askPushWords.title(
      AskCauseEnum.parse(row.cause),
      name.split(/\s+/)[0] ?? name,
      formatPeso(row.amount),
    );
    await this.push.ask(view ? pushOrderOf(view) : null, { title, body }, row.id);
  }

  /**
   * The answer of the owner or a manager. The first one counts: whoever comes second, or too late, gets the question
   * as it stands. `who` is the person whose PIN was typed on the cashier's device; else whoever is logged in.
   */
  async answer(
    id: string,
    input: { yes: boolean; reply: AskReply | null },
    who: { staffId: string; way: 'login' | 'pin' } | null = null,
  ): Promise<Ask> {
    const row = await this.find(id, true);
    const by = who ?? { staffId: await this.me(), way: 'login' as const };
    if (row.askedBy === by.staffId) throw new ApiFailure('not_allowed', 403);
    const status = statusOf(row);
    if (status !== 'waiting' && status !== 'promised') return this.show(row);
    // A promise is kept by sending the money (sent), not by a yes.
    if (status === 'promised' && input.yes) throw new ApiFailure('invalid_transition', 409);
    return this.show(
      await this.save(row.id, {
        state: input.yes ? 'yes' : 'no',
        answeredBy: by.staffId,
        answeredAt: new Date().toISOString(),
        way: by.way,
        reply: input.yes ? null : input.reply,
      }),
    );
  }

  /** "Never mind": the person who asked takes it back. An answer that was faster stays. */
  async stop(id: string): Promise<Ask> {
    const row = await this.mine(id);
    if (statusOf(row) !== 'waiting') return this.show(row);
    return this.show(await this.save(row.id, { state: 'stopped' }));
  }

  /** The yes is used: the money goes now, by the person who asked. Answers the order as it is after it. */
  async use(id: string): Promise<OrderView> {
    const { view, row } = await this.withOrder(id);
    this.needMine(row);
    if (statusOf(row) !== 'yes') throw new ApiFailure('ask_ended', 409);
    await this.save(row.id, { usedAt: new Date().toISOString() });
    const input = await this.inputOf(row);
    const { whole } = await this.check(view, input);
    if (input.cause === 'returned') {
      await this.steps.giveForItems(view, {
        returnId: row.returnId ?? '',
        method: input.method,
        amount: row.amount,
        yes: row.id,
        whole,
      });
    } else if (input.cause === 'smaller_order') {
      await this.steps.recordGiveBack(view.id, row.id);
    } else if (input.cause === 'discount') {
      const sum = await this.discounts.sum(discountOf(input, row.id));
      await this.discounts.change(view, { input: discountOf(input, row.id), sum });
    } else {
      await this.steps.cancel(view.id, input.reason, { yes: row.id });
    }
    return this.steps.fresh(view.id);
  }

  /**
   * Nobody could answer: the customer leaves their number and somebody sends it later. A cancel happens now, only its
   * money waits. An answer that came in the meantime wins, so the screen shows it instead.
   */
  async later(id: string, sendTo: string): Promise<Ask> {
    const phone = normalisePhPhone(sendTo);
    if (!phone.ok) {
      throw new ApiFailure('invalid_input', 422, { sendTo: [errorWords('invalid_input')] });
    }
    const { view, row } = await this.withOrder(id);
    this.needMine(row);
    if (row.state !== 'waiting' || row.promisedAt !== null) return this.show(row);
    const input = await this.inputOf(row);
    // Change of a smaller order just stays owed on the order, and a discount is no money to send.
    if (input.cause === 'smaller_order' || input.cause === 'discount')
      throw new ApiFailure('invalid_transition', 409);
    await this.check(view, input);
    const saved = await this.save(row.id, {
      promisedAt: new Date().toISOString(),
      sendTo: phone.e164,
    });
    if (input.cause === 'cancelled') await this.steps.cancel(view.id, input.reason, 'later');
    await this.tell(
      view,
      customerMoneyWords.push.promised(this.no(view), formatPeso(row.amount)),
      row,
    );
    return this.show(saved);
  }

  /** "I sent it": the promised money went to the customer, by the owner or a manager. */
  async sent(id: string, method: PaymentMethod): Promise<Ask> {
    const { view, row } = await this.withOrder(id);
    const me = await this.me();
    if (row.askedBy === me) throw new ApiFailure('not_allowed', 403);
    if (statusOf(row) !== 'promised') return this.show(row);
    const at = new Date().toISOString();
    const saved = await this.save(row.id, {
      state: 'yes',
      answeredBy: me,
      answeredAt: at,
      way: 'login',
      usedAt: at,
    });
    const input = await this.inputOf(row);
    if (input.cause === 'returned') {
      // Priced again without this promise in the way: it must still be the money that was promised.
      const { whole } = await this.returns.price(
        {
          id: view.id,
          discount: view.row.discount,
          given: view.given?.amount ?? 0,
          lines: view.lines,
        },
        input.picks,
        row.amount,
        row.returnId,
      );
      await this.steps.giveForItems(view, {
        returnId: row.returnId ?? '',
        method,
        amount: row.amount,
        yes: row.id,
        whole,
      });
      return this.show(saved);
    }
    if (view.row.paidAmount !== row.amount) throw new ApiFailure('order_changed', 409);
    await this.money.sendRefund(view, { reason: row.reason ?? '', method, at, yes: row.id });
    await this.tell(
      view,
      customerMoneyWords.push.givenBack(this.no(view), formatPeso(row.amount), method),
      row,
    );
    return this.show(saved);
  }

  // ---- Inside ----------------------------------------------------------------------------------

  /** Whether the act is possible on this order right now, for exactly this money. */
  private async check(view: OrderView, input: OrderAsk): Promise<{ whole: boolean }> {
    if (input.cause === 'returned') return this.steps.priceReturn(view, input);
    if (input.cause === 'discount') {
      const block = editBlock(view.receipt);
      if (block) throw new ApiFailure(block, 409);
      if (input.amount > leftOf(view)) throw new ApiFailure('invalid_input', 422);
      return { whole: false };
    }
    const { total, paidAmount } = view.row;
    if (input.cause === 'cancelled' && !canCancel(view.receipt.status)) {
      throw new ApiFailure('invalid_transition', 409);
    }
    const goesBack =
      input.cause === 'cancelled' ? paidAmount : balanceOf({ total, paidAmount }).back;
    if (goesBack !== input.amount) throw new ApiFailure('order_changed', 409);
    return { whole: false };
  }

  /**
   * One question at a time for each order, and for each person's sale and drawer. My older one ends; someone else's about the same
   * order has to be answered first.
   */
  private async makeRoom(about: SQL | undefined, me: string): Promise<void> {
    const open = await this.db.tx
      .select()
      .from(asks)
      .where(
        and(
          eq(asks.tenantId, this.db.shopId),
          about,
          eq(asks.state, 'waiting'),
          isNull(asks.promisedAt),
        ),
      )
      .for('update');
    for (const row of open) {
      if (statusOf(row) === 'ended') await this.save(row.id, { state: 'ended' });
      else if (row.askedBy === me) await this.save(row.id, { state: 'stopped' });
      else throw new ApiFailure('ask_waiting', 409);
    }
  }

  /** The question, when this person may see it. Another shop's, or another cashier's, is Not found. */
  private async find(id: string, lock = false): Promise<AskRow> {
    const uuid = uuidOrNull(id);
    const row = uuid ? await this.reader.row(uuid, lock) : null;
    const me = this.db.staff;
    if (!row || (me?.role === 'cashier' && row.askedBy !== me.id)) throw notFound();
    return row;
  }

  private async mine(id: string): Promise<AskRow> {
    const row = await this.find(id, true);
    this.needMine(row);
    return row;
  }

  private needMine(row: AskRow): void {
    if (row.askedBy !== this.db.staff?.id) throw new ApiFailure('not_allowed', 403);
  }

  /** The order first, then the question, both held until the commit. */
  private async withOrder(id: string): Promise<{ view: OrderView; row: AskRow }> {
    const { orderId } = await this.find(id);
    // A sale's yes is used by the order it becomes (New order), and one for cash by taking it, never by itself.
    if (orderId === null) throw new ApiFailure('invalid_transition', 409);
    const view = await this.steps.locked(orderId);
    return { view, row: await this.find(id, true) };
  }

  private async save(id: string, set: Partial<AskRow>): Promise<AskRow> {
    const [row] = await this.db.tx
      .update(asks)
      .set(set)
      .where(and(eq(asks.tenantId, this.db.shopId), eq(asks.id, id)))
      .returning();
    if (!row) throw notFound();
    return row;
  }

  private async show(row: AskRow): Promise<Ask> {
    const [ask] = await this.reader.shown([row]);
    if (!ask) throw notFound();
    return ask;
  }

  /** What was asked, from its own rows. */
  private async inputOf(row: AskRow): Promise<OrderAsk> {
    if (row.orderId === null) throw notFound();
    const about = { orderId: row.orderId, amount: row.amount };
    const cause = AskCauseEnum.parse(row.cause);
    if (cause === 'cash_out') throw notFound();
    if (cause === 'discount')
      return { cause, ...about, why: DiscountWhyEnum.parse(row.why), sale: null };
    if (cause === 'smaller_order') return { cause, ...about };
    if (cause === 'cancelled') return { cause, ...about, reason: row.reason ?? '' };
    const why = (await this.returns.items([row.returnId], new Map())).get(row.returnId ?? '')?.why;
    if (!row.returnId || !why) throw notFound();
    return {
      cause,
      ...about,
      why,
      picks: await this.returns.picks(row.returnId),
      method: PaymentMethodEnum.parse(row.method),
    };
  }

  private async me(): Promise<string> {
    return this.db.staff?.id ?? (await this.actors.ownerId());
  }

  private no(view: OrderView): string {
    return orderNoText(view.row.orderNo);
  }

  private async tell(view: OrderView, body: string, row: AskRow): Promise<void> {
    await this.push.moneyBack(pushOrderOf(view), body, row.id);
  }
}

/** My question of this kind that no order holds. */
const loose = (me: string, cause: AskInput['cause']): SQL | undefined =>
  and(isNull(asks.orderId), eq(asks.askedBy, me), eq(asks.cause, cause));

/** What the items of an open order cost, the member's prize taken off and without the discount it has now. */
const leftOf = (view: OrderView): number =>
  view.row.subtotal - (view.row.discount - (view.given?.amount ?? 0));

const discountOf = (
  input: Extract<AskInput, { cause: 'discount' }>,
  askId: string,
): DiscountInput => ({ kind: 'pesos', amount: input.amount, why: input.why, askId });

function whyOf(input: OrderAsk): string {
  if (input.cause === 'returned') return RETURN_WHY[input.why];
  if (input.cause === 'discount') return DISCOUNT_WHY[input.why];
  return input.cause === 'cancelled' ? input.reason : askWords.because.smaller_order;
}
