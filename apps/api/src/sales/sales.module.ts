import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { SalesController } from './sales.controller.js';
import { SalesExportService } from './sales-export.service.js';
import { SalesReader } from './sales-reader.js';
import { SalesService } from './sales.service.js';

/** The Sales page (T233): any days in numbers, what items cost, the week's goal and the bookkeeper's file. */
@Module({
  imports: [MediaModule, OrdersModule],
  controllers: [SalesController],
  providers: [SalesReader, SalesService, SalesExportService],
})
export class SalesModule {}
