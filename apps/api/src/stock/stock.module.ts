import { Module } from '@nestjs/common';
import { StockController } from './stock.controller.js';
import { StockService } from './stock.service.js';

/** Stock counts (T235): what people count, add and stop counting. Orders settle theirs in orders/stock-counts.ts. */
@Module({ controllers: [StockController], providers: [StockService] })
export class StockModule {}
