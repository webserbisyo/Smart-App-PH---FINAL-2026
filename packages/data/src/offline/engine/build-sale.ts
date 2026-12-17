// Building one offline sale record (6.9): price it from the pack's signed prices, give it the phone's next
// number and label, and hash the upload body so the server can tell a true resend from a reused key.
import {
  canonicalJson,
  offlineSaleLabel,
  offlineTotals,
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
  /** Walk-in, cash, no prize (decisions 1A, 2A). */
  payload: OwnerOrderPayload;
}

export type BuildProblem =
  | 'not_walk_in'
  | 'not_cash'
  | 'prize'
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

export async function buildOfflineSale(
  pack: OfflinePack,
  device: OfflineDeviceIdentity,
  input: SaleInput,
  hash: Hasher,
): Promise<BuildResult> {
  const { payload } = input;
  if (payload.type !== 'walk_in' || payload.scheduledAt !== null)
    return { ok: false, problem: 'not_walk_in' };
  if (payload.paymentMethod !== 'cash') return { ok: false, problem: 'not_cash' };
  if (payload.useReward) return { ok: false, problem: 'prize' };
  if (pack.planPaused) return { ok: false, problem: 'plan_paused' };
  if (input.createdAt.getTime() > new Date(pack.expiresAt).getTime()) {
    return { ok: false, problem: 'pack_expired' };
  }
  const priced = offlineTotals(payload.lines, pack.prices);
  if (!priced.ok) return { ok: false, problem: 'missing_price' };
  if (priced.totals.total > pack.caps.saleMax) return { ok: false, problem: 'over_sale_cap' };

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
