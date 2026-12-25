// Which sample shop the owner works in, and the help session, that the sample data reads. Kept apart from the
// store because the dashboard sets them in every build: a live one must not load the whole store for it.
import type { SupportSession } from '@smartapp/core';

let ownerSlug: string | null = null;
// The founder's help-mode session (T91) while it lasts; the dashboard keeps it for the tab.
let support: SupportSession | null = null;

export function mockOwnerSlug(): string | null {
  return ownerSlug;
}

export function setMockOwnerSlug(slug: string | null): void {
  ownerSlug = slug;
}

export function mockSupportSession(): SupportSession | null {
  return support;
}

/** Help mode (T91): the dashboard tells the mock which shop the founder is helping in, or null. */
export function setMockSupportSession(session: SupportSession | null): void {
  support = session;
}
