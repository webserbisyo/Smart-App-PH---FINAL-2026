// The road on Settings › Delivery (T204): each distance row as a piece of it, then where delivery by distance
// ends. Short rows keep enough room for their fee, so the pieces are close to scale, not exact.
import type { DistanceRow } from '../schemas/storefront.js';

const MIN_SHARE = 14;
// How much road shows past the last row, so "no delivery" is always in sight.
const PAST = 0.4;

export interface RoadPiece {
  // Whole percent of the bar.
  width: number;
  // Where the piece ends on the bar, in percent, and the distance there.
  end: number;
  toKm: number;
}

export interface Road {
  pieces: RoadPiece[];
  // What is left for "No delivery".
  rest: number;
}

export function deliveryRoad(rows: readonly DistanceRow[]): Road {
  const lengths = rows.map((row) => Math.max(0, row.toKm - row.fromKm));
  const total = lengths.reduce((sum, km) => sum + km, 0);
  if (total === 0) return { pieces: [], rest: 100 };
  const raw = [...lengths, total * PAST].map((km) =>
    Math.max(MIN_SHARE, (km / (total * (1 + PAST))) * 100),
  );
  const sum = raw.reduce((a, b) => a + b, 0);
  let end = 0;
  const pieces = rows.map((row, i) => {
    const width = Math.round(((raw[i] ?? 0) / sum) * 100);
    end += width;
    return { width, end, toKm: row.toKm };
  });
  return { pieces, rest: Math.max(0, 100 - end) };
}

/** How far the "Try a distance" slider goes: a little past the last row, at least 5 km. */
export function tryDistanceMax(rows: readonly DistanceRow[]): number {
  const last = rows.reduce((max, row) => Math.max(max, row.toKm), 0);
  return Math.max(5, Math.ceil(last + 2));
}
