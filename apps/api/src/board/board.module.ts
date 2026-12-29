import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { MediaModule } from '../media/media.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { BoardController } from './board.controller.js';
import { BoardReader } from './board-reader.js';
import { BoardService } from './board.service.js';

/** The kitchen screen of a food shop, the packing screen of a retail shop (T228), part of Pro. */
@Module({
  imports: [CatalogModule, MediaModule, OrdersModule],
  controllers: [BoardController],
  providers: [BoardReader, BoardService],
})
export class BoardModule {}
