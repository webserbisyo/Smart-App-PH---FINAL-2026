// The outbox engine (blueprint 6.4): save first, then send each sale once, oldest first, from one tab.
//
// - A sale is `sent` only after the server's answer is parsed, and dropped from the phone 7 days later.
// - A lost connection, a deadline, a 5xx or a 429 stops the run and waits (backoff); attempts don't count.
// - A refusal (4xx) moves that sale to `needs_check` and the run goes on to the next one.
// - A 401 keeps everything queued until the owner logs in again.
import {
  OFFLINE_SENT_KEEP_MS,
  offlineBackoffMs,
  type ErrorCode,
  type OfflineSale,
} from '@smartapp/core';
import type {
  ChangeChannel,
  Clock,
  Connectivity,
  OutboxStore,
  SenderLock,
  TimerHandle,
  Timers,
  UploadOutcome,
  Uploader,
} from './ports.js';

/** The deadline for one upload (6.4 rule 5): bounds the wait, not the server's work. */
export const UPLOAD_DEADLINE_MS = 8_000;
/** While anything is queued, look again this often even with no other trigger (6.4 rule 6). */
export const QUEUED_POLL_MS = 20_000;
const BATCH = 25;

export interface EngineDeps {
  store: OutboxStore;
  upload: Uploader;
  lock: SenderLock;
  clock: Clock;
  timers: Timers;
  connectivity?: Connectivity;
  channel?: ChangeChannel;
  random?: () => number;
  /** One lock per shop and user: `smartapp-outbox:<shopId>:<userId>`. */
  lockName: string;
}

export interface RunReport {
  /** 'busy' when another tab is the sender. */
  ran: boolean;
  sent: number;
  refused: number;
  stoppedBy: UploadOutcome['kind'] | null;
}

export type EngineEvent = { type: 'changed' } | { type: 'signed_out' };

export interface OfflineEngine {
  /** Start sending now (after a save, the online event, the app coming back to the front …). */
  kick(): void;
  /**
   * The connection may be back (the online event, the app opened or in front again): forget the waits that a
   * lost connection left behind and send now. A wait the server asked for stays.
   */
  wake(): Promise<void>;
  /** One sending run; resolves when it stops. Exposed for tests and "Send now". */
  runOnce(): Promise<RunReport>;
  /** A sale the owner checked goes back to the queue ("Try again"). */
  retry(clientKey: string): Promise<void>;
  subscribe(fn: (event: EngineEvent) => void): () => void;
  stop(): void;
}

export function createOfflineEngine(deps: EngineDeps): OfflineEngine {
  const { store, upload, lock, clock, timers, lockName } = deps;
  const random = deps.random ?? Math.random;
  const listeners = new Set<(event: EngineEvent) => void>();
  let failures = 0;
  let running: Promise<RunReport> | null = null;
  let timer: TimerHandle | null = null;
  let stopped = false;

  const emit = (event: EngineEvent) => {
    for (const fn of listeners) fn(event);
    if (event.type === 'changed') deps.channel?.post();
  };

  const schedule = (ms: number) => {
    if (stopped) return;
    if (timer !== null) timers.clearTimeout(timer);
    timer = timers.setTimeout(() => {
      timer = null;
      void engine.runOnce();
    }, ms);
  };

  async function sendOne(sale: OfflineSale): Promise<UploadOutcome> {
    const controller = new AbortController();
    let timedOut = false;
    const deadline = timers.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, UPLOAD_DEADLINE_MS);
    try {
      const outcome = await Promise.race([
        upload(sale, controller.signal),
        new Promise<UploadOutcome>((resolve) => {
          controller.signal.addEventListener('abort', () => resolve({ kind: 'timeout' }), {
            once: true,
          });
        }),
      ]);
      return timedOut ? { kind: 'timeout' } : outcome;
    } finally {
      timers.clearTimeout(deadline);
    }
  }

  async function run(): Promise<RunReport> {
    const report: RunReport = { ran: true, sent: 0, refused: 0, stoppedBy: null };
    const now = () => clock.now();
    for (;;) {
      const batch = await store.pending(BATCH);
      if (batch.length === 0) break;
      let progressed = false;
      for (const sale of batch) {
        if (stopped) return report;
        if (sale.nextTryAt && new Date(sale.nextTryAt).getTime() > now().getTime()) {
          // Oldest first: a sale waiting for its next try holds the ones after it.
          schedule(new Date(sale.nextTryAt).getTime() - now().getTime());
          return report;
        }
        await store.update(sale.clientKey, { state: 'sending' });
        emit({ type: 'changed' });
        const outcome = await sendOne(sale);
        switch (outcome.kind) {
          case 'ok': {
            failures = 0;
            deps.connectivity?.report('ok');
            await store.update(sale.clientKey, {
              state: 'sent',
              result: {
                orderId: outcome.answer.orderId,
                orderNo: outcome.answer.orderNo,
                token: outcome.answer.token,
                flags: outcome.answer.flags,
              },
              sentAt: now().toISOString(),
              nextTryAt: null,
              lastError: null,
            });
            report.sent += 1;
            progressed = true;
            emit({ type: 'changed' });
            break;
          }
          case 'refused': {
            failures = 0;
            deps.connectivity?.report('ok');
            await store.update(sale.clientKey, {
              state: 'needs_check',
              attempts: sale.attempts + 1,
              lastError: outcome.code,
              nextTryAt: null,
            });
            report.refused += 1;
            progressed = true;
            emit({ type: 'changed' });
            break;
          }
          case 'signed_out': {
            await store.update(sale.clientKey, { state: 'queued', lastError: 'not_signed_in' });
            report.stoppedBy = 'signed_out';
            emit({ type: 'changed' });
            emit({ type: 'signed_out' });
            return report;
          }
          default: {
            // network, timeout, server_error, rate_limited: wait and stop this run.
            failures += 1;
            if (outcome.kind === 'network') deps.connectivity?.report('network_error');
            if (outcome.kind === 'timeout') deps.connectivity?.report('timeout');
            const waitMs =
              outcome.kind === 'rate_limited' && outcome.retryAfterMs !== null
                ? outcome.retryAfterMs
                : offlineBackoffMs(failures, random());
            const code: ErrorCode = outcome.kind === 'rate_limited' ? 'rate_limited' : 'offline';
            await store.update(sale.clientKey, {
              state: 'queued',
              nextTryAt: new Date(now().getTime() + waitMs).toISOString(),
              lastError: code,
            });
            report.stoppedBy = outcome.kind;
            emit({ type: 'changed' });
            schedule(waitMs);
            return report;
          }
        }
      }
      if (!progressed) break;
    }
    // Keep sent sales a week for the "Sent" list; unsent ones are never dropped.
    const pruned = await store.pruneSent(
      new Date(now().getTime() - OFFLINE_SENT_KEEP_MS).toISOString(),
    );
    if (pruned > 0) emit({ type: 'changed' });
    return report;
  }

  const engine: OfflineEngine = {
    kick() {
      if (stopped) return;
      schedule(0);
    },
    async wake() {
      if (stopped) return;
      // A try that began before the connection came back ends first; it would write its wait again.
      await running?.catch(() => undefined);
      failures = 0;
      const waiting = await store.list(['queued']).catch(() => []);
      for (const sale of waiting) {
        if (sale.nextTryAt !== null && sale.lastError === 'offline') {
          await store.update(sale.clientKey, { nextTryAt: null });
        }
      }
      engine.kick();
    },
    runOnce() {
      if (stopped) return Promise.resolve({ ran: false, sent: 0, refused: 0, stoppedBy: null });
      // One run at a time in this tab; another tab is kept out by the lock.
      if (running) return running;
      running = lock
        .runExclusive(lockName, run)
        .then((result): RunReport =>
          result === 'busy' ? { ran: false, sent: 0, refused: 0, stoppedBy: null } : result,
        )
        .finally(async () => {
          running = null;
          const counts = await store.counts().catch(() => null);
          if (counts && counts.queued + counts.sending > 0 && timer === null)
            schedule(QUEUED_POLL_MS);
        });
      return running;
    },
    async retry(clientKey) {
      const sale = await store.get(clientKey);
      if (!sale || sale.state !== 'needs_check') return;
      await store.update(clientKey, { state: 'queued', nextTryAt: null, lastError: null });
      emit({ type: 'changed' });
      engine.kick();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    stop() {
      stopped = true;
      if (timer !== null) timers.clearTimeout(timer);
      timer = null;
      listeners.clear();
    },
  };

  return engine;
}
