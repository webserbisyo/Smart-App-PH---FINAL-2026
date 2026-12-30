// New order's saved copy on this phone (T175): the order being made and its clientKey, so a reload between
// Make order and the server's answer sends the same order again instead of a second one. The server keeps
// one order per clientKey forever (orders unique (tenant_id, client_key)), so a resend is always safe.
import { z } from 'zod';
import {
  BasketLineSchema,
  DiscountInputSchema,
  DiscountWhyEnum,
  IsoDateTimeSchema,
  OrderTypeEnum,
  PaidKindEnum,
  PaymentMethodEnum,
} from '@smartapp/core';
import { ApiRequestError } from './api-client';
import { storageKey } from './device-storage';

/** A saved copy older than this is not sent again by itself (a sending one waits for the owner, T175). */
export const SAVED_NEW_ORDER_MAX_MS = 86_400_000;

// Items, Cart, then Charge (walk-in) or Schedule (pickup, delivery) (T185). A copy saved before T185 used
// Details and Pay: it comes back on Cart or on the last step.
export const NEW_ORDER_STEPS = ['items', 'cart', 'final'] as const;
export const NewOrderStepEnum = z.enum(NEW_ORDER_STEPS);
export type NewOrderStep = z.infer<typeof NewOrderStepEnum>;
const OLD_STEPS: Readonly<Record<string, NewOrderStep>> = { details: 'cart', pay: 'final' };
const SavedStepSchema = z.preprocess(
  (step) => (typeof step === 'string' ? (OLD_STEPS[step] ?? step) : step),
  NewOrderStepEnum,
);

// editing: not sent yet. sending: Make order was tapped and the server has not answered on this phone.
export const SAVED_NEW_ORDER_STATUSES = ['editing', 'sending'] as const;
export const SavedNewOrderStatusEnum = z.enum(SAVED_NEW_ORDER_STATUSES);

export const NewOrderCustomerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('guest'), name: z.string().max(120), phone: z.string().max(40) }),
  z.object({
    kind: z.literal('member'),
    memberId: z.string().min(1),
    name: z.string().max(120),
    stamps: z.object({ have: z.number().int().min(0), goal: z.number().int().min(0) }).nullable(),
    prizeReady: z.boolean(),
  }),
]);
export type NewOrderCustomer = z.infer<typeof NewOrderCustomerSchema>;

/** The order being made, as the New order screen holds it (prices are never kept: the quote works them out). */
export const NewOrderDraftSchema = z.object({
  lines: z.array(BasketLineSchema).max(200),
  customer: NewOrderCustomerSchema,
  type: OrderTypeEnum,
  // Null = now, or a time not picked yet while `later` is on.
  scheduledAt: IsoDateTimeSchema.nullable(),
  later: z.boolean(),
  addressLine: z.string().max(300),
  landmark: z.string().max(300),
  zoneId: z.string().nullable(),
  deliveryFee: z.number().int().min(0),
  paymentMethod: PaymentMethodEnum,
  paymentAccountId: z.string().nullable(),
  note: z.string().max(500),
  useReward: z.boolean(),
  prizeId: z.string().max(64).nullish(),
  override: z.boolean(),
  paidKind: PaidKindEnum,
  partAmount: z.number().int().min(0),
  handedOver: z.boolean(),
  // The discount from the counter (T231), and a question about one that nobody used yet. A copy from before has none.
  discount: DiscountInputSchema.nullable().default(null),
  // A voucher's code (T241), in the place of a discount.
  voucherCode: z.string().max(40).nullable().default(null),
  asking: z
    .object({ askId: z.string().min(1), amount: z.number().int().min(1), why: DiscountWhyEnum })
    .nullable()
    .default(null),
});
export type NewOrderDraft = z.infer<typeof NewOrderDraftSchema>;

export const SavedNewOrderSchema = z.object({
  clientKey: z.string().min(8).max(64),
  // The browser tab that made it: a reload keeps its key; another tab takes the copy with a new key.
  tabId: z.string().min(1).max(64),
  status: SavedNewOrderStatusEnum,
  step: SavedStepSchema,
  draft: NewOrderDraftSchema,
  savedAt: IsoDateTimeSchema,
  sentAt: IsoDateTimeSchema.nullable(),
});
export type SavedNewOrder = z.infer<typeof SavedNewOrderSchema>;

/** What New order does with the saved copy when it opens. */
export type SavedNewOrderPlan =
  | { kind: 'fresh'; drop: boolean }
  | { kind: 'restore'; saved: SavedNewOrder; keepKey: boolean }
  | { kind: 'resend'; saved: SavedNewOrder }
  | { kind: 'expired'; saved: SavedNewOrder };

export function planSavedNewOrder(
  saved: SavedNewOrder | null,
  tabId: string,
  now: Date,
): SavedNewOrderPlan {
  if (!saved) return { kind: 'fresh', drop: false };
  if (saved.status === 'sending') {
    const age = now.getTime() - Date.parse(saved.sentAt ?? saved.savedAt);
    // Never dropped without the owner: it may have been made (T175, founder 12-17).
    return age > SAVED_NEW_ORDER_MAX_MS ? { kind: 'expired', saved } : { kind: 'resend', saved };
  }
  const age = now.getTime() - Date.parse(saved.savedAt);
  // Not sent, so an old one can go quietly.
  if (age > SAVED_NEW_ORDER_MAX_MS) return { kind: 'fresh', drop: true };
  // A reload of the same tab keeps the key; another tab gets its own, so two tabs never share one key.
  return { kind: 'restore', saved, keepKey: saved.tabId === tabId };
}

/**
 * True when the server answered and refused (4xx): nothing was made, because a key it already used
 * answers with that order before any check. Offline, a server error or no answer may have made it.
 */
export function refusedForSure(error: unknown): boolean {
  if (!(error instanceof ApiRequestError)) return false;
  const status = error.apiError.status;
  return status >= 400 && status < 500;
}

const TAB_KEY = 'smartapp:tab-id';
let memoryTabId: string | null = null;

/** This browser tab's id: kept through a reload (sessionStorage), new in another tab. */
export function browserTabId(): string {
  try {
    const kept = window.sessionStorage.getItem(TAB_KEY);
    if (kept) return kept;
    const made = crypto.randomUUID();
    window.sessionStorage.setItem(TAB_KEY, made);
    return made;
  } catch {
    // Storage blocked: one id for this page load.
    memoryTabId ??= crypto.randomUUID();
    return memoryTabId;
  }
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

interface SavedBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function memoryBackend(): SavedBackend {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

const SavedEnvelope = z.object({ v: z.literal(1), data: SavedNewOrderSchema });

export interface SavedNewOrderStore {
  read(slug: string): SavedNewOrder | null;
  write(slug: string, value: SavedNewOrder): void;
  remove(slug: string): void;
}

/**
 * The copy's own small store (localStorage, per shop, Zod-checked; memory when storage is blocked). Kept out of
 * deviceStorage so the storefront's bundle never carries New order's shape.
 */
export function createSavedNewOrderStore(given?: SavedBackend): SavedNewOrderStore {
  let backend: SavedBackend | null = given ?? null;
  const pick = (): SavedBackend => {
    if (backend) return backend;
    try {
      const storage = window.localStorage;
      backend = {
        getItem: (key) => storage.getItem(key),
        setItem: (key, value) => storage.setItem(key, value),
        removeItem: (key) => storage.removeItem(key),
      };
    } catch {
      backend = memoryBackend();
    }
    return backend;
  };
  const safe = <T>(fn: (b: SavedBackend) => T, fallback: T): T => {
    try {
      return fn(pick());
    } catch {
      // Storage started throwing (quota, blocked): keep going in memory.
      backend = memoryBackend();
      return fallback;
    }
  };
  const key = (slug: string) => storageKey('newOrder', slug);
  return {
    read(slug) {
      const raw = safe((b) => b.getItem(key(slug)), null);
      if (raw === null) return null;
      const parsed = SavedEnvelope.safeParse(parseJson(raw));
      if (parsed.success) return parsed.data.data;
      safe((b) => b.removeItem(key(slug)), undefined);
      return null;
    },
    write(slug, value) {
      safe((b) => b.setItem(key(slug), JSON.stringify({ v: 1, data: value })), undefined);
    },
    remove(slug) {
      safe((b) => b.removeItem(key(slug)), undefined);
    },
  };
}

let shared: SavedNewOrderStore | null = null;

export function savedNewOrderStore(): SavedNewOrderStore {
  shared ??= createSavedNewOrderStore();
  return shared;
}
