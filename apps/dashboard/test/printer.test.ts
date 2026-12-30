import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrintDoc } from '../src/app/print/print-doc';
import { print, wordsOf } from './pretend-printer';

/** A Bluetooth printer behind the browser's serial port, as the page sees it (T234). */
class Port {
  got: number[] = [];
  opened = 0;
  closed = 0;
  forgotten = 0;
  mode: 'ok' | 'off' | 'lost' = 'ok';
  writable: WritableStream<Uint8Array> | null = null;

  open() {
    if (this.mode === 'off') return Promise.reject(new DOMException('no', 'NetworkError'));
    if (this.writable) return Promise.reject(new DOMException('open', 'InvalidStateError'));
    this.opened += 1;
    this.writable = new WritableStream({
      write: (slice: Uint8Array) => {
        if (this.mode === 'lost') throw new DOMException('gone', 'NetworkError');
        this.got.push(...slice);
      },
    });
    return Promise.resolve();
  }
  close() {
    if (this.writable?.locked) return Promise.reject(new TypeError('locked'));
    this.closed += 1;
    this.writable = null;
    return Promise.resolve();
  }
  forget() {
    this.forgotten += 1;
    return Promise.resolve();
  }
  take(): string[] {
    return wordsOf(print(Uint8Array.from(this.got.splice(0))));
  }
}

const toasts: { title: string; tone?: string; action?: { onClick: () => void } }[] = [];
vi.mock('@smartapp/ui/compositions/notify', () => ({
  notify: (toast: (typeof toasts)[number]) => `n${toasts.push(toast)}`,
  closeToast: () => undefined,
}));

const doc =
  (text: string): (() => Promise<PrintDoc>) =>
  () =>
    Promise.resolve([{ kind: 'text', text, size: 20 }]);

let port: Port;
let known: Port[];
let pick: () => Promise<Port>;
let kept: Map<string, string>;

/** The page, freshly opened on the same device. */
async function openPage() {
  vi.resetModules();
  return import('../src/app/print/printer');
}

// The first load reads every file the page uses, which takes seconds on a busy machine: it is no part of any test.
beforeAll(openPage, 60_000);

beforeEach(() => {
  port = new Port();
  known = [];
  toasts.length = 0;
  kept = new Map();
  pick = () => {
    known.push(port);
    return Promise.resolve(port);
  };
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('navigator', {
    serial: { requestPort: () => pick(), getPorts: () => Promise.resolve(known) },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the printer of this device (T234)', () => {
  it('connects, keeps it for next time and starts on the small paper', async () => {
    const page = await openPage();
    expect(await page.connectPrinter('serial')).toBe(true);
    expect(port.opened).toBe(1);
    expect(kept.get('smartapp:printer')).toContain('serial');
    expect(kept.get('smartapp:ticket-paper')).toBe('58');
  });

  it('keeps the paper somebody already chose', async () => {
    kept.set('smartapp:ticket-paper', '80');
    const page = await openPage();
    await page.connectPrinter('serial');
    expect(kept.get('smartapp:ticket-paper')).toBe('80');
  });

  it('says nothing when the person closes the list', async () => {
    const page = await openPage();
    pick = () => Promise.reject(new DOMException('closed', 'NotFoundError'));
    expect(await page.connectPrinter('serial')).toBe(false);
    expect(toasts).toEqual([]);
    expect(kept.has('smartapp:printer')).toBe(false);
  });

  it('never says connected about a printer that is off', async () => {
    const page = await openPage();
    port.mode = 'off';
    expect(await page.connectPrinter('serial')).toBe(false);
    expect(toasts[0]?.title).toMatch(/did not answer/);
    expect(kept.has('smartapp:printer')).toBe(false);
  });

  it('lets go of the printer before it', async () => {
    const old = new Port();
    known = [old];
    const page = await openPage();
    await page.connectPrinter('serial');
    expect(old.forgotten).toBe(1);
    expect(port.forgotten).toBe(0);
  });

  it('prints papers one after the other, whole', async () => {
    const page = await openPage();
    await page.connectPrinter('serial');
    const [first, second] = await Promise.all([
      page.printDirect('a', doc('First')),
      page.printDirect('b', doc('Second')),
    ]);
    expect([first, second]).toEqual([true, true]);
    expect(port.take()).toEqual(['First', 'Second']);
  });

  it('says a failed print, frees the port and prints again on Print again', async () => {
    const page = await openPage();
    await page.connectPrinter('serial');
    port.mode = 'lost';
    expect(await page.printDirect('a', doc('Hello'))).toBe(false);
    expect(toasts[0]?.title).toMatch(/stopped answering/);
    port.mode = 'ok';
    port.got = [];
    toasts[0]?.action?.onClick();
    await vi.waitFor(() => expect(port.take()).toEqual(['Hello']));
    expect(port.opened).toBe(2);
  });

  it('blames the internet, not the printer, when the order can’t be read', async () => {
    const page = await openPage();
    await page.connectPrinter('serial');
    expect(await page.printDirect('a', () => Promise.reject(new TypeError('fetch failed')))).toBe(
      false,
    );
    expect(toasts[0]?.title).not.toMatch(/printer/i);
    // The next one still comes out.
    expect(await page.printDirect('b', doc('Next'))).toBe(true);
  });

  it('lets go after half a minute, so another phone can use it, and picks it up again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = await openPage();
    await page.connectPrinter('serial');
    await page.printDirect('a', doc('One'));
    expect(port.closed).toBe(0);
    await vi.advanceTimersByTimeAsync(31_000);
    expect(port.closed).toBe(1);
    expect(await page.printDirect('b', doc('Two'))).toBe(true);
    expect(port.opened).toBe(2);
  });

  it('prints an order by itself only once', async () => {
    const page = await openPage();
    expect(page.claimAutoPrint('order-1')).toBe(true);
    expect(page.claimAutoPrint('order-1')).toBe(false);
    expect(page.claimAutoPrint('order-2')).toBe(true);
  });

  it('forgets it for good', async () => {
    const page = await openPage();
    await page.connectPrinter('serial');
    await page.forgetPrinter();
    expect(port.forgotten).toBe(1);
    expect(kept.has('smartapp:printer')).toBe(false);
    expect(await page.printDirect('a', doc('x'))).toBe(false);
  });
});

describe('a low-energy printer (T234)', () => {
  const written: number[] = [];
  const device = (services: 'printer' | 'earphones') => {
    const gatt = {
      connected: false,
      connect: () => {
        gatt.connected = true;
        return Promise.resolve(gatt);
      },
      disconnect: () => {
        gatt.connected = false;
      },
      getPrimaryServices: () =>
        services === 'earphones'
          ? Promise.reject(new DOMException('none', 'NotFoundError'))
          : Promise.resolve([
              {
                getCharacteristics: () =>
                  Promise.resolve([
                    { properties: { write: false, writeWithoutResponse: false } },
                    {
                      properties: { write: true, writeWithoutResponse: true },
                      writeValueWithResponse: (slice: Uint8Array) => {
                        expect(slice.length).toBeLessThanOrEqual(100);
                        written.push(...slice);
                        return Promise.resolve();
                      },
                    },
                  ]),
              },
            ]),
    };
    return { name: ' MTP-II ', gatt };
  };
  const only = (services: 'printer' | 'earphones', on = true) =>
    vi.stubGlobal('navigator', {
      bluetooth: {
        getAvailability: () => Promise.resolve(on),
        requestDevice: () =>
          on
            ? Promise.resolve(device(services))
            : Promise.reject(new DOMException('off', 'NotFoundError')),
      },
    });

  it('prints in small bites and keeps its name', async () => {
    only('printer');
    const page = await openPage();
    expect(await page.connectPrinter('ble')).toBe(true);
    expect(kept.get('smartapp:printer')).toContain('MTP-II');
    await page.printDirect('a', doc('Salamat po!'));
    expect(wordsOf(print(Uint8Array.from(written.splice(0))))).toEqual(['Salamat po!']);
  });

  it('refuses earphones', async () => {
    only('earphones');
    const page = await openPage();
    expect(await page.connectPrinter('ble')).toBe(false);
    expect(toasts[0]?.title).toMatch(/not a receipt printer/);
  });

  it('tells a closed list from Bluetooth that is off', async () => {
    only('printer', false);
    const page = await openPage();
    expect(await page.connectPrinter('ble')).toBe(false);
    expect(toasts[0]?.title).toMatch(/Bluetooth is off/);
  });
});
