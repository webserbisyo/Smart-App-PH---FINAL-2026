import { useSyncExternalStore } from 'react';
import { z } from 'zod';

/**
 * The paper this device prints order tickets on (T131): an 80 mm roll (most receipt printers), a 58 mm
 * roll (small and Bluetooth printers) or A4/Letter (a normal printer). Kept on the device only, because
 * each laptop or phone has its own printer; the shop never needs it.
 */
export const TICKET_PAPERS = ['80', '58', 'a4'] as const;
export const TicketPaperEnum = z.enum(TICKET_PAPERS);
export type TicketPaper = z.infer<typeof TicketPaperEnum>;

const STORAGE_KEY = 'smartapp:ticket-paper';
const DEFAULT_PAPER: TicketPaper = '80';
const listeners = new Set<() => void>();

export function readTicketPaper(): TicketPaper {
  try {
    const parsed = TicketPaperEnum.safeParse(window.localStorage.getItem(STORAGE_KEY));
    return parsed.success ? parsed.data : DEFAULT_PAPER;
  } catch {
    return DEFAULT_PAPER;
  }
}

/** Whether somebody chose the paper on this device, or it is still the usual one (T234). */
export function ticketPaperPicked(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function saveTicketPaper(paper: TicketPaper): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, paper);
  } catch {
    // Private mode: the choice holds for this visit only.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function useTicketPaper(): TicketPaper {
  return useSyncExternalStore(subscribe, readTicketPaper, () => DEFAULT_PAPER);
}
