import { describe, expect, it } from 'vitest';
import {
  PaymentAccountSchema,
  resolvePaymentOptions,
  type PaymentAccount,
  type PaymentMethod,
  type PhBank,
} from '../src/index.js';

function makePayment(
  method: PaymentMethod,
  accountName: string | null = null,
  accountNumber: string | null = null,
  bank: PhBank | null = method === 'bank' ? 'bdo' : null,
  id = `pay-${method}`,
): PaymentAccount {
  return PaymentAccountSchema.parse({
    id,
    method,
    bank,
    accountName,
    accountNumber,
    qr: null,
    sample: false,
  });
}

describe('resolvePaymentOptions', () => {
  const sampleSf = {
    codMaxTotal: 300_000, // ₱3,000
    downpayment: null,
    payments: [
      makePayment('cash'),
      makePayment('cod'),
      makePayment('gcash', 'Juan Dela Cruz', '09171234567'),
      makePayment('maya', 'Juan Dela Cruz', '09171234567'),
      makePayment('bank', 'Kanto Smash Corp', '1234-5678-90'),
    ],
  };

  it('shows only ways to send money when a booked order is paid ahead (T195)', () => {
    const ahead = { ...sampleSf, downpayment: { kind: 'percent' as const, value: 50 } };
    const at = '2026-12-26T04:00:00.000Z';
    const methods = (type: 'pickup' | 'delivery', when: string | null) =>
      resolvePaymentOptions(ahead, type, 100_000, when).map((o) => o.method);
    expect(methods('pickup', at)).toEqual(['gcash', 'maya', 'bank']);
    expect(methods('delivery', at)).toEqual(['gcash', 'maya', 'bank']);
    expect(methods('pickup', null)).toContain('cash');
  });

  it('filters cash for delivery, filters cod for pickup/walk-in', () => {
    const pickupOpts = resolvePaymentOptions(sampleSf, 'pickup', 100_000);
    const pickupMethods = pickupOpts.map((o) => o.method);
    expect(pickupMethods).toContain('cash');
    expect(pickupMethods).not.toContain('cod');
    expect(pickupMethods).toContain('gcash');

    const deliveryOpts = resolvePaymentOptions(sampleSf, 'delivery', 100_000);
    const deliveryMethods = deliveryOpts.map((o) => o.method);
    expect(deliveryMethods).not.toContain('cash');
    expect(deliveryMethods).toContain('cod');
    expect(deliveryMethods).toContain('gcash');
  });

  it('disables COD when total exceeds COD limit with friendly alert message', () => {
    const underLimit = resolvePaymentOptions(sampleSf, 'delivery', 250_000);
    const codUnder = underLimit.find((o) => o.method === 'cod');
    expect(codUnder?.disabled).toBe(false);
    expect(codUnder?.disabledReason).toBeNull();

    const overLimit = resolvePaymentOptions(sampleSf, 'delivery', 350_000);
    const codOver = overLimit.find((o) => o.method === 'cod');
    expect(codOver?.disabled).toBe(true);
    expect(codOver?.disabledReason).toBe('Orders above ₱3,000 need payment first');
  });

  it('assigns Recommended badge only to the first transfer method', () => {
    const opts = resolvePaymentOptions(sampleSf, 'delivery', 100_000);
    const gcash = opts.find((o) => o.method === 'gcash');
    const maya = opts.find((o) => o.method === 'maya');
    const bank = opts.find((o) => o.method === 'bank');

    expect(gcash?.isRecommended).toBe(true);
    expect(maya?.isRecommended).toBe(false);
    expect(bank?.isRecommended).toBe(false);
  });

  it('shows one bank as Bank transfer, and each bank by name when there are two or more (T84)', () => {
    const one = resolvePaymentOptions(sampleSf, 'pickup', 100_000).find((o) => o.method === 'bank');
    expect(one?.label).toBe('Bank transfer');
    expect(one?.accountId).toBe('pay-bank');

    const twoBanks = {
      ...sampleSf,
      payments: [
        ...sampleSf.payments,
        makePayment('bank', 'Juan Dela Cruz', '0000 1111 22', 'bpi', 'pay-bpi'),
      ],
    };
    const banks = resolvePaymentOptions(twoBanks, 'pickup', 100_000).filter(
      (o) => o.method === 'bank',
    );
    expect(banks.map((o) => [o.accountId, o.label])).toEqual([
      ['pay-bank', 'BDO'],
      ['pay-bpi', 'BPI'],
    ]);
  });
});
