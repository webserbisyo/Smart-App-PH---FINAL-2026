import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module.js';
import { VouchersController } from './vouchers.controller.js';
import { VouchersService } from './vouchers.service.js';

@Module({
  imports: [OrdersModule],
  controllers: [VouchersController],
  providers: [VouchersService],
})
export class VouchersModule {}
