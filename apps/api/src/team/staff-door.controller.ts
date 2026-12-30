import { Body, Controller, Get, HttpCode, Inject, Logger, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  OpenLinkInputSchema,
  PinInputSchema,
  StaffLoginInputSchema,
  teamCodeOf,
  type OpenLinkInput,
  type PinInput,
  type StaffDoor,
  type StaffLoginInput,
} from '@smartapp/core';
import type { Request, Response } from 'express';
import { AUTH_PROVIDER, type AuthProvider } from '../auth/auth-provider.js';
import { NoTransaction, Public } from '../auth/decorators.js';
import { parseStaffCard } from '../auth/session-cookies.js';
import { SessionService } from '../auth/session.service.js';
import { StaffDoors, type OpenedLogin, type TeamBrowser } from './staff-door.service.js';

// Browsers keep a cookie for at most 400 days; it is renewed each time the device opens the door.
export const DEVICE_COOKIE_MS = 400 * 24 * 60 * 60 * 1000;

// Behind one shop's address several people log in at the start of a shift.
export const PIN_LIMIT = { default: { limit: 30, ttl: 60_000 } };
const LINK_LIMIT = { default: { limit: 10, ttl: 60_000 } };

/**
 * The staff login on the shop's own devices (api.md "Staff login"). Public: nobody is logged in yet; the device's
 * cookie says which shop, and the owner put it there.
 */
@Controller('staff')
@Public()
@NoTransaction()
export class StaffDoorController {
  private readonly logger = new Logger('StaffDoor');

  constructor(
    @Inject(StaffDoors) private readonly doors: StaffDoors,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
  ) {}

  @Get('door')
  async door(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<StaffDoor> {
    const browser = this.browser(req);
    const door = await this.doors.door(browser);
    if (browser.device && door.state === 'none') this.sessions.endStaff(res, 'device');
    if (browser.device && door.state !== 'none') {
      this.sessions.startStaff(res, 'device', browser.device, DEVICE_COOKIE_MS);
    }
    if (browser.staff && door.state !== 'in' && door.state !== 'setup') {
      this.sessions.endStaff(res, 'staff');
    }
    return door;
  }

  @Post('login')
  @HttpCode(200)
  @Throttle(PIN_LIMIT)
  async login(
    @Body({ schema: StaffLoginInputSchema }) body: StaffLoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StaffDoor> {
    return this.open(res, await this.doors.login(this.sessions.staffCard(req, 'device'), body));
  }

  @Post('pin')
  @HttpCode(200)
  @Throttle(PIN_LIMIT)
  async pin(
    @Body({ schema: PinInputSchema }) body: PinInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StaffDoor> {
    return this.open(res, await this.doors.setPin(this.browser(req), body.pin));
  }

  /** Lock, or Switch person. On the team's device the owner's email login ends here too. */
  @Post('lock')
  @HttpCode(200)
  async lock(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<StaffDoor> {
    const door = await this.doors.lock(this.browser(req));
    this.sessions.endStaff(res, 'staff');
    if (door.state === 'none') this.sessions.endStaff(res, 'device');
    else await this.logOutOwner(req, res);
    return door;
  }

  /** The owner's link or QR, once. An owner logged in on this browser is logged out: it is the team's now. */
  @Post('link')
  @HttpCode(200)
  @Throttle(LINK_LIMIT)
  async link(
    @Body({ schema: OpenLinkInputSchema }) body: OpenLinkInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StaffDoor> {
    // The whole link, or the short team code typed in the app (T255).
    const teamCode = teamCodeOf(body.code);
    const { door, card } = teamCode
      ? await this.doors.openCode(teamCode)
      : await this.doors.openLink(parseStaffCard(body.code));
    this.sessions.startStaff(res, 'device', card, DEVICE_COOKIE_MS);
    this.sessions.endStaff(res, 'staff');
    await this.logOutOwner(req, res);
    return door;
  }

  private browser(req: Request): TeamBrowser {
    return {
      device: this.sessions.staffCard(req, 'device'),
      staff: this.sessions.staffCard(req, 'staff'),
    };
  }

  private open(res: Response, { door, card, maxAgeMs }: OpenedLogin): StaffDoor {
    this.sessions.startStaff(res, 'staff', card, maxAgeMs);
    return door;
  }

  private async logOutOwner(req: Request, res: Response): Promise<void> {
    const token = this.sessions.accessToken(req);
    this.sessions.end(res);
    if (!token) return;
    // The cookies are gone either way; the login also ends at Supabase when it answers.
    await this.auth
      .signOut(token, 'local')
      .catch(() => this.logger.warn('An owner login was not ended at the auth server'));
  }
}
