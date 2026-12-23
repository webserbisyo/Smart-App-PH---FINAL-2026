import {
  formatPeso,
  paymentLabel,
  settingsWords,
  type PaymentAccount,
  type PaymentMethod,
} from '@smartapp/core';

const W = settingsWords.payments;
// "BDO and BPI", "BDO, BPI and Metrobank".
const BANKS = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export const TRANSFERS: readonly PaymentMethod[] = ['gcash', 'maya', 'bank', 'qr_ph'];

interface Missing {
  bank: boolean;
  name: boolean;
  number: boolean;
  qr: boolean;
}

/** What a transfer still needs before customers can use it. */
export function missing(account: PaymentAccount): Missing {
  if (!TRANSFERS.includes(account.method))
    return { bank: false, name: false, number: false, qr: false };
  return {
    bank: account.method === 'bank' && !account.bank,
    name: !account.accountName?.trim(),
    number: !account.accountNumber?.trim(),
    qr: account.method === 'qr_ph' && !account.qr,
  };
}

export const complete = (account: PaymentAccount): boolean =>
  !Object.values(missing(account)).some(Boolean);
/** The ways with something to fill in: a transfer's account, or how big a cash on delivery order can be. */
export const editable = (method: PaymentMethod): boolean =>
  method === 'cod' || TRANSFERS.includes(method);

/** One line under a way to pay (T194): what is set now, so the page reads at a glance without its forms. */
export function wayLine(
  method: PaymentMethod,
  own: readonly PaymentAccount[],
  codMax: number | null,
): string {
  // One that is off says what it is for.
  if (own.length === 0) return W.help[method];
  if (method === 'cod') return codMax === null ? W.help.cod : W.codUpTo(formatPeso(codMax));
  if (method === 'bank' && own.length > 1) return BANKS.format(own.map((a) => paymentLabel(a)));
  const [account] = own;
  const details = account
    ? [method === 'bank' ? paymentLabel(account) : null, account.accountName, account.accountNumber]
    : [];
  return details.filter(Boolean).join(', ') || W.help[method];
}
