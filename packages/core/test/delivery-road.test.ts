import { describe, expect, it } from 'vitest';
import { deliveryRoad, tryDistanceMax, type DistanceRow } from '../src/index.js';

const row = (fromKm: number, toKm: number): DistanceRow => ({
  fromKm,
  toKm,
  fee: 4900,
  etaText: '30 to 45 min',
  minOrder: 0,
});

describe('the delivery road (T204)', () => {
  it('draws the rows to scale and what is past them', () => {
    const road = deliveryRoad([row(0, 3), row(3, 5)]);
    expect(road.pieces.map((p) => p.width)).toEqual([43, 29]);
    expect(road.pieces.map((p) => p.end)).toEqual([43, 72]);
    expect(road.rest).toBe(28);
  });

  it('keeps room for a short row and always fills the bar', () => {
    const road = deliveryRoad([row(0, 0.5), row(0.5, 1), row(1, 2), row(2, 10), row(10, 20)]);
    for (const piece of road.pieces) expect(piece.width).toBeGreaterThanOrEqual(9);
    expect((road.pieces.at(-1)?.end ?? 0) + road.rest).toBe(100);
  });

  it('has no road without a distance', () => {
    expect(deliveryRoad([])).toEqual({ pieces: [], rest: 100 });
    expect(deliveryRoad([row(0, 0)])).toEqual({ pieces: [], rest: 100 });
  });

  it('lets the owner try a little past the last row', () => {
    expect(tryDistanceMax([row(0, 3), row(3, 5)])).toBe(7);
    expect(tryDistanceMax([])).toBe(5);
  });
});
