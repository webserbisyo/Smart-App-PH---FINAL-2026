// New order's copy on this phone (T175): saved while the owner makes the order, marked sending before
// Make order goes out, and cleared only once the server answers with the order (or the owner leaves it).
import { browserTabId, savedNewOrderStore, type SavedNewOrder } from '@smartapp/data';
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

export function readSaved(slug: string): SavedNewOrder | null {
  return savedNewOrderStore().read(slug);
}

export function writeSaved(
  slug: string,
  order: { clientKey: string; draft: Draft; step: Step },
  status: SavedNewOrder['status'],
): void {
  const now = new Date().toISOString();
  savedNewOrderStore().write(slug, {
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
  slug: string,
  order: { clientKey: string; draft: Draft; step: Step },
): void {
  const kept = readSaved(slug);
  if (kept && kept.clientKey === order.clientKey && kept.status === 'sending') {
    savedNewOrderStore().write(slug, { ...kept, ...order, tabId: browserTabId() });
    return;
  }
  writeSaved(slug, order, 'editing');
}

/** Clears the copy of this order (made, or the owner cleared it), never another tab's. */
export function clearKey(slug: string, clientKey: string): void {
  if (readSaved(slug)?.clientKey === clientKey) savedNewOrderStore().remove(slug);
}

/** Clears the copy only while it was never sent: a sending one waits for the server or the owner. */
export function clearUnsent(slug: string, clientKey: string): void {
  const saved = readSaved(slug);
  if (saved && saved.status === 'editing' && saved.clientKey === clientKey)
    savedNewOrderStore().remove(slug);
}
