import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import {
  CashierLimitInputSchema,
  DeviceLinkInputSchema,
  EmailLinkInputSchema,
  PersonInputSchema,
  PinInputSchema,
  UseHereInputSchema,
  type CashierLimitInput,
  type DeviceLink,
  type DeviceLinkInput,
  type EmailLinkInput,
  type FirstPin,
  type LinkEmailed,
  type Ok,
  type PersonInput,
  type PinInput,
  type StaffDoor,
  type Team,
  type TeamPerson,
  type UseHereInput,
} from '@smartapp/core';
import type { Request, Response } from 'express';
import { AUTH_PROVIDER, type AuthProvider } from '../auth/auth-provider.js';
import { Can, NeedsPro, NotInHelp } from '../auth/decorators.js';
import { SessionService } from '../auth/session.service.js';
import { Db } from '../db/db.service.js';
import { DEVICE_COOKIE_MS } from './staff-door.controller.js';
import { StaffDoors } from './staff-door.service.js';
import { TeamLinkEmails } from './team-link-emails.js';
import { TeamService } from './team.service.js';

const UUID = new ParseUUIDPipe();

/** Team, for the owner's email login only (api.md "Team"), part of Pro. Our support can look, never change. */
@Controller('owner/team')
@NeedsPro()
export class TeamController {
  constructor(
    @Inject(TeamService) private readonly team: TeamService,
    @Inject(TeamLinkEmails) private readonly emails: TeamLinkEmails,
    @Inject(StaffDoors) private readonly doors: StaffDoors,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(Db) private readonly db: Db,
  ) {}

  @Get()
  @Can('team:manage')
  read(): Promise<Team> {
    return this.team.team();
  }

  @Post()
  @Can('team:manage')
  @NotInHelp()
  add(@Body({ schema: PersonInputSchema }) body: PersonInput): Promise<FirstPin> {
    return this.team.add(body);
  }

  @Put('my-pin')
  @Can('team:manage')
  @NotInHelp()
  async myPin(@Body({ schema: PinInputSchema }) body: PinInput): Promise<Ok> {
    await this.team.setMyPin(body.pin);
    return { ok: true };
  }

  @Put('limit')
  @Can('team:manage')
  @NotInHelp()
  async limit(@Body({ schema: CashierLimitInputSchema }) body: CashierLimitInput): Promise<Ok> {
    await this.team.setLimit(body.limit);
    return { ok: true };
  }

  /** This browser becomes the team's: the owner is logged out here and the faces show. */
  @Post('devices')
  @Can('team:manage')
  @NotInHelp()
  async useHere(
    @Body({ schema: UseHereInputSchema }) body: UseHereInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StaffDoor> {
    const { device, card } = await this.team.useHere(
      body.name,
      this.sessions.staffCard(req, 'device'),
    );
    const door = await this.doors.look(device, null);
    this.sessions.startStaff(res, 'device', card, DEVICE_COOKIE_MS);
    this.sessions.endStaff(res, 'staff');
    const token = this.sessions.accessToken(req);
    this.sessions.end(res);
    if (token) this.db.afterCommit(() => this.auth.signOut(token, 'local'));
    return door;
  }

  @Post('devices/link')
  @Can('team:manage')
  @NotInHelp()
  link(@Body({ schema: DeviceLinkInputSchema }) body: DeviceLinkInput): Promise<DeviceLink> {
    return this.team.addLink(body);
  }

  /** The link just made, to the person's own email. */
  @Post('devices/:id/email')
  @HttpCode(200)
  @Can('team:manage')
  @NotInHelp()
  email(
    @Param('id', UUID) id: string,
    @Body({ schema: EmailLinkInputSchema }) body: EmailLinkInput,
  ): Promise<LinkEmailed> {
    return this.emails.send(id, body);
  }

  @Post('devices/:id/unlink')
  @HttpCode(200)
  @Can('team:manage')
  @NotInHelp()
  async unlink(@Param('id', UUID) id: string): Promise<Ok> {
    await this.team.unlink(id);
    return { ok: true };
  }

  @Patch(':id')
  @Can('team:manage')
  @NotInHelp()
  change(
    @Param('id', UUID) id: string,
    @Body({ schema: PersonInputSchema }) body: PersonInput,
  ): Promise<TeamPerson> {
    return this.team.change(id, body);
  }

  @Post(':id/pin')
  @Can('team:manage')
  @NotInHelp()
  newPin(@Param('id', UUID) id: string): Promise<FirstPin> {
    return this.team.newPin(id);
  }

  @Post(':id/off')
  @HttpCode(200)
  @Can('team:manage')
  @NotInHelp()
  turnOff(@Param('id', UUID) id: string): Promise<TeamPerson> {
    return this.team.turnOff(id);
  }

  @Post(':id/on')
  @HttpCode(200)
  @Can('team:manage')
  @NotInHelp()
  turnOn(@Param('id', UUID) id: string): Promise<FirstPin> {
    return this.team.turnOn(id);
  }
}
