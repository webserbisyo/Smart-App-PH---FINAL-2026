import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { StorefrontCacheModule } from '../public/pages-cache.module.js';
import { VouchersController } from './vouchers.controller.js';
import { VouchersService } from './vouchers.service.js';

@Module({
  imports: [CatalogModule, OrdersModule, StorefrontCacheModule],
  controllers: [VouchersController],
  providers: [VouchersService],
})
export class VouchersModule {}
