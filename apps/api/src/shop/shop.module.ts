import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { PushModule } from '../push/push.module.js';
import { TrackModule } from '../platform/track.module.js';
import { ShopController } from './shop.controller.js';
import { ShopLinkService } from './shop-link.service.js';
import { ShopService } from './shop.service.js';

@Module({
  imports: [TrackModule, PushModule, ActivityModule],
  controllers: [ShopController],
  providers: [ShopService, ShopLinkService],
  exports: [ShopService, ShopLinkService],
})
export class ShopModule {}
