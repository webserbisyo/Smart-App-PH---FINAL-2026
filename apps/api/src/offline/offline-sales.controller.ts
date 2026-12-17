import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  OfflineSaleUploadSchema,
  type OfflineSaleUpload,
  type OfflineUploadAnswer,
} from '@smartapp/core';
import { Can, CurrentUser, NotInHelp } from '../auth/decorators.js';
import type { CallerUser } from '../auth/caller.js';
import { OfflineSalesService } from './offline-sales.service.js';

/**
 * A phone back online sends its sales one at a time, oldest first (6.4). A few days of sales can be a few
 * hundred, so the limit is higher than the default, and the phone waits as Retry-After says (A17).
 */
const UPLOAD_LIMIT = { default: { limit: 240, ttl: 60_000 } };

/** api.md "Offline New order": one offline sale per call (T178). */
@Controller('owner/orders')
export class OfflineSalesController {
  constructor(@Inject(OfflineSalesService) private readonly sales: OfflineSalesService) {}

  // Help mode never sends a phone's sales (decision 17A).
  @Post('offline')
  @HttpCode(200)
  @Can('orders:manage')
  @NotInHelp()
  @Throttle(UPLOAD_LIMIT)
  upload(
    @CurrentUser() user: CallerUser,
    @Body({ schema: OfflineSaleUploadSchema }) body: OfflineSaleUpload,
  ): Promise<OfflineUploadAnswer> {
    return this.sales.upload(user.id, body);
  }
}
