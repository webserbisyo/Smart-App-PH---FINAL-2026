import { Module } from '@nestjs/common';
import { ConditionalModule, ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { ActivityModule } from './activity/activity.module.js';
import { AiSetupModule } from './ai-setup/ai-setup.module.js';
import { AsksModule } from './asks/asks.module.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthModule } from './auth/auth.module.js';
import { BoardModule } from './board/board.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { OriginGuard } from './auth/origin.guard.js';
import { ScopeInterceptor } from './auth/scope.interceptor.js';
import { serverReadSkip } from './auth/server-read.js';
import { pinoHttpOptions } from './common/logging.js';
import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';
import { createStandardSchemaValidationPipe } from './common/pipes/validation.pipe.js';
import { DbModule } from './db/db.module.js';
import { VouchersModule } from './vouchers/vouchers.module.js';
import { DrawersModule } from './drawers/drawers.module.js';
import { StockModule } from './stock/stock.module.js';
import { SalesModule } from './sales/sales.module.js';
import { EditorModule } from './editor/editor.module.js';
import { validateEnv, type ApiEnv, type LogLevel } from './env.js';
import { HealthModule } from './health/health.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { HomeModule } from './home/home.module.js';
import { SamplesModule } from './samples/samples.module.js';
import { MembersModule } from './members/members.module.js';
import { MediaModule } from './media/media.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { OfflineModule } from './offline/offline.module.js';
import { PlatformModule } from './platform/platform.module.js';
import { TestToolsModule } from './platform/test-tools.module.js';
import { testToolsAllowed } from './platform/test-tools-env.js';
import { PublicModule } from './public/public.module.js';
import { PushModule } from './push/push.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { ShopModule } from './shop/shop.module.js';
import { StorefrontCacheModule } from './public/pages-cache.module.js';
import { TeamModule } from './team/team.module.js';

// Guards run in this order: our Origin and header check (CSRF), the rate limit, then who is calling.
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // One log line per request (T136): JSON on Railway, readable on a laptop, no customer data (rule 12).
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: pinoHttpOptions(
          config.getOrThrow<ApiEnv>('APP_ENV'),
          config.getOrThrow<LogLevel>('LOG_LEVEL'),
        ),
      }),
    }),
    // 120 calls a minute per address by default; sign-in and sign-up routes set stricter limits. The
    // storefront's server reads carry the shared secret and skip it (launch phase 5).
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
        skipIf: serverReadSkip(config.get<string>('SERVER_READ_SECRET')),
      }),
    }),
    DbModule,
    JobsModule,
    StorefrontCacheModule,
    AuthModule,
    ActivityModule,
    PushModule,
    HealthModule,
    ShopModule,
    TeamModule,
    MediaModule,
    SettingsModule,
    EditorModule,
    CatalogModule,
    AiSetupModule,
    OrdersModule,
    AsksModule,
    DrawersModule,
    VouchersModule,
    StockModule,
    SalesModule,
    BoardModule,
    OfflineModule,
    PublicModule,
    MembersModule,
    HomeModule,
    SamplesModule,
    PlatformModule,
    // Billing Test tools (T140): only on a laptop or staging; the live API never has the route.
    ConditionalModule.registerWhen(TestToolsModule, (env) => testToolsAllowed(env.APP_ENV)),
  ],
  providers: [
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: ScopeInterceptor },
    { provide: APP_PIPE, useFactory: createStandardSchemaValidationPipe },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
