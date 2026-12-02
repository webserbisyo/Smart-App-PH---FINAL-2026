import { Body, Controller, HttpCode, Inject, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { TestPlanActionEnum, type AdminShopDetail } from '@smartapp/core';
import { z } from 'zod';
import { Can } from '../auth/decorators.js';
import { TestToolsService } from './test-tools.service.js';

const TestPlanBodySchema = z.object({ action: TestPlanActionEnum });
type TestPlanBody = z.infer<typeof TestPlanBodySchema>;

/** api.md "Super Admin › Test tools" (T140): staging and laptops only; the live API has no such route. */
@Controller('admin')
export class TestToolsController {
  constructor(@Inject(TestToolsService) private readonly tools: TestToolsService) {}

  @Post('shops/:id/test-plan')
  @Can('platform:admin')
  @HttpCode(200)
  testPlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: TestPlanBodySchema }) body: TestPlanBody,
  ): Promise<AdminShopDetail> {
    return this.tools.run({ shopId: id, action: body.action });
  }
}
