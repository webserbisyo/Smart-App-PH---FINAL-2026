import { LOGO_DOTS, PAPER_DOTS, type RollPaper, STAMP, stampRows } from './print-doc.js';

/** A picture as a receipt printer wants it: one bit a dot, 1 is black, every row full bytes and as wide as the paper. */
export interface Dots {
  rowBytes: number;
  height: number;
  data: Uint8Array;
}

function blank(paper: RollPaper, height: number): Dots {
  const rowBytes = PAPER_DOTS[paper] / 8;
  return { rowBytes, height, data: new Uint8Array(rowBytes * height) };
}

function put(dots: Dots, x: number, y: number): void {
  const at = y * dots.rowBytes + (x >> 3);
  const byte = dots.data[at];
  if (byte !== undefined && x >= 0) dots.data[at] = byte | (0x80 >> (x & 7));
}

/** The room the QR takes; each square is a whole number of dots, so a phone reads it clean. */
const QR_DOTS: Readonly<Record<RollPaper, number>> = { '58': 200, '80': 240 };

/** The wide roll has more room, but nobody needs stamps half as big again. */
const STAMP_SCALE: Readonly<Record<RollPaper, number>> = { '58': 1, '80': 1.2 };

/** The QR in the middle of the paper. */
export function qrDots(matrix: readonly (readonly boolean[])[], paper: RollPaper): Dots {
  const size = matrix.length;
  const square = Math.max(3, Math.floor(QR_DOTS[paper] / size));
  const dots = blank(paper, size * square);
  const left = Math.floor((PAPER_DOTS[paper] - size * square) / 2);
  matrix.forEach((row, my) =>
    row.forEach((dark, mx) => {
      if (!dark) return;
      for (let y = 0; y < square; y += 1)
        for (let x = 0; x < square; x += 1) put(dots, left + mx * square + x, my * square + y);
    }),
  );
  return dots;
}

/** The stamp card: a full circle for a stamp they have, a ring for one still to get. */
export function stampDots(have: number, goal: number, paper: RollPaper): Dots {
  const scale = STAMP_SCALE[paper];
  const size = Math.round(STAMP.size * scale);
  const step = size + Math.round(STAMP.gap * scale);
  const ring = Math.max(2, Math.round(3 * scale));
  const rows = stampRows(have, goal);
  const dots = blank(paper, rows.length * step);
  const middle = (size - 1) / 2;
  rows.forEach((row, r) => {
    const left = Math.floor((PAPER_DOTS[paper] - (row.length * step - (step - size))) / 2);
    row.forEach((full, i) => {
      for (let y = 0; y < size; y += 1)
        for (let x = 0; x < size; x += 1) {
          const far = Math.hypot(x - middle, y - middle);
          if (far <= size / 2 && (full || far > size / 2 - ring))
            put(dots, left + i * step + x, r * step + y);
        }
    });
  });
  return dots;
}

/**
 * A photo or logo in black dots only: each dot's leftover grey goes to its neighbours (Floyd and Steinberg), so soft
 * colours still show. `rgba` is what a canvas gives back; see-through counts as white paper.
 */
export function pictureDots(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  paper: RollPaper,
): Dots {
  const dots = blank(paper, height);
  const left = Math.floor((PAPER_DOTS[paper] - width) / 2);
  const grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i += 1) {
    const [r = 255, g = 255, b = 255, a = 0] = rgba.subarray(i * 4, i * 4 + 4);
    const light = 0.299 * r + 0.587 * g + 0.114 * b;
    grey[i] = 255 - (255 - light) * (a / 255);
  }
  const spread = (x: number, y: number, amount: number) => {
    if (x < 0 || x >= width || y >= height) return;
    const at = y * width + x;
    grey[at] = (grey[at] ?? 255) + amount;
  };
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const value = grey[y * width + x] ?? 255;
      const black = value < 128;
      if (black) put(dots, left + x, y);
      const off = value - (black ? 0 : 255);
      spread(x + 1, y, (off * 7) / 16);
      spread(x - 1, y + 1, (off * 3) / 16);
      spread(x, y + 1, (off * 5) / 16);
      spread(x + 1, y + 1, off / 16);
    }
  return dots;
}

/** How big the logo prints on this paper. */
export function logoSide(paper: RollPaper): number {
  return Math.round((LOGO_DOTS * PAPER_DOTS[paper]) / PAPER_DOTS['58']);
}
