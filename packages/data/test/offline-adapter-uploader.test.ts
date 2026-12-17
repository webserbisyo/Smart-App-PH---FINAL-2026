import { describe, expect, it } from 'vitest';
import type { OfflineUploadAnswer } from '@smartapp/core';
import { ApiRequestError } from '../src/api-client';
import { adapterUploader, buildOfflineSale, outcomeOfError } from '../src/offline';
import { DEVICE, key, nodeHasher, packFor, shopAndLines, walkIn } from './offline-helpers';

const at = new Date('2026-10-27T03:00:00.000Z');
const USER = '22222222-2222-4222-8222-222222222222';

function apiError(status: number, code: ConstructorParameters<typeof ApiRequestError>[0]['code']) {
  return new ApiRequestError({ status, code, message: 'x' });
}

async function sale() {
  const { shop, lines } = await shopAndLines('kanto-smash', at);
  const built = await buildOfflineSale(
    packFor(shop, at),
    DEVICE,
    {
      clientKey: key(),
      userId: USER,
      seq: 1,
      createdAt: at,
      serverOffsetMs: 0,
      payload: walkIn(lines),
    },
    nodeHasher,
  );
  if (!built.ok) throw new Error(built.problem);
  return built.sale;
}

describe('offline uploader over the data adapter (T180)', () => {
  it('turns each failure into the outcome the engine acts on', () => {
    expect(outcomeOfError(apiError(0, 'offline'))).toEqual({ kind: 'network' });
    expect(outcomeOfError(apiError(401, 'not_signed_in'))).toEqual({ kind: 'signed_out' });
    expect(outcomeOfError(apiError(429, 'rate_limited'))).toEqual({
      kind: 'rate_limited',
      retryAfterMs: null,
    });
    expect(outcomeOfError(apiError(503, 'unknown'))).toEqual({ kind: 'server_error' });
    expect(outcomeOfError(apiError(408, 'unknown'))).toEqual({ kind: 'server_error' });
    expect(outcomeOfError(apiError(403, 'device_revoked'))).toEqual({
      kind: 'refused',
      code: 'device_revoked',
    });
    // Anything that isn't an answer from the API is treated as a server hiccup: the sale waits and goes again.
    expect(outcomeOfError(new Error('boom'))).toEqual({ kind: 'server_error' });
  });

  it('sends the upload body without the phone-only fields and returns the answer', async () => {
    const record = await sale();
    const answer: OfflineUploadAnswer = {
      orderId: '11111111-1111-4111-8111-111111111111',
      orderNo: 7,
      token: 'tok-12345678',
      flags: [],
      replayed: false,
    };
    let body: unknown = null;
    const upload = adapterUploader(async (sent) => {
      body = sent;
      return answer;
    });
    const out = await upload(record, new AbortController().signal);
    expect(out).toEqual({ kind: 'ok', answer });
    expect(body).not.toHaveProperty('state');
    expect(body).not.toHaveProperty('attempts');
    expect(body).toHaveProperty('payloadHash', record.payloadHash);
  });

  it('never throws: a refusal or a deadline comes back as an outcome', async () => {
    const record = await sale();
    const refused = adapterUploader(() => Promise.reject(apiError(422, 'invalid_input')));
    expect(await refused(record, new AbortController().signal)).toEqual({
      kind: 'refused',
      code: 'invalid_input',
    });
    const controller = new AbortController();
    const slow = adapterUploader(
      () =>
        new Promise((_, reject) => {
          controller.abort();
          reject(apiError(0, 'offline'));
        }),
    );
    expect(await slow(record, controller.signal)).toEqual({ kind: 'timeout' });
    const aborted = new AbortController();
    aborted.abort();
    expect(await refused(record, aborted.signal)).toEqual({ kind: 'timeout' });
  });
});
