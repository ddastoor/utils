// Calendar Converter (potentials #34): the same day in the world's calendars. A day's date in each calendar is the browser's own
// Intl.DateTimeFormat — ICU, compiled C++ in every browser (CLAUDE.md §3a: browser-native engines). Intl writes dates but reads
// none, so the way back — a date in a calendar to its day — is found here by searching: the first day of a year by halving (a
// calendar's years only grow with the days), its months by where the month's label changes. The Julian calendar, the Julian Day
// Number, the ISO week and the Chinese cycle of years are a few lines of arithmetic. No DOM: the unit suite runs this in Node, on
// Node's ICU, against independent readings of every calendar (scripts/make-calendar-reference.py).

import { CHINESE_TABLE, DANGI_TABLE, UMALQURA_TABLE } from './calendardata';

export const DAY_MS = 86400000;
/** 1 January of the year 1 and 31 December 9999 (proleptic Gregorian), as days since 1 January 1970: the range converted. */
export const MIN_DAY = -719162;
export const MAX_DAY = 2932896;

export type CalId =
  | 'gregory' | 'indian' | 'islamic-umalqura' | 'islamic-civil' | 'hebrew' | 'persian' | 'chinese' | 'buddhist' | 'julian'
  | 'japanese' | 'roc' | 'dangi' | 'coptic' | 'ethiopic';

export interface CalSpec {
  id: CalId;
  /** its name in the list */
  name: string;
  /** a shorter name (in sentences, the month grid's select) */
  short: string;
  /** what follows the year ('AH', 'SH' …), or '' */
  era: string;
  /** the language and script a native form is written in (Intl's own); absent: English only */
  native?: { locale: string; lang: string; dir?: 'rtl' };
  /** the day begins at sunset (the Hebrew and Islamic days) */
  sunset?: boolean;
  /** shown in the main list, or under "More calendars" */
  main: boolean;
  /** one line on where it is used and how it runs */
  about: string;
}

export const CALS: CalSpec[] = [
  { id: 'gregory', name: 'Gregorian', short: 'Gregorian', era: '', main: true,
    about: 'The world’s civil calendar (from 1582; dates before it are reckoned backwards — historical European dates before then are Julian).' },
  { id: 'indian', name: 'Indian National (Saka)', short: 'Indian National', era: 'Saka', main: true,
    about: 'India’s official civil calendar since 1957: the year begins on 22 March (21 March in a Gregorian leap year); year 1 Saka = 78–79 CE.' },
  { id: 'islamic-umalqura', name: 'Hijri — Umm al-Qura', short: 'Hijri (Umm al-Qura)', era: 'AH', sunset: true, main: true,
    native: { locale: 'ar-SA', lang: 'ar', dir: 'rtl' },
    about: 'Saudi Arabia’s official calendar, from its tables (1300 – 1600 AH; outside them, the tabular reckoning). Where a month begins with the sighting of the new crescent — India, Pakistan, Bangladesh and many other countries — the date there is often a day later.' },
  { id: 'islamic-civil', name: 'Hijri — tabular', short: 'Hijri (tabular)', era: 'AH', sunset: true, main: true,
    native: { locale: 'ar-SA', lang: 'ar', dir: 'rtl' },
    about: 'The arithmetical Islamic calendar (30-year cycle of 11 leap years, from Friday 16 July 622): months of 30 and 29 days in turn.' },
  { id: 'hebrew', name: 'Hebrew', short: 'Hebrew', era: 'AM', sunset: true, main: true,
    native: { locale: 'he', lang: 'he', dir: 'rtl' },
    about: 'The Jewish calendar and Israel’s: lunisolar, 7 leap years in 19 add a second Adar; the day begins at sunset.' },
  { id: 'persian', name: 'Persian (Solar Hijri)', short: 'Persian', era: 'SH', main: true,
    native: { locale: 'fa-IR', lang: 'fa', dir: 'rtl' },
    about: 'The official calendar of Iran and Afghanistan: the year begins at Nowruz, the day of the March equinox (before noon at Tehran, else the next day).' },
  { id: 'chinese', name: 'Chinese (lunar)', short: 'Chinese', era: '', main: true,
    native: { locale: 'zh-CN', lang: 'zh-Hans' },
    about: 'The traditional calendar of China (农历), kept for festivals: a month begins on the day of the new moon at Beijing time; a leap month is added about every third year. Official tables cover 1901 – 2100.' },
  { id: 'buddhist', name: 'Buddhist (Thai)', short: 'Buddhist', era: 'BE', main: true,
    native: { locale: 'th-TH', lang: 'th' },
    about: 'Thailand’s official calendar: Gregorian months and days, the year counted from the Buddha’s passing — BE = CE + 543 (Sri Lanka, Myanmar and Cambodia count one more).' },
  { id: 'julian', name: 'Julian', short: 'Julian', era: '', main: true,
    about: 'The calendar the Gregorian replaced: a leap year every fourth year. Kept by the Orthodox churches of Russia, Serbia, Georgia and Jerusalem (their Christmas, 25 December, is 7 January); 13 days behind from 1900 to 2099.' },
  { id: 'japanese', name: 'Japanese', short: 'Japanese', era: '', main: false,
    native: { locale: 'ja-JP', lang: 'ja' },
    about: 'Japan’s official calendar: Gregorian months and days, the year counted in the emperor’s era (Reiwa since 1 May 2019). Japan kept a lunisolar calendar until 1872: dates before 1873 are not converted.' },
  { id: 'roc', name: 'Taiwan (Minguo)', short: 'Minguo', era: '', main: false,
    native: { locale: 'zh-TW', lang: 'zh-Hant' },
    about: 'Taiwan’s official calendar: Gregorian months and days, the year counted from 1912, the founding of the Republic of China (Minguo year = CE − 1911).' },
  { id: 'dangi', name: 'Korean (Dangi)', short: 'Korean', era: '', main: false,
    native: { locale: 'ko-KR', lang: 'ko' },
    about: 'The Korean lunar calendar, kept for Seollal and Chuseok: the Chinese rules at Seoul’s time, so now and then a month begins a day apart; the Dangi year = CE + 2333.' },
  { id: 'coptic', name: 'Coptic', short: 'Coptic', era: 'AM', main: false,
    native: { locale: 'ar-EG', lang: 'ar', dir: 'rtl' },
    about: 'The Coptic Orthodox Church’s calendar (Egypt): 12 months of 30 days and Nasie of 5 or 6; the year begins on 11 September (12 before a Gregorian leap year), counted from 284 CE (Anno Martyrum).' },
  { id: 'ethiopic', name: 'Ethiopian', short: 'Ethiopian', era: 'EC', main: false,
    native: { locale: 'am-ET', lang: 'am' },
    about: 'The official calendar of Ethiopia (and Eritrea’s church): 12 months of 30 days and Pagume of 5 or 6; the year (7 – 8 behind) begins on 11 September (12 before a Gregorian leap year).' },
];

export const specOf = (id: CalId) => CALS.find((c) => c.id === id)!;
export const isCal = (s: string): s is CalId => CALS.some((c) => c.id === s);

// ------------------------------------------------------------------------------------------------------------------ months' names

export const GREG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NAMES: Partial<Record<CalId, string[]>> = {
  indian: ['Chaitra', 'Vaisakha', 'Jyaistha', 'Asadha', 'Sravana', 'Bhadra', 'Asvina', 'Kartika', 'Agrahayana', 'Pausa', 'Magha', 'Phalguna'],
  'islamic-umalqura': ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhu al-Qadah', 'Dhu al-Hijjah'],
  persian: ['Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar', 'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'],
  coptic: ['Tout', 'Baba', 'Hator', 'Kiahk', 'Toba', 'Amshir', 'Baramhat', 'Baramouda', 'Bashans', 'Paona', 'Epep', 'Mesra', 'Nasie'],
  ethiopic: ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'],
};
NAMES['islamic-civil'] = NAMES['islamic-umalqura'];
const HEB_COMMON = ['Tishrei', 'Cheshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul'];
const HEB_LEAP = ['Tishrei', 'Cheshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar I', 'Adar II', 'Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul'];
const ORD = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** the Chinese names of the lunar months (the 11th and 12th by their old names) and of the days */
export const ZH_MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];
export function zhDay(d: number) {
  const u = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  return d <= 10 ? '初' + u[d] : d < 20 ? '十' + u[d - 10] : d === 20 ? '二十' : d < 30 ? '廿' + u[d - 20] : '三十';
}

// ------------------------------------------------------------------------------------------------------------------ Gregorian, Julian

/** a Gregorian date as days since 1 January 1970 (any year; Date.UTC reads 0 – 99 as 1900 – 1999, so the year is set apart) */
export function dayOfGreg(y: number, m: number, d: number) {
  const t = new Date(Date.UTC(2000, m - 1, d));
  t.setUTCFullYear(y, m - 1, d);
  return Math.round(t.getTime() / DAY_MS);
}
export function gregOf(e: number) {
  const t = new Date(e * DAY_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
export const isLeapGreg = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** 0 = Sunday … 6 = Saturday (1 January 1970 was a Thursday) */
export const weekdayOf = (e: number) => (((e + 4) % 7) + 7) % 7;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** the Julian Day Number of a day (the day that begins at its noon, Universal Time) */
export const jdnOf = (e: number) => e + 2440588;
const fdiv = (a: number, b: number) => Math.floor(a / b);
/** Julian calendar ⇄ days (Fliegel and Van Flandern's arithmetic on Julian Day Numbers) */
export function julianOf(e: number) {
  const c = jdnOf(e) + 32082, d = fdiv(4 * c + 3, 1461), e2 = c - fdiv(1461 * d, 4), m = fdiv(5 * e2 + 2, 153);
  return { y: d - 4800 + fdiv(m, 10), m: m + 3 - 12 * fdiv(m, 10), d: e2 - fdiv(153 * m + 2, 5) + 1 };
}
export function dayOfJulian(y: number, m: number, d: number) {
  const a = fdiv(14 - m, 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + fdiv(153 * mm + 2, 5) + 365 * yy + fdiv(yy, 4) - 32083 - 2440588;
}
const julianMonthDays = (y: number, m: number) => (m === 2 ? (y % 4 === 0 ? 29 : 28) : [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]);
const gregMonthDays = (y: number, m: number) => (m === 2 ? (isLeapGreg(y) ? 29 : 28) : [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]);

/** the ISO 8601 week of a day: its year, week (1 – 53) and weekday (1 Monday … 7 Sunday) */
export function isoWeekOf(e: number) {
  const wd = ((weekdayOf(e) + 6) % 7) + 1, thu = e + 4 - wd, y = gregOf(thu).y;
  return { y, w: fdiv(thu - dayOfGreg(y, 1, 1), 7) + 1, d: wd };
}

// ------------------------------------------------------------------------------------------------------------------ the Chinese cycle

const STEMS: Array<[string, string, string]> = [['甲', 'jiǎ', 'Wood'], ['乙', 'yǐ', 'Wood'], ['丙', 'bǐng', 'Fire'], ['丁', 'dīng', 'Fire'],
  ['戊', 'wù', 'Earth'], ['己', 'jǐ', 'Earth'], ['庚', 'gēng', 'Metal'], ['辛', 'xīn', 'Metal'], ['壬', 'rén', 'Water'], ['癸', 'guǐ', 'Water']];
const BRANCHES: Array<[string, string, string]> = [['子', 'zǐ', 'Rat'], ['丑', 'chǒu', 'Ox'], ['寅', 'yín', 'Tiger'], ['卯', 'mǎo', 'Rabbit'],
  ['辰', 'chén', 'Dragon'], ['巳', 'sì', 'Snake'], ['午', 'wǔ', 'Horse'], ['未', 'wèi', 'Goat'], ['申', 'shēn', 'Monkey'], ['酉', 'yǒu', 'Rooster'],
  ['戌', 'xū', 'Dog'], ['亥', 'hài', 'Pig']];
/** the stem and branch of a lunar year (the one that begins in Gregorian year y): 2026 → 丙午, bǐng-wǔ, the Fire Horse */
export function cycleOf(y: number) {
  const i = (((y - 4) % 60) + 60) % 60, s = STEMS[i % 10], b = BRANCHES[i % 12];
  return { zh: s[0] + b[0], pinyin: `${s[1]}-${b[1]}`, element: s[2], animal: b[2], yang: i % 2 === 0, index: i + 1 };
}

// ------------------------------------------------------------------------------------------------------------------ Intl

interface Raw { year: number; month: string; day: number; era: string }
const FMT = new Map<string, Intl.DateTimeFormat>();
function fmt(cal: CalId) {
  let f = FMT.get(cal);
  if (!f) {
    const o: Intl.DateTimeFormatOptions = { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' };
    // with an era, ICU writes a Chinese month "Mo11"; the Chinese years need none
    if (cal !== 'chinese' && cal !== 'dangi') o.era = 'short';
    f = new Intl.DateTimeFormat(`en-US-u-ca-${cal}-nu-latn`, o);
    FMT.set(cal, f);
  }
  return f;
}
/** whether this browser's Intl knows the calendar (it falls back to the Gregorian when it does not) */
export function supported(cal: CalId) {
  if (cal === 'gregory' || cal === 'julian') return true;
  try { return fmt(cal).resolvedOptions().calendar === cal; } catch { return false; }
}
const RAW = new Map<string, Raw>();
function raw(cal: CalId, e: number): Raw {
  const key = cal + e;
  let r = RAW.get(key);
  if (r) return r;
  r = { year: NaN, month: '', day: NaN, era: '' };
  let related = NaN;
  for (const p of fmt(cal).formatToParts(new Date(e * DAY_MS + DAY_MS / 2))) {
    if ((p.type as string) === 'relatedYear') related = parseInt(p.value, 10); // Chinese and Korean: the Gregorian year it begins in
    else if (p.type === 'year') r.year = parseInt(p.value.replace(/[^\d-]/g, ''), 10);
    else if (p.type === 'month') r.month = p.value;
    else if (p.type === 'day') r.day = parseInt(p.value, 10);
    else if (p.type === 'era') r.era = p.value;
  }
  if (Number.isFinite(related)) r.year = related;
  if (RAW.size > 20000) RAW.clear();
  RAW.set(key, r);
  return r;
}
/** the era of today's dates (Coptic, Ethiopian and Minguo years before their year 1 are counted in another era) */
const MODERN = new Map<CalId, string>();
const modernEra = (cal: CalId) => {
  let m = MODERN.get(cal);
  if (m === undefined) { m = raw(cal, dayOfGreg(2000, 1, 1)).era; MODERN.set(cal, m); }
  return m;
};
/** a calendar's year as ICU counts it, as a number that only grows with the days (before its era's year 1: 0 or less) */
function icuOrd(cal: CalId, e: number): number {
  const r = raw(cal, e);
  if (cal === 'coptic' || cal === 'ethiopic') return r.era === modernEra(cal) ? r.year : Math.min(0, 1 - r.year);
  return r.year;
}
/** a calendar's year of a day: the official table's where it has one (Chinese, Korean, Umm al-Qura), else ICU's */
function ord(cal: CalId, e: number): number {
  if (cal === 'gregory' || cal === 'buddhist' || cal === 'roc' || cal === 'japanese') return gregOf(e).y;
  if (cal === 'julian') return julianOf(e).y;
  const t = tableOf(cal);
  if (t) {
    const lo = t.starts[0], hi = t.starts[t.starts.length - 1];
    if (e >= lo && e < hi) {
      let a = 0, b = t.months.length - 1;
      while (a < b) { const m = (a + b + 1) >> 1; if (t.starts[m] <= e) a = m; else b = m - 1; }
      return t.first + a;
    }
    // where a table meets ICU's reckoning a day apart, the days on the table's side of the line keep their side
    return e < lo ? Math.min(icuOrd(cal, e), t.first - 1) : Math.max(icuOrd(cal, e), t.first + t.months.length);
  }
  return icuOrd(cal, e);
}

// ------------------------------------------------------------------------------------------------------------------ official tables

/**
 * The official tables the engine carries where the browser's ICU is wrong (src/lib/calendardata.ts, scripts/make-calendar-data.py):
 * the Chinese calendar 1901 – 2100 (the Hong Kong Observatory), the Korean 1901 – 2049 (KASI), Umm al-Qura 1343 – 1500 AH (Saudi
 * Arabia's tables). Each year: its months as [number, leap, days]; `starts`: each year's first day and, last, the day after the table.
 */
interface Table { first: number; starts: number[]; months: Array<Array<[number, boolean, number]>> }
const TABLES = new Map<CalId, Table>();
export function tableOf(cal: CalId): Table | null {
  if (cal !== 'chinese' && cal !== 'dangi' && cal !== 'islamic-umalqura') return null;
  let t = TABLES.get(cal);
  if (t) return t;
  const months: Array<Array<[number, boolean, number]>> = [];
  const src = cal === 'chinese' ? CHINESE_TABLE : cal === 'dangi' ? DANGI_TABLE : UMALQURA_TABLE;
  if (cal === 'islamic-umalqura') {
    const ms = UMALQURA_TABLE.months, len: Record<string, number> = { 8: 28, 9: 29, 0: 30, 1: 31 };
    for (let i = 0; i < ms.length; i += 12) months.push([...ms.slice(i, i + 12)].map((c, k): [number, boolean, number] => [k + 1, false, len[c]]));
  } else {
    const ys = (src as typeof CHINESE_TABLE).years;
    for (let i = 0; i < ys.length; i += 5) {
      const leap = parseInt(ys[i], 16), bits = parseInt(ys.slice(i + 1, i + 5), 16), list: Array<[number, boolean, number]> = [];
      let k = 0;
      for (let m = 1; m <= 12; m++) {
        list.push([m, false, bits & (1 << (15 - k++)) ? 30 : 29]);
        if (m === leap) list.push([m, true, bits & (1 << (15 - k++)) ? 30 : 29]);
      }
      months.push(list);
    }
  }
  const starts = [src.start];
  for (const y of months) starts.push(starts[starts.length - 1] + y.reduce((n, m) => n + m[2], 0));
  t = { first: src.first, starts, months };
  TABLES.set(cal, t);
  return t;
}
/** the years an official table covers, and where they begin and end ([first, last] years, [first day, the day after]) */
export function tableSpan(cal: CalId) {
  const t = tableOf(cal);
  return t ? { years: [t.first, t.first + t.months.length - 1], days: [t.starts[0], t.starts[t.starts.length - 1]] } : null;
}

// ------------------------------------------------------------------------------------------------------------------ years

export interface MonthInfo {
  /** its place in the year, from 1 */
  index: number;
  /** its number as the calendar counts (a Chinese leap month repeats the number before it; Hebrew: as the place) */
  number: number;
  leap: boolean;
  name: string;
  start: number;
  days: number;
}
export interface YearInfo { cal: CalId; year: number; start: number; days: number; months: MonthInfo[] }

const YEARS = new Map<string, YearInfo | null>();
export function clearCache() { YEARS.clear(); RAW.clear(); ERAS = null; }

/** the first and last day a calendar's dates are converted for (from its year 1, within 1 – 9999 CE) */
const FIRST = new Map<CalId, number>();
export function firstDay(cal: CalId): number {
  if (cal === 'japanese') return dayOfGreg(1873, 1, 1);
  if (cal === 'roc') return dayOfGreg(1912, 1, 1);
  if (cal === 'gregory' || cal === 'julian' || cal === 'buddhist' || cal === 'hebrew') return MIN_DAY;
  let f = FIRST.get(cal);
  if (f === undefined) { f = Math.max(MIN_DAY, searchYear(cal, 1)); FIRST.set(cal, f); }
  return f;
}
/** the first day whose year is y or later (halving: a calendar's years only grow) */
function searchYear(cal: CalId, y: number) {
  let lo = MIN_DAY - 800, hi = MAX_DAY + 800;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (ord(cal, mid) >= y) hi = mid; else lo = mid + 1; }
  return lo;
}

/** a year of a calendar: its first day and its months (null outside 1 – 9999 CE and before the calendar's year 1) */
export function yearOf(cal: CalId, y: number): YearInfo | null {
  if (!Number.isInteger(y)) return null;
  const key = cal + ':' + y;
  if (YEARS.has(key)) return YEARS.get(key)!;
  const info = buildYear(cal, y);
  YEARS.set(key, info);
  return info;
}
function buildYear(cal: CalId, y: number): YearInfo | null {
  const months: MonthInfo[] = [];
  let start: number;
  if (cal === 'gregory' || cal === 'buddhist' || cal === 'roc' || cal === 'japanese' || cal === 'julian') {
    const gy = gregYear(cal, y);
    if (gy === null) return null;
    const jul = cal === 'julian';
    start = jul ? dayOfJulian(gy, 1, 1) : dayOfGreg(gy, 1, 1);
    let s = start;
    for (let m = 1; m <= 12; m++) {
      const days = jul ? julianMonthDays(gy, m) : gregMonthDays(gy, m);
      months.push({ index: m, number: m, leap: false, name: GREG[m - 1], start: s, days });
      s += days;
    }
  } else if (tableOf(cal) && y >= tableOf(cal)!.first && y < tableOf(cal)!.first + tableOf(cal)!.months.length) {
    const t = tableOf(cal)!;
    start = t.starts[y - t.first];
    let s = start;
    for (const [number, leap, days] of t.months[y - t.first]) {
      months.push({ index: months.length + 1, number, leap, name: String(number) + (leap ? 'bis' : ''), start: s, days });
      s += days;
    }
  } else {
    if (y < 1 || y > ord(cal, MAX_DAY) + 1) return null;
    // the year after one already built begins where it ends; else halving finds its first day
    const prev = YEARS.get(cal + ':' + (y - 1));
    start = prev && ord(cal, prev.start + prev.days) === y && ord(cal, prev.start + prev.days - 1) === y - 1 ? prev.start + prev.days : searchYear(cal, y);
    if (ord(cal, start) !== y) return null;
    let s = start;
    for (;;) {
      const r0 = raw(cal, s);
      if (ord(cal, s) !== y) break;
      const same = (k: number) => { const r = raw(cal, s + k); return ord(cal, s + k) === y && r.month === r0.month; };
      let a = 1, b = 40;
      // most months end after 29 – 31 days: look there first, then halve
      if (same(28)) { a = 29; if (!same(31)) b = 31; } else b = 28;
      if (b === 40 && same(b)) throw new Error(`A month of the ${cal} calendar seems longer than 40 days (${s}).`);
      while (a < b) { const k = (a + b) >> 1; if (same(k)) a = k + 1; else b = k; }
      const digits = parseInt(r0.month.replace(/\D+/g, ' ').trim().split(' ')[0] || '0', 10);
      months.push({ index: months.length + 1, number: digits, leap: false, name: r0.month, start: s, days: a });
      s += a;
      if (months.length > 14) throw new Error(`A year of the ${cal} calendar seems to have more than 14 months.`);
    }
    // next to an official table, a stretch ICU counts in the year before or after (where the two begin a year a day apart) joins
    // the month beside it
    if (tableOf(cal)) {
      for (let i = 0; i < months.length && months.length > 1; i++) {
        if (icuOrd(cal, months[i].start) === y) continue;
        if (i === 0) { months[1].start = months[0].start; months[1].days += months[0].days; }
        else months[i - 1].days += months[i].days;
        months.splice(i, 1); i--;
      }
      months.forEach((m, i) => (m.index = i + 1));
    }
  }
  nameMonths(cal, months);
  const days = months.reduce((n, m) => n + m.days, 0);
  if (start > MAX_DAY || start + days - 1 < MIN_DAY) return null;
  return { cal, year: y, start, days, months };
}
/** the Gregorian year of a year of the calendars that keep the Gregorian months */
function gregYear(cal: CalId, y: number): number | null {
  if (cal === 'buddhist') return y - 543;
  if (cal === 'roc') return y >= 1 ? y + 1911 : null;
  return y;
}
function nameMonths(cal: CalId, months: MonthInfo[]) {
  if (cal === 'hebrew') {
    const names = months.length === 13 ? HEB_LEAP : HEB_COMMON;
    months.forEach((m, i) => { m.name = names[i] ?? m.name; m.number = i + 1; m.leap = months.length === 13 && i === 5; });
  } else if (cal === 'chinese' || cal === 'dangi') {
    months.forEach((m, i) => {
      m.leap = /\D/.test(m.name.trim()) || (i > 0 && m.number === months[i - 1].number);
      m.name = `${m.leap ? 'Leap ' : ''}${ORD(m.number)} month`;
    });
  } else if (NAMES[cal]) {
    months.forEach((m, i) => { m.name = NAMES[cal]![i] ?? m.name; m.number = i + 1; });
  }
}
/** the native name of a Chinese or Korean lunar month */
export const zhMonth = (m: MonthInfo) => (m.leap ? '闰' : '') + (ZH_MONTHS[m.number - 1] ?? `${m.number}月`);

// ------------------------------------------------------------------------------------------------------------------ eras of Japan

export interface Era { name: string; start: number; year: number }
let ERAS: Era[] | null = null;
/** the Japanese eras from 1873 (Meiji 6, when Japan took the Gregorian calendar), as this browser's ICU knows them */
export function japaneseEras(): Era[] {
  if (ERAS) return ERAS;
  const out: Era[] = [];
  const eraAt = (e: number) => raw('japanese', e).era;
  let e = dayOfGreg(1873, 1, 1), cur = eraAt(e);
  // the era Meiji began on 23 October 1868 (ICU: 8 September by the Gregorian reckoning): its year 1 is 1868
  out.push({ name: cur, start: e, year: gregOf(e).y - raw('japanese', e).year + 1 });
  const last = dayOfGreg(new Date().getUTCFullYear() + 2, 1, 1);
  while (e < last) {
    const next = Math.min(e + 365, last);
    if (eraAt(next) !== cur) {
      let lo = e + 1, hi = next;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (eraAt(mid) !== cur) hi = mid; else lo = mid + 1; }
      cur = eraAt(lo);
      out.push({ name: cur, start: lo, year: gregOf(lo).y });
    }
    e = next;
  }
  return (ERAS = out);
}
function eraOf(e: number) {
  const eras = japaneseEras();
  let k = 0;
  while (k + 1 < eras.length && eras[k + 1].start <= e) k++;
  return eras[k];
}

// ------------------------------------------------------------------------------------------------------------------ a day ⇄ a date

export interface CalDate {
  cal: CalId;
  /** the year as the calendar writes it (a Japanese era's year) */
  year: number;
  /** the Japanese era */
  eraName?: string;
  /** the year to look the date up by (yearOf): the Japanese and Minguo years by the Gregorian, the others their own */
  key: number;
  month: MonthInfo;
  day: number;
}
export type Converted = CalDate | { cal: CalId; out: string };
export const isDate = (c: Converted): c is CalDate => 'month' in c;

/** the date of a day in a calendar, or why there is none */
export function dateOf(cal: CalId, e: number): Converted {
  if (e < MIN_DAY || e > MAX_DAY) return { cal, out: 'Outside the years this tab converts (1 – 9999 CE).' };
  if (e < firstDay(cal)) return { cal, out: beforeWhy(cal) };
  let key = ord(cal, e);
  if (cal === 'buddhist') key += 543;
  if (cal === 'roc') key -= 1911;
  const y = yearOf(cal, cal === 'japanese' ? gregOf(e).y : key);
  if (!y) return { cal, out: beforeWhy(cal) };
  const month = y.months.find((m) => e >= m.start && e < m.start + m.days);
  if (!month) return { cal, out: beforeWhy(cal) };
  const d: CalDate = { cal, year: y.year, key: y.year, month, day: e - month.start + 1 };
  if (cal === 'japanese') { const era = eraOf(e); d.eraName = era.name; d.year = gregOf(e).y - era.year + 1; }
  return d;
}
function beforeWhy(cal: CalId) {
  const f = firstDay(cal), g = gregOf(f);
  if (cal === 'japanese') return 'Before 1873 Japan kept a lunisolar calendar, which this tab does not convert.';
  if (cal === 'roc') return 'Before 1912, when the Minguo years begin.';
  const j = julianOf(f), jul = f < dayOfGreg(1582, 10, 15) && j.d !== g.d ? ` (${j.d} ${GREG[j.m - 1]} ${j.y} in the Julian calendar then in use)` : '';
  return `Before this calendar’s year 1, which begins on ${g.d} ${GREG[g.m - 1]} ${g.y}${jul}.`;
}

/** the day of a date in a calendar (key: the year as yearOf takes it), or why there is none */
export function dayOf(cal: CalId, key: number, month: number, day: number): number | string {
  const y = yearOf(cal, key);
  if (!y) return `There is no year ${key} here: the dates of this calendar run from ${yearRange(cal).join(' to ')}.`;
  const m = y.months[month - 1];
  if (!m) return `That year has ${y.months.length} months.`;
  if (!(day >= 1 && day <= m.days)) return `${m.name} ${y.year} has ${m.days} days.`;
  const e = m.start + day - 1;
  if (e < MIN_DAY || e > MAX_DAY) return 'That day is outside the years this tab converts (1 – 9999 CE).';
  if (e < firstDay(cal)) return beforeWhy(cal);
  return e;
}
/** the years (as yearOf takes them) a calendar's dates can be given in */
export function yearRange(cal: CalId): [number, number] {
  const lo = firstDay(cal), hi = MAX_DAY;
  const k = (e: number) => { const d = dateOf(cal, e); return isDate(d) ? d.key : NaN; };
  return [k(lo), k(hi)];
}
/** the Japanese input: an era and its year → the Gregorian year (null where the era does not reach) */
export function japaneseYear(eraName: string, y: number): number | null {
  const eras = japaneseEras(), k = eras.findIndex((x) => x.name === eraName);
  if (k < 0 || !(y >= 1)) return null;
  return eras[k].year + y - 1;
}
/** whether a Japanese date lies in the era it is written in (else the era it does lie in) */
export function japaneseCheck(eraName: string, e: number): string | null {
  const real = eraOf(e);
  if (real.name === eraName) return null;
  const g = gregOf(e);
  return `${g.d} ${GREG[g.m - 1]} ${g.y} is in the ${real.name} era (${real.name} ${g.y - real.year + 1}), not ${eraName}.`;
}

// ------------------------------------------------------------------------------------------------------------------ writing a date

/** a date in English as the calendar's own users write it: "30 Kislev 5787", "1 Rajab 1448 AH", "Reiwa 8, 10 December" */
export function writeDate(d: CalDate): string {
  const s = specOf(d.cal), m = d.month;
  switch (d.cal) {
    case 'chinese': { const c = cycleOf(d.year); return `Day ${d.day} of the ${m.leap ? 'leap ' : ''}${ORD(m.number)} month — year of the ${c.animal} (${c.zh})`; }
    case 'dangi': return `Day ${d.day} of the ${m.leap ? 'leap ' : ''}${ORD(m.number)} month — Dangi ${d.year + 2333}`;
    case 'japanese': return `${d.eraName} ${d.year}, ${d.day} ${m.name}`;
    case 'roc': return `Minguo ${d.year}, ${d.day} ${m.name}`;
    default: return `${d.day} ${m.name} ${d.year}${s.era ? ' ' + s.era : ''}`;
  }
}
/** the date written in the calendar's own language and script (null where the browser has no such locale) — by the browser's Intl,
 * except where ICU's dates are wrong and the official tables are used (Chinese, Korean, Umm al-Qura): those are written here */
const NATIVE = new Map<CalId, Intl.DateTimeFormat | null>();
// Hebrew dates in Hebrew letters, as ICU's full data writes them (Chromium's reduced data writes "57870330 12:00 PM" for the
// date style, and digits for the fields): the day and the year in gematria, the year's thousands as ICU writes them
const HE_MONTHS: Record<string, string> = {
  Tishrei: 'תשרי', Cheshvan: 'חשוון', Kislev: 'כסלו', Tevet: 'טבת', Shevat: 'שבט', 'Adar I': 'אדר א׳', Adar: 'אדר', 'Adar II': 'אדר ב׳',
  Nisan: 'ניסן', Iyar: 'אייר', Sivan: 'סיוון', Tammuz: 'תמוז', Av: 'אב', Elul: 'אלול',
};
const HE_ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], HE_TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], HE_HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת'];
// numbers whose letters would spell a word of ill omen are written in another order, as ICU does: רצח (murder), שד (demon), שמד
const HE_AVOID: Record<number, string> = { 298: 'רחצ', 304: 'דש', 344: 'שדמ', 698: 'תרחצ', 744: 'תשדמ' };
/** a number below 1,000 in Hebrew letters: ט״ו, ל׳, תשפ״ז (15 and 16 as 9 + 6 and 9 + 7) */
export function gematria(n: number): string {
  let s = HE_AVOID[n] ?? '';
  if (!s) {
    let hh = Math.floor(n / 100) % 10;
    while (hh > 4) { s += 'ת'; hh -= 4; }
    s += HE_HUNDREDS[hh];
    const r = n % 100;
    s += r === 15 ? 'טו' : r === 16 ? 'טז' : HE_TENS[Math.floor(r / 10)] + HE_ONES[r % 10];
  }
  if (s.length === 1) return s + '׳';
  return s.slice(0, -1) + '״' + (s.endsWith('פ') ? 'ף' : s.slice(-1)); // ICU ends a number with a final pe only (תש״ף; תש״כ, תש״מ)
}
/** a Hebrew year as ICU writes it: 5787 תשפ״ז; outside the sixth millennium with its thousands (ד׳תתקצ״ט, ו׳ אלפים, י״ג׳תש״ס) */
export function hebrewYear(y: number): string {
  const t = Math.floor(y / 1000), r = y % 1000;
  if (!r) return `${gematria(t)} אלפים`;
  if (t === 5) return gematria(r);
  const th = gematria(t);
  return (th.endsWith('׳') ? th : th + '׳') + gematria(r);
}
const AR_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
const KO_STEMS = '갑을병정무기경신임계', KO_BRANCHES = '자축인묘진사오미신유술해';
let arDigits: Intl.NumberFormat | null = null;
export function nativeDate(cal: CalId, e: number): string | null {
  const s = specOf(cal);
  if (!s.native) return null;
  if (cal === 'chinese' || cal === 'dangi' || cal === 'islamic-umalqura') {
    const d = dateOf(cal, e);
    if (!isDate(d)) return null;
    if (cal === 'chinese') return `${cycleOf(d.key).zh}年${zhMonth(d.month)}${zhDay(d.day)}`;
    if (cal === 'dangi') { const i = (((d.key - 4) % 60) + 60) % 60; return `${KO_STEMS[i % 10]}${KO_BRANCHES[i % 12]}년 ${d.month.leap ? '윤' : ''}${d.month.number}월 ${d.day}일`; }
    arDigits ||= new Intl.NumberFormat('ar-SA', { useGrouping: false });
    return `${arDigits.format(d.day)} ${AR_MONTHS[d.month.index - 1]} ${arDigits.format(d.year)} هـ`;
  }
  if (cal === 'hebrew') {
    const d = dateOf(cal, e);
    return isDate(d) && HE_MONTHS[d.month.name] ? `${gematria(d.day)} ב${HE_MONTHS[d.month.name]} ${hebrewYear(d.key)}` : null;
  }
  let f = NATIVE.get(cal);
  if (f === undefined) {
    try {
      // the fields, not the date style: Chromium's reduced data has no date style for some calendars of some languages
      f = new Intl.DateTimeFormat(`${s.native.locale}-u-ca-${cal}`, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
      const lang = s.native.locale.split('-')[0];
      if (!f.resolvedOptions().locale.startsWith(lang) || f.resolvedOptions().calendar !== cal) f = null;
    } catch { f = null; }
    NATIVE.set(cal, f);
  }
  if (!f) return null;
  // the Coptic era comes in Latin letters ("AM") in Arabic text: left out (Japanese, Minguo and Hijri keep theirs: 令和, 民國, هـ)
  const parts = f.formatToParts(new Date(e * DAY_MS + DAY_MS / 2)).filter((p) => cal !== 'coptic' || p.type !== 'era');
  const out = parts.map((p) => p.value).join('').replace(/\s+/g, ' ').trim();
  return /\d{6}|:/.test(out) ? null : out; // a broken pattern (a time, the fields run together) is no date
}
/** a Gregorian day written out: "Thursday, 10 December 2026" */
export function writeGreg(e: number, weekday = true) {
  const g = gregOf(e);
  return `${weekday ? WEEKDAYS[weekdayOf(e)] + ', ' : ''}${g.d} ${GREG[g.m - 1]} ${g.y}`;
}
export const shortGreg = (e: number) => { const g = gregOf(e); return `${g.d} ${GREG[g.m - 1].slice(0, 3)} ${g.y}`; };

/** what is worth knowing about a date's year: leap or not, its length, the Chinese cycle */
export function yearFacts(d: CalDate): string[] {
  const y = yearOf(d.cal, d.key)!, out: string[] = [];
  switch (d.cal) {
    case 'gregory': case 'buddhist': case 'roc': case 'japanese':
      out.push(isLeapGreg(gregYear(d.cal, d.key) ?? d.key) ? 'A leap year (366 days).' : 'A common year (365 days).'); break;
    case 'julian': out.push(d.key % 4 === 0 ? 'A leap year (366 days).' : 'A common year (365 days).'); break;
    case 'hebrew': {
      const kind = { 353: 'deficient', 354: 'regular', 355: 'complete', 383: 'deficient', 384: 'regular', 385: 'complete' }[y.days] ?? '';
      out.push(`${y.months.length === 13 ? 'A leap year, with Adar I and Adar II' : 'A common year'} — ${y.days} days (${kind}).`); break;
    }
    case 'chinese': case 'dangi': {
      const c = cycleOf(d.key), leap = y.months.find((m) => m.leap);
      out.push(`${c.zh} (${c.pinyin}) — the year of the ${c.yang ? 'yang' : 'yin'} ${c.element} ${c.animal}, year ${c.index} of the 60-year cycle.`);
      out.push(`${y.months.length} months, ${y.days} days${leap ? ` — with a leap ${ORD(leap.number)} month` : ''}.`); break;
    }
    case 'islamic-umalqura': case 'islamic-civil': out.push(`${y.days} days (${y.days === 355 ? 'a leap year' : 'a common year'}).`); break;
    case 'persian': out.push(y.days === 366 ? 'A leap year: Esfand has 30 days.' : 'A common year: Esfand has 29 days.'); break;
    case 'indian': out.push(y.days === 366 ? 'A leap year: Chaitra has 31 days.' : 'A common year: Chaitra has 30 days.'); break;
    case 'coptic': case 'ethiopic': out.push(`${y.months[12].days === 6 ? 'A leap year' : 'A common year'}: ${y.months[12].name} has ${y.months[12].days} days.`); break;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------------ every year

export interface Recurrence { key: number; year: number; e: number | null; note: string }
/**
 * The same date in the coming years of its calendar: the same month (a Hebrew Adar of a common year is Adar II in a leap year,
 * Adar I and II are Adar in a common year; a Chinese leap month is the month of its number in years without it) and the same day,
 * or the month's last day where it is shorter (said).
 */
export function sameDateYears(d: CalDate, count: number, from = 1): Recurrence[] {
  const out: Recurrence[] = [];
  for (let k = from; k < from + count; k++) {
    const key = d.key + k, y = yearOf(d.cal, key);
    if (!y) { out.push({ key, year: key, e: null, note: 'Outside the years this tab converts.' }); continue; }
    const m = monthIn(d, y);
    let day = d.day, note = m.note;
    if (day > m.month.days) { note += `${note ? ' ' : ''}${m.month.name} ${y.year} has ${m.month.days} days: the ${m.month.days}th.`; day = m.month.days; }
    const e = m.month.start + day - 1;
    let year = y.year;
    if (d.cal === 'japanese') { const era = eraOf(e); year = gregOf(e).y - era.year + 1; }
    out.push({ key, year, e: e >= MIN_DAY && e <= MAX_DAY ? e : null, note });
  }
  return out;
}
/** the month of another year a date's month is (by name in the Hebrew, by number and leap in the Chinese and Korean, else by place) */
export function monthIn(d: CalDate, y: YearInfo): { month: MonthInfo; note: string } {
  const m = d.month;
  if (d.cal === 'hebrew') {
    const leapNow = y.months.length === 13;
    let name = m.name;
    if (!leapNow && (name === 'Adar I' || name === 'Adar II')) name = 'Adar';
    else if (leapNow && name === 'Adar') name = 'Adar II';
    return { month: y.months.find((x) => x.name === name)!, note: name === m.name ? '' : `${y.year} is ${leapNow ? 'a leap year' : 'a common year'}: ${name}.` };
  }
  if (d.cal === 'chinese' || d.cal === 'dangi') {
    const same = y.months.find((x) => x.number === m.number && x.leap === m.leap);
    if (same) return { month: same, note: '' };
    const plain = y.months.find((x) => x.number === m.number && !x.leap)!;
    return { month: plain, note: `${y.year} has no ${m.name}: ${plain.name}.` };
  }
  return { month: y.months[Math.min(m.index, y.months.length) - 1], note: '' };
}

// ------------------------------------------------------------------------------------------------------------------ days of note

export interface Feast { name: string; month: string | number; day: number; leapMonth?: boolean; note?: string }
/** well-known days, by their date in the calendar (not by any community's own rules — the tab says so) */
export const FEASTS: Partial<Record<CalId, Feast[]>> = {
  'islamic-umalqura': [
    { name: 'Islamic New Year', month: 1, day: 1 }, { name: 'Ashura', month: 1, day: 10 },
    { name: 'Ramadan begins', month: 9, day: 1 }, { name: 'Eid al-Fitr', month: 10, day: 1 }, { name: 'Eid al-Adha', month: 12, day: 10 },
  ],
  hebrew: [
    { name: 'Rosh Hashanah', month: 'Tishrei', day: 1 }, { name: 'Yom Kippur', month: 'Tishrei', day: 10 }, { name: 'Sukkot', month: 'Tishrei', day: 15 },
    { name: 'Hanukkah (first day)', month: 'Kislev', day: 25 }, { name: 'Purim', month: 'Adar', day: 14 }, { name: 'Passover', month: 'Nisan', day: 15 },
    { name: 'Shavuot', month: 'Sivan', day: 6 },
  ],
  chinese: [
    { name: 'Spring Festival (Chinese New Year)', month: 1, day: 1 }, { name: 'Lantern Festival', month: 1, day: 15 },
    { name: 'Dragon Boat Festival', month: 5, day: 5 }, { name: 'Qixi', month: 7, day: 7 }, { name: 'Mid-Autumn Festival', month: 8, day: 15 },
    { name: 'Double Ninth Festival', month: 9, day: 9 },
  ],
  dangi: [{ name: 'Seollal (Korean New Year)', month: 1, day: 1 }, { name: 'Chuseok', month: 8, day: 15 }],
  persian: [{ name: 'Nowruz (New Year)', month: 1, day: 1 }, { name: 'Sizdah Bedar', month: 1, day: 13 }, { name: 'Yalda Night (evening of)', month: 9, day: 30 }],
  indian: [{ name: 'New Year of the national calendar', month: 1, day: 1 }],
  coptic: [{ name: 'Nayrouz (Coptic New Year)', month: 1, day: 1 }],
  ethiopic: [{ name: 'Enkutatash (New Year)', month: 1, day: 1 }, { name: 'Meskel', month: 1, day: 17 }],
  julian: [{ name: 'Orthodox Christmas (25 December, Julian)', month: 12, day: 25 }, { name: 'Old New Year (1 January, Julian)', month: 1, day: 1 }],
};
FEASTS['islamic-civil'] = FEASTS['islamic-umalqura'];

/** the days of note of a year of a calendar, each with its day */
export function feastsOf(cal: CalId, key: number): Array<{ name: string; e: number }> {
  const y = yearOf(cal, key), list = FEASTS[cal];
  if (!y || !list) return [];
  const out: Array<{ name: string; e: number }> = [];
  for (const f of list) {
    let m: MonthInfo | undefined;
    if (typeof f.month === 'string') {
      // Purim is in Adar II in a leap year
      const name = f.month === 'Adar' && y.months.length === 13 ? 'Adar II' : f.month;
      m = y.months.find((x) => x.name === name);
    } else if (cal === 'chinese' || cal === 'dangi') m = y.months.find((x) => x.number === f.month && !x.leap);
    else m = y.months[f.month - 1];
    if (m && f.day <= m.days) { const e = m.start + f.day - 1; if (e >= MIN_DAY && e <= MAX_DAY) out.push({ name: f.name, e }); }
  }
  return out;
}

/** the years of a calendar that begin within a Gregorian year (new years in 2026: the Chinese New Year, Nowruz …) */
export function newYearsIn(cal: CalId, gy: number): Array<{ key: number; year: number; e: number }> {
  const a = dayOfGreg(gy, 1, 1), b = dayOfGreg(gy + 1, 1, 1) - 1, out: Array<{ key: number; year: number; e: number }> = [];
  const d0 = dateOf(cal, Math.max(a, firstDay(cal)));
  if (!isDate(d0)) return out;
  for (let k = d0.key; k <= d0.key + 2; k++) {
    const y = yearOf(cal, k);
    if (y && y.start >= a && y.start <= b) out.push({ key: k, year: y.year, e: y.start });
  }
  return out;
}

/** a day number as people write it: 2,461,385 */
export const grouped = (n: number) => n.toLocaleString('en-US');
