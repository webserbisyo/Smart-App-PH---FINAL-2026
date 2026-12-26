import * as React from 'react';
import { useOwnerProfile } from '@smartapp/data';
import type { OwnerAvatar } from '@smartapp/core';
import { previewActive } from '../preview.js';
import { useShop } from '../shop.js';
import { roleLook, staffOf, type RoleLook, type StaffPerson, type StaffRole } from './people.js';
import { usePro } from './store.js';

/** The Pro prototype shows on sample data only; `?pro=off` shows Starter as it is today. */
function readOn(): boolean {
  if (!previewActive()) return false;
  try {
    const asked = new URLSearchParams(window.location.search).get('pro');
    if (asked) window.sessionStorage.setItem('smartapp:pro', asked);
    return window.sessionStorage.getItem('smartapp:pro') !== 'off';
  } catch {
    return true;
  }
}

export const PRO_ON = readOn();

const OWNER_FALLBACK: OwnerAvatar = { kind: 'initials', theme: 'sky' };

/** Everyone who can use this shop: the owner first, then the staff. */
export function usePeople(): readonly StaffPerson[] {
  const shop = useShop();
  const profile = useOwnerProfile().data;
  const hired = usePro((s) => s.hired);
  return React.useMemo(() => {
    const name = profile?.name ?? 'Owner';
    const owner: StaffPerson = {
      id: 'owner',
      name,
      first: name.split(' ')[0] ?? name,
      role: 'owner',
      avatar: profile?.avatar ?? OWNER_FALLBACK,
      shift: null,
      where: 'Own phone',
      orders: 0,
      sales: 0,
      stamps: 0,
      minutes: 0,
      best: '',
    };
    return [owner, ...staffOf(shop.kind), ...hired];
  }, [profile, shop.kind, hired]);
}

/** The person a record points at: a staff id, or a role ("cashier", "second" for the other cashier). */
export function findPerson(people: readonly StaffPerson[], key: string): StaffPerson {
  const byId = people.find((p) => p.id === key);
  if (byId) return byId;
  const cashiers = people.filter((p) => p.role === 'cashier');
  const found =
    key === 'second' ? (cashiers[1] ?? cashiers[0]) : people.find((p) => p.role === key);
  const first = found ?? people[0];
  if (!first) throw new Error('No people');
  return first;
}

export interface Me {
  person: StaffPerson;
  role: StaffRole;
  look: RoleLook;
}

export function useMe(): Me {
  const shop = useShop();
  const people = usePeople();
  const role = usePro((s) => s.role);
  const personId = usePro((s) => s.personId);
  const person = findPerson(people, personId || role);
  return { person, role, look: roleLook(role, shop.kind) };
}

/** Peso totals of the day are for the owner and the manager (a Starter shop always shows them). */
export function useSeesTotals(): boolean {
  const role = usePro((s) => s.role);
  return !PRO_ON || role === 'owner' || role === 'manager';
}
