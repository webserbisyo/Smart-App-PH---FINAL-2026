import { readFileSync } from 'node:fs';
import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import { isLocalDatabase, type ApiEnv } from '../env.js';
import { Db, DRIZZLE, PG_POOL, type Database } from './db.service.js';
import * as schema from './generated/schema.js';

function poolConfig(config: ConfigService): PoolConfig {
  const url = config.getOrThrow<string>('DATABASE_URL');
  const ca = config.get<string>('DATABASE_CA_CERT');
  // TLS is set below; an sslmode in the URL would override it (pg reads the URL last), so it is dropped.
  const parsed = new URL(url);
  parsed.searchParams.delete('sslmode');
  return {
    connectionString: parsed.toString(),
    max: config.getOrThrow<number>('DB_POOL_MAX'),
    // Fail fast instead of hanging a request when the pooler is unreachable.
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    // Statement time limits are set per transaction in Db.run: the transaction pooler does not pass
    // session settings from the connection's start-up through to Postgres.
    ssl: sslConfig(url, ca, config.getOrThrow<ApiEnv>('APP_ENV')),
  };
}

/**
 * TLS everywhere but this machine, and the server is always verified with Supabase's certificate (T160, M2).
 * Only a laptop in development may reach a remote database without it, and it says so.
 */
export function sslConfig(url: string, ca: string | undefined, appEnv: ApiEnv): PoolConfig['ssl'] {
  if (isLocalDatabase(url)) return false;
  if (ca) return { ca: ca.includes('BEGIN CERTIFICATE') ? ca : readFileSync(ca, 'utf8') };
  if (appEnv !== 'development') {
    throw new Error('DATABASE_CA_CERT is needed outside development');
  }
  new Logger('Db').warn(
    'No DATABASE_CA_CERT: the database is encrypted but not verified (laptop only)',
  );
  return { rejectUnauthorized: false };
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Pool => {
        const pool = new Pool(poolConfig(config));
        // An idle client that dies (pooler restart) must not crash the process.
        pool.on('error', (error) => {
          new Logger('Db').warn(`Idle database connection closed: ${error.name}`);
        });
        return pool;
      },
    },
    {
      provide: DRIZZLE,
      inject: [PG_POOL],
      useFactory: (pool: Pool): Database => drizzle({ client: pool, schema }),
    },
    Db,
  ],
  exports: [Db, PG_POOL],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  // Runs after Nest stopped taking requests (enableShutdownHooks), so in-flight queries finish first.
  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
