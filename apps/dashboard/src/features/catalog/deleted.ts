import { create } from 'zustand';
import type { ChoiceSet } from './sets.js';

export type ChoiceKind = 'add-on' | 'variant';

export interface Deleted {
  kind: ChoiceKind;
  set: ChoiceSet;
  at: number;
}

export const KEEP_DAYS = 30;

interface DeletedState {
  gone: readonly Deleted[];
  put: (kind: ChoiceKind, set: ChoiceSet) => void;
  take: (id: string) => void;
}

/**
 * PROTOTYPE of "Recently deleted": what the owner deleted in this visit, with the items it was on, so it can
 * come back whole. The real one is kept for 30 days on the server (needs one small migration).
 */
export const useDeleted = create<DeletedState>((set) => ({
  gone: [],
  put: (kind, one) => set((s) => ({ gone: [{ kind, set: one, at: Date.now() }, ...s.gone] })),
  take: (id) => set((s) => ({ gone: s.gone.filter((d) => d.set.id !== id) })),
}));
