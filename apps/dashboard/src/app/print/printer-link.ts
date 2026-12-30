/**
 * Talking to a receipt printer from the browser (T234), with nothing to install. Most small printers are "classic"
 * Bluetooth: Chrome and Edge reach them as a serial port, remember them, and connect again by themselves. Some newer ones
 * only have low-energy Bluetooth: those need one tap after the page was closed. No browser on an iPhone has either.
 *
 * TypeScript does not know these two yet, so the few parts used are described here and checked before they are touched.
 */
export const PRINTER_WAYS = ['serial', 'ble'] as const;
export type PrinterWay = (typeof PRINTER_WAYS)[number];

export type PrinterProblem = 'off' | 'blocked' | 'notPrinter' | 'lost';

export class PrinterError extends Error {
  constructor(readonly problem: PrinterProblem) {
    super(problem);
    this.name = 'PrinterError';
  }
}

export interface PrinterLink {
  way: PrinterWay;
  // The name the printer gives itself; classic Bluetooth does not tell us.
  name: string | null;
  // Reaches the printer, so "connected" is never said about one that is off or is not a printer.
  wake(): Promise<void>;
  send(bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  // Lets go of the printer, so another phone can use it. The next send picks it up again.
  release(): Promise<void>;
  // Takes back the permission to use it.
  forget(): Promise<void>;
}

/** The standard "serial port" service of classic Bluetooth. */
const SERIAL_PORT = '00001101-0000-1000-8000-00805f9b34fb';

/** The services the makers of low-energy receipt printers use; a page may only touch services it names up front. */
const BLE_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
] as const;

const ANSWER_MS = 15_000;
const WRITE_MS = 10_000;

interface SerialPortLike {
  readonly writable: WritableStream<Uint8Array<ArrayBuffer>> | null;
  open(options: { baudRate: number; bufferSize?: number }): Promise<void>;
  close(): Promise<void>;
  forget?: () => Promise<void>;
}

interface SerialLike {
  requestPort(options: { filters: { bluetoothServiceClassId: string }[] }): Promise<SerialPortLike>;
  getPorts(): Promise<SerialPortLike[]>;
}

interface CharacteristicLike {
  readonly properties: { readonly write: boolean; readonly writeWithoutResponse: boolean };
  writeValueWithResponse(value: Uint8Array<ArrayBuffer>): Promise<void>;
  writeValueWithoutResponse(value: Uint8Array<ArrayBuffer>): Promise<void>;
}

interface GattLike {
  readonly connected: boolean;
  connect(): Promise<GattLike>;
  disconnect(): void;
  getPrimaryServices(): Promise<{ getCharacteristics(): Promise<CharacteristicLike[]> }[]>;
}

interface BleDeviceLike {
  readonly name?: string;
  readonly gatt?: GattLike;
  forget?: () => Promise<void>;
}

interface BluetoothLike {
  getAvailability?: () => Promise<boolean>;
  requestDevice(options: {
    acceptAllDevices: true;
    optionalServices: readonly string[];
  }): Promise<BleDeviceLike>;
}

function has(value: unknown, method: string): boolean {
  return typeof value === 'object' && value !== null && method in value;
}
const isSerial = (value: unknown): value is SerialLike =>
  has(value, 'requestPort') && has(value, 'getPorts');
const isBluetooth = (value: unknown): value is BluetoothLike => has(value, 'requestDevice');

function serialOf(): SerialLike | null {
  return 'serial' in navigator && isSerial(navigator.serial) ? navigator.serial : null;
}
function bluetoothOf(): BluetoothLike | null {
  return 'bluetooth' in navigator && isBluetooth(navigator.bluetooth) ? navigator.bluetooth : null;
}

/** The ways this browser can reach a printer, the best first; empty on an iPhone. */
export function printerWays(): PrinterWay[] {
  return PRINTER_WAYS.filter((way) => (way === 'serial' ? serialOf() : bluetoothOf()) !== null);
}

/** Waits this long and no longer: a printer that is off can leave a browser waiting for ever. */
async function within<T>(work: Promise<T>, ms: number, problem: PrinterProblem): Promise<T> {
  let timer = 0;
  const late = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new PrinterError(problem)), ms);
  });
  try {
    return await Promise.race([work, late]);
  } catch (error) {
    throw error instanceof PrinterError ? error : new PrinterError(problem);
  } finally {
    window.clearTimeout(timer);
  }
}

function* slices(bytes: Uint8Array<ArrayBuffer>, size: number) {
  for (let at = 0; at < bytes.length; at += size) yield bytes.slice(at, at + size);
}

function serialLink(port: SerialPortLike): PrinterLink {
  let open = false;
  const release = async () => {
    if (!open) return;
    open = false;
    await port.close().catch(() => undefined);
  };
  const wake = async () => {
    if (open) return;
    // A Bluetooth port ignores the speed, but the browser insists on one.
    await within(port.open({ baudRate: 9600, bufferSize: 4096 }), ANSWER_MS, 'off');
    open = true;
  };
  return {
    way: 'serial',
    name: null,
    wake,
    async send(bytes) {
      await wake();
      const writer = port.writable?.getWriter();
      if (!writer) {
        await release();
        throw new PrinterError('lost');
      }
      try {
        for (const slice of slices(bytes, 1024))
          await within(writer.write(slice), WRITE_MS, 'lost');
        writer.releaseLock();
      } catch (error) {
        // Drop what is stuck, or the port can't be closed and never opens again.
        void writer.abort().catch(() => undefined);
        writer.releaseLock();
        await release();
        throw error;
      }
    },
    release,
    async forget() {
      await release();
      await port.forget?.().catch(() => undefined);
    },
  };
}

function bleLink(device: BleDeviceLike): PrinterLink {
  let pen: CharacteristicLike | null = null;
  const findPen = async (gatt: GattLike): Promise<CharacteristicLike> => {
    const server = await gatt.connect();
    // Something else with Bluetooth (earphones, a watch) has none of the services a printer has.
    const services = await server.getPrimaryServices().catch(() => []);
    for (const service of services)
      for (const one of await service.getCharacteristics())
        if (one.properties.write || one.properties.writeWithoutResponse) return one;
    throw new PrinterError('notPrinter');
  };
  const wake = async (): Promise<CharacteristicLike> => {
    const { gatt } = device;
    if (!gatt) throw new PrinterError('notPrinter');
    if (!pen || !gatt.connected) pen = await within(findPen(gatt), ANSWER_MS, 'off');
    return pen;
  };
  const release = () => {
    pen = null;
    if (device.gatt?.connected) device.gatt.disconnect();
    return Promise.resolve();
  };
  return {
    way: 'ble',
    name: device.name?.trim() || null,
    async wake() {
      await wake();
    },
    async send(bytes) {
      try {
        const to = await wake();
        for (const slice of slices(bytes, 100))
          await within(
            to.properties.write
              ? to.writeValueWithResponse(slice)
              : to.writeValueWithoutResponse(slice),
            WRITE_MS,
            'lost',
          );
      } catch (error) {
        await release();
        throw error;
      }
    },
    release,
    async forget() {
      await release();
      await device.forget?.().catch(() => undefined);
    },
  };
}

function closedTheList(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'NotFoundError';
}

/**
 * Opens the browser's own list of printers; must run on a tap. Null when the person closed it without picking one, which is
 * not a problem to talk about.
 */
export async function pickPrinter(way: PrinterWay): Promise<PrinterLink | null> {
  try {
    if (way === 'serial') {
      const serial = serialOf();
      const port = await serial?.requestPort({
        filters: [{ bluetoothServiceClassId: SERIAL_PORT }],
      });
      if (!serial || !port) return null;
      // One printer a device: the one before it is let go, so the next visit finds the right one.
      for (const other of await serial.getPorts())
        if (other !== port) await other.forget?.().catch(() => undefined);
      return serialLink(port);
    }
    const bluetooth = bluetoothOf();
    const device = await bluetooth?.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_SERVICES,
    });
    return device ? bleLink(device) : null;
  } catch (error) {
    if (closedTheList(error)) {
      // The same answer comes when Bluetooth is off, so ask before staying silent.
      const on = await bluetoothOf()
        ?.getAvailability?.()
        .catch(() => true);
      if (on === false) throw new PrinterError('blocked');
      return null;
    }
    throw new PrinterError('blocked');
  }
}

/** The printer picked on an earlier visit, when the browser still lets us use it without asking. */
export async function knownPrinter(): Promise<PrinterLink | null> {
  const ports = (await serialOf()?.getPorts()) ?? [];
  const last = ports[ports.length - 1];
  return last ? serialLink(last) : null;
}
