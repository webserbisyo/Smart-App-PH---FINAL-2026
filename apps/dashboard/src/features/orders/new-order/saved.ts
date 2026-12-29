// New order's copy on this phone (T175): saved while the owner makes the order, marked sending before
// Make order goes out, and cleared only once the server answers with the order (or the owner leaves it).
import { browserTabId, savedNewOrderStore, type SavedNewOrder } from '@smartapp/data';
import { useStaff } from '@/app/me';
import { useShop } from '@/app/shop';
import { emptyDraft, type Draft, type Step } from './draft.js';

/** How the composer starts: a fresh order, or the copy kept on this phone. */
export interface ComposerStart {
  draft: Draft;
  step: Step;
  clientKey: string;
  restored: boolean;
  // "+ Schedule" on a Calendar day (T190): the day the When sheet opens on.
  startDay?: string | undefined;
  // The part of that day the + was in, in minutes after midnight.
  startFrom?: number | undefined;
}

export function freshStart(): ComposerStart {
  return {
    draft: emptyDraft('walk_in', 'cash'),
    step: 'items',
    clientKey: crypto.randomUUID(),
    restored: false,
  };
}

/** A fresh order for later on `day` (T190): pickup when the shop does pickup, else delivery. */
export function scheduledStart(
  day: string,
  laterType: 'pickup' | 'delivery',
  from?: number,
): ComposerStart {
  const fresh = freshStart();
  return {
    ...fresh,
    draft: {
      ...emptyDraft(laterType, laterType === 'delivery' ? 'cod' : 'cash'),
      later: true,
    },
    startDay: day,
    startFrom: from,
  };
}

/** Whose copy this is: on a shared tablet each person has their own cart (T227), so locking never mixes two. */
export function useCartKey(): string {
  const { slug } = useShop();
  const staff = useStaff();
  return staff ? `${slug}:${staff.person.id}` : slug;
}

export function readSaved(cart: string): SavedNewOrder | null {
  return savedNewOrderStore().read(cart);
}

export function writeSaved(
  cart: string,
  order: { clientKey: string; draft: Draft; step: Step },
  status: SavedNewOrder['status'],
): void {
  const now = new Date().toISOString();
  savedNewOrderStore().write(cart, {
    ...order,
    tabId: browserTabId(),
    status,
    savedAt: now,
    sentAt: status === 'sending' ? now : null,
  });
}

/**
 * Keeps the copy up to date while the owner changes the order. A copy of this order already marked
 * sending stays sending (it may have been made), so the next New order checks it before anything else.
 */
export function saveProgress(
  cart: string,
  order: { clientKey: string; draft: Draft; step: Step },
): void {
  const kept = readSaved(cart);
  if (kept && kept.clientKey === order.clientKey && kept.status === 'sending') {
    savedNewOrderStore().write(cart, { ...kept, ...order, tabId: browserTabId() });
    return;
  }
  writeSaved(cart, order, 'editing');
}

/** Clears the copy of this order (made, or the owner cleared it), never another tab's. */
export function clearKey(cart: string, clientKey: string): void {
  if (readSaved(cart)?.clientKey === clientKey) savedNewOrderStore().remove(cart);
}

/** Clears the copy only while it was never sent: a sending one waits for the server or the owner. */
export function clearUnsent(cart: string, clientKey: string): void {
  const saved = readSaved(cart);
  if (saved && saved.status === 'editing' && saved.clientKey === clientKey)
    savedNewOrderStore().remove(cart);
}
