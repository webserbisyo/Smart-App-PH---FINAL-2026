import { describe, expect, it } from 'vitest';
import {
  isQuietTime,
  manilaToDate,
  newsDayUsed,
  newsNextFree,
  newsSendBlock,
  outOfQuiet,
  type NewsSlot,
} from '../src/index.js';

// News hours (T146): live sends from 7 AM to 10 PM Manila; staging (`testing`) has no hours and no limits.
const at = (time: string, day = '2026-12-08') => manilaToDate(day, time);

describe('news hours (T146)', () => {
  it('live sends from 7 AM up to 10 PM Manila', () => {
    expect(isQuietTime(at('06:59'))).toBe(true);
    expect(isQuietTime(at('07:00'))).toBe(false);
    expect(isQuietTime(at('21:59'))).toBe(false);
    expect(isQuietTime(at('22:00'))).toBe(true);
    expect(isQuietTime(at('02:00'))).toBe(true);
  });

  it('moves a night send to 7 AM (the same morning, or the next one after 10 PM)', () => {
    expect(outOfQuiet(at('05:30')).toISOString()).toBe(at('07:00').toISOString());
    expect(outOfQuiet(at('23:15')).toISOString()).toBe(at('07:00', '2026-12-09').toISOString());
    expect(outOfQuiet(at('12:00')).toISOString()).toBe(at('12:00').toISOString());
  });

  it('testing mode has no quiet hours', () => {
    expect(isQuietTime(at('02:00'), 'testing')).toBe(false);
    expect(outOfQuiet(at('23:15'), 'testing').toISOString()).toBe(at('23:15').toISOString());
    expect(newsSendBlock([], at('03:00'), 'testing')).toBeNull();
  });
});

describe('news limits in testing mode (T146)', () => {
  const sentToday: NewsSlot[] = [{ status: 'sent', at: at('09:00').toISOString() }];
  const week: NewsSlot[] = ['03', '04', '05', '06', '07'].map((d) => ({
    status: 'sent',
    at: at('12:00', `2026-12-${d}`).toISOString(),
  }));

  it('live keeps 1 a day and 5 a week', () => {
    expect(newsDayUsed(sentToday, at('15:00'))).toBe(true);
    expect(newsSendBlock(sentToday, at('15:00'))).toBe('day');
    expect(newsSendBlock(week, at('15:00'))).toBe('week');
    expect(newsNextFree(week, at('15:00'))).not.toBeNull();
  });

  it('testing has no daily or weekly limit', () => {
    expect(newsDayUsed(sentToday, at('15:00'), 'testing')).toBe(false);
    expect(newsSendBlock(sentToday, at('15:00'), 'testing')).toBeNull();
    expect(newsSendBlock(week, at('15:00'), 'testing')).toBeNull();
    expect(newsNextFree(week, at('15:00'), 'testing')).toBeNull();
  });
});
