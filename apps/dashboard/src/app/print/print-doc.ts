/**
 * One paper from top to bottom, before anybody decides how it comes out (T234): on the screen, as a picture, or as what a
 * receipt printer understands. The order ticket and the shop's receipt are both one of these, so the three never disagree.
 * Sizes are dots on the small 58 mm roll, the paper every shop starts with.
 */
export type TextSize = 16 | 18 | 20 | 24 | 26 | 40;

export type PrintBlock =
  | { kind: 'logo'; src: string }
  | {
      kind: 'text';
      text: string;
      size: TextSize;
      bold?: boolean;
      center?: boolean;
      indent?: boolean;
    }
  // A name that wraps on the left, an amount on the right.
  | { kind: 'pair'; left: string; right: string; size: TextSize; bold?: boolean }
  // Bold words in a thick frame: what the kitchen must not miss.
  | { kind: 'box'; text: string }
  | { kind: 'stamps'; have: number; goal: number }
  | { kind: 'qr'; value: string; label: string }
  | { kind: 'rule' }
  | { kind: 'gap'; size: number };

export type PrintDoc = readonly PrintBlock[];

/** The dots a receipt printer puts across its paper: 48 mm on the 58 mm roll, 72 mm on the 80 mm one, 8 a millimetre. */
export const PAPER_DOTS = { '58': 384, '80': 576 } as const;
export type RollPaper = keyof typeof PAPER_DOTS;

/** The logo fits in a square this big, on the small roll. */
export const LOGO_DOTS = 112;

/** One stamp on the card and the space after it, on the small roll. */
export const STAMP = { size: 28, gap: 8, perRow: 10 } as const;

/** The card in rows of ten, true for a stamp they have. */
export function stampRows(have: number, goal: number): boolean[][] {
  const rows: boolean[][] = [];
  for (let from = 0; from < goal; from += STAMP.perRow) {
    const length = Math.min(STAMP.perRow, goal - from);
    rows.push(Array.from({ length }, (_, i) => from + i < have));
  }
  return rows;
}

/** A picture's size once it fits in a square, its shape kept. */
export function fitInside(width: number, height: number, side: number) {
  const scale = side / Math.max(width, height, 1);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
