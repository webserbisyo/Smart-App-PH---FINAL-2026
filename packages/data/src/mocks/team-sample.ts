// The people of a sample shop on Pro (T227), and who of them did a line of its past: always the same person for the
// same order, so the order panel and Activity never disagree.
import {
  DEMO_SHOPS,
  type Actor,
  type ShopKind,
  type StaffFaceData,
  type StaffJob,
} from '@smartapp/core';
import { getMockScenario, type MockScenario } from './scenario-state';

let scenarioNow: () => MockScenario = getMockScenario;
/** The store's own scenario (a test brings its own). */
export function readSampleTeamFrom(scenario: () => MockScenario): void {
  scenarioNow = scenario;
}

type SamplePerson = StaffFaceData & {
  role: StaffJob;
  avatar: {
    kind: 'face';
    style: 'bright';
    face: number;
    theme: 'blush' | 'sun' | 'mint' | 'lilac' | 'sky';
  };
};

const person = (
  id: string,
  name: string,
  role: SamplePerson['role'],
  face: number,
  theme: SamplePerson['avatar']['theme'],
): SamplePerson => ({
  id: `staff-${id}`,
  name,
  role,
  avatar: { kind: 'face', style: 'bright', face, theme },
});

export const SAMPLE_PEOPLE: Readonly<Record<ShopKind, readonly SamplePerson[]>> = {
  food: [
    person('mika', 'Mika Ramos', 'manager', 12, 'blush'),
    person('jen', 'Jen Flores', 'cashier', 5, 'sun'),
    person('rey', 'Rey Cruz', 'cashier', 3, 'mint'),
    person('carlo', 'Carlo Diaz', 'kitchen', 1, 'sky'),
  ],
  retail: [
    person('ines', 'Ines Tan', 'manager', 6, 'lilac'),
    person('lia', 'Lia Gomez', 'cashier', 2, 'sun'),
    person('dan', 'Dan Perez', 'kitchen', 8, 'sky'),
  ],
};

/** A sample shop that has been on Pro for a while. A shop that just moved to Pro starts with nobody. */
export function hasSampleTeam(): boolean {
  const { plan, empty } = scenarioNow();
  return !empty && (plan === 'pro' || plan === 'pro-leaving');
}

/** Who did it, before this visit. `manager` is for what a cashier may not do: the manager, or the owner. */
export function sampleWho(slug: string, key: string, job: 'anyone' | 'manager' | 'owner'): Actor {
  const kind = DEMO_SHOPS.find((s) => s.slug === slug)?.kind;
  if (!kind || job === 'owner' || !hasSampleTeam()) return { kind: 'owner' };
  let sum = 0;
  for (const char of key) sum = (sum * 31 + char.charCodeAt(0)) % 9973;
  // Nobody in the kitchen touches money or members.
  const able = SAMPLE_PEOPLE[kind].filter(
    (p) => p.role === 'manager' || (job === 'anyone' && p.role === 'cashier'),
  );
  // One in a few is the owner's own.
  const who = able[sum % (able.length + 1)];
  return who ? { kind: 'staff', person: who } : { kind: 'owner' };
}
