import { Module } from '@nestjs/common';
import { PlatformModule } from './platform.module.js';
import { TestToolsController } from './test-tools.controller.js';
import { TestToolsService } from './test-tools.service.js';

/** Billing Test tools (T140). Loaded by AppModule only when APP_ENV is development or staging. */
@Module({
  imports: [PlatformModule],
  controllers: [TestToolsController],
  providers: [TestToolsService],
})
export class TestToolsModule {}
