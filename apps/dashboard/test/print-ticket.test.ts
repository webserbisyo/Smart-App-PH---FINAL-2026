import { describe, expect, it } from 'vitest';
import { lineDetails, ticketPaymentLine } from '../src/app/orders/ticket-lines';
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

  it('knows the three papers and nothing else', () => {
    expect(TICKET_PAPERS).toEqual(['80', '58', 'a4']);
    expect(TicketPaperEnum.safeParse('letter').success).toBe(false);
  });
});
