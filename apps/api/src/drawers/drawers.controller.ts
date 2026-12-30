import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import {
  CountDrawerInputSchema,
  DrawerMoveInputSchema,
  OpenDrawerInputSchema,
  type CountDrawerInput,
  type CountedDrawer,
  type DrawerDetail,
  type DrawerMoveInput,
  type DrawersPage,
  type MyDrawer,
  type OpenDrawerInput,
} from '@smartapp/core';
import { z } from 'zod';
import { Can, NeedsPro, NotInHelp } from '../auth/decorators.js';
import { notFound } from '../common/api-failure.js';
import { uuidOrNull } from '../orders/order-book.js';
import { DrawerReader } from './drawer-reader.js';
import { DrawersService } from './drawers.service.js';

const PageQuerySchema = z.object({ cursor: z.string().max(300).optional() });
type PageQuery = z.infer<typeof PageQuerySchema>;

/**
 * The cash drawer (api.md "Cash drawer"), part of Pro. Our support reads the drawers in help mode, but never counts one
 * or moves cash: only somebody at the counter can.
 */
@Controller('owner')
@NeedsPro()
export class DrawersController {
  constructor(
    @Inject(DrawersService) private readonly drawers: DrawersService,
    @Inject(DrawerReader) private readonly reader: DrawerReader,
  ) {}

  @Get('drawer')
  @Can('drawer:work')
  @NotInHelp()
  getMine(): Promise<MyDrawer> {
    return this.reader.mine();
  }

  @Post('drawer')
  @HttpCode(200)
  @Can('drawer:work')
  @NotInHelp()
  open(@Body({ schema: OpenDrawerInputSchema }) body: OpenDrawerInput): Promise<MyDrawer> {
    return this.drawers.open(body.opening);
  }

  @Post('drawers/:id/count')
  @HttpCode(200)
  @Can('drawer:work')
  @NotInHelp()
  count(
    @Param('id') id: string,
    @Body({ schema: CountDrawerInputSchema }) body: CountDrawerInput,
  ): Promise<CountedDrawer> {
    return this.drawers.count(id, body);
  }

  @Post('drawers/:id/moves')
  @HttpCode(200)
  @Can('drawer:work')
  @NotInHelp()
  move(
    @Param('id') id: string,
    @Body({ schema: DrawerMoveInputSchema }) body: DrawerMoveInput,
  ): Promise<MyDrawer> {
    return this.drawers.move(id, body);
  }

  @Get('drawers')
  @Can('sales:view')
  list(@Query({ schema: PageQuerySchema }) query: PageQuery): Promise<DrawersPage> {
    return this.reader.page(query.cursor ?? null);
  }

  @Get('drawers/:id')
  @Can('sales:view')
  async getOne(@Param('id') id: string): Promise<DrawerDetail> {
    const uuid = uuidOrNull(id);
    if (!uuid) throw notFound();
    return this.reader.detail(uuid);
  }

  @Post('drawers/:id/looked')
  @HttpCode(200)
  @Can('sales:view')
  @NotInHelp()
  looked(@Param('id') id: string): Promise<DrawerDetail> {
    return this.drawers.looked(id);
  }

  /** Closed without a count: a drawer somebody forgot. */
  @Post('drawers/:id/skip')
  @HttpCode(200)
  @Can('sales:view')
  @NotInHelp()
  skip(@Param('id') id: string): Promise<DrawerDetail> {
    return this.drawers.skip(id);
  }
}
