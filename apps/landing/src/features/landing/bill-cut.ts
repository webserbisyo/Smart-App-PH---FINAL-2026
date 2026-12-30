// The torn line down the ₱100 bill: the same uneven line for both halves, at the commission rate.
const STEPS = 18;
const UNEVEN = Array.from(
  { length: STEPS + 1 },
  (_, i) => Math.sin(i * 2.3) * 0.7 + Math.sin(i * 5.1) * 0.55,
);
// How much white paper shows past the print.
const PAPER = 0.9;

function cutLine(x: number, shift: number): string {
  return UNEVEN.map(
    (step, i) => `${(x + step + shift).toFixed(2)}% ${((i / STEPS) * 100).toFixed(1)}%`,
  ).join(',');
}

export function billCut(rate: number) {
  const x = 100 - rate;
  const left = (shift: number) => `polygon(0 0,${cutLine(x, shift)},0 100%)`;
  const right = (shift: number) => `polygon(100% 0,${cutLine(x, shift)},100% 100%)`;
  return {
    '--you': left(0),
    '--you-paper': left(PAPER),
    '--app': right(0),
    '--app-paper': right(-PAPER),
    '--app-middle': `${100 - rate / 2}%`,
    '--cut': `${x}%`,
  } as const;
}
