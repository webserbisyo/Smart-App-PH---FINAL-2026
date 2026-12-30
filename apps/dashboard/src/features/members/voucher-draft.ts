import {
  addDays,
  manilaDate,
  VOUCHER_CODE_MIN,
  type OwnerItem,
  type OwnerVoucher,
  type VoucherGives,
  type VoucherInput,
  type VoucherKind,
  type VoucherWho,
} from '@smartapp/core';

/** The form of a voucher. Every kind keeps its own answer, so switching between them loses nothing. */
export interface VoucherDraft {
  // Null for a new one.
  id: string | null;
  // Times used: after the first, only the last day and how many in all can change.
  used: number;
  kind: VoucherKind;
  pesos: number;
  percent: number;
  most: number;
  item: { itemId: string; variantId: string } | null;
  who: VoucherWho;
  eachMax: number | null;
  minOrder: number;
  totalMax: number | null;
  lastDay: string | null;
  code: string;
}

export const PESO_PICKS = [30_00, 50_00, 100_00] as const;
export const PERCENT_PICKS = [5, 10, 20] as const;
export const MOST_PICKS = [50_00, 100_00, 200_00] as const;
export const MIN_PICKS = [0, 200_00, 300_00, 500_00] as const;
export const TOTAL_PICKS = [20, 50, 100] as const;

export const lastDayIn = (days: number) => addDays(manilaDate(new Date()), days);

export const newVoucher = (): VoucherDraft => ({
  id: null,
  used: 0,
  kind: 'pesos',
  pesos: 50_00,
  percent: 10,
  most: 100_00,
  item: null,
  who: 'all',
  eachMax: 1,
  minOrder: 300_00,
  totalMax: 50,
  lastDay: lastDayIn(30),
  code: '',
});

export const VOUCHER_IDEAS = ['rain', 'miss', 'first'] as const;
export type VoucherIdea = (typeof VOUCHER_IDEAS)[number];

/** A ready idea as a form that is filled in; the shop's first open item is the free one. */
export function ideaDraft(idea: VoucherIdea, items: readonly OwnerItem[]): VoucherDraft {
  const base = newVoucher();
  if (idea === 'rain') {
    return { ...base, kind: 'delivery', lastDay: lastDayIn(7), code: 'ULAN' };
  }
  if (idea === 'miss') return { ...base, who: 'members', minOrder: 200_00, code: 'BALIKSUKI' };
  // The cheapest item: a first taste, not the best seller for free.
  const cheap = items
    .flatMap((i) => i.variants.map((v) => ({ itemId: i.id, variantId: v.id, price: v.price })))
    .sort((a, b) => a.price - b.price)[0];
  return {
    ...base,
    kind: 'item',
    item: cheap ? { itemId: cheap.itemId, variantId: cheap.variantId } : null,
    who: 'first',
    minOrder: 200_00,
    code: 'UNANGTIKIM',
  };
}

export function draftOfVoucher(v: OwnerVoucher): VoucherDraft {
  const { gives } = v;
  return {
    ...newVoucher(),
    id: v.id,
    used: v.used,
    kind: gives.kind,
    ...(gives.kind === 'pesos' ? { pesos: gives.amount } : {}),
    ...(gives.kind === 'percent' ? { percent: gives.percent, most: gives.most } : {}),
    ...(gives.kind === 'item'
      ? { item: { itemId: gives.itemId, variantId: gives.variantId } }
      : {}),
    who: v.who,
    eachMax: v.eachMax,
    minOrder: v.minOrder,
    totalMax: v.totalMax,
    lastDay: v.lastDay,
    code: v.code,
  };
}

/** What it gives, or null while an answer is missing. */
export function givesOf(d: VoucherDraft): VoucherGives | null {
  switch (d.kind) {
    case 'pesos':
      return d.pesos >= 100 ? { kind: 'pesos', amount: d.pesos } : null;
    case 'percent':
      return d.percent >= 1 && d.percent <= 100 && d.most >= 100
        ? { kind: 'percent', percent: d.percent, most: d.most }
        : null;
    case 'item':
      return d.item ? { kind: 'item', ...d.item } : null;
    case 'delivery':
      return { kind: 'delivery' };
  }
}

export type VoucherField = 'gives' | 'total' | 'day' | 'code';

/** The answers that still stop it from being saved, from top to bottom. */
export function voucherProblems(d: VoucherDraft): VoucherField[] {
  const wrong: VoucherField[] = [];
  if (!givesOf(d)) wrong.push('gives');
  if (d.totalMax !== null && d.totalMax < Math.max(1, d.used)) wrong.push('total');
  if (d.lastDay !== null && d.lastDay < manilaDate(new Date())) wrong.push('day');
  if (d.code.length < VOUCHER_CODE_MIN) wrong.push('code');
  return wrong;
}

export function inputOf(d: VoucherDraft): VoucherInput | null {
  const gives = givesOf(d);
  if (!gives || voucherProblems(d).length > 0) return null;
  const { code, who, eachMax, minOrder, totalMax, lastDay } = d;
  return { code, gives, who, eachMax, minOrder, totalMax, lastDay };
}
