// The offline engine's ports (blueprint section 6.2, decision 12A). The engine talks to storage, the network,
// the clock and other tabs only through these, so the same engine runs in a browser (offline/web), in tests
// (fake-indexeddb or memory) and later in a native app. Files under engine/ may not touch browser globals
// (eslint wall, tested in tooling/lint-walls.test.ts).
import type {
  ErrorCode,
  OfflineDeviceIdentity,
  OfflinePack,
  OfflineSale,
  OfflineSalePatch,
  OfflineSaleState,
  OfflineSessionCopy,
  OfflineUploadAnswer,
} from '@smartapp/core';

export interface OutboxCounts {
  queued: number;
  sending: number;
  sent: number;
  needsCheck: number;
  quarantined: number;
  /** The oldest unsent sale's time on the phone, or null when everything is sent. */
  oldestAt: string | null;
}

export interface QuarantinedRecord {
  id: number;
  raw: unknown;
  error: string;
  at: string;
}

export interface OutboxStore {
  /** Writes one sale; resolves only after the write is committed. Rejects with OfflineStorageError. */
  add(sale: OfflineSale): Promise<void>;
  get(clientKey: string): Promise<OfflineSale | null>;
  /** Sales that still need sending (queued, or sending when the app stopped), oldest first by (createdAt, seq). */
  pending(limit: number): Promise<OfflineSale[]>;
  /** Every readable sale in the given states, oldest first (all states when left out). */
  list(states?: readonly OfflineSaleState[]): Promise<OfflineSale[]>;
  update(clientKey: string, patch: OfflineSalePatch): Promise<void>;
  counts(): Promise<OutboxCounts>;
  quarantine(): Promise<QuarantinedRecord[]>;
  /** Drops sent sales whose answer came before `before`. Never drops an unsent one. */
  pruneSent(before: string): Promise<number>;
  /** The next sale number of this phone, saved in the same store; never repeats, even after a reopen. */
  nextSeq(): Promise<number>;
  /** Every sale and quarantined record as JSON, for "Save a copy". */
  exportAll(): Promise<string>;
}

export interface SnapshotStore {
  readPack(): Promise<OfflinePack | null>;
  writePack(pack: OfflinePack): Promise<void>;
  readSession(): Promise<OfflineSessionCopy | null>;
  writeSession(copy: OfflineSessionCopy | null): Promise<void>;
  readIdentity(): Promise<OfflineDeviceIdentity | null>;
  writeIdentity(identity: OfflineDeviceIdentity | null): Promise<void>;
}

export type ConnectivityState = 'online' | 'offline' | 'unknown';

export interface Connectivity {
  /** Unknown counts as online for sending. */
  state(): ConnectivityState;
  subscribe(fn: (state: ConnectivityState) => void): () => void;
  /** Each request's result: success means online, a network error or a deadline means offline. */
  report(result: 'ok' | 'network_error' | 'timeout'): void;
}

export interface Clock {
  now(): Date;
  /** Server time minus phone time from the last good API answer, or null when not known yet. */
  offsetMs(): number | null;
}

export interface SenderLock {
  /** Runs `fn` only when no other tab holds the lock; answers 'busy' otherwise (6.4 rule 3). */
  runExclusive<T>(name: string, fn: () => Promise<T>): Promise<T | 'busy'>;
}

/** Tells the phone's other tabs that the outbox changed, and hears them. */
export interface ChangeChannel {
  post(): void;
  subscribe(fn: () => void): () => void;
  close(): void;
}

export type TimerHandle = ReturnType<typeof setTimeout>;

export interface Timers {
  setTimeout(fn: () => void, ms: number): TimerHandle;
  clearTimeout(handle: TimerHandle): void;
}

/** How one upload ended, as the sender needs it (section 6.4 state diagram). */
export type UploadOutcome =
  | { kind: 'ok'; answer: OfflineUploadAnswer }
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'server_error' }
  | { kind: 'rate_limited'; retryAfterMs: number | null }
  | { kind: 'signed_out' }
  | { kind: 'refused'; code: ErrorCode };

/** Sends one sale to POST /owner/orders/offline; the signal aborts it at the deadline. Never throws. */
export type Uploader = (sale: OfflineSale, signal: AbortSignal) => Promise<UploadOutcome>;

/** sha-256 of text as 64 hex characters (crypto.subtle on the web). */
export type Hasher = (text: string) => Promise<string>;
