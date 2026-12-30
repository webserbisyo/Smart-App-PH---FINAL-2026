// PROTOTYPE ONLY: sample points and vouchers for `?pro=points` (guest, member, ready). Never merged.
import { useSyncExternalStore } from 'react';
import { formatPeso, type Catalog } from '@smartapp/core';

const KEY = 'proto:points';
export interface ProtoPrize {
  id: string;
  name: string;
  photo: string | null;
  worth: number;
  points: number;
  itemId: string | null;
}
export interface ProtoVoucher {
  code: string;
  kind: 'pesos' | 'delivery';
  gives: string;
  off: number;
  min: number;
  rule: string;
  ends: string;
}
export const PESOS_A_POINT = 50;

function read(): string | null {
  const p = new URLSearchParams(window.location.search).get('pro');
  if (p) window.sessionStorage.setItem(KEY, p);
  return window.sessionStorage.getItem(KEY);
}
/** Null = off (the page as it is today), else the customer's points. */
export function useProtoPoints(): number | null {
  const v = useSyncExternalStore(
    () => () => {},
    read,
    () => null,
  );
  return v === null || v === 'off' ? null : Number(v) || 0;
}

export function protoPrizes(catalog: Catalog): ProtoPrize[] {
  const active = catalog.items
    .filter((i) => i.status === 'active' && i.photos[0])
    .sort((a, b) => a.basePrice - b.basePrice);
  const small = active[Math.floor(active.length * 0.2)];
  const big = active[Math.floor(active.length * 0.75)];
  const item = (i: typeof small, points: number): ProtoPrize[] =>
    i
      ? [
          {
            id: i.id,
            name: `Free ${i.name}`,
            photo: i.photos[0] ?? null,
            worth: i.basePrice,
            points,
            itemId: i.id,
          },
        ]
      : [];
  return [
    ...item(small, 30),
    { id: 'off', name: '₱100 off', photo: null, worth: 10_000, points: 50, itemId: null },
    ...item(big, 100),
  ];
}

export const PROTO_VOUCHERS: readonly ProtoVoucher[] = [
  {
    code: 'SUKI50',
    kind: 'pesos',
    gives: '₱50 off',
    off: 5_000,
    min: 30_000,
    rule: 'Orders from ₱300 · Members',
    ends: 'Until Sun 31 Jan',
  },
  {
    code: 'ULAN',
    kind: 'delivery',
    gives: 'Free delivery',
    off: 0,
    min: 50_000,
    rule: `Orders from ${formatPeso(50_000)}`,
    ends: 'Until Sat 2 Jan',
  },
];
