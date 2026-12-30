import { Global, Module } from '@nestjs/common';
import { PushModule } from '../push/push.module.js';
import { ActivityController } from './activity.controller.js';
import { ActivityJobs } from './activity-jobs.js';
import { ActivityReader } from './activity-reader.js';
import { Actors } from './actors.js';
import { ShopLog } from './shop-log.js';
import { StaffFaces } from './staff-faces.js';

/** Who is acting and what they changed (T226). Global: orders, the menu and settings all write to it. */
@Global()
@Module({
  imports: [PushModule],
  controllers: [ActivityController],
  providers: [Actors, ShopLog, StaffFaces, ActivityReader, ActivityJobs],
  exports: [Actors, ShopLog, StaffFaces, ActivityReader],
})
export class ActivityModule {}
