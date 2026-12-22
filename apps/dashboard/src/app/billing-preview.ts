import {
  billingWords,
  formatManila,
  formatPeso,
  planReminderOf,
  type BillingMessage,
  type PlanPayment,
} from '@smartapp/core';

const W = billingWords;

/** A Manila day (YYYY-MM-DD) as "Fri 13 Nov". */
export function dayText(date: string): string {
  return formatManila(new Date(`${date}T12:00:00+08:00`), 'date');
}

/** The chat's newest line in a few words, for the phone's card (T107). */
export function billingPreview(
  m: BillingMessage | undefined,
  payments: readonly PlanPayment[],
): string {
  if (!m) return W.emptyLine;
  switch (m.kind) {
    case 'photo':
      return W.preview.photo;
    case 'payment': {
      const p = payments.find((x) => x.id === m.paymentId);
      return p ? W.preview.payment(formatPeso(p.amount)) : W.preview.photo;
    }
    case 'approved': {
      const p = payments.find((x) => x.id === m.paymentId);
      return W.approved(p ? dayText(p.coversUntil) : '');
    }
    case 'rejected':
      return W.rejected(m.reason ? W.reasons[m.reason] : '');
    case 'extra_days':
      return W.extraDays(m.days ?? 1);
    case 'reminder':
      return reminderText(m.text);
    case 'not_yet':
      return W.notYet(m.text ?? '');
    case 'voided':
      return W.voided(m.text ?? '');
    case 'support':
      return W.support;
    case 'live':
      return W.live;
    case 'note':
      return m.text ?? '';
  }
}

/** A reminder line says which reminder went out and its day (T162, audit M3); older lines keep "due soon". */
export function reminderText(text: string | null | undefined): string {
  const r = planReminderOf(text);
  return r ? W.reminders[r.stage](r.end ? dayText(r.end) : '') : W.reminder;
}
