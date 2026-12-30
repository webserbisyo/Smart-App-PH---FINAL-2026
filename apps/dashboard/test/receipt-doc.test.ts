import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { RECEIPT_START, type ReceiptSettings, receiptWords } from '@smartapp/core';
import { qrMatrix } from '@smartapp/ui/lib/qr-matrix';
import { type Dots, pictureDots, qrDots, stampDots } from '../src/app/print/dots';
import {
  COLUMNS,
  type DocDots,
  escpos,
  pairLines,
  printable,
  wrapText,
} from '../src/app/print/escpos';
import {
  fitInside,
  PAPER_DOTS,
  type PrintBlock,
  type PrintDoc,
  stampRows,
} from '../src/app/print/print-doc';
import { receiptDoc, type ReceiptOrder, receiptQrLink } from '../src/app/print/receipt-doc';
import { dotsOf, print, wordsOf } from './pretend-printer';

const settings: ReceiptSettings = {
  look: RECEIPT_START,
  address: '28 Bayan-Bayanan Ave., Marikina City',
  reviewUrl: 'https://g.page/r/kanto/review',
  facebookUrl: null,
};
const order: ReceiptOrder = {
  orderNo: 42,
  type: 'walk_in',
  status: 'completed',
  placedAt: '2026-12-30T05:05:00.000Z',
  dueAt: '2026-12-30T05:05:00.000Z',
  scheduledAt: null,
  customerName: 'Walk-in',
  lines: [
    {
      name: 'Classic Smash',
      variantLabel: 'Double',
      optionLabels: ['Jalapeño'],
      note: '',
      qty: 2,
      lineTotal: 29_800,
    },
  ],
  totals: { subtotal: 29_800, discount: 0, deliveryFee: 0, total: 29_800 },
  discountLabel: null,
  rewardTitle: null,
  paymentMethod: 'cash',
  balanceMethod: null,
  paymentStatus: 'paid',
  paidAmount: 29_800,
  returnedAmount: 0,
  pickupCode: 'K7QX',
  takenBy: {
    kind: 'staff',
    person: { id: 's1', role: 'cashier', name: 'Mika Santos', avatar: null },
  },
  memberStamps: { have: 6, goal: 8 },
};
const make = (
  change: Partial<ReceiptOrder> = {},
  look: Partial<ReceiptSettings['look']> = {},
  received = 0,
): PrintDoc =>
  receiptDoc({
    order: { ...order, ...change },
    shopName: 'Kanto Smash Burgers',
    logo: 'https://pictures.test/logo.webp',
    shopUrl: 'https://kanto-smash.test',
    settings: { ...settings, look: { ...settings.look, ...look } },
    received,
  });
const text = (doc: PrintDoc): string[] =>
  doc.flatMap((b) =>
    b.kind === 'pair'
      ? [`${b.left} | ${b.right}`]
      : b.kind === 'text' || b.kind === 'box'
        ? [b.text]
        : [],
  );
const kinds = (doc: PrintDoc) => doc.map((b) => b.kind);

describe('the shop’s receipt (T234)', () => {
  it('shows the sale from top to bottom', () => {
    const doc = make({}, {}, 50_000);
    expect(text(doc)).toEqual([
      'Kanto Smash Burgers',
      '28 Bayan-Bayanan Ave., Marikina City',
      'Order #042 · Walk-in | 1:05 PM',
      'Served by Mika | 30 Dec 2026',
      '2× Classic Smash | ₱298',
      'Double',
      '+ Jalapeño',
      'Total | ₱298',
      'Cash ₱500 | Change ₱202',
      'Stamp card: 6 of 8',
      'Scan to order next time',
      'Salamat po! See you again.',
      'Not an official receipt',
    ]);
    expect(kinds(doc)).toContain('logo');
    expect(doc.find((b) => b.kind === 'qr')).toMatchObject({ value: 'https://kanto-smash.test' });
  });

  it('leaves out what the owner switched off', () => {
    const doc = make(
      {},
      { logo: false, address: false, served: false, stamps: false, qr: 'none', lastLine: '  ' },
    );
    expect(kinds(doc)).not.toContain('logo');
    expect(kinds(doc)).not.toContain('qr');
    expect(kinds(doc)).not.toContain('stamps');
    const lines = text(doc).join('\n');
    expect(lines).not.toMatch(/Bayan|Mika|Stamp|Salamat|Scan/);
    // This one never goes: it is not the shop's BIR receipt.
    expect(lines).toContain(receiptWords.paper.footer);
  });

  it('never prints a staff member’s whole name, and says nothing when the owner sold', () => {
    expect(text(make()).join('\n')).not.toContain('Santos');
    expect(text(make({ takenBy: { kind: 'owner' } })).join('\n')).not.toContain('Served');
    expect(text(make({ takenBy: null })).join('\n')).not.toContain('Served');
  });

  it('says what is still to pay, and never calls an unpaid order paid', () => {
    const unpaid = { status: 'placed', paymentStatus: 'unpaid', paidAmount: 0 } as const;
    expect(text(make(unpaid))).toContain('Still to pay | ₱298');
    const part = text(make({ ...unpaid, paidAmount: 10_000 }));
    expect(part).toContain('Cash | ₱100');
    expect(part).toContain('Still to pay | ₱198');
    expect(
      text(make({ ...unpaid, paymentStatus: 'pending', paymentMethod: 'gcash' })).join('\n'),
    ).not.toMatch(/GCash \| ₱/);
  });

  it('gives the code only while somebody still has to say it', () => {
    expect(text(make())).not.toContain('K7QX');
    expect(text(make({ status: 'preparing' }))).toContain('K7QX');
    expect(text(make({ type: 'pickup', status: 'completed' }))).not.toContain('K7QX');
  });

  it('marks a cancelled order, without its code, payment or stamps', () => {
    const doc = make({ status: 'cancelled', paymentStatus: 'refunded' });
    expect(kinds(doc)).toContain('box');
    expect(kinds(doc)).not.toContain('stamps');
    expect(text(doc)).not.toContain('K7QX');
    expect(text(doc).join('\n')).not.toMatch(/Change|Cash/);
  });

  it('adds up: subtotal, discount, delivery, then the total and what went back', () => {
    const doc = text(
      make({
        type: 'delivery',
        customerName: 'Ana Cruz',
        totals: { subtotal: 29_800, discount: 5_960, deliveryFee: 4_900, total: 28_740 },
        discountLabel: 'Senior discount',
        returnedAmount: 10_000,
      }),
    );
    expect(doc).toContain('For Ana Cruz');
    expect(doc).toContain('Subtotal | ₱298');
    expect(doc.find((l) => l.startsWith('Senior discount'))).toMatch(/₱59\.60$/);
    expect(doc).toContain('Delivery fee | ₱49');
    expect(doc.find((l) => l.startsWith('Given back'))).toMatch(/₱100$/);
  });

  it('drops the QR when the link it needs is gone', () => {
    expect(receiptQrLink({ ...settings.look, qr: 'review' }, settings, 'x')).toBe(
      settings.reviewUrl,
    );
    expect(kinds(make({}, { qr: 'facebook' }))).not.toContain('qr');
  });

  it('says a full card is ready', () => {
    expect(text(make({ memberStamps: { have: 8, goal: 8 } }))).toContain(receiptWords.paper.ready);
    expect(kinds(make({ memberStamps: null }))).not.toContain('stamps');
  });
});

describe('what the printer is sent (T234)', () => {
  const pictures = async (doc: PrintDoc, paper: '58' | '80'): Promise<DocDots> => {
    const found = new Map<PrintBlock, Dots>();
    for (const block of doc) {
      if (block.kind === 'qr') found.set(block, qrDots(await qrMatrix(block.value), paper));
      if (block.kind === 'stamps') found.set(block, stampDots(block.have, block.goal, paper));
    }
    return found;
  };

  it('uses only letters the printer has', () => {
    expect(printable('₱1,234.50 · 2× Jalapeño – “hot”')).toBe('P1,234.50 - 2x Jalapeño - "hot"');
    expect(printable('Crème brûlée ½')).toBe('Creme brulée 1/2');
    expect(printable('Halo-halo 🍧 Ñam')).toBe('Halo-halo Ñam');
    expect(printable('小明')).toBe('??');
    expect(printable('Café\u202Fau\u00A0lait')).toBe('Café au lait');
    // A name with an order to the printer hidden in it stays a name.
    expect(printable('A\u001b@B\u001dV')).toBe('A@BV');
  });

  it('breaks lines between words and never lets one run over', () => {
    expect(wrapText('Mushroom Swiss Smash with everything', 14)).toEqual([
      'Mushroom Swiss',
      'Smash with',
      'everything',
    ]);
    expect(wrapText('Supercalifragilistic', 8)).toEqual(['Supercal', 'ifragili', 'stic']);
    expect(pairLines('2x Classic Smash with cheese', 'P1,234.50', 24)).toEqual([
      '2x Classic     P1,234.50',
      'Smash with',
      'cheese',
    ]);
    expect(pairLines('Total', 'P123,456,789.00', 16)).toEqual(['Total', ' P123,456,789.00']);
  });

  for (const paper of ['58', '80'] as const) {
    it(`comes out whole on ${paper} mm paper`, async () => {
      const long: Partial<ReceiptOrder> = {
        status: 'preparing',
        customerName: 'Maria Concepcion Dela Rosa Villanueva-Santos',
        lines: [
          {
            name: 'Supercalifragilisticexpialidocious Burger Deluxe with everything on top',
            variantLabel: 'Extra large',
            optionLabels: ['Jalapeño', 'Piña'],
            note: 'no salt',
            qty: 12,
            lineTotal: 178_800_050,
          },
        ],
        totals: { subtotal: 178_800_050, discount: 0, deliveryFee: 0, total: 178_800_050 },
      };
      const doc = make(long, {}, 200_000_000);
      const paperOut = print(escpos(doc, paper, await pictures(doc, paper)));
      for (const part of paperOut)
        if (part.kind === 'line')
          expect(part.text.length * (part.wide ? 2 : 1)).toBeLessThanOrEqual(COLUMNS[paper]);
      const words = wordsOf(paperOut).join('\n');
      expect(words).toContain('P1,788,000.50');
      expect(words).toContain('+ Jalapeño');
      expect(words).toContain('Not an official receipt');
      for (const picture of dotsOf(paperOut)) {
        expect(picture.rowBytes * 8).toBe(PAPER_DOTS[paper]);
        expect(picture.rows).toBeLessThanOrEqual(64);
      }
      expect(paperOut.some((part) => part.kind === 'cut')).toBe(paper === '80');
    });

    it(`prints a QR a phone can read on ${paper} mm paper`, async () => {
      const link = 'https://kanto-smash.webserbisyo.com/o/tok_1234567890abcdef';
      const { rowBytes, height, data } = qrDots(await qrMatrix(link), paper);
      const width = rowBytes * 8;
      // White around it, as the paper has.
      const edge = 24;
      const rgba = new Uint8ClampedArray((height + edge * 2) * width * 4).fill(255);
      for (let y = 0; y < height; y += 1)
        for (let x = 0; x < width; x += 1)
          if ((data[y * rowBytes + (x >> 3)] ?? 0) & (0x80 >> (x & 7)))
            rgba.fill(0, ((y + edge) * width + x) * 4, ((y + edge) * width + x) * 4 + 3);
      expect(jsQR(rgba, width, height + edge * 2)?.data).toBe(link);
    });
  }

  it('leaves out a logo that could not load', () => {
    const doc = make();
    expect(dotsOf(print(escpos(doc, '58', new Map())))).toEqual([]);
  });
});

describe('dots', () => {
  it('fills a stamp for each one they have', () => {
    expect(stampRows(3, 5)).toEqual([[true, true, true, false, false]]);
    expect(stampRows(12, 20).map((row) => row.filter(Boolean).length)).toEqual([10, 2]);
    expect(stampDots(12, 20, '58').rowBytes).toBe(48);
  });

  it('keeps a logo’s shape and turns see-through into paper', () => {
    expect(fitInside(400, 100, 112)).toEqual({ width: 112, height: 28 });
    const clear = pictureDots(new Uint8ClampedArray(16 * 4 * 4), 16, 4, '58');
    expect(clear.data.every((byte) => byte === 0)).toBe(true);
    const black = new Uint8ClampedArray(16 * 4 * 4);
    for (let i = 3; i < black.length; i += 4) black[i] = 255;
    const ink = pictureDots(black, 16, 4, '58').data.reduce(
      (sum, byte) => sum + byte.toString(2).replaceAll('0', '').length,
      0,
    );
    expect(ink).toBe(64);
  });
});
