// Which team device this browser is on sample data, and who is on it (T227): what the two cookies hold with the real
// API, and who was on when, so each line and payment of this visit gets the right face. Kept in the tab, so a reload
// shows the same person. Small and on its own: the sample login reads it too.
import { StaffFaceSchema, type Actor } from '@smartapp/core';
import { z } from 'zod';

const KEY = 'smartapp:mock-team-browser';
const BrowserSchema = z.object({
  slug: z.string(),
  device: z.object({ id: z.string(), kind: z.enum(['shared', 'own']), name: z.string() }),
  login: z.object({ kind: z.enum(['setup', 'in']), person: StaffFaceSchema }).nullable(),
});
const VisitSchema = z.object({
  browser: BrowserSchema.nullable(),
  // Who was on from when, oldest first. Null is the owner.
  turns: z.array(z.object({ from: z.string(), person: StaffFaceSchema.nullable() })),
});
export type MockTeamBrowser = z.infer<typeof BrowserSchema>;
type Visit = z.infer<typeof VisitSchema>;

let memory: Visit = { browser: null, turns: [] };

function load(): Visit {
  try {
    const raw = globalThis.sessionStorage?.getItem(KEY);
    if (raw) {
      const saved = VisitSchema.safeParse(JSON.parse(raw));
      if (saved.success) memory = saved.data;
    }
  } catch {
    // Storage blocked: it lasts until the page closes.
  }
  return memory;
}

function save(next: Visit): void {
  memory = next;
  try {
    globalThis.sessionStorage?.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: kept in memory only.
  }
}

export const mockTeamBrowser = (): MockTeamBrowser | null => load().browser;

export function setMockTeamBrowser(browser: MockTeamBrowser | null, at: string): void {
  const { turns } = load();
  const person = browser?.login?.kind === 'in' ? browser.login.person : null;
  const last = turns.at(-1)?.person ?? null;
  save({ browser, turns: person?.id === last?.id ? turns : [...turns, { from: at, person }] });
}

export function resetMockTeamBrowser(): void {
  save({ browser: null, turns: [] });
}

const actorOf = (person: Visit['turns'][number]['person']): Actor =>
  person && person.role !== 'owner' ? { kind: 'staff', person } : { kind: 'owner' };

/** Who acts in this browser now. */
export const mockActor = (): Actor => {
  const login = load().browser?.login;
  return actorOf(login?.kind === 'in' ? login.person : null);
};

/** Who was on at that moment of this visit. */
export const mockActorAt = (at: string): Actor =>
  actorOf(
    load()
      .turns.filter((t) => t.from <= at)
      .at(-1)?.person ?? null,
  );
