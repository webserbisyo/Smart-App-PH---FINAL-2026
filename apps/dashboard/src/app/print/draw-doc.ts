import { PRINT_INK } from '@smartapp/core/rules/order-summary';
import { qrSvgDataUrl } from '@smartapp/ui/lib/qr-svg';
import {
  fitInside,
  LOGO_DOTS,
  type PrintBlock,
  type PrintDoc,
  STAMP,
  stampRows,
} from './print-doc.js';

/**
 * A paper as a picture (T170, T234), for the printer's own app on a phone that can't reach the printer from the browser
 * (every iPhone): as wide as the roll prints at 203 dots an inch, pure black on white so there are no greys to speckle.
 * Drawn on a canvas, nothing to download.
 */
const INK = PRINT_INK.black;
const PAPER = PRINT_INK.white;
const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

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

  /** A picture in the middle of the paper. */
  picture(img: CanvasImageSource, width: number, height: number) {
    const x = Math.round((this.left + this.right - width) / 2);
    this.ctx.drawImage(img, x, this.y, width, height);
    this.y += height;
  }

  /** The stamp card: a full circle for each stamp, an empty one for each still to get. */
  stamps(have: number, goal: number) {
    const size = Math.round(STAMP.size * this.unit);
    const step = size + Math.round(STAMP.gap * this.unit);
    this.ctx.save();
    this.ctx.lineWidth = Math.max(2, Math.round(3 * this.unit));
    for (const row of stampRows(have, goal)) {
      let x = (this.left + this.right - (row.length * step - (step - size))) / 2 + size / 2;
      for (const full of row) {
        this.ctx.beginPath();
        this.ctx.arc(x, this.y + size / 2, size / 2 - this.ctx.lineWidth / 2, 0, Math.PI * 2);
        if (full) this.ctx.fill();
        this.ctx.stroke();
        x += step;
      }
      this.y += step;
    }
    this.ctx.restore();
  }
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  // Without it a picture from another address spoils the canvas and nothing can be saved.
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  return img;
}

type Picture = ReadonlyMap<PrintBlock, HTMLImageElement>;

/** The QR and the shop's logo, loaded before anything is drawn. A logo that can't load is left out. */
async function pictures(doc: PrintDoc, qrSize: number): Promise<Picture> {
  const found = new Map<PrintBlock, HTMLImageElement>();
  await Promise.all(
    doc.map(async (block) => {
      if (block.kind === 'qr') {
        const url = await qrSvgDataUrl(block.value, INK, PAPER, { width: qrSize });
        found.set(block, await loadImage(url));
      }
      if (block.kind === 'logo') {
        const logo = await loadImage(block.src).catch(() => null);
        if (logo) found.set(block, logo);
      }
    }),
  );
  return found;
}

/** The paper as a PNG, `width` dots across. */
export async function drawDoc(doc: PrintDoc, width: number): Promise<Blob> {
  const unit = width / 384;
  const qrSize = Math.round(168 * unit);
  const images = await pictures(doc, qrSize);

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

  for (const block of doc) {
    switch (block.kind) {
      case 'text':
        pen.text(block.text, {
          size: block.size,
          bold: block.bold ?? false,
          align: block.center ? 'center' : 'left',
          indent: block.indent ? 16 : 0,
        });
        break;
      case 'pair':
        pen.split(block.left, block.right, { size: block.size, bold: block.bold ?? false });
        break;
      case 'box':
        pen.box(block.text);
        break;
      case 'rule':
        pen.rule();
        break;
      case 'gap':
        pen.gap(block.size);
        break;
      case 'stamps':
        pen.stamps(block.have, block.goal);
        break;
      case 'qr': {
        const qr = images.get(block);
        if (qr) pen.picture(qr, qrSize, qrSize);
        break;
      }
      case 'logo': {
        const logo = images.get(block);
        if (logo) {
          const side = Math.round(LOGO_DOTS * unit);
          const size = fitInside(logo.naturalWidth, logo.naturalHeight, side);
          pen.picture(logo, size.width, size.height);
          pen.gap(8);
        }
        break;
      }
    }
  }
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
