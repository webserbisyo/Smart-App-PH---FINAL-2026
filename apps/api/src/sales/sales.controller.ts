import { Body, Controller, Get, HttpCode, Inject, Post, Put, Query } from '@nestjs/common';
import {
  IsoDateSchema,
  SalesExportInputSchema,
  SaveCostsInputSchema,
  SaveGoalInputSchema,
  type ItemCost,
  type SalesData,
  type SalesExport,
  type SalesExportInput,
  type SalesWeek,
  type SaveCostsInput,
  type SaveGoalInput,
} from '@smartapp/core';
import { z } from 'zod';
import { Can, NeedsPro, NotInHelp } from '../auth/decorators.js';
import { SalesExportService } from './sales-export.service.js';
import { SalesReader } from './sales-reader.js';
import { SalesService } from './sales.service.js';

const DatesQuerySchema = z.object({ from: IsoDateSchema, to: IsoDateSchema });
type DatesQuery = z.infer<typeof DatesQuerySchema>;

/** The Sales page (api.md "Sales"), part of Pro. Costs, the goal and the Excel file are the owner's alone. */
@Controller('owner/sales')
@NeedsPro()
export class SalesController {
  constructor(
    @Inject(SalesReader) private readonly reader: SalesReader,
    @Inject(SalesService) private readonly sales: SalesService,
    @Inject(SalesExportService) private readonly exports: SalesExportService,
  ) {}

  @Get()
  @Can('sales:view')
  getSales(@Query({ schema: DatesQuerySchema }) query: DatesQuery): Promise<SalesData> {
    return this.reader.page(query);
  }

  @Get('week')
  @Can('sales:view')
  getWeek(): Promise<SalesWeek> {
    return this.reader.week();
  }

  @Put('goal')
  @Can('settings:manage')
  saveGoal(@Body({ schema: SaveGoalInputSchema }) body: SaveGoalInput): Promise<SalesWeek> {
    return this.sales.saveGoal(body.goal);
  }

  @Get('costs')
  @Can('menu:manage')
  getCosts(): Promise<ItemCost[]> {
    return this.sales.costs();
  }

  @Put('costs')
  @Can('menu:manage')
  saveCosts(@Body({ schema: SaveCostsInputSchema }) body: SaveCostsInput): Promise<ItemCost[]> {
    return this.sales.saveCosts(body);
  }

  @Post('export')
  @HttpCode(200)
  @Can('files:manage')
  @NotInHelp()
  makeFile(@Body({ schema: SalesExportInputSchema }) body: SalesExportInput): Promise<SalesExport> {
    return this.exports.make(body);
  }
}
