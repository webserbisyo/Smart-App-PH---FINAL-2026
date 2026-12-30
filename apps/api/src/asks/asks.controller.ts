import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import {
  AnswerAskInputSchema,
  AskInputSchema,
  GiveLaterInputSchema,
  MoneySentInputSchema,
  ReturnItemsInputSchema,
  type AnswerAskInput,
  type Ask,
  type AskHelper,
  type AskInput,
  type GiveBackLimitNow,
  type GiveLaterInput,
  type MoneySentInput,
  type OwnerOrder,
  type ReturnItemsInput,
} from '@smartapp/core';
import { Can, NeedsPro, NotInHelp } from '../auth/decorators.js';
import { OrderReader } from '../orders/order-reader.js';
import { OrderSteps } from '../orders/order-steps.service.js';
import { AsksService } from './asks.service.js';

/**
 * api.md "A yes for big money" (T230). Asking and giving money back for items are part of Pro. Answering and sending
 * what was promised are not: a shop that went back to Starter still owes its customers. Never in help mode: whoever
 * says yes to money is a person of the shop.
 */
@Controller('owner')
@NotInHelp()
export class AsksController {
  constructor(
    @Inject(AsksService) private readonly asks: AsksService,
    @Inject(OrderSteps) private readonly steps: OrderSteps,
    @Inject(OrderReader) private readonly orders: OrderReader,
  ) {}

  @Post('orders/:id/returns')
  @HttpCode(200)
  @Can('orders:sell')
  @NeedsPro()
  async returnItems(
    @Param('id') id: string,
    @Body({ schema: ReturnItemsInputSchema }) body: ReturnItemsInput,
  ): Promise<OwnerOrder> {
    return this.orders.owner(await this.steps.returnItems(id, body));
  }

  @Get('asks')
  @Can('asks:answer')
  listAsks(): Promise<Ask[]> {
    return this.asks.waiting();
  }

  @Get('asks/limit')
  @Can('orders:sell')
  getLimit(): Promise<GiveBackLimitNow> {
    return this.asks.limitNow();
  }

  @Get('asks/helpers')
  @Can('orders:sell')
  listHelpers(): Promise<AskHelper[]> {
    return this.asks.helpers();
  }

  @Post('asks')
  @HttpCode(200)
  @Can('orders:sell')
  @NeedsPro()
  ask(@Body({ schema: AskInputSchema }) body: AskInput): Promise<Ask> {
    return this.asks.ask(body);
  }

  @Get('asks/:id')
  @Can('orders:sell')
  getAsk(@Param('id') id: string): Promise<Ask> {
    return this.asks.get(id);
  }

  @Post('asks/:id/answer')
  @HttpCode(200)
  @Can('asks:answer')
  answer(
    @Param('id') id: string,
    @Body({ schema: AnswerAskInputSchema }) body: AnswerAskInput,
  ): Promise<Ask> {
    return this.asks.answer(id, body);
  }

  @Post('asks/:id/stop')
  @HttpCode(200)
  @Can('orders:sell')
  stop(@Param('id') id: string): Promise<Ask> {
    return this.asks.stop(id);
  }

  @Post('asks/:id/later')
  @HttpCode(200)
  @Can('orders:sell')
  later(
    @Param('id') id: string,
    @Body({ schema: GiveLaterInputSchema }) body: GiveLaterInput,
  ): Promise<Ask> {
    return this.asks.later(id, body.sendTo);
  }

  /** The yes is used: the money goes now. */
  @Post('asks/:id/use')
  @HttpCode(200)
  @Can('orders:sell')
  @NeedsPro()
  async use(@Param('id') id: string): Promise<OwnerOrder> {
    return this.orders.owner(await this.asks.use(id));
  }

  @Post('asks/:id/sent')
  @HttpCode(200)
  @Can('asks:answer')
  sent(
    @Param('id') id: string,
    @Body({ schema: MoneySentInputSchema }) body: MoneySentInput,
  ): Promise<Ask> {
    return this.asks.sent(id, body.method);
  }
}
