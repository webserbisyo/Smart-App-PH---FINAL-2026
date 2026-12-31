import { Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ReadSetupInputSchema, type AiReading, type ReadSetupInput } from '@smartapp/core';
import type { Request } from 'express';
import { Can, NoTransaction } from '../auth/decorators.js';
import { AiSetupService } from './ai-setup.service.js';

const READ_LIMIT = { default: { limit: 6, ttl: 60_000 } };

/**
 * api.md "Set up with AI" (T254). Reading takes up to a minute, so no transaction is held open for it: the
 * service checks the founder and the help session itself, in a short one.
 */
@Controller('owner/ai-setup')
export class AiSetupController {
  constructor(@Inject(AiSetupService) private readonly setup: AiSetupService) {}

  @Post('read')
  @Can('platform:admin')
  @NoTransaction()
  @Throttle(READ_LIMIT)
  @HttpCode(200)
  read(
    @Req() request: Request,
    @Body({ schema: ReadSetupInputSchema }) body: ReadSetupInput,
  ): Promise<AiReading> {
    return this.setup.read(request, body);
  }
}
