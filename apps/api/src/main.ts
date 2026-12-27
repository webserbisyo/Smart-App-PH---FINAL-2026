import 'reflect-metadata';
import { setTimeout as sleep } from 'node:timers/promises';
import helmet from 'helmet';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Pool } from 'pg';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { PG_POOL } from './db/db.service.js';
import { LATEST_MIGRATION } from './db/generated/latest-migration.js';
import { migrationState, waitForMigration } from './db/migration-check.js';

// 4 minutes in all: inside Railway's 5-minute health check, so the log says why before the deploy fails.
const MIGRATION_TRIES = 25;
const MIGRATION_PAUSE_MS = 10_000;

/** False when this build needs a migration the database does not have (T224). A laptop only gets a warning. */
async function databaseReady(app: NestExpressApplication): Promise<boolean> {
  const logger = new Logger('Migrations');
  const pool = app.get<Pool>(PG_POOL);
  const laptop = app.get(ConfigService).getOrThrow<string>('APP_ENV') === 'development';
  const state = await waitForMigration(
    () => migrationState(pool),
    async () => {
      logger.warn(`Waiting for migration ${LATEST_MIGRATION} (docs/launch.md G2, step 3)`);
      await sleep(MIGRATION_PAUSE_MS);
    },
    laptop ? 1 : MIGRATION_TRIES,
  );
  if (state === 'behind') {
    logger.error(`This version needs migration ${LATEST_MIGRATION}, and the database lacks it.`);
    return laptop;
  }
  if (state === 'unknown') logger.warn('Could not read the list of migrations. Starting anyway.');
  return true;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  configureApp(app);
  if (!(await databaseReady(app))) {
    // Not started: Railway keeps the version that is running now.
    await app.close();
    process.exit(1);
  }
  app.use(helmet());
  // Railway sends SIGTERM on each deploy: stop taking requests, finish the ones in flight, close the pool.
  app.enableShutdownHooks();
  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'), '0.0.0.0');
}

void bootstrap();
