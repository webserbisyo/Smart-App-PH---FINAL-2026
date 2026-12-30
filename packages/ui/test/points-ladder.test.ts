import { describe, expect, it } from 'vitest';
import { ladderMarks, placeOn } from '@smartapp/ui/lib/points-ladder';

const prizes = (...points: number[]) => points.map((p) => ({ id: String(p), points: p }));

describe('the points bar', () => {
  it('puts the biggest prize at the end, in order whatever the order given', () => {
    expect(ladderMarks(prizes(100, 50)).map((m) => [m.points, m.at])).toEqual([
      [50, 50],
      [100, 100],
    ]);
  });

  it('keeps room between six prizes that sit close together', () => {
    const at = ladderMarks(prizes(5, 10, 15, 20, 25, 5000)).map((m) => m.at);
    at.slice(1).forEach((place, i) => expect(place - (at[i] ?? 0)).toBeGreaterThanOrEqual(13));
    expect(at.at(-1)).toBe(100);
  });

  it('fills up to a mark exactly when its points are reached', () => {
    const marks = ladderMarks(prizes(30, 60, 100));
    marks.forEach((m) => expect(placeOn(marks, m.points)).toBe(m.at));
    expect(placeOn(marks, 0)).toBe(0);
    expect(placeOn(marks, 45)).toBe(45);
    expect(placeOn(marks, 900)).toBe(100);
  });
});
