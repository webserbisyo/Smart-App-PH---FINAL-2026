// The Philippine holidays an owner is most likely to close for (T204), so Hours offers them as one tap.
// Fixed dates and the ones counted from Easter; dates a proclamation sets each year (Eid, Chinese New Year)
// are left out, since we can't know them ahead.
import { addDays, weekdayOf } from './time.js';

export const PH_HOLIDAYS = [
  'new_year',
  'maundy_thursday',
  'good_friday',
  'black_saturday',
  'valor_day',
  'labor_day',
  'independence_day',
  'ninoy_aquino_day',
  'heroes_day',
  'all_saints',
  'all_souls',
  'bonifacio_day',
  'immaculate_conception',
  'christmas_eve',
  'christmas',
  'rizal_day',
  'last_day',
] as const;
export type PhHoliday = (typeof PH_HOLIDAYS)[number];

const pad = (n: number): string => String(n).padStart(2, '0');

/** Easter Sunday of a year (the Gregorian calendar's own count), "2027-03-28". */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** The last Monday of August. */
function heroesDay(year: number): string {
  const last = `${year}-08-31`;
  return addDays(last, -((weekdayOf(last) + 6) % 7));
}

function holidaysOf(year: number): { id: PhHoliday; date: string }[] {
  const easter = easterSunday(year);
  return [
    { id: 'new_year', date: `${year}-01-01` },
    { id: 'maundy_thursday', date: addDays(easter, -3) },
    { id: 'good_friday', date: addDays(easter, -2) },
    { id: 'black_saturday', date: addDays(easter, -1) },
    { id: 'valor_day', date: `${year}-04-09` },
    { id: 'labor_day', date: `${year}-05-01` },
    { id: 'independence_day', date: `${year}-06-12` },
    { id: 'ninoy_aquino_day', date: `${year}-08-21` },
    { id: 'heroes_day', date: heroesDay(year) },
    { id: 'all_saints', date: `${year}-11-01` },
    { id: 'all_souls', date: `${year}-11-02` },
    { id: 'bonifacio_day', date: `${year}-11-30` },
    { id: 'immaculate_conception', date: `${year}-12-08` },
    { id: 'christmas_eve', date: `${year}-12-24` },
    { id: 'christmas', date: `${year}-12-25` },
    { id: 'rizal_day', date: `${year}-12-30` },
    { id: 'last_day', date: `${year}-12-31` },
  ];
}

/** The next holidays from a Manila day on, that day included, soonest first. */
export function upcomingHolidays(today: string, count: number): { id: PhHoliday; date: string }[] {
  const year = Number(today.slice(0, 4));
  return [...holidaysOf(year), ...holidaysOf(year + 1)]
    .filter((holiday) => holiday.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, count);
}
