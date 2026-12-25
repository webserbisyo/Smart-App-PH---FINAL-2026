export type Point = readonly [x: number, y: number];

/**
 * The road through the pins: a soft curve that swings left and right between them. It goes straight down through
 * a way point (`straight`, by its place in the list), so there is no corner where no pin covers it.
 */
export function roadPath(
  pins: readonly Point[],
  swing: number,
  straight: ReadonlySet<number> = new Set(),
): string {
  const [first, ...rest] = pins;
  if (!first) return '';
  let from = first;
  let path = `M${from[0]} ${from[1]}`;
  rest.forEach((to, i) => {
    const drop = to[1] - from[1];
    const side = (i % 2 === 0 ? swing : -swing) * 1.6;
    const out = straight.has(i) ? 0 : side;
    const into = straight.has(i + 1) ? 0 : side;
    path += `C${from[0] + out} ${from[1] + drop * 0.33} ${to[0] - into} ${to[1] - drop * 0.33} ${to[0]} ${to[1]}`;
    from = to;
  });
  return path;
}

/** The point on the road at this height; points go from top to bottom. */
export function pointAt(points: readonly Point[], y: number): { point: Point; index: number } {
  const index = points.findIndex((point) => point[1] >= y);
  const last = points.length - 1;
  const at = index < 0 ? last : index;
  return { point: points[at] ?? [0, 0], index: Math.max(at, 0) };
}
