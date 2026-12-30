import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { AccountDeleteService } from './account-delete.service.js';
import { ReceiptController } from './receipt.controller.js';
import { ReceiptService } from './receipt.service.js';
import { SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';

@Module({
  imports: [MediaModule],
  controllers: [SettingsController, ReceiptController],
  providers: [SettingsService, AccountDeleteService, ReceiptService],
})
export class SettingsModule {}
