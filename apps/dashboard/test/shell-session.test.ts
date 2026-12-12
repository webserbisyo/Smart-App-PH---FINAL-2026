import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  forgetShellSession,
  keepShellSession,
  keptShellSession,
  markShellSessionDue,
  onShellSessionExpired,
  sameShellSession,
  SHELL_RECHECK_MS,
  shellSessionDue,
  shellSessionExpired,
  type ShellSession,
} from '../src/app/shell-session';

// T158: the shell keeps its owner and shop between pages, so a tap never waits on two API calls.
const session: ShellSession = {
  claims: { userId: 'u1', email: 'owner@example.com', isAdmin: false },
  shop: { slug: 'halo', name: 'Halo Dessert Bar', kind: 'food', initials: 'HD' },
};

afterEach(() => forgetShellSession());

describe('shell session copy (T158)', () => {
  it('keeps the same object between pages', () => {
    keepShellSession(session, 1_000);
    expect(keptShellSession()).toBe(session);
  });

  it('asks again quietly only after a minute, or right after a save', () => {
    keepShellSession(session, 1_000);
    expect(shellSessionDue(1_000 + SHELL_RECHECK_MS)).toBe(false);
    expect(shellSessionDue(1_001 + SHELL_RECHECK_MS)).toBe(true);
    keepShellSession(session, 5_000);
    markShellSessionDue();
    expect(shellSessionDue(5_000)).toBe(true);
  });

  it('a lost login drops the copy and runs the check once', () => {
    const run = vi.fn();
    onShellSessionExpired(run);
    keepShellSession(session);
    shellSessionExpired();
    expect(keptShellSession()).toBeNull();
    shellSessionExpired();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('a renamed shop counts as a change', () => {
    expect(sameShellSession(session, { ...session })).toBe(true);
    expect(sameShellSession(session, { ...session, shop: { ...session.shop, name: 'Halo' } })).toBe(
      false,
    );
    expect(sameShellSession(null, session)).toBe(false);
  });
});
