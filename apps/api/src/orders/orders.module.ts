import { Module } from '@nestjs/common';
import { MemberAccounts } from '../members/member-accounts.js';
import { MemberPins } from '../members/member-pins.service.js';
import { StampLedger } from '../members/stamp-ledger.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { MediaModule } from '../media/media.module.js';
import { ShopReader } from '../public/shop-reader.js';
import { GiveBackLimit } from './give-back-limit.js';
import { OpenDrawer } from './open-drawer.js';
import { OrderBook } from './order-book.js';
import { OrderDiscounts } from './order-discounts.js';
import { OrderJobs } from './order-jobs.js';
import { OrderMoney } from './order-money.js';
import { OrderReader } from './order-reader.js';
import { OrderReturns } from './order-returns.js';
import { OrderSteps } from './order-steps.service.js';
import { OrderVouchers } from './order-vouchers.js';
import { OwnerOrdersController } from './owner-orders.controller.js';
import { OwnerOrdersService } from './owner-orders.service.js';
import { SaleMoney, SaleTakers } from './sale-rows.js';
import { StockCounts } from './stock-counts.js';
import { VoucherPicks } from './voucher-picks.js';


/**
 * Orders: what every order path shares (the shop as customers see it, the order book, the order views and
 * steps) and the owner's Orders routes (api.md "Orders (owner)").
 */
@Module({
  imports: [CatalogModule, MediaModule],
  controllers: [OwnerOrdersController],
  providers: [
    ShopReader,
    OrderBook,
    OrderReader,
    OrderMoney,
    SaleMoney,
    SaleTakers,
    GiveBackLimit,
    OpenDrawer,
    OrderDiscounts,
    OrderVouchers,
    VoucherPicks,
    OrderReturns,
    StockCounts,
    OrderSteps,
    OwnerOrdersService,
    OrderJobs,
    MemberAccounts,
    MemberPins,
    StampLedger,
  ],
  exports: [
    ShopReader,
    OrderBook,
    OrderReader,
    OrderMoney,
    SaleMoney,
    SaleTakers,
    GiveBackLimit,
    OpenDrawer,
    OrderDiscounts,
    OrderVouchers,
    VoucherPicks,
    OrderReturns,
    StockCounts,
    OrderSteps,
    OwnerOrdersService,
    MemberAccounts,
    MemberPins,
    StampLedger,
  ],
})
export class OrdersModule {}
