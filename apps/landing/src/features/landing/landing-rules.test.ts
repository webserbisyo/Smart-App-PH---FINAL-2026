import { describe, expect, it } from 'vitest';
import { formatPeso } from '@smartapp/core/rules/money.js';
import { adSourceQuery } from './ad-source';
import { billCut } from './bill-cut';
import { cueAt } from './media';
import { beatAt } from './parts/hero-stage';
import { orderTotal } from './parts/order-builder';
import { salesOf } from './parts/stamp-card';
import { pointAt, roadPath, type Point } from './road-line';
import { burger, stampRule } from './sample';
import { savesData, shouldPlay } from './stage';

describe('Start links keep the ad source (T214)', () => {
  it('carries only utm_ and fbclid to sign up', () => {
    expect(adSourceQuery('?utm_source=fb&x=1&utm_campaign=pos&fbclid=abc')).toBe(
      '?utm_source=fb&utm_campaign=pos&fbclid=abc',
    );
    expect(adSourceQuery('')).toBe('');
    expect(adSourceQuery('?next=https://example.com&email=a')).toBe('');
  });

  it('drops empty, repeated and very long values, and writes the rest safely', () => {
    expect(adSourceQuery(`?utm_source=&utm_medium=${'a'.repeat(301)}`)).toBe('');
    expect(adSourceQuery('?utm_source=one&utm_source=two')).toBe('?utm_source=one');
    expect(adSourceQuery('?utm_source=%22%3E%3Cb%3E')).toBe('?utm_source=%22%3E%3Cb%3E');
  });
});

describe('what may play', () => {
  it('plays only on stage, and keeps what the person tapped', () => {
    expect(shouldPlay('auto', true, false)).toBe(true);
    expect(shouldPlay('auto', false, false)).toBe(false);
    expect(shouldPlay('auto', true, true)).toBe(false);
    expect(shouldPlay('play', true, true)).toBe(true);
    expect(shouldPlay('play', false, false)).toBe(false);
    expect(shouldPlay('pause', true, false)).toBe(false);
  });

  it('knows a slow or data-saving connection', () => {
    expect(savesData({ saveData: true })).toBe(true);
    expect(savesData({ saveData: false, effectiveType: '3g' })).toBe(true);
    expect(savesData({ saveData: false, effectiveType: '4g' })).toBe(false);
    expect(savesData(undefined)).toBe(false);
  });

  it('finds the line under a clip and the beat of the first screen', () => {
    const cues = [{ at: 0 }, { at: 2 }, { at: 5 }];
    expect([0, 1.9, 2, 4, 9].map((seconds) => cueAt(cues, seconds))).toEqual([0, 0, 1, 1, 2]);
    expect(beatAt(0)).toBe('start');
    const beats = Array.from({ length: 200 }, (_, i) => beatAt(i / 10));
    expect(beats.filter((beat, i) => beat !== beats[i - 1])).toEqual([
      'start',
      'tap',
      'ticket',
      'landed',
      'start',
    ]);
  });
});

describe('the sums on the page', () => {
  const total = (size: string, ...extras: string[]) =>
    formatPeso(orderTotal(burger.price, burger.sizes, size, burger.extras, new Set(extras)));
  const bacon = burger.extras.find(({ name }) => name === 'Bacon')?.id ?? '';

  it('adds up the burger: ₱229, Double ₱289, with bacon ₱329', () => {
    expect(total('Single')).toBe('₱229');
    expect(total('Double')).toBe('₱289');
    expect(total('Double', bacon)).toBe('₱329');
  });

  it('counts seven paid orders behind a full card: the first stamp is a gift', () => {
    expect(stampRule).toMatchObject({ stampsNeeded: 8, minOrderTotal: 25_000 });
    expect([0, 1, 2, 8].map((stamps) => salesOf(stamps, 25_000))).toEqual([0, 0, 25_000, 175_000]);
  });
});

describe('drawn lines', () => {
  it('tears the bill at the commission rate, both halves along one line', () => {
    const cut = billCut(30);
    expect(cut['--cut']).toBe('70%');
    expect(cut['--app-middle']).toBe('85%');
    const line = (shape: string) => shape.split(',').slice(1, -1);
    expect(line(cut['--you'])).toEqual(line(cut['--app']));
  });

  it('runs the road through every pin', () => {
    const pins: readonly Point[] = [
      [100, 0],
      [80, 300],
      [100, 600],
    ];
    const path = roadPath(pins, 10);
    expect(path.startsWith('M100 0C')).toBe(true);
    expect(path).toContain(' 80 300C');
    expect(path.endsWith(' 100 600')).toBe(true);
    // Through a way point it goes straight down: the curve comes in and leaves right above and below it.
    expect(roadPath(pins, 10, new Set([1]))).toMatch(/ 80 201 80 300C80 399 /);
    expect(roadPath([], 10)).toBe('');
    expect(pointAt(pins, 200)).toEqual({ point: [80, 300], index: 1 });
    expect(pointAt(pins, 9_000)).toEqual({ point: [100, 600], index: 2 });
    expect(pointAt([], 5)).toEqual({ point: [0, 0], index: 0 });
  });
});
