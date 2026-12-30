import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module.js';
import { DrawerReader } from './drawer-reader.js';
import { DrawersController } from './drawers.controller.js';
import { DrawersService } from './drawers.service.js';

/** The cash drawer (T232): counted at the start and the end, and cash out and in between. */
@Module({
  imports: [OrdersModule],
  controllers: [DrawersController],
  providers: [DrawerReader, DrawersService],
})
export class DrawersModule {}
