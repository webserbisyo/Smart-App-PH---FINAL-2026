import { Body, Controller, Get, Inject, Put } from '@nestjs/common';
import {
  SaveReceiptInputSchema,
  type ReceiptSettings,
  type SaveReceiptInput,
} from '@smartapp/core';
import { Can, NeedsPro } from '../auth/decorators.js';
import { ReceiptService } from './receipt.service.js';

/** The shop's printed receipt (api.md "Receipt"), part of Pro. Who sells reads it to print; the owner changes it. */
@Controller('owner/receipt')
@NeedsPro()
export class ReceiptController {
  constructor(@Inject(ReceiptService) private readonly receipt: ReceiptService) {}

  @Get()
  @Can('orders:sell')
  getReceipt(): Promise<ReceiptSettings> {
    return this.receipt.get();
  }

  @Put()
  @Can('settings:manage')
  saveReceipt(
    @Body({ schema: SaveReceiptInputSchema }) body: SaveReceiptInput,
  ): Promise<ReceiptSettings> {
    return this.receipt.save(body);
  }
}
