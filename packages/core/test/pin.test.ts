import { describe, expect, it } from 'vitest';
import {
  countPinTry,
  isEasyPin,
  pinProblem,
  takeBackPinTry,
  type PinTries,
} from '../src/rules/pin.js';

const FRESH: PinTries = {
  fails: 0,
  lockedUntil: null,
  dayFails: 0,
  failsOn: null,
  offAt: null,
};
const NOON = new Date('2026-12-27T04:00:00Z');
const later = (minutes: number) => new Date(NOON.getTime() + minutes * 60_000);

function tries(n: number, from: PinTries, at: Date): PinTries {
  let state = from;
  for (let i = 0; i < n; i++) {
    const next = countPinTry(state, at);
    if (!next) throw new Error(`try ${i + 1} was refused`);
    state = next;
  }
  return state;
}

describe('easy PINs (T216)', () => {
  it.each(['0000', '1234', '4321', '7890', '0987', '1212', '777777', '123123', '565656', '654321'])(
    'refuses %s',
    (pin) => expect(isEasyPin(pin)).toBe(true),
  );
  it.each(['4071', '1223', '9038', '183640', '112358'])('takes %s', (pin) =>
    expect(isEasyPin(pin)).toBe(false),
  );
  it('needs the shop’s length', () => {
    expect(pinProblem('4071', 6)).toBe('length');
    expect(pinProblem('40a1', 4)).toBe('length');
    expect(pinProblem('1234', 4)).toBe('easy');
    expect(pinProblem('4071', 4)).toBeNull();
  });
});

describe('wrong PIN tries (T216)', () => {
  it('waits 15 minutes after 5, then lets 5 more in', () => {
    const waiting = tries(5, FRESH, NOON);
    expect(waiting.lockedUntil).toBe(later(15).toISOString());
    expect(countPinTry(waiting, later(14))).toBeNull();
    const again = countPinTry(waiting, later(16));
    expect(again).toMatchObject({ fails: 1, dayFails: 6, lockedUntil: null });
  });

  it('turns the PIN off after 10 on one Manila day, and starts over the next day', () => {
    const off = tries(5, tries(5, FRESH, NOON), later(16));
    expect(off).toMatchObject({ dayFails: 10 });
    expect(off.offAt).not.toBeNull();
    expect(countPinTry(off, later(60 * 24 * 3))).toBeNull();
    const nextDay = tries(1, tries(5, FRESH, NOON), later(60 * 24));
    expect(nextDay.dayFails).toBe(1);
  });

  it('the right PIN clears the row of wrong tries, even on the fifth', () => {
    const fifth = tries(5, FRESH, NOON);
    expect(takeBackPinTry(fifth, true)).toMatchObject({ fails: 0, dayFails: 4, lockedUntil: null });
  });

  it('a relative’s login on the same number costs this card nothing', () => {
    const before = tries(4, FRESH, NOON);
    expect(takeBackPinTry(tries(1, before, NOON), false)).toEqual(before);
  });
});
