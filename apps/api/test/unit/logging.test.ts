import 'reflect-metadata';
import { Writable } from 'node:stream';
import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { LoggerModule } from 'nestjs-pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { callerOf } from '../../src/auth/caller.js';
import { levelFor, pinoHttpOptions, requestProps, routeOf } from '../../src/common/logging.js';

const LineSchema = z.object({
  level: z.string(),
  message: z.string(),
  time: z.string(),
  service: z.literal('api'),
  env: z.literal('staging'),
  req: z.object({ id: z.string(), method: z.string() }),
  res: z.object({ statusCode: z.number() }),
  route: z.string().optional(),
  shopSlug: z.string().optional(),
  err: z.object({ type: z.string(), stack: z.string() }).optional(),
});

function incoming(url: string): IncomingMessage {
  const req = new IncomingMessage(new Socket());
  req.url = url;
  return req;
}

@Controller('s/:slug')
class ProbeController {
  @Get('o/:token')
  receipt(): { ok: true } {
    return { ok: true };
  }

  @Post('boom')
  @HttpCode(200)
  boom(): never {
    throw new Error('customer typed juan@example.com');
  }
}

describe('request logs (T136)', () => {
  const lines: string[] = [];
  let app: NestExpressApplication;

  beforeAll(async () => {
    const sink = new Writable({
      write(chunk: Buffer, _enc, done) {
        lines.push(...chunk.toString().split('\n').filter(Boolean));
        done();
      },
    });
    const moduleRef = await Test.createTestingModule({
      imports: [LoggerModule.forRoot({ pinoHttp: [pinoHttpOptions('staging', 'info'), sink] })],
      controllers: [ProbeController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const parsed = () => lines.map((line) => LineSchema.parse(JSON.parse(line)));

  it('writes one JSON line Railway reads, with the route pattern and never the token, cookie or query', async () => {
    lines.length = 0;
    const res = await request(app.getHttpServer())
      .get('/s/kanto-smash/o/SECRET-RECEIPT-TOKEN-123?email=juan@example.com')
      .set('cookie', 'sa_owner_at=very-secret-cookie')
      .set('authorization', 'Bearer very-secret-token')
      .set('x-request-id', 'railway-req-12345')
      .expect(200);
    expect(res.headers['x-request-id']).toBe('railway-req-12345');
    const [line, ...rest] = parsed();
    expect(rest).toEqual([]);
    expect(line).toMatchObject({
      level: 'info',
      message: 'GET /s/:slug/o/:token 200',
      route: '/s/:slug/o/:token',
      shopSlug: 'kanto-smash',
      req: { id: 'railway-req-12345', method: 'GET' },
      res: { statusCode: 200 },
    });
    const raw = lines.join('\n');
    for (const secret of [
      'SECRET-RECEIPT',
      'very-secret',
      'juan@example.com',
      'cookie',
      'Bearer',
    ]) {
      expect(raw).not.toContain(secret);
    }
  });

  it('a request id from outside must be a short safe word, else a new one is made', async () => {
    lines.length = 0;
    const res = await request(app.getHttpServer())
      .get('/s/kanto-smash/o/abc')
      .set('x-request-id', 'bad id with spaces and "quotes"')
      .expect(200);
    const id = res.headers['x-request-id'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(parsed()[0]?.req.id).toBe(id);
  });

  it('a server fault logs as error with the stack but never the error message', async () => {
    lines.length = 0;
    await request(app.getHttpServer()).post('/s/kanto-smash/boom').expect(500);
    const errorLine = parsed().find((l) => l.level === 'error');
    expect(errorLine?.message).toBe('POST /s/:slug/boom 500');
    expect(lines.join('\n')).not.toContain('juan@example.com');
  });

  it('an unmatched address hides long ids and tokens', () => {
    const req = incoming('/s/kape-juan/o/0123456789abcdefTOKEN?x=1');
    expect(routeOf(req)).toBe('/s/kape-juan/o/:id');
  });

  it("adds the caller's shop and user ids, never their email", () => {
    const req = incoming('/owner/orders');
    const caller = callerOf(req);
    caller.user = { id: 'user-1', email: 'owner@example.com', fullName: 'Ana', isAdmin: false };
    caller.shop = { id: 'shop-1', role: 'owner' };
    expect(requestProps(req)).toEqual({ shopId: 'shop-1', userId: 'user-1' });
  });

  it('server faults are errors and rate limits warnings', () => {
    expect(levelFor(500, undefined)).toBe('error');
    expect(levelFor(200, new Error('x'))).toBe('error');
    expect(levelFor(429, undefined)).toBe('warn');
    expect(levelFor(404, undefined)).toBe('info');
  });
});
