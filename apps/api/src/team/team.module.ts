import { Module } from '@nestjs/common';
import { ShopDevices } from './shop-devices.js';
import { StaffDoorController } from './staff-door.controller.js';
import { StaffDoors } from './staff-door.service.js';
import { StaffPins } from './staff-pins.js';
import { TeamController } from './team.controller.js';
import { TeamJobs } from './team-jobs.js';
import { TeamLinkEmails } from './team-link-emails.js';
import { TeamService } from './team.service.js';

/** The shop's people, their devices and their logins (T227), part of Pro. */
@Module({
  controllers: [TeamController, StaffDoorController],
  providers: [TeamService, StaffDoors, ShopDevices, StaffPins, TeamJobs, TeamLinkEmails],
  exports: [StaffDoors, StaffPins],
})
export class TeamModule {}
