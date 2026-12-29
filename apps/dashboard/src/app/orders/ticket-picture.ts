import type { BoardOrder, OwnerOrder } from '@smartapp/core';
import { formatPeso, formatPhPhone, ordersWords } from '@smartapp/core';
import { slipStateWords } from '@smartapp/core/rules/order-summary';
import { PRINT_INK } from '@smartapp/core/rules/order-summary';
import { qrSvgDataUrl } from '@smartapp/ui/lib/qr-svg';
import type { TicketPaper } from './ticket-paper.js';
import { orderNoLabel } from './order-ticket-label.js';
import {
  clockOrDay,
  lineDetails,
  ticketIsVoid,
  ticketPaymentLine,
  ticketStateLine,
  ticketWho,
} from './ticket-lines.js';

/**
 * The printed ticket as a picture (T170), for owners whose phone can't reach their printer from the browser
 * (every iPhone, and Bluetooth printers): saved to Photos and printed from the printer's own app, which
 * prints a picture dot for dot. As wide as the roll prints at 203 dpi (8 dots a millimetre): 48 mm on a
 * 58 mm roll, 72 mm on an 80 mm roll and for A4. Pure black on white, so a thermal printer has no greys
 * to dither. Same lines as the printed ticket (print-ticket.tsx), drawn on a canvas, nothing to download.
 */
export const TICKET_PICTURE_WIDTH: Record<TicketPaper, number> = { '58': 384, '80': 576, a4: 576 };

const INK = PRINT_INK.black;
const PAPER = PRINT_INK.white;
const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

export interface TicketPictureInput {
  order: OwnerOrder;
  shopName: string;
  receiptUrl: string;
  now: Date;
  memberStamps?: BoardOrder['memberStamps'] | undefined;
  paper: TicketPaper;
}

/** Draws top to bottom on a tall canvas, keeping track of how far down it got. */
class Pen {
  y: number;
  readonly left: number;
  readonly right: number;

  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly unit: number,
    width: number,
  ) {
    this.left = Math.round(8 * unit);
    this.right = width - this.left;
    this.y = Math.round(16 * unit);
  }

  get width(): number {
    return this.right - this.left;
  }

  font(size: number, bold = false): number {
    const px = Math.round(size * this.unit);
    this.ctx.font = `${bold ? '700 ' : ''}${px}px ${FONT}`;
    return px;
  }

  /** Splits text into lines that fit, breaking a word that is longer than the line. */
  wrap(text: string, max: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (this.ctx.measureText(next).width <= max) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      let rest = word;
      while (this.ctx.measureText(rest).width > max && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && this.ctx.measureText(rest.slice(0, cut)).width > max) cut -= 1;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    if (line) lines.push(line);
    return lines.length > 0 ? lines : [''];
  }

  text(
    value: string,
    opts: { size?: number; bold?: boolean; align?: 'left' | 'center'; indent?: number } = {},
  ) {
    const px = this.font(opts.size ?? 20, opts.bold);
    const indent = Math.round((opts.indent ?? 0) * this.unit);
    const lineHeight = Math.round(px * 1.3);
    this.ctx.textAlign = opts.align === 'center' ? 'center' : 'left';
    const x = opts.align === 'center' ? (this.left + this.right) / 2 : this.left + indent;
    for (const line of this.wrap(value, this.width - indent)) {
      this.ctx.fillText(line, x, this.y + px);
      this.y += lineHeight;
    }
  }

  /** A name on the left (wrapping) and an amount on the right, on the first line. */
  split(left: string, right: string, opts: { size?: number; bold?: boolean } = {}) {
    const px = this.font(opts.size ?? 20, opts.bold);
    const lineHeight = Math.round(px * 1.3);
    const rightWidth = this.ctx.measureText(right).width;
    const gap = Math.round(12 * this.unit);
    const lines = this.wrap(left, Math.max(this.width - rightWidth - gap, this.width / 2));
    this.ctx.textAlign = 'right';
    this.ctx.fillText(right, this.right, this.y + px);
    this.ctx.textAlign = 'left';
    for (const line of lines) {
      this.ctx.fillText(line, this.left, this.y + px);
      this.y += lineHeight;
    }
  }

  gap(size: number) {
    this.y += Math.round(size * this.unit);
  }

  rule() {
    this.gap(8);
    this.ctx.save();
    this.ctx.lineWidth = Math.max(1, Math.round(2 * this.unit));
    this.ctx.setLineDash([Math.round(6 * this.unit), Math.round(4 * this.unit)]);
    this.ctx.beginPath();
    this.ctx.moveTo(this.left, this.y);
    this.ctx.lineTo(this.right, this.y);
    this.ctx.stroke();
    this.ctx.restore();
    this.gap(10);
  }

  /** The state box: bold words in a thick frame, the line the kitchen must not miss. */
  box(value: string) {
    const px = this.font(20, true);
    const pad = Math.round(6 * this.unit);
    const lines = this.wrap(value, this.width - pad * 4);
    const lineHeight = Math.round(px * 1.3);
    const height = lines.length * lineHeight + pad * 2;
    this.ctx.save();
    this.ctx.lineWidth = Math.max(2, Math.round(3 * this.unit));
    this.ctx.strokeRect(this.left, this.y, this.width, height);
    this.ctx.restore();
    this.ctx.textAlign = 'center';
    let y = this.y + pad;
    for (const line of lines) {
      this.ctx.fillText(line, (this.left + this.right) / 2, y + px);
      y += lineHeight;
    }
    this.y += height;
  }
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** The ticket picture as a PNG blob. */
export async function drawTicketPicture(input: TicketPictureInput): Promise<Blob> {
  const { order, shopName, receiptUrl, now, memberStamps, paper } = input;
  const P = ordersWords.print;
  const width = TICKET_PICTURE_WIDTH[paper];
  const unit = width / 384;
  const qrSize = Math.round(168 * unit);
  const qr = await loadImage(await qrSvgDataUrl(receiptUrl, INK, PAPER, { width: qrSize }));

  // A tall sheet first; the picture is cut to what was drawn.
  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = Math.round(6000 * unit);
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  const pen = new Pen(ctx, unit, width);

  pen.text(shopName.toUpperCase(), { size: 20, bold: true, align: 'center' });
  pen.rule();
  pen.split(orderNoLabel(order.orderNo), ordersWords.types[order.type].toUpperCase(), {
    size: 40,
    bold: true,
  });
  pen.gap(6);
  pen.box(ticketStateLine(order));
  pen.gap(8);
  pen.text(P.due(clockOrDay(order.dueAt, now)), { size: 20, bold: true });
  pen.text(P.placed(clockOrDay(order.placedAt, now)), { size: 18 });
  pen.rule();
  const who = ticketWho(order, memberStamps);
  if (who) pen.split(order.customerName, who, { size: 20, bold: true });
  else pen.text(order.customerName, { size: 20, bold: true });
  if (order.customerPhone) pen.text(formatPhPhone(order.customerPhone), { size: 18 });
  if (order.type === 'delivery' && order.deliveryAddress) {
    pen.text(P.deliverTo(order.deliveryAddress), { size: 18 });
  }
  pen.rule();

  for (const line of order.lines) {
    pen.split(`${line.qty}x ${line.name}`, formatPeso(line.lineTotal), { size: 20 });
    for (const detail of lineDetails(line)) pen.text(detail, { size: 18, indent: 16 });
    pen.gap(4);
  }
  if (order.totals.deliveryFee > 0) {
    pen.split(P.deliveryFee, formatPeso(order.totals.deliveryFee), { size: 20 });
  }
  const note = order.note?.trim();
  if (note || order.rewardTitle) {
    pen.rule();
    if (note) pen.text(P.note(note), { size: 20, bold: true });
    if (order.rewardTitle) pen.text(P.prize(order.rewardTitle), { size: 20, bold: true });
  }
  pen.rule();
  pen.split(P.subtotal, formatPeso(order.totals.subtotal + order.totals.deliveryFee), { size: 18 });
  if (order.totals.discount > 0) {
    pen.split(order.discountLabel ?? P.discount, formatPeso(-order.totals.discount), { size: 18 });
  }
  pen.split(P.total, formatPeso(order.totals.total), { size: 24, bold: true });
  if (order.returnedAmount > 0) {
    pen.split(slipStateWords.givenBack, formatPeso(-order.returnedAmount), { size: 18 });
  }
  pen.rule();
  pen.text(ticketPaymentLine(order).toUpperCase(), { size: 20, bold: true, align: 'center' });
  pen.rule();

  ctx.drawImage(qr, Math.round((width - qrSize) / 2), pen.y, qrSize, qrSize);
  pen.y += qrSize;
  pen.gap(8);
  if (!ticketIsVoid(order)) {
    pen.text(P.code(order.type), { size: 18, align: 'center' });
    pen.text(order.pickupCode, { size: 40, bold: true, align: 'center' });
  }
  pen.text(P.scan, { size: 18, align: 'center' });
  pen.gap(8);
  pen.text(P.footer, { size: 16, align: 'center' });
  pen.gap(24);

  const picture = document.createElement('canvas');
  picture.width = width;
  picture.height = Math.min(pen.y, sheet.height);
  const out = picture.getContext('2d');
  if (!out) throw new Error('canvas_unavailable');
  out.drawImage(sheet, 0, 0);
  return new Promise((resolve, reject) =>
    picture.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('canvas_unavailable'))),
      'image/png',
    ),
  );
}
