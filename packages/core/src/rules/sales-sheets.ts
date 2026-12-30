// An Excel workbook (Office Open XML), written by hand: plain sheets with a bold frozen heading are a handful of small XML
// files in a ZIP. NestJS and the sample shops each have their own ZIP maker, so no spreadsheet package is needed (rule 10).
import { salesSheetWords as W } from '../sales-words.js';
import type { SalesData } from '../schemas/sales.js';
import type { PeriodDates } from './owner-home.js';
import { addDays, manilaDate } from './time.js';

/** A cell: text, pesos (given in centavos), a plain count, a Manila day or a Manila moment; null stays empty. */
export type SheetCell =
  | { text: string }
  | { pesos: number }
  | { count: number }
  | { day: string }
  | { moment: string }
  | null;

export interface Sheet {
  name: string;
  columns: readonly string[];
  rows: readonly (readonly SheetCell[])[];
  // The last row adds the ones above it up, and is printed bold.
  total?: readonly SheetCell[];
}

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// The styles below, by their place in cellXfs.
const STYLE = { plain: 0, head: 1, pesos: 2, day: 3, moment: 4, boldPesos: 5 } as const;

const DAY = 86_400_000;
const MANILA = 8 * 3_600_000;
// Excel counts days from 30 December 1899 (it believes 1900 had a 29 February).
const EPOCH = Date.UTC(1899, 11, 30);

/** Text inside XML: the five signs, and none of the control characters XML 1.0 forbids. */
function safe(text: string): string {
  let out = '';
  for (const c of text) {
    const code = c.codePointAt(0) ?? 0;
    if (code < 0x20 && c !== '\t' && c !== '\n') continue;
    if (code === 0xfffe || code === 0xffff || (code >= 0xd800 && code <= 0xdfff)) continue;
    out += c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : c;
  }
  return out;
}

/** 0 = A, 25 = Z, 26 = AA. */
function letters(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

const number = (at: string, style: number, value: number): string =>
  `<c r="${at}" s="${style}"><v>${value}</v></c>`;
// Text goes inside the cell itself, always as text: a name that starts with "=" can never become a formula.
const text = (at: string, style: number, value: string): string =>
  `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${safe(value)}</t></is></c>`;

function cell(value: SheetCell, at: string, bold: boolean): string {
  if (value === null) return '';
  if ('text' in value) return text(at, bold ? STYLE.head : STYLE.plain, value.text);
  if ('pesos' in value) return number(at, bold ? STYLE.boldPesos : STYLE.pesos, value.pesos / 100);
  if ('count' in value) return number(at, bold ? STYLE.head : STYLE.plain, value.count);
  if ('day' in value)
    return number(at, STYLE.day, (Date.parse(`${value.day}T00:00:00Z`) - EPOCH) / DAY);
  return number(
    at,
    STYLE.moment,
    Math.round(((Date.parse(value.moment) + MANILA - EPOCH) / DAY) * 1e6) / 1e6,
  );
}

const line = (cells: readonly SheetCell[], row: number, bold = false): string =>
  `<row r="${row}">${cells.map((c, i) => cell(c, `${letters(i)}${row}`, bold)).join('')}</row>`;

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

/** Wide enough for its heading and the first rows, never wider than a long item name. */
function widthOf(sheet: Sheet, index: number): number {
  const sizes = sheet.rows.slice(0, 200).map((r) => {
    const c = r[index];
    if (!c) return 0;
    if ('text' in c) return c.text.length;
    return 'moment' in c ? 16 : 11;
  });
  return Math.min(44, Math.max(10, (sheet.columns[index] ?? '').length + 2, ...sizes));
}

function sheetXml(sheet: Sheet): string {
  const cols = sheet.columns
    .map(
      (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${widthOf(sheet, i)}" customWidth="1"/>`,
    )
    .join('');
  const rows = [
    line(
      sheet.columns.map((c) => ({ text: c })),
      1,
      true,
    ),
    ...sheet.rows.map((r, i) => line(r, i + 2)),
    ...(sheet.total ? [line(sheet.total, sheet.rows.length + 2, true)] : []),
  ];
  return (
    `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0">` +
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${cols}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`
  );
}

const STYLES =
  `${HEAD}<styleSheet xmlns="${MAIN}">` +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="6">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/** The files inside the workbook: put them in a ZIP and it opens in Excel, Numbers and Google Sheets. */
export function xlsxFiles(sheets: readonly Sheet[]): { name: string; text: string }[] {
  const ids = sheets.map((_, i) => i + 1);
  return [
    {
      name: '[Content_Types].xml',
      text:
        `${HEAD}<Types xmlns="${PACKAGE}/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        `<Override PartName="/xl/workbook.xml" ContentType="${XLSX_TYPE}.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        ids
          .map(
            (n) =>
              `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join('') +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      text:
        `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">` +
        `<Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      text:
        `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets>` +
        sheets
          .map((s, i) => `<sheet name="${safe(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
          .join('') +
        '</sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text:
        `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">` +
        ids
          .map(
            (n) =>
              `<Relationship Id="rId${n}" Type="${RELS}/worksheet" Target="worksheets/sheet${n}.xml"/>`,
          )
          .join('') +
        `<Relationship Id="rId${ids.length + 1}" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', text: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheetXml(s) })),
  ];
}

// ---- The two sheets every shop's file has ----

export interface DaySale {
  dueAt: string;
  subtotal: number;
  discount: number;
  givenBack: number;
  delivery: number;
  // What the order came to, less what was given back.
  sales: number;
  // The money that is in and stayed.
  paid: number;
}

export function salesDaysSheet(sales: readonly DaySale[], { from, to }: PeriodDates): Sheet {
  const sums = (list: readonly DaySale[]): SheetCell[] => {
    const add = (pick: (o: DaySale) => number) => list.reduce((n, o) => n + pick(o), 0);
    return [
      { count: list.length },
      { pesos: add((o) => o.subtotal) },
      { pesos: add((o) => o.discount) },
      { pesos: add((o) => o.givenBack) },
      { pesos: add((o) => o.delivery) },
      { pesos: add((o) => o.sales) },
      { pesos: add((o) => o.paid) },
      { pesos: add((o) => o.sales - o.paid) },
    ];
  };
  const byDay = new Map<string, DaySale[]>();
  for (const o of sales) {
    const day = manilaDate(o.dueAt);
    const list = byDay.get(day);
    if (list) list.push(o);
    else byDay.set(day, [o]);
  }
  const rows: SheetCell[][] = [];
  for (let day = from; day <= to; day = addDays(day, 1))
    rows.push([{ day }, ...sums(byDay.get(day) ?? [])]);
  return {
    name: W.days.name,
    columns: W.days.columns,
    rows,
    total: [{ text: W.total }, ...sums(sales)],
  };
}

export const salesItemsSheet = (data: SalesData): Sheet => ({
  name: W.items.name,
  columns: W.items.columns,
  rows: data.items
    .filter((i) => i.qty > 0)
    .map((i) => [
      { text: i.name },
      { count: i.qty },
      { pesos: i.sales },
      i.cost === null ? null : { pesos: i.cost },
      { pesos: i.price },
      i.size === null ? null : { text: i.size },
    ]),
});
