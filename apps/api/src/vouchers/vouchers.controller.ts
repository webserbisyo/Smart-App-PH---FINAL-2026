import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import {
  VoucherInputSchema,
  type MemberVoucher,
  type OwnerVouchers,
  type VoucherInput,
} from '@smartapp/core';
import { z } from 'zod';
import { Can, NeedsPro } from '../auth/decorators.js';
import { VoucherPicks } from '../orders/voucher-picks.js';
import { VouchersService } from './vouchers.service.js';

const TurnBodySchema = z.object({ on: z.boolean() }).strict();
type TurnBody = z.infer<typeof TurnBodySchema>;

/**
 * Members › Vouchers (api.md "Vouchers"), part of Pro. The counter picks from the ones that are on, without the sums; only the owner makes or stops one. A shop that leaves Pro makes no new ones, and the ones its customers already have keep working until they end.
 */
@Controller('owner/vouchers')
@NeedsPro()
@Can('members:manage')
export class VouchersController {
  constructor(
    @Inject(VouchersService) private readonly vouchers: VouchersService,
    @Inject(VoucherPicks) private readonly picks: VoucherPicks,
  ) {}

  @Get('ready')
  @Can('orders:sell')
  ready(): Promise<MemberVoucher[]> {
    return this.picks.forCounter();
  }

  @Get()
  list(): Promise<OwnerVouchers> {
    return this.vouchers.list();
  }

  @Post()
  @HttpCode(200)
  create(@Body({ schema: VoucherInputSchema }) body: VoucherInput): Promise<OwnerVouchers> {
    return this.vouchers.create(body);
  }

  @Put(':id')
  change(
    @Param('id') id: string,
    @Body({ schema: VoucherInputSchema }) body: VoucherInput,
  ): Promise<OwnerVouchers> {
    return this.vouchers.change(id, body);
  }

  @Post(':id/turn')
  @HttpCode(200)
  turn(
    @Param('id') id: string,
    @Body({ schema: TurnBodySchema }) body: TurnBody,
  ): Promise<OwnerVouchers> {
    return this.vouchers.turn(id, body.on);
  }

  @Delete(':id')
  remove(@Param('id') id: string): Promise<OwnerVouchers> {
    return this.vouchers.remove(id);
  }
}
