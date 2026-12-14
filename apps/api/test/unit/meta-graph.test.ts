import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpMetaGraph, metaShouldRetry } from '../../src/platform/meta-graph.js';

const EVENT = {
  event_name: 'PageView',
  event_time: 1_765_000_000,
  event_id: 'pv:test',
  action_source: 'website',
  user_data: { country: ['hash'] },
};

function answer(status: number, error: Record<string, unknown> | null): Response {
  return new Response(JSON.stringify(error ? { error } : { events_received: 1 }), { status });
}

describe('Meta answers (review 12-14 #2)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tries again on rate limits and Meta trouble, even when they come as HTTP 400', () => {
    for (const code of [1, 2, 4, 17, 32, 613, 80004])
      expect(metaShouldRetry(400, { error: { code } })).toBe(true);
    expect(metaShouldRetry(400, { error: { code: 100, is_transient: true } })).toBe(true);
    expect(metaShouldRetry(429, null)).toBe(true);
    expect(metaShouldRetry(503, null)).toBe(true);
  });

  it('does not try again an event Meta will never take', () => {
    expect(metaShouldRetry(400, { error: { code: 100, is_transient: false } })).toBe(false);
    expect(metaShouldRetry(400, null)).toBe(false);
  });

  it('sorts a whole request into sent, token, retry and rejected', async () => {
    const graph = new HttpMetaGraph('123', 'token', 'v27.0');
    const cases: [Response, string][] = [
      [answer(200, null), 'sent'],
      [answer(400, { code: 190 }), 'token'],
      [answer(400, { code: 17 }), 'retry'],
      [answer(400, { code: 100 }), 'rejected'],
    ];
    for (const [response, kind] of cases) {
      vi.stubGlobal('fetch', () => Promise.resolve(response));
      await expect(graph.send(EVENT, null)).resolves.toMatchObject({ kind });
    }
  });
});
