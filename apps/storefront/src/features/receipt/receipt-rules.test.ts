import { describe, expect, it } from 'vitest';
import type { LedgerEntry, OrderEvent } from '@smartapp/core';
import {
  buildMessengerUrl,
  formatCountdown,
  formatManilaTime,
  formatOrderNumber,
  isOrderCancelled,
  proofWaits,
  readyAboutAt,
  receiptStamp,
  resolveReceiptSteps,
} from './receipt-rules';

describe('formatOrderNumber', () => {
  it('formats order numbers with leading zeros up to 3 digits', () => {
    expect(formatOrderNumber(1)).toBe('#001');
    expect(formatOrderNumber(42)).toBe('#042');
    expect(formatOrderNumber(123)).toBe('#123');
    expect(formatOrderNumber(1000)).toBe('#1000');
  });
});

describe('formatCountdown', () => {
  it('formats minutes and seconds with tabular zero-padded digits', () => {
    const now = new Date('2026-10-25T12:00:00.000Z');
    const expiresAt = new Date('2026-10-25T12:24:13.000Z');
    const result = formatCountdown(expiresAt, now);

    expect(result.minutes).toBe(24);
    expect(result.seconds).toBe(13);
    expect(result.formatted).toBe('24:13');
    expect(result.isExpired).toBe(false);
    expect(result.shouldAnnounce).toBe(false);
  });

  it('sets shouldAnnounce to true ONLY at 10 minutes, 5 minutes, and 1 minute checkpoints', () => {
    const base = new Date('2026-10-25T12:00:00.000Z');

    // 10 minutes = 600s
    const at10m = new Date(base.getTime() + 600 * 1000);
    expect(formatCountdown(at10m, base).shouldAnnounce).toBe(true);

    // 9 min 59 sec = 599s (should not announce)
    const at9m59s = new Date(base.getTime() + 599 * 1000);
    expect(formatCountdown(at9m59s, base).shouldAnnounce).toBe(false);

    // 5 minutes = 300s
    const at5m = new Date(base.getTime() + 300 * 1000);
    expect(formatCountdown(at5m, base).shouldAnnounce).toBe(true);

    // 1 minute = 60s
    const at1m = new Date(base.getTime() + 60 * 1000);
    expect(formatCountdown(at1m, base).shouldAnnounce).toBe(true);

    // 59 seconds
    const at59s = new Date(base.getTime() + 59 * 1000);
    expect(formatCountdown(at59s, base).shouldAnnounce).toBe(false);
  });

  it('marks expired countdown at 0 or in the past', () => {
    const now = new Date('2026-10-25T12:00:00.000Z');
    const past = new Date('2026-10-25T11:59:00.000Z');
    const result = formatCountdown(past, now);

    expect(result.isExpired).toBe(true);
    expect(result.formatted).toBe('00:00');
    expect(result.totalSecs).toBe(0);
  });

  it('handles null/undefined expiresAt safely', () => {
    const result = formatCountdown(null);
    expect(result.isExpired).toBe(true);
    expect(result.formatted).toBe('00:00');
  });
});

describe('buildMessengerUrl', () => {
  it('builds clean m.me URL with encoded parameters', () => {
    const url = buildMessengerUrl('@kantosmash', 'Order #042');
    expect(url).toBe('https://m.me/kantosmash?text=Order%20%23042');
  });
});

describe('resolveReceiptSteps', () => {
  it('generates delivery steps with the kitchen word for food and tracks progress', () => {
    const events: readonly OrderEvent[] = [
      { status: 'placed', at: '2026-10-25T04:00:00.000Z' },
      { status: 'preparing', at: '2026-10-25T04:05:00.000Z' },
    ];

    const steps = resolveReceiptSteps(
      {
        type: 'delivery',
        status: 'preparing',
        events,
        paymentMethod: 'cod',
        paymentStatus: 'unpaid',
        paidAmount: 0,
      },
      'food',
    );
    expect(steps.map((s) => s.id)).toEqual([
      'placed',
      'preparing',
      'ready',
      'out_for_delivery',
      'completed',
    ]);
    expect(steps[0]?.state).toBe('completed');
    expect(steps[0]?.timestamp).toBeTruthy();
    expect(steps[1]?.label).toBe('In the kitchen');
    expect(steps[1]?.state).toBe('current');
    expect(steps[2]?.label).toBe('Ready for the rider');
    expect(steps[2]?.state).toBe('upcoming');
    expect(steps[4]?.state).toBe('upcoming');
  });

  it('generates pickup steps with the packing word for retail', () => {
    const steps = resolveReceiptSteps(
      {
        type: 'pickup',
        status: 'ready',
        events: [],
        paymentMethod: 'cash',
        paymentStatus: 'unpaid',
        paidAmount: 0,
      },
      'retail',
    );
    expect(steps.map((s) => [s.id, s.state])).toEqual([
      ['placed', 'completed'],
      ['preparing', 'completed'],
      ['ready', 'current'],
      ['completed', 'upcoming'],
    ]);
    expect(steps[1]?.label).toBe('Packing');
    expect(steps[2]?.label).toBe('Ready for pickup');
  });

  it('adds the payment step for transfers and waits on it until the shop checks', () => {
    const order = {
      type: 'pickup',
      status: 'placed',
      events: [],
      paymentMethod: 'gcash',
      paymentStatus: 'pending',
      paidAmount: 0,
    } as const;
    const waiting = resolveReceiptSteps(order, 'food');
    expect(waiting.map((s) => [s.id, s.state])).toEqual([
      ['placed', 'completed'],
      ['paid', 'current'],
      ['preparing', 'upcoming'],
      ['ready', 'upcoming'],
      ['completed', 'upcoming'],
    ]);
    // The step happening now reads in the present tense, with "Now" and no dashes.
    expect(waiting[1]?.label).toBe('Checking payment');
    expect(waiting[1]?.timestamp).toBe('Now');
    expect(waiting[3]?.timestamp).toBeNull();
    const paid = resolveReceiptSteps(
      { ...order, paymentStatus: 'paid', paidAmount: 30000 },
      'food',
    );
    expect(paid.map((s) => s.state).slice(0, 3)).toEqual(['completed', 'completed', 'current']);
    expect(paid[1]?.label).toBe('Payment checked');
    // The downpayment is in and the rest is collected later (T195): the payment step is done too.
    const partPaid = resolveReceiptSteps(
      { ...order, paymentStatus: 'unpaid', paidAmount: 15000 },
      'food',
    );
    expect(partPaid.map((s) => s.state).slice(0, 3)).toEqual(['completed', 'completed', 'current']);
  });

  it('shows the ready estimate on the Ready step', () => {
    const order = {
      type: 'pickup',
      status: 'preparing',
      scheduledAt: null,
      placedAt: '2026-10-25T04:00:00.000Z',
      startBy: '2026-10-25T04:00:00.000Z',
      events: [{ status: 'preparing', at: '2026-10-25T04:05:00.000Z' }],
      paymentMethod: 'cash',
      paymentStatus: 'unpaid',
      paidAmount: 0,
    } as const;
    const readyAt = readyAboutAt(order, 20);
    expect(readyAt).toBe('2026-10-25T04:25:00.000Z');
    const steps = resolveReceiptSteps(order, 'food', readyAt);
    expect(steps.find((s) => s.id === 'ready')?.timestamp).toMatch(/^about 12:25\sPM$/);
    // No estimate while a transfer waits on payment, or for a scheduled order.
    expect(
      readyAboutAt({ ...order, paymentMethod: 'gcash', paymentStatus: 'pending' }, 20),
    ).toBeNull();
    expect(readyAboutAt({ ...order, scheduledAt: '2026-10-25T08:00:00.000Z' }, 20)).toBeNull();
    // A booking the shop changed to as soon as possible counts from then, not from the day it was placed.
    expect(
      readyAboutAt(
        { ...order, status: 'placed', events: [], startBy: '2026-10-27T02:00:00.000Z' },
        20,
      ),
    ).toBe('2026-10-27T02:20:00.000Z');
  });

  it('marks every step done once the order is completed', () => {
    const steps = resolveReceiptSteps(
      {
        type: 'pickup',
        status: 'completed',
        events: [],
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        paidAmount: 30000,
      },
      'food',
    );
    expect(steps.every((s) => s.state === 'completed')).toBe(true);
  });
});

describe('formatManilaTime and isOrderCancelled', () => {
  it('formats Manila time', () => {
    const time = formatManilaTime('2026-10-25T04:00:00.000Z');
    expect(time).toMatch(/\d{1,2}:\d{2}\s+(AM|PM)/);
  });

  it('identifies cancelled and expired statuses', () => {
    expect(isOrderCancelled('cancelled')).toBe(true);
    expect(isOrderCancelled('expired')).toBe(true);
    expect(isOrderCancelled('completed')).toBe(false);
    expect(isOrderCancelled('placed')).toBe(false);
  });
});

describe('proofWaits (T199)', () => {
  it('waits from the moment the photo is sent, then follows the order', () => {
    expect(proofWaits('unpaid', 0, null)).toBe(false);
    // Just sent: the order on this phone has not caught up yet.
    expect(proofWaits('unpaid', 0, 0)).toBe(true);
    expect(proofWaits('pending', 1, 0)).toBe(true);
    // The shop said no: the customer can send another photo without closing the chat.
    expect(proofWaits('unpaid', 1, 0)).toBe(false);
  });
});

describe('receiptStamp (T199)', () => {
  const entry = (kind: LedgerEntry['kind'], orderNo: number): LedgerEntry => ({
    kind,
    delta: 1,
    reasonCategory: null,
    orderNo,
    at: '2026-10-25T04:00:00.000Z',
  });

  it('says earned only when this order really earned one', () => {
    expect(receiptStamp(12, true, [entry('earned', 12)], true)).toBe('earned');
    expect(receiptStamp(12, true, [entry('earned', 11)], true)).toBeNull();
    expect(receiptStamp(12, true, [], false)).toBeNull();
  });

  it('an open order: on its way, or the limit is reached', () => {
    expect(receiptStamp(12, false, [entry('pending', 12)], false)).toBe('pending');
    expect(receiptStamp(12, false, [entry('earned', 11)], true)).toBe('limit');
    expect(receiptStamp(12, false, [], false)).toBeNull();
  });
});
