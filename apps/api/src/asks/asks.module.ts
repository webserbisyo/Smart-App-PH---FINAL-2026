import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module.js';
import { TeamModule } from '../team/team.module.js';
import { AskDoorController } from './ask-door.controller.js';
import { AskDoor } from './ask-door.service.js';
import { AskReader } from './ask-reader.js';
import { AsksController } from './asks.controller.js';
import { AsksService } from './asks.service.js';

/** A yes for big money, and money back for items of a finished order (T230). */
@Module({
  imports: [OrdersModule, TeamModule],
  controllers: [AsksController, AskDoorController],
  providers: [AskReader, AsksService, AskDoor],
})
export class AsksModule {}
