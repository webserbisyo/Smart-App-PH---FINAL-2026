import { useEffect, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { errorWords, receiptWords } from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import { closeToast, notify } from '@smartapp/ui/compositions/notify';
import {
  readTicketPaper,
  saveTicketPaper,
  ticketPaperPicked,
  type TicketPaper,
} from '../orders/ticket-paper.js';
import type { PrintDoc, RollPaper } from './print-doc.js';
import {
  knownPrinter,
  pickPrinter,
  PRINTER_WAYS,
  PrinterError,
  type PrinterLink,
  type PrinterWay,
  printerWays,
} from './printer-link.js';

/**
 * The receipt printer of this device (T234). It lives outside the screens, because a receipt still comes out after the
 * person has gone on to the next order. Kept on the device only: each phone or tablet has its own printer.
 */
export interface PrinterState {
  // none: never picked. asleep: picked before, and this browser wants one tap to use it again. ready: print away.
  status: 'none' | 'asleep' | 'ready';
  name: string | null;
  // The list is open, or the last picked printer is being tried.
  looking: boolean;
  // A receipt comes out by itself after a sale here.
  auto: boolean;
  // The newest job, so a screen can say what became of its own.
  job: { key: string; state: 'printing' | 'sent' | 'failed' } | null;
}

const SAVED_KEY = 'smartapp:printer';
const AUTO_KEY = 'smartapp:print-auto';
const SavedSchema = z.object({ way: z.enum(PRINTER_WAYS), name: z.string().nullable() });
type Saved = z.infer<typeof SavedSchema>;

// Long enough for the next customer in line, short enough that a second phone can use the same printer.
const LET_GO_MS = 30_000;

function readSaved(): Saved | null {
  try {
    const parsed = SavedSchema.safeParse(JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null'));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function keep(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode: it holds for this visit only.
  }
}

function readAuto(): boolean {
  try {
    return localStorage.getItem(AUTO_KEY) !== 'off';
  } catch {
    return true;
  }
}

const START: PrinterState = {
  status: 'none',
  name: null,
  looking: false,
  auto: true,
  job: null,
};

let state = START;
let link: PrinterLink | null = null;
let restored: Promise<void> | null = null;
let line: Promise<unknown> = Promise.resolve();
let letGo = 0;
const listeners = new Set<() => void>();
const printedAlready = new Set<string>();

function set(patch: Partial<PrinterState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** In line behind the papers, so a printer is never let go in the middle of one. */
function letGoSoon(): void {
  window.clearTimeout(letGo);
  letGo = window.setTimeout(() => {
    line = line.then(() => link?.release());
  }, LET_GO_MS);
}

/** Once per visit: the printer from last time, without asking, where the browser allows it. */
function restorePrinter(): Promise<void> {
  restored ??= (async () => {
    set({ auto: readAuto() });
    const saved = readSaved();
    if (!saved || !printerWays().includes(saved.way)) return;
    set({ status: 'asleep', name: saved.name });
    if (saved.way !== 'serial') return;
    const known = await knownPrinter().catch(() => null);
    if (!known || link) return;
    link = known;
    set({ status: 'ready' });
  })();
  return restored;
}

/** The printer of this device, live. */
export function usePrinter(): PrinterState {
  useEffect(() => {
    void restorePrinter();
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => START,
  );
}

/** The roll in the printer. A device set to A4 for order tickets prints receipts on the small one. */
export function rollOf(paper: TicketPaper): RollPaper {
  return paper === '80' ? '80' : '58';
}

/** Shows the list of printers; must run on a tap. True once one is ready. */
export async function connectPrinter(way: PrinterWay): Promise<boolean> {
  set({ looking: true });
  try {
    const picked = await pickPrinter(way);
    if (!picked) return false;
    // Whatever is still printing goes first; then the old printer is let go.
    await line;
    await link?.release();
    await picked.wake();
    link = picked;
    allGood();
    letGoSoon();
    keep(SAVED_KEY, JSON.stringify({ way: picked.way, name: picked.name } satisfies Saved));
    // Most Bluetooth printers take the small roll, and a small receipt also reads well on the wide one.
    if (!ticketPaperPicked()) saveTicketPaper('58');
    set({ status: 'ready', name: picked.name });
    return true;
  } catch (error) {
    say(error);
    return false;
  } finally {
    set({ looking: false });
  }
}

/** The printer from last time, for a browser that wants a tap first; must run on one. */
export function wakePrinter(): Promise<boolean> {
  return connectPrinter(readSaved()?.way ?? printerWays()[0] ?? 'serial');
}

export async function forgetPrinter(): Promise<void> {
  const old = link;
  link = null;
  window.clearTimeout(letGo);
  keep(SAVED_KEY, null);
  set({ status: 'none', name: null, job: null });
  await old?.forget();
}

export function setAutoPrint(auto: boolean): void {
  keep(AUTO_KEY, auto ? null : 'off');
  set({ auto });
}

/** The first ask for this order wins, so a sale never prints twice by itself. */
export function claimAutoPrint(key: string): boolean {
  if (printedAlready.has(key)) return false;
  printedAlready.add(key);
  return true;
}

// The last thing said about the printer goes away once it prints or connects again.
let said: string | null = null;

function allGood(): void {
  if (said) closeToast(said);
  said = null;
}

function say(error: unknown, again?: () => void): void {
  allGood();
  said = notify({
    // Not the printer: the order could not be read, for one without internet.
    title:
      error instanceof PrinterError
        ? receiptWords.printer.errors[error.problem]
        : errorWords(errorCodeOf(error)),
    tone: 'error',
    ...(again ? { action: { label: receiptWords.print.again, onClick: again } } : {}),
  });
}

/**
 * Sends one paper after the ones before it. `key` names the job for the screen that asked. True once the printer took all of
 * it; a failure is said in a message with Print again, wherever the person is by then.
 */
export function printDirect(key: string, build: () => Promise<PrintDoc>): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    set({ job: { key, state: 'printing' } });
    window.clearTimeout(letGo);
    try {
      const [doc, { escpos }, { docDots }] = await Promise.all([
        build(),
        import('./escpos.js'),
        import('./doc-dots.js'),
      ]);
      const paper = rollOf(readTicketPaper());
      const bytes = escpos(doc, paper, await docDots(doc, paper));
      if (!link) throw new PrinterError('off');
      await link.send(bytes);
      allGood();
      set({ job: { key, state: 'sent' } });
      return true;
    } catch (error) {
      set({ job: { key, state: 'failed' } });
      say(error, () => void printDirect(key, build));
      return false;
    } finally {
      letGoSoon();
    }
  };
  const next = line.then(run);
  line = next;
  return next;
}
