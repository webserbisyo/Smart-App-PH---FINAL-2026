import { describe, expect, it } from 'vitest';
import {
  isPushArrived,
  ordersWords,
  paymentInMotion,
  PUSH_ARRIVED,
  pushWords,
} from '../src/index.js';

describe('Live updates (T147)', () => {
  it('a payment is on the move while a transfer waits or a photo waits for the check', () => {
    const open = { status: 'placed', paymentMethod: 'gcash', paidAmount: 0 } as const;
    expect(paymentInMotion({ ...open, paymentStatus: 'unpaid' })).toBe(true);
    expect(paymentInMotion({ ...open, paymentStatus: 'pending' })).toBe(true);
    expect(paymentInMotion({ ...open, paymentStatus: 'paid' })).toBe(false);
    // A downpayment is in (T195): the rest is collected by hand, so nothing is on the move.
    expect(paymentInMotion({ ...open, paymentStatus: 'unpaid', paidAmount: 5000 })).toBe(false);
    // Cash waits for the counter, not a photo; a finished order never asks again.
    expect(paymentInMotion({ ...open, paymentMethod: 'cash', paymentStatus: 'unpaid' })).toBe(
      false,
    );
    expect(paymentInMotion({ ...open, status: 'expired', paymentStatus: 'unpaid' })).toBe(false);
  });

  it('late and waiting read in minutes, then hours, then days', () => {
    expect(ordersWords.time.late(12)).toBe('Late 12 min');
    expect(ordersWords.time.late(936)).toBe('Late 15 h');
    expect(ordersWords.time.waiting(60 * 24)).toBe('Waiting 1 day');
    expect(ordersWords.time.out(60 * 24 * 3)).toBe('Out 3 days');
    expect(ordersWords.time.lateSince('Sun 6 Dec')).toBe('Late since Sun 6 Dec');
  });

  it('the worker message says only that a push arrived', () => {
    expect(isPushArrived({ type: PUSH_ARRIVED })).toBe(true);
    expect(isPushArrived({ type: 'GET_VERSION' })).toBe(false);
    expect(isPushArrived(null)).toBe(false);
  });

  it('an approved payment has its own push words', () => {
    expect(pushWords.status.paymentReceived('#012')).toBe(
      'Payment received for order #012. Thank you!',
    );
  });
});
