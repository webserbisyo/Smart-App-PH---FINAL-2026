// Building one offline sale record (6.9): price it from the pack's signed prices, give it the phone's next
// number and label, and hash the upload body so the server can tell a true resend from a reused key.
import {
  canonicalJson,
  offlineSaleLabel,
  offlineTotals,
  type DiscountInput,
  type OfflineDeviceIdentity,
  type OfflinePack,
  type OfflineSale,
  type OfflineSaleUploadV1,
  type OwnerOrderPayload,
} from '@smartapp/core';
import type { Hasher } from './ports.js';

export interface SaleInput {
  clientKey: string;
  userId: string;
  seq: number;
  createdAt: Date;
  serverOffsetMs: number | null;
  /** Walk-in, cash, no prize (decisions 1A, 2A); a discount at the counter may be on it (T248). */
  payload: OwnerOrderPayload;
}

export type BuildProblem =
  | 'not_walk_in'
  | 'not_cash'
  | 'prize'
  | 'discount'
  | 'missing_price'
  | 'over_sale_cap'
  | 'pack_expired'
  | 'plan_paused';

export type BuildResult = { ok: true; sale: OfflineSale } | { ok: false; problem: BuildProblem };

/** The upload body without its hash: what the hash covers. */
export function uploadBody(sale: Omit<OfflineSaleUploadV1, 'payloadHash'>): string {
  return canonicalJson({
    v: sale.v,
    clientKey: sale.clientKey,
    shopId: sale.shopId,
    userId: sale.userId,
    deviceId: sale.deviceId,
    seq: sale.seq,
    label: sale.label,
    packId: sale.packId,
    createdAt: sale.createdAt,
    serverOffsetMs: sale.serverOffsetMs,
    payload: sale.payload,
    pay: sale.pay,
    handedOver: sale.handedOver,
    prices: sale.prices,
    totals: sale.totals,
  });
}

const needsYes = (discount: DiscountInput) => discount.kind === 'pesos' && discount.askId !== null;

/** Why this sale can't be made offline, or null. Asked before a number is taken, so a refusal skips none (T237). */
export function offlineSaleProblem(
  pack: OfflinePack,
  payload: OwnerOrderPayload,
  createdAt: Date,
): BuildProblem | null {
  if (payload.type !== 'walk_in' || payload.scheduledAt !== null) return 'not_walk_in';
  if (payload.paymentMethod !== 'cash') return 'not_cash';
  if (payload.useReward || payload.voucherCode) return 'prize';
  // Part of Pro, and one that waits for a yes can't be answered here.
  if (payload.discount && (!pack.pro || needsYes(payload.discount))) return 'discount';
  if (pack.planPaused) return 'plan_paused';
  if (createdAt.getTime() > new Date(pack.expiresAt).getTime()) return 'pack_expired';
  const priced = offlineTotals(payload.lines, pack.prices, payload.discount ?? null);
  if (!priced.ok) return 'missing_price';
  return priced.totals.total > pack.caps.saleMax ? 'over_sale_cap' : null;
}

export async function buildOfflineSale(
  pack: OfflinePack,
  device: OfflineDeviceIdentity,
  input: SaleInput,
  hash: Hasher,
): Promise<BuildResult> {
  const { payload } = input;
  const problem = offlineSaleProblem(pack, payload, input.createdAt);
  if (problem) return { ok: false, problem };
  const priced = offlineTotals(payload.lines, pack.prices, payload.discount ?? null);
  if (!priced.ok) return { ok: false, problem: 'missing_price' };

  const body: Omit<OfflineSaleUploadV1, 'payloadHash'> = {
    v: 1,
    clientKey: input.clientKey,
    shopId: pack.shopId,
    userId: input.userId,
    deviceId: device.deviceId,
    seq: input.seq,
    label: offlineSaleLabel(device.label, input.seq),
    packId: pack.packId,
    createdAt: input.createdAt.toISOString(),
    serverOffsetMs: input.serverOffsetMs,
    payload: {
      ...payload,
      delivery: null,
      deliveryFee: null,
      paymentAccountId: null,
      override: false,
    },
    pay: { kind: 'paid', amount: null },
    handedOver: true,
    prices: priced.used,
    totals: priced.totals,
  };
  const payloadHash = await hash(uploadBody(body));
  return {
    ok: true,
    sale: {
      ...body,
      payloadHash,
      state: 'queued',
      attempts: 0,
      nextTryAt: null,
      lastError: null,
      result: null,
      sentAt: null,
    },
  };
}

/** The body sent to the server: the record without the phone's own fields (6.3). */
export function toUpload(sale: OfflineSale): OfflineSaleUploadV1 {
  return {
    v: sale.v,
    clientKey: sale.clientKey,
    shopId: sale.shopId,
    userId: sale.userId,
    deviceId: sale.deviceId,
    seq: sale.seq,
    label: sale.label,
    packId: sale.packId,
    createdAt: sale.createdAt,
    serverOffsetMs: sale.serverOffsetMs,
    payload: sale.payload,
    pay: sale.pay,
    handedOver: sale.handedOver,
    prices: sale.prices,
    totals: sale.totals,
    payloadHash: sale.payloadHash,
  };
}
