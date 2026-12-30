import type { Dots } from './dots.js';
import { type PrintBlock, type PrintDoc, type RollPaper, type TextSize } from './print-doc.js';

/**
 * What a receipt printer is sent (T234): ESC/POS, the language nearly every small Bluetooth printer speaks. Letters go as
 * letters, because that prints fast and sharp on a cheap printer; only the logo, the stamps and the QR go as dots. Pure:
 * the same paper always gives the same bytes, so the tests can read them back.
 */
const ESC = 0x1b;
const GS = 0x1d;
const FS = 0x1c;

/** Letters on one line, in the printer's normal size. */
export const COLUMNS: Readonly<Record<RollPaper, number>> = { '58': 32, '80': 48 };

/** Printers with a small memory take a picture in slices. */
const SLICE_ROWS = 64;

// The letters above plain English that our shops use, as code page 437 has them. It is the page every ESC/POS printer
// starts with, so nothing has to be chosen by hand.
const PAGE_437: ReadonlyMap<string, number> = new Map([
  ['ñ', 0xa4],
  ['Ñ', 0xa5],
  ['é', 0x82],
  ['É', 0x90],
]);

const PLAIN: ReadonlyMap<string, string> = new Map([
  // No small printer has the peso sign; receipts here print a P.
  ['₱', 'P'],
  ['×', 'x'],
  ['·', '-'],
  ['•', '-'],
  ['–', '-'],
  ['—', '-'],
  ['−', '-'],
  ['‘', "'"],
  ['’', "'"],
  ['“', '"'],
  ['”', '"'],
  ['…', '...'],
  ['™', ''],
]);

const ACCENTS = /\p{Mark}/gu;
const PRINTS = /^[\x20-\x7e]*$/;

/** The words with only letters the printer has. An emoji goes; a letter it can't print is a question mark. */
export function printable(text: string): string {
  let out = '';
  for (const letter of text.normalize('NFC')) {
    if (PAGE_437.has(letter)) {
      out += letter;
      continue;
    }
    const plain =
      PLAIN.get(letter) ?? letter.normalize('NFKD').replace(ACCENTS, '').replace('⁄', '/');
    if (PRINTS.test(plain)) out += plain;
    else if (/\p{Letter}|\p{Number}/u.test(plain)) out += '?';
    else if (/\s/u.test(plain)) out += ' ';
  }
  return out.replace(/ {2,}/g, ' ').trim();
}

/** Lines no longer than `width`, broken between words; a word longer than a line is cut. */
export function wrapText(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ').filter(Boolean)) {
    if (line && line.length + 1 + word.length <= width) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    let rest = word;
    while (rest.length > width) {
      lines.push(rest.slice(0, width));
      rest = rest.slice(width);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

/** A name on the left and an amount on the right. A long name goes on below; an amount never breaks. */
export function pairLines(left: string, right: string, width: number): string[] {
  if (!right) return wrapText(left, width);
  // An amount as long as the paper stands on its own line under the name.
  const room = width - right.length - 1;
  if (room < Math.floor(width / 3))
    return [...wrapText(left, width), right.slice(0, width).padStart(width)];
  const [first = '', ...rest] = wrapText(left, room);
  return [first.padEnd(room + 1) + right, ...rest];
}

type Scale = { bits: number; wide: number };

/** The printer only doubles: high for a total or the shop's name, high and wide for the number and the code. */
function scaleOf(size: TextSize): Scale {
  if (size >= 40) return { bits: 0x11, wide: 2 };
  if (size >= 24) return { bits: 0x01, wide: 1 };
  return { bits: 0x00, wide: 1 };
}

class Bytes {
  private readonly parts: number[] = [];

  push(...bytes: number[]) {
    this.parts.push(...bytes);
  }

  data(bytes: Uint8Array) {
    for (const byte of bytes) this.parts.push(byte);
  }

  line(text: string) {
    for (const letter of text) this.parts.push(PAGE_437.get(letter) ?? letter.charCodeAt(0));
    this.parts.push(0x0a);
  }

  done(): Uint8Array<ArrayBuffer> {
    return Uint8Array.from(this.parts);
  }
}

/** The pictures of a paper as dots: its logo, stamps and QR. A block without one is left out. */
export type DocDots = ReadonlyMap<PrintBlock, Dots>;

export function escpos(doc: PrintDoc, paper: RollPaper, dots: DocDots): Uint8Array<ArrayBuffer> {
  const columns = COLUMNS[paper];
  const out = new Bytes();
  const look = (o: { size?: TextSize; bold?: boolean; center?: boolean }) => {
    out.push(ESC, 0x61, o.center ? 1 : 0);
    out.push(ESC, 0x45, o.bold ? 1 : 0);
    out.push(GS, 0x21, scaleOf(o.size ?? 20).bits);
  };

  // Start clean, whatever the last job left behind; then switch off Chinese letters, which eat the ñ on many cheap
  // printers, and pick code page 437.
  out.push(ESC, 0x40, FS, 0x2e, ESC, 0x74, 0x00);

  for (const block of doc) {
    switch (block.kind) {
      case 'text': {
        const indent = block.indent ? 2 : 0;
        const width = Math.floor(columns / scaleOf(block.size).wide) - indent;
        look(block);
        for (const line of wrapText(printable(block.text), width))
          out.line(' '.repeat(indent) + line);
        break;
      }
      case 'pair': {
        const left = printable(block.left);
        const right = printable(block.right);
        const { wide } = scaleOf(block.size);
        // "#042 WALK-IN" in the big size fits the small paper; what does not goes one size down.
        const fits = wide === 1 || left.length + right.length + 1 <= Math.floor(columns / wide);
        look(fits ? block : { ...block, size: 24 });
        const width = fits ? Math.floor(columns / wide) : columns;
        for (const line of pairLines(left, right, width)) out.line(line);
        break;
      }
      case 'box': {
        const edge = `+${'-'.repeat(columns - 2)}+`;
        look({ bold: true });
        out.line(edge);
        for (const line of wrapText(printable(block.text), columns - 4)) {
          const free = columns - 2 - line.length;
          const before = Math.floor(free / 2);
          out.line(`|${' '.repeat(before)}${line}${' '.repeat(free - before)}|`);
        }
        out.line(edge);
        break;
      }
      case 'rule':
        look({});
        out.line('-'.repeat(columns));
        break;
      case 'gap':
        // Feed that many dots.
        out.push(ESC, 0x4a, Math.min(255, block.size));
        break;
      case 'logo':
      case 'stamps':
      case 'qr': {
        const picture = dots.get(block);
        if (!picture) break;
        look({});
        image(out, picture);
        if (block.kind === 'logo') out.push(ESC, 0x4a, 8);
        break;
      }
    }
  }

  // Past the tear bar; a wide printer also cuts. The small ones have no knife and some print the command as letters.
  out.push(ESC, 0x64, 4);
  if (paper === '80') out.push(GS, 0x56, 0x42, 0x00);
  return out.done();
}

function image(out: Bytes, { rowBytes, height, data }: Dots) {
  for (let from = 0; from < height; from += SLICE_ROWS) {
    const rows = Math.min(SLICE_ROWS, height - from);
    out.push(GS, 0x76, 0x30, 0x00, rowBytes & 0xff, rowBytes >> 8, rows & 0xff, rows >> 8);
    out.data(data.subarray(from * rowBytes, (from + rows) * rowBytes));
  }
}
