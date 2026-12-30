import {
  formatPeso,
  imageSources,
  ownerVoucherWords,
  voucherTitle,
  voucherWords,
  type OwnerItem,
  type OwnerVoucher,
  type VoucherWho,
} from '@smartapp/core';
import type { VoucherTicketProps } from '@smartapp/ui/compositions/voucher-ticket';
import { env } from '@/app/env';
import { givesOf, type VoucherDraft } from './voucher-draft.js';

const rule = (who: VoucherWho, min: number) =>
  `${voucherWords.who[who]} · ${min > 0 ? voucherWords.from(formatPeso(min)) : voucherWords.anyOrder}`;
const ends = (lastDay: string | null) =>
  lastDay === null ? voucherWords.noEnd : voucherWords.until(lastDay);

export const ticketOf = (v: OwnerVoucher): VoucherTicketProps => ({
  kind: v.gives.kind,
  gives: v.title,
  photo: v.photo ? imageSources(v.photo, env.VITE_STOREFRONT_URL) : null,
  code: v.code,
  rule: rule(v.who, v.minOrder),
  ends: ends(v.lastDay),
});

/** The ticket while it is being made: it says what the kind gives before every answer is in. */
export function ticketOfDraft(d: VoucherDraft, items: readonly OwnerItem[]): VoucherTicketProps {
  const gives = givesOf(d);
  const item = items.find((i) => i.id === d.item?.itemId);
  const photo = d.kind === 'item' ? item?.photos[0] : undefined;
  return {
    kind: d.kind,
    gives: gives ? voucherTitle(gives, item?.name ?? null) : ownerVoucherWords.kinds[d.kind],
    photo: photo ? imageSources(photo, env.VITE_STOREFRONT_URL) : null,
    code: d.code === '' ? ownerVoucherWords.codeEmpty : d.code,
    rule: rule(d.who, d.minOrder),
    ends: ends(d.lastDay),
  };
}
