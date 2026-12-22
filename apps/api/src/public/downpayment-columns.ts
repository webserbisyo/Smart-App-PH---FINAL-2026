import { DownpaymentSchema, type Downpayment } from '@smartapp/core';

interface DownpaymentColumns {
  downpaymentKind: string | null;
  downpaymentValue: number | null;
}

/** The shop's downpayment (T195) from its two columns; both empty means full payment, the start for every shop. */
export function downpaymentOf(row: DownpaymentColumns): Downpayment | null {
  if (row.downpaymentKind === null || row.downpaymentValue === null) return null;
  return DownpaymentSchema.parse({ kind: row.downpaymentKind, value: row.downpaymentValue });
}

export function downpaymentColumns(rule: Downpayment | null): DownpaymentColumns {
  return { downpaymentKind: rule?.kind ?? null, downpaymentValue: rule?.value ?? null };
}
