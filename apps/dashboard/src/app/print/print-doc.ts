/**
 * One paper from top to bottom, before anybody decides how it comes out (T234): on the screen, as a picture, or as what a
 * receipt printer understands. The order ticket and the shop's receipt are both one of these, so the three never disagree.
 * Sizes are dots on the small 58 mm roll, the paper every shop starts with.
 */
export {
  stampRows,
  STAMP,
  type PrintBlock,
  type PrintDoc,
  type TextSize,
} from '@smartapp/core/rules/receipt-paper';

/** The dots a receipt printer puts across its paper: 48 mm on the 58 mm roll, 72 mm on the 80 mm one, 8 a millimetre. */
export const PAPER_DOTS = { '58': 384, '80': 576 } as const;
export type RollPaper = keyof typeof PAPER_DOTS;

/** The logo fits in a square this big, on the small roll. */
export const LOGO_DOTS = 112;

/** A picture's size once it fits in a square, its shape kept. */
export function fitInside(width: number, height: number, side: number) {
  const scale = side / Math.max(width, height, 1);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
