import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ActivityGroupEnum, type ActivityPage, type ActivityToday } from '@smartapp/core';
import { z } from 'zod';
import { Can, NeedsPro } from '../auth/decorators.js';
import { ActivityReader } from './activity-reader.js';

const PageQuerySchema = z.object({
  group: ActivityGroupEnum.default('all'),
  cursor: z.string().max(300).optional(),
});
type PageQuery = z.infer<typeof PageQuerySchema>;

/** Who did what in the shop (api.md "Activity"), part of Pro. Nothing here can be changed or deleted. */
@Controller('owner/activity')
@NeedsPro()
export class ActivityController {
  constructor(@Inject(ActivityReader) private readonly reader: ActivityReader) {}

  @Get()
  @Can('sales:view')
  page(@Query({ schema: PageQuerySchema }) query: PageQuery): Promise<ActivityPage> {
    return this.reader.page(query.group, query.cursor ?? null);
  }

  @Get('today')
  @Can('sales:view')
  today(): Promise<ActivityToday> {
    return this.reader.today();
  }
}
