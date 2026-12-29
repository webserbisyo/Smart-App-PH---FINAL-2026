import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Options } from 'pino-http';
import { callerOf } from '../auth/caller.js';
import type { ApiEnv, LogLevel } from '../env.js';

// Request logs (pino, decision T136). One line per request with its id, method, route pattern, status, time,
// and the caller's shop and user ids. Never a body, a query string, a header, a cookie or a receipt token
// (rule 12): the route is the pattern (`/s/:slug/o/:token`), not the address that was called.

/** Railway's own request id, a load balancer's or one we make; only a short safe word is taken from outside. */
export const REQUEST_ID_HEADER = 'x-request-id';
const SAFE_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Fields that must never reach a log line, wherever someone puts them. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-server-read"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.code',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.email',
  '*.phone',
] as const;

function headerWord(req: IncomingMessage, name: string): string | null {
  const value = req.headers[name];
  const word = Array.isArray(value) ? value[0] : value;
  return typeof word === 'string' && SAFE_ID.test(word) ? word : null;
}

/** The request's id: Railway's or the caller's when it is a safe word, else a new one. Sent back too. */
export function requestId(req: IncomingMessage, res: ServerResponse): string {
  const id =
    headerWord(req, REQUEST_ID_HEADER) ?? headerWord(req, 'x-railway-request-id') ?? randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

/**
 * The route pattern Express matched (`/owner/orders/:id`), or the bare path with every long id or token
 * replaced when nothing matched, so a mistyped receipt link still never shows its token.
 */
export function routeOf(req: IncomingMessage): string {
  const base = Reflect.get(req, 'baseUrl');
  const route: unknown = Reflect.get(req, 'route');
  if (isRecord(route) && typeof route['path'] === 'string') {
    return `${typeof base === 'string' ? base : ''}${route['path']}`;
  }
  const path = (req.url ?? '').split('?')[0] ?? '';
  return path
    .split('/')
    .map((part) => (part.length > 12 || /\d{4,}/.test(part) ? ':id' : part))
    .join('/')
    .slice(0, 120);
}

/** The shop's link on storefront routes (`/s/kanto-smash/...`): public, and what a shop's problem is found by. */
export function slugOf(req: IncomingMessage): string | null {
  const match = /^\/s\/([a-z0-9-]{1,40})(?:\/|$)/.exec(req.url ?? '');
  return match?.[1] ?? null;
}

/** What each finished request adds: the route, and who called for which shop (ids only). */
export function requestProps(req: IncomingMessage): Record<string, string> {
  const props: Record<string, string> = {};
  const caller = callerOf(req);
  if (caller.shop) props['shopId'] = caller.shop.id;
  if (caller.user) props['userId'] = caller.user.id;
  if (caller.staff) props['staffId'] = caller.staff.id;
  const slug = slugOf(req);
  if (slug) props['shopSlug'] = slug;
  if (Reflect.get(req, 'route') !== undefined) props['route'] = routeOf(req);
  return props;
}

/** Server faults are errors, refused calls and rate limits warnings, the rest info. */
export function levelFor(statusCode: number, err: unknown): 'error' | 'warn' | 'info' {
  if (err || statusCode >= 500) return 'error';
  if (statusCode === 429) return 'warn';
  return 'info';
}

/** Railway checks /health every few seconds; those lines would bury the real ones. */
function ignored(req: IncomingMessage): boolean {
  return req.method === 'GET' && (req.url ?? '').startsWith('/health');
}

/**
 * The pino-http options for this API. JSON with `level` as a word and `message` as the text (what Railway
 * reads, docs.railway.com/guides/structured-logging-production) on staging and production; pino-pretty on a
 * laptop. Tests run `silent`.
 */
export function pinoHttpOptions(appEnv: ApiEnv, level: LogLevel): Options {
  const pretty = appEnv === 'development' && level !== 'silent';
  return {
    level,
    messageKey: 'message',
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
    base: { service: 'api', env: appEnv },
    redact: { paths: [...REDACT_PATHS], censor: '[hidden]' },
    genReqId: requestId,
    customProps: requestProps,
    customLogLevel: (_req, res, err) => levelFor(res.statusCode, err),
    customSuccessMessage: (req, res) => `${req.method ?? ''} ${routeOf(req)} ${res.statusCode}`,
    customErrorMessage: (req, res) => `${req.method ?? ''} ${routeOf(req)} ${res.statusCode}`,
    autoLogging: { ignore: ignored },
    serializers: {
      // Only what finds a request again: never headers, the address, the query or the body.
      req: (req: { id?: unknown; method?: unknown }) => ({ id: req.id, method: req.method }),
      res: (res: { statusCode?: unknown }) => ({ statusCode: res.statusCode }),
      // The error's kind and where it was thrown; never its message, which can carry what someone typed.
      err: (err: unknown) => {
        // pino-http hands over its own copy, with the thrown error as `raw`.
        const raw: unknown = isRecord(err) && 'raw' in err ? err['raw'] : err;
        return raw instanceof Error
          ? { type: raw.name, stack: (raw.stack ?? '').split('\n').slice(1, 8).join('\n') }
          : { type: typeof raw, stack: '' };
      },
    },
    ...(pretty
      ? {
          transport: {
            target: 'pino-pretty',
            options: {
              messageKey: 'message',
              singleLine: true,
              ignore: 'pid,hostname,service,env',
            },
          },
        }
      : { formatters: { level: (label: string) => ({ level: label }) } }),
  };
}
