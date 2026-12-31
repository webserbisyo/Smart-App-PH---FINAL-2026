import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiSetupController } from './ai-setup.controller.js';
import { AiSetupService } from './ai-setup.service.js';
import { GeminiReader, NoReader, SetupReader } from './reader.js';

@Module({
  controllers: [AiSetupController],
  providers: [
    AiSetupService,
    {
      provide: SetupReader,
      inject: [ConfigService],
      useFactory: (config: ConfigService): SetupReader => {
        const key = config.get<string>('GEMINI_API_KEY');
        const models = (config.get<string>('GEMINI_MODELS') ?? '').split(',').map((m) => m.trim());
        return key ? new GeminiReader(key, models.filter(Boolean)) : new NoReader();
      },
    },
  ],
})
export class AiSetupModule {}
