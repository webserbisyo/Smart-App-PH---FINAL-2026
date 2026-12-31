import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { CSRF_HEADER } from './auth/origin.guard.js';
import { HELP_SHOP_HEADER } from './auth/help-session.js';
import { IDEMPOTENCY_HEADER } from './auth/scope.interceptor.js';
import { bringsFiles, READ_BODY_BYTES } from './ai-setup/help-files.js';
import type { Request } from 'express';
import { corsOrigins, originAllowedFor } from './env.js';

/** Settings shared by main.ts and the tests, so tests run the app exactly as it ships. */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService);
  // Nest's own lines and every `new Logger(...)` go through pino too (T136).
  app.useLogger(app.get(Logger));
  const hops = config.getOrThrow<number>('TRUST_PROXY_HOPS');
  // Behind Railway's proxy the phone's address is in X-Forwarded-For; trust only that many hops.
  if (hops > 0) app.set('trust proxy', hops);
  // Set up with AI (T254) sends its files to be read, not kept: that one route takes more, from help mode only.
  app.useBodyParser('json', { limit: READ_BODY_BYTES, type: bringsFiles });
  // JSON only, 100 kB at most (photos go straight to Storage with a signed link, never through here).
  app.useBodyParser('json', { limit: '100kb' });
  const exact = new Set(corsOrigins(config.getOrThrow<string>('CORS_ORIGINS')));
  const shopDomain = config.get<string>('SHOP_DOMAIN');
  // The exact list, plus each shop's own address by pattern (X8), and that one only on the shop paths (S8).
  app.enableCors((req: Request, done) => {
    const origin = req.headers.origin;
    done(null, {
      origin:
        origin === undefined ||
        originAllowedFor(origin, req.originalUrl || req.url, exact, shopDomain),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: [
        'content-type',
        'authorization',
        CSRF_HEADER,
        HELP_SHOP_HEADER,
        IDEMPOTENCY_HEADER,
      ],
      maxAge: 600,
    });
  });
}
