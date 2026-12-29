import { Inject, Injectable } from '@nestjs/common';
import {
  boardItem,
  type BoardItem,
  type BoardSoldOutInput,
  type BoardStepInput,
  type KitchenBoard,
} from '@smartapp/core';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Actors } from '../activity/actors.js';
import { CatalogReader, isUuid } from '../catalog/catalog-reader.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { orderLines, orders } from '../db/generated/schema.js';
import { OrderSteps } from '../orders/order-steps.service.js';
import { BoardReader, waitsForMoney } from './board-reader.js';

const MAKING = new Set(['placed', 'preparing', 'ready']);

/**
 * What a kitchen or packing tablet changes (T228): a line that is made, the step to Preparing and Ready, and what
 * ran out. Two tablets may tap the same thing at once: each write says how it should be afterwards, so the second
 * one changes nothing and is no error.
 */
@Injectable()
export class BoardService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(BoardReader) private readonly reader: BoardReader,
    @Inject(OrderSteps) private readonly steps: OrderSteps,
    @Inject(CatalogReader) private readonly menu: CatalogReader,
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(Actors) private readonly actors: Actors,
  ) {}

  /** A line that is gone (the order was changed meanwhile) or another shop's is Not found. */
  async setMade(lineId: string, made: boolean): Promise<KitchenBoard> {
    if (!isUuid(lineId)) throw notFound();
    const [line] = await this.db.tx
      .select({ orderId: orderLines.orderId })
      .from(orderLines)
      .where(and(eq(orderLines.tenantId, this.db.shopId), eq(orderLines.id, lineId)));
    if (!line) throw notFound();
    // The order first, like every other change: an edit that is writing the lines again finishes before this.
    await this.canMake(line.orderId);
    const updated = made
      ? await this.markMade(eq(orderLines.id, lineId))
      : await this.db.tx
          .update(orderLines)
          .set({ madeAt: null, madeByStaff: null })
          .where(and(eq(orderLines.tenantId, this.db.shopId), eq(orderLines.id, lineId)))
          .returning({ id: orderLines.id });
    if (!made && updated.length === 0) throw notFound();
    return this.reader.board();
  }

  /**
   * Preparing or Ready. Ready on an order that is Ready already means "what was added is made too" (an edit after
   * Ready), and a step someone else took a second ago is fine.
   */
  async step(orderId: string, to: BoardStepInput['to']): Promise<KitchenBoard> {
    const order = await this.canMake(orderId);
    if (order.status !== to) await this.steps.advance(order.id, to);
    else if (to === 'ready') await this.markMade(eq(orderLines.orderId, order.id));
    return this.reader.board();
  }

  /** Takes back this board's own step within 10 seconds. */
  async undo(orderId: string): Promise<KitchenBoard> {
    const order = await this.locked(orderId);
    if (order.status !== 'preparing' && order.status !== 'ready')
      throw new ApiFailure('recall_expired', 409);
    await this.steps.recall(order.id);
    return this.reader.board();
  }

  /** Everything customers can see, as photos. */
  async listItems(): Promise<BoardItem[]> {
    const now = new Date();
    return (await this.menu.listItems())
      .filter((i) => i.status === 'active')
      .map((i) => boardItem(i, now));
  }

  /** Out until the shop opens again, like the Menu's own switch; Activity and the storefront hear about it there. */
  async setSoldOut(itemId: string, input: BoardSoldOutInput): Promise<BoardItem> {
    const item = await this.menu.item(itemId);
    if (!item || item.status !== 'active') throw notFound();
    const ids = input.sizeIds ?? item.variants.map((v) => v.id);
    if (!ids.every((id) => item.variants.some((v) => v.id === id))) throw notFound();
    const now = new Date();
    // One that is marked already keeps the way it was marked ("until I turn it back on").
    const changed = boardItem(item, now);
    const isOut = (id: string) =>
      changed.sizes.length === 0
        ? changed.soldOut
        : changed.sizes.some((s) => s.id === id && s.soldOut);
    const change = ids.filter((id) => isOut(id) !== input.soldOut);
    if (change.length > 0) {
      await this.catalog.bulk({
        action: 'soldOut',
        variants: change.map((variantId) => ({
          variantId,
          availability: input.soldOut ? 'sold_out_today' : 'available',
        })),
      });
    }
    const after = await this.menu.item(itemId);
    if (!after) throw notFound();
    return boardItem(after, now);
  }

  /** Only what the board needs to know, locked until the commit; another shop's id is Not found. */
  private async locked(orderId: string) {
    if (!isUuid(orderId)) throw notFound();
    const [order] = await this.db.tx
      .select({
        id: orders.id,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        paymentMethod: orders.paymentMethod,
        paidAmount: orders.paidAmount,
      })
      .from(orders)
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, orderId)))
      .for('update');
    if (!order) throw notFound();
    return order;
  }

  /** The order, when it is one the board shows: open, and its transfer is in. */
  private async canMake(orderId: string): Promise<{ id: string; status: string }> {
    const order = await this.locked(orderId);
    if (!MAKING.has(order.status)) throw new ApiFailure('invalid_transition', 409);
    if (waitsForMoney(order)) throw new ApiFailure('not_paid', 409);
    return order;
  }

  /** Ticks the lines that are still open; one that is ticked keeps its first time and person. */
  private async markMade(where: ReturnType<typeof eq>): Promise<{ id: string }[]> {
    const who = await this.actors.current();
    return this.db.tx
      .update(orderLines)
      .set({ madeAt: sql`now()`, madeByStaff: who.staffId })
      .where(and(eq(orderLines.tenantId, this.db.shopId), where, isNull(orderLines.madeAt)))
      .returning({ id: orderLines.id });
  }
}
