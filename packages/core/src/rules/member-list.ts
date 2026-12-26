// Reads a customer list pasted from Excel or Google Sheets, or a CSV file (T218).
import { CustomerEmailSchema } from '../schemas/loyalty.js';
import { MEMBER_LIST_MAX } from '../schemas/member-list.js';
import { ADD_MEMBER_MAX_STAMPS } from '../schemas/member-pin.js';
import { normalisePhPhone } from './phone.js';

export interface ListPerson {
  name: string;
  phone: string;
  email: string;
  // As typed, so a wrong value can be shown and fixed.
  stamps: string;
}

export interface ListRow extends ListPerson {
  // The row in their sheet, counted from 1.
  line: number;
}

export interface ReadList {
  rows: ListRow[];
  // Rows past the most one list can have.
  over: number;
}

export const LIST_PROBLEMS = [
  'name',
  'phone_missing',
  'phone_digits',
  'phone',
  'email',
  'stamps',
  'phone_twice',
  'email_twice',
] as const;
export type ListProblem = (typeof LIST_PROBLEMS)[number];

type Column = keyof ListPerson;

const HEADERS: readonly { column: Column; pattern: RegExp }[] = [
  { column: 'email', pattern: /mail/ },
  { column: 'stamps', pattern: /stamp|points?\b|selyo/ },
  { column: 'phone', pattern: /mobile|phone|cell|contact|number|\bno\b|\bcp\b|numero/ },
  { column: 'name', pattern: /name|customer|client|member|pangalan|suki/ },
];
const NOT_A_PHONE = /member (code|no|number)|order|house|\baddress\b/;

/** One table from text: tabs (a pasted sheet), commas or semicolons (a CSV), with "quoted" cells. */
export function readTable(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const first = clean.split('\n').find((l) => l.trim()) ?? '';
  const mark = first.includes('\t')
    ? '\t'
    : first.split(';').length > first.split(',').length
      ? ';'
      : ',';
  const table: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean.charAt(i);
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (clean.charAt(i + 1) === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else if (ch === mark || ch === '\n') {
      row.push(cell);
      cell = '';
      if (ch === '\n') {
        table.push(row);
        row = [];
      }
    } else cell += ch;
  }
  row.push(cell);
  table.push(row);
  return table.map((cells) => cells.map((c) => c.replace(/\s+/g, ' ').trim()));
}

const digitsOf = (text: string): string => text.replace(/\D/g, '');
const looksLikePhone = (cell: string): boolean =>
  /^[+\d\s().-]+$/.test(cell) && digitsOf(cell).length >= 9 && digitsOf(cell).length <= 13;

/** Which cells hold what, from a first row of headings. Null when the first row is a customer. */
function fromHeadings(cells: readonly string[]): Map<number, Column> | null {
  if (cells.some((c) => c.includes('@') || looksLikePhone(c))) return null;
  const found = new Map<number, Column>();
  cells.forEach((cell, i) => {
    const text = cell.toLowerCase();
    if (!text || NOT_A_PHONE.test(text)) return;
    const column = HEADERS.find((h) => h.pattern.test(text))?.column;
    if (!column) return;
    // First and last name in two columns join; every other heading counts once.
    const twice = [...found.values()].includes(column);
    if (!twice || (column === 'name' && /last|sur|apelyido/.test(text))) found.set(i, column);
  });
  const columns = [...found.values()];
  return columns.includes('name') || columns.includes('phone') ? found : null;
}

/** Without headings, each column is what most of its cells look like. */
function fromCells(rows: readonly string[][]): Map<number, Column> {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const share = (i: number, test: (cell: string) => boolean): number => {
    const cells = rows.map((r) => r[i] ?? '').filter(Boolean);
    return cells.length === 0 ? 0 : cells.filter(test).length / cells.length;
  };
  const tests: readonly { column: Column; test: (cell: string) => boolean }[] = [
    { column: 'email', test: (c) => c.includes('@') },
    { column: 'phone', test: looksLikePhone },
    { column: 'name', test: (c) => /\p{L}{2}/u.test(c) && !c.includes('@') },
  ];
  const found = new Map<number, Column>();
  for (const { column, test } of tests) {
    for (let i = 0; i < width; i += 1) {
      if (found.has(i) || share(i, test) < 0.5) continue;
      found.set(i, column);
      break;
    }
  }
  // Small numbers are stamps only after the mobile number: before it they count the rows (1, 2, 3).
  const phoneAt = [...found].find(([, c]) => c === 'phone')?.[0] ?? width;
  for (let i = phoneAt + 1; i < width; i += 1) {
    if (found.has(i) || share(i, (c) => /^\d{1,2}$/.test(c)) < 0.5) continue;
    found.set(i, 'stamps');
    break;
  }
  return found;
}

export function readMemberList(text: string): ReadList {
  const table = readTable(text)
    .map((cells, i) => ({ cells, line: i + 1 }))
    .filter((r) => r.cells.some(Boolean));
  const [first] = table;
  if (!first) return { rows: [], over: 0 };
  const headings = fromHeadings(first.cells);
  const body = headings ? table.slice(1) : table;
  const columns = headings ?? fromCells(body.map((r) => r.cells));
  const cellsOf = (cells: readonly string[], column: Column): string =>
    [...columns]
      .filter(([, c]) => c === column)
      .map(([i]) => cells[i] ?? '')
      .filter(Boolean)
      .join(' ');
  const rows = body.map(({ cells, line }) => ({
    line,
    name: cellsOf(cells, 'name'),
    phone: cellsOf(cells, 'phone'),
    email: cellsOf(cells, 'email'),
    stamps: cellsOf(cells, 'stamps'),
  }));
  return {
    rows: rows.slice(0, MEMBER_LIST_MAX),
    over: Math.max(0, rows.length - MEMBER_LIST_MAX),
  };
}

/** The first thing to fix on each row, or null. The same number or email twice keeps the first row. */
export function checkMemberList(rows: readonly ListPerson[]): (ListProblem | null)[] {
  const phones = new Set<string>();
  const emails = new Set<string>();
  return rows.map((row) => {
    const phone = normalisePhPhone(row.phone);
    const email = row.email.trim().toLowerCase();
    if (!row.name.trim() || row.name.trim().length > 80) return 'name';
    if (!row.phone.trim()) return 'phone_missing';
    if (!phone.ok) {
      return /^[+\d\s().-]+$/.test(row.phone) && digitsOf(row.phone).length !== 11
        ? 'phone_digits'
        : 'phone';
    }
    if (email && !CustomerEmailSchema.safeParse(email).success) return 'email';
    if (stampsOf(row.stamps) === null) return 'stamps';
    if (phones.has(phone.e164)) return 'phone_twice';
    if (email && emails.has(email)) return 'email_twice';
    phones.add(phone.e164);
    if (email) emails.add(email);
    return null;
  });
}

/** "3" → 3, an empty cell → 0, anything else that is not 0 to 50 → null. */
export function stampsOf(text: string): number | null {
  const clean = text.trim();
  if (!clean) return 0;
  if (!/^\d{1,3}(\.0+)?$/.test(clean)) return null;
  const n = Math.trunc(Number(clean));
  return n <= ADD_MEMBER_MAX_STAMPS ? n : null;
}

/** Cells for a CSV that Excel opens as text: quoted, and never read as a formula. */
export function csvText(rows: readonly (readonly string[])[]): string {
  const cell = (value: string): string => {
    const safe = /^[=+\-@\t]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`;
}
