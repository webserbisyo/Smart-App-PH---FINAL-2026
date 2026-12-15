import { describe, expect, it } from 'vitest';
import {
  lineDetails,
  ticketIsVoid,
  ticketPaymentLine,
  ticketStateLine,
} from '../src/app/orders/ticket-lines';
import { TICKET_PICTURE_WIDTH } from '../src/app/orders/ticket-picture';
import { TICKET_PAPERS, TicketPaperEnum } from '../src/app/orders/ticket-paper';

const totals = { subtotal: 45700, discount: 0, deliveryFee: 0, total: 45700 };

describe('printed ticket (T131)', () => {
  it('puts the size, each add-on and the line note on their own lines', () => {
    expect(
      lineDetails({
        name: 'Cheese Fries',
        variantLabel: 'Regular',
        optionLabels: ['Kanto sauce', 'Extra cheese'],
        note: '  no salt ',
        qty: 2,
        unitPrice: 11900,
        lineTotal: 23800,
        itemId: 'item_1',
        variantId: 'var_1',
        optionIds: [],
      }),
    ).toEqual(['Regular', '+ Kanto sauce', '+ Extra cheese', 'Note: no salt']);
  });

  it('says what is left to collect for unpaid cash and cash on delivery', () => {
    expect(
      ticketPaymentLine({ paymentMethod: 'cash', paymentStatus: 'unpaid', paidAmount: 0, totals }),
    ).toMatch(/COLLECT ₱457/);
    expect(
      ticketPaymentLine({
        paymentMethod: 'cod',
        paymentStatus: 'unpaid',
        paidAmount: 20000,
        totals,
      }),
    ).toMatch(/COLLECT ₱257/);
  });

  it('shows the method and status otherwise', () => {
    expect(
      ticketPaymentLine({
        paymentMethod: 'gcash',
        paymentStatus: 'paid',
        paidAmount: 45700,
        totals,
      }),
    ).not.toMatch(/COLLECT/);
    expect(
      ticketPaymentLine({ paymentMethod: 'gcash', paymentStatus: 'unpaid', paidAmount: 0, totals }),
    ).not.toMatch(/COLLECT/);
  });

  it('puts the order state in the box under the number (T170)', () => {
    const base = { paidAmount: 0, totals };
    expect(
      ticketStateLine({
        ...base,
        status: 'cancelled',
        paymentMethod: 'gcash',
        paymentStatus: 'refunded',
      }),
    ).toBe('CANCELLED · REFUNDED');
    expect(
      ticketStateLine({
        ...base,
        status: 'expired',
        paymentMethod: 'gcash',
        paymentStatus: 'unpaid',
      }),
    ).toBe('EXPIRED · NOT PLACED');
    expect(
      ticketStateLine({
        ...base,
        status: 'placed',
        paymentMethod: 'gcash',
        paymentStatus: 'unpaid',
      }),
    ).toBe('NOT PAID YET · CHECK GCASH');
    expect(
      ticketStateLine({
        ...base,
        status: 'placed',
        paymentMethod: 'cash',
        paymentStatus: 'unpaid',
      }),
    ).toBe('NOT PAID · COLLECT ₱457');
    expect(
      ticketStateLine({
        ...base,
        status: 'ready',
        paymentMethod: 'maya',
        paymentStatus: 'pending',
      }),
    ).toBe('PAYMENT PHOTO TO CHECK');
    expect(
      ticketStateLine({ ...base, status: 'ready', paymentMethod: 'maya', paymentStatus: 'paid' }),
    ).toBe('PAID');
    expect(ticketIsVoid({ status: 'cancelled' })).toBe(true);
    expect(ticketIsVoid({ status: 'expired' })).toBe(true);
    expect(ticketIsVoid({ status: 'ready' })).toBe(false);
  });

  it('draws the ticket picture at the roll width in dots (203 dpi)', () => {
    expect(TICKET_PICTURE_WIDTH).toEqual({ '58': 384, '80': 576, a4: 576 });
  });

  it('knows the three papers and nothing else', () => {
    expect(TICKET_PAPERS).toEqual(['80', '58', 'a4']);
    expect(TicketPaperEnum.safeParse('letter').success).toBe(false);
  });
});
