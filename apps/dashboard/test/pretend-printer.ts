/**
 * A receipt printer made of nothing (T234): it reads the bytes a real one would get, and stops at the first one it does not
 * know. So a test sees the paper line by line, and a wrong byte can't hide.
 */
export type Printed =
  | { kind: 'line'; text: string; center: boolean; bold: boolean; wide: boolean; high: boolean }
  | { kind: 'feed'; dots: number }
  | { kind: 'dots'; rowBytes: number; rows: number; data: Uint8Array }
  | { kind: 'cut' };

const PAGE_437: Readonly<Record<number, string>> = { 0xa4: 'ñ', 0xa5: 'Ñ', 0x82: 'é', 0x90: 'É' };

export function print(bytes: Uint8Array): Printed[] {
  const out: Printed[] = [];
  let at = 0;
  let line = '';
  let look = { center: false, bold: false, wide: false, high: false };
  let chinese = true;
  const next = (): number => {
    const byte = bytes[at];
    if (byte === undefined) throw new Error(`The paper ends in the middle of a command at ${at}`);
    at += 1;
    return byte;
  };
  const unknown = (what: string): never => {
    throw new Error(`Unknown ${what} at ${at}`);
  };

  while (at < bytes.length) {
    const byte = next();
    if (byte === 0x0a) {
      out.push({ kind: 'line', text: line, ...look });
      line = '';
      continue;
    }
    if (byte === 0x1b) {
      const command = next();
      if (command === 0x40) {
        look = { center: false, bold: false, wide: false, high: false };
        chinese = true;
      } else if (command === 0x74) {
        if (next() !== 0) unknown('code page');
      } else if (command === 0x61) look = { ...look, center: next() === 1 };
      else if (command === 0x45) look = { ...look, bold: next() === 1 };
      else if (command === 0x4a) out.push({ kind: 'feed', dots: next() });
      else if (command === 0x64) out.push({ kind: 'feed', dots: next() * 30 });
      else unknown('ESC command');
      continue;
    }
    if (byte === 0x1c) {
      if (next() !== 0x2e) unknown('FS command');
      chinese = false;
      continue;
    }
    if (byte === 0x1d) {
      const command = next();
      if (command === 0x21) {
        const size = next();
        look = { ...look, wide: (size & 0x10) !== 0, high: (size & 0x01) !== 0 };
      } else if (command === 0x56) {
        if (next() !== 0x42) unknown('cut');
        next();
        out.push({ kind: 'cut' });
      } else if (command === 0x76) {
        if (next() !== 0x30 || next() !== 0) unknown('picture');
        const rowBytes = next() + next() * 256;
        const rows = next() + next() * 256;
        if (at + rowBytes * rows > bytes.length) unknown('picture size');
        out.push({ kind: 'dots', rowBytes, rows, data: bytes.slice(at, at + rowBytes * rows) });
        at += rowBytes * rows;
      } else unknown('GS command');
      continue;
    }
    if (byte < 0x20) unknown('byte');
    if (byte > 0x7e && chinese) unknown('letter while Chinese letters are on');
    line += byte > 0x7e ? (PAGE_437[byte] ?? unknown('letter')) : String.fromCharCode(byte);
  }
  if (line) throw new Error('The last line never came out');
  return out;
}

/** Only the words, one string a line. */
export function wordsOf(paper: readonly Printed[]): string[] {
  return paper.flatMap((part) => (part.kind === 'line' ? [part.text] : []));
}

/** The picture slices put back together. */
export function dotsOf(paper: readonly Printed[]): { rowBytes: number; rows: number }[] {
  return paper.flatMap((part) =>
    part.kind === 'dots' ? [{ rowBytes: part.rowBytes, rows: part.rows }] : [],
  );
}
