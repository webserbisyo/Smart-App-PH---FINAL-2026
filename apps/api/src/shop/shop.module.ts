import { Module } from '@nestjs/common';
import { PushModule } from '../push/push.module.js';
import { TrackModule } from '../platform/track.module.js';
import { ShopController } from './shop.controller.js';
import { ShopService } from './shop.service.js';

@Module({
  imports: [TrackModule, PushModule],
  controllers: [ShopController],
  providers: [ShopService],
  exports: [ShopService],
})
export class ShopModule {}
