import { describe, expect, it } from 'vitest';
import {
  addBreak,
  barSpan,
  dayTimes,
  easterSunday,
  setDays,
  stepClock,
  upcomingHolidays,
  weekScale,
  type OpeningRange,
} from '../src/index.js';

const WEEK: OpeningRange[] = [
  { day: 1, open: '09:00', close: '22:00' },
  { day: 5, open: '17:00', close: '24:00' },
  { day: 5, open: '09:00', close: '14:00' },
];

describe('a week of hours (T204)', () => {
  it('sets the picked days to the same hours and keeps the rest', () => {
    const next = setDays(WEEK, [5, 6], [{ open: '10:00', close: '20:00' }]);
    expect(next).toEqual([
      { day: 1, open: '09:00', close: '22:00' },
      { day: 5, open: '10:00', close: '20:00' },
      { day: 6, open: '10:00', close: '20:00' },
    ]);
    expect(setDays(WEEK, [1], [])).toHaveLength(2);
  });

  it('reads a day earliest first', () => {
    expect(dayTimes(WEEK, 5).map((t) => t.open)).toEqual(['09:00', '17:00']);
    expect(dayTimes(WEEK, 0)).toEqual([]);
  });

  it('steps by half hours and never leaves the day', () => {
    expect(stepClock('09:00', 'later')).toBe('09:30');
    expect(stepClock('09:15', 'later')).toBe('09:30');
    expect(stepClock('09:15', 'earlier')).toBe('09:00');
    expect(stepClock('24:00', 'later')).toBe('24:00');
    expect(stepClock('00:00', 'earlier')).toBe('00:00');
  });

  it('adds a break where it fits', () => {
    expect(addBreak([{ open: '09:00', close: '22:00' }])).toEqual([
      { open: '09:00', close: '14:00' },
      { open: '17:00', close: '22:00' },
    ]);
    expect(addBreak([{ open: '06:00', close: '12:00' }])).toEqual([
      { open: '06:00', close: '08:30' },
      { open: '09:30', close: '12:00' },
    ]);
    expect(addBreak([{ open: '09:00', close: '10:30' }])).toBeNull();
    expect(addBreak([])).toBeNull();
  });

  it('draws the bars from 6 AM, or midnight for an early shop', () => {
    const scale = weekScale(WEEK);
    expect(scale.ticks).toEqual(['06:00', '12:00', '18:00', '24:00']);
    expect(barSpan({ open: '15:00', close: '24:00' }, scale)).toEqual({ left: 50, width: 50 });
    expect(weekScale([{ day: 1, open: '04:00', close: '10:00' }]).from).toBe(0);
  });
});

describe('Philippine holidays (T204)', () => {
  it('finds Easter', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2028)).toBe('2028-04-16');
  });

  it('lists the next ones across the new year, today included', () => {
    expect(upcomingHolidays('2026-12-24', 5)).toEqual([
      { id: 'christmas_eve', date: '2026-12-24' },
      { id: 'christmas', date: '2026-12-25' },
      { id: 'rizal_day', date: '2026-12-30' },
      { id: 'last_day', date: '2026-12-31' },
      { id: 'new_year', date: '2027-01-01' },
    ]);
  });

  it('puts Heroes Day on the last Monday of August and Good Friday before Easter', () => {
    const list = upcomingHolidays('2026-01-02', 16);
    expect(list.find((h) => h.id === 'heroes_day')?.date).toBe('2026-08-31');
    expect(list.find((h) => h.id === 'good_friday')?.date).toBe('2026-04-03');
  });
});
