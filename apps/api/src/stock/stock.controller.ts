import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import {
  AddStockInputSchema,
  CountStockInputSchema,
  StopStockInputSchema,
  type AddStockInput,
  type CountStockInput,
  type StockBook,
  type StopStockInput,
} from '@smartapp/core';
import { Can, NeedsPro } from '../auth/decorators.js';
import { StockService } from './stock.service.js';

/** Stock counts (api.md "Stock counts"), part of Pro. Every answer is the whole book as it is now. */
@Controller('owner/stock')
@NeedsPro()
export class StockController {
  constructor(@Inject(StockService) private readonly stock: StockService) {}

  @Get()
  @Can('stock:manage')
  getBook(): Promise<StockBook> {
    return this.stock.book();
  }

  @Post('count')
  @HttpCode(200)
  @Can('stock:manage')
  count(@Body({ schema: CountStockInputSchema }) body: CountStockInput): Promise<StockBook> {
    return this.stock.count(body);
  }

  @Post('add')
  @HttpCode(200)
  @Can('stock:manage')
  add(@Body({ schema: AddStockInputSchema }) body: AddStockInput): Promise<StockBook> {
    return this.stock.add(body);
  }

  @Post('stop')
  @HttpCode(200)
  @Can('stock:manage')
  stop(@Body({ schema: StopStockInputSchema }) body: StopStockInput): Promise<StockBook> {
    return this.stock.stop(body);
  }
}
