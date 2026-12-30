import { describe, expect, it } from 'vitest';
import { nextTeamEmailAt, teamEmailProblem } from '../src/rules/team-emails.js';

// 11:30 PM in Manila.
const NOW = new Date('2026-12-30T15:30:00Z');
const at = (minutes: number, staffId = 'jen') => ({
  staffId,
  at: new Date(NOW.getTime() - minutes * 60_000).toISOString(),
});
const problem = (sent: ReturnType<typeof at>[], sentByAll = 0, now = NOW) =>
  teamEmailProblem('jen', { sent, sentByAll }, now);

describe('team links by email (T244)', () => {
  it('one a minute and three a day for a person', () => {
    expect(problem([])).toBeNull();
    expect(problem([at(0.5)])).toBe('email_wait');
    expect(problem([at(0.5, 'nico')])).toBeNull();
    expect(problem([at(5), at(3)])).toBeNull();
    expect(problem([at(9), at(5), at(3)])).toBe('email_limit');
  });

  it('starts again at midnight in Manila, the minute still counts', () => {
    const after = new Date('2026-12-30T16:00:20Z');
    expect(problem([at(9), at(5), at(3)], 0, after)).toBeNull();
    expect(problem([at(-30)], 0, after)).toBe('email_wait');
  });

  it('ten a day for a shop, and the last thirty of all shops are for login codes', () => {
    const nine = Array.from({ length: 9 }, (_, i) => at(60 + i, `p${i}`));
    expect(problem(nine)).toBeNull();
    expect(problem([...nine, at(50, 'p9')])).toBe('email_limit');
    expect(problem([], 69)).toBeNull();
    expect(problem([], 70)).toBe('email_limit');
  });

  it('says when the next one may go', () => {
    expect(nextTeamEmailAt('jen', [], NOW)).toBe('2026-12-30T15:31:00.000Z');
    expect(nextTeamEmailAt('jen', [at(9), at(5)], NOW)).toBeNull();
  });
});
