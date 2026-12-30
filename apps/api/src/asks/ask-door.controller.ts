import { Body, Controller, HttpCode, Inject, Param, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PinYesInputSchema, type Ask, type PinYesInput } from '@smartapp/core';
import type { Request } from 'express';
import { NoTransaction, Public } from '../auth/decorators.js';
import { SessionService } from '../auth/session.service.js';
import { PIN_LIMIT } from '../team/staff-door.controller.js';
import { AskDoor } from './ask-door.service.js';

/**
 * A manager or the owner beside the cashier types their PIN on the cashier's device (T230). Public like the staff
 * login: the PIN is checked in transactions of its own, so a wrong try is counted even though nothing else happens.
 * The device's and the cashier's cookies say which shop and whose question it is.
 */
@Controller('staff')
@Public()
@NoTransaction()
export class AskDoorController {
  constructor(
    @Inject(AskDoor) private readonly door: AskDoor,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  @Post('asks/:id/yes')
  @HttpCode(200)
  @Throttle(PIN_LIMIT)
  yes(
    @Param('id') id: string,
    @Body({ schema: PinYesInputSchema }) body: PinYesInput,
    @Req() req: Request,
  ): Promise<Ask> {
    return this.door.yes(
      {
        device: this.sessions.staffCard(req, 'device'),
        staff: this.sessions.staffCard(req, 'staff'),
      },
      id,
      body,
    );
  }
}
