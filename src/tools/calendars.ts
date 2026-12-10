// Calendar Converter (potentials #34): a date in any of fourteen calendars → the same day in all the others (each in English and in
// its own script), its month as a wall calendar with a second calendar under each day, its year's months and days of note, the other
// calendars' new years, and the same date in the coming years. The dates are the browser's own (Intl, ICU) — except the Chinese, Korean
// and Umm al-Qura calendars, where ICU is wrong in some years and the official tables are used (src/lib/calendardata.ts). Nothing is
// fetched; nothing leaves the device. PC and phones.
import { h, card, note, button, select, input, copy, field, toast, errMsg, clear, type Mount } from '../ui';
import { onLeave } from '../lifecycle';
import { isMobile } from '../platform';
import {
  CALS, specOf, isCal, dateOf, isDate, dayOf, yearOf, yearRange, writeDate, writeGreg, shortGreg, nativeDate, yearFacts, sameDateYears,
  feastsOf, newYearsIn, tableSpan, japaneseEras, japaneseYear, japaneseCheck, gregOf, dayOfGreg, julianOf, jdnOf, isoWeekOf, weekdayOf,
  firstDay, supported, clearCache, cycleOf, zhMonth, grouped, monthIn, WEEKDAYS, GREG, MIN_DAY, MAX_DAY,
  type CalId, type CalDate, type YearInfo,
} from '../lib/calendars';
import './calendars.css';

const GREGORIAN_LIKE: CalId[] = ['gregory', 'buddhist', 'japanese', 'roc'];
const EVERY: CalId[] = ['islamic-umalqura', 'islamic-civil', 'hebrew', 'chinese', 'dangi', 'persian', 'indian', 'julian', 'coptic', 'ethiopic'];
const NEW_YEARS: Array<[CalId, string]> = [
  ['chinese', 'Chinese New Year'], ['dangi', 'Seollal (Korean New Year)'], ['persian', 'Nowruz (Persian New Year)'], ['indian', 'New Year of the Indian national calendar'],
  ['islamic-umalqura', 'Islamic New Year'], ['hebrew', 'Rosh Hashanah (Jewish New Year)'], ['coptic', 'Nayrouz (Coptic New Year)'], ['ethiopic', 'Enkutatash (Ethiopian New Year)'],
  ['julian', 'Old New Year (1 January, Julian)'],
];

// kept while the page is open (another tab and back): the calendar, the day, the second calendar of the month, the "every year" one
let kept: { cal: CalId; e: number } | null = null;
let underKept: CalId | null = null;
let everyKept: CalId | null = null;

const localToday = () => { const n = new Date(); return dayOfGreg(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const isoOf = (e: number) => { const g = gregOf(e); return `${String(g.y).padStart(4, '0')}-${String(g.m).padStart(2, '0')}-${String(g.d).padStart(2, '0')}`; };
const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
/** the week's first day by the reader's language (Intl.Locale's week info where the browser has it): 0 Sunday … 6 Saturday */
function firstWeekday(): number {
  try {
    const loc = new Intl.Locale(navigator.language || 'en-IN') as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    const fd = loc.getWeekInfo?.().firstDay ?? loc.weekInfo?.firstDay;
    if (fd) return fd % 7;
  } catch { /* an old browser */ }
  return 1;
}

export const mount: Mount = (root) => {
  const today = localToday();
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const qDate = q.get('date'), qCal = q.get('cal') ?? '';
  let cal: CalId = kept?.cal ?? 'gregory';
  let e = kept?.e ?? today;
  // a link: its date, in the calendar it names (none: the Gregorian, as "Copy a link" writes it)
  if (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate)) {
    const [y, m, d] = qDate.split('-').map(Number), x = dayOfGreg(y, m, d);
    if (gregOf(x).m === m && x >= MIN_DAY && x <= MAX_DAY) { e = x; cal = 'gregory'; }
  }
  if (qCal && isCal(qCal) && supported(qCal)) cal = qCal;
  let under: CalId = underKept ?? 'islamic-umalqura';
  let every: CalId = everyKept ?? 'islamic-umalqura';
  let everyCount = 10;
  const missing = CALS.filter((c) => !supported(c.id)).map((c) => c.name);
  onLeave('calendars', () => { clearCache(); kept = { cal, e }; underKept = under; everyKept = every; });

  // ------------------------------------------------------------------------------------------------ the date
  const calSel = select(CALS.filter((c) => supported(c.id)).map((c): [CalId, string] => [c.id, c.name]), cal, (v) => { cal = v; fillFields(); renderAll(); }, 'Calendar');
  const eraSel = select<string>([], '', () => fromFields('year'), 'Era');
  const yearInp = input({ type: 'number', attrs: { 'aria-label': 'Year', step: 1 } });
  yearInp.inputMode = 'numeric';
  // Enter and the change that follows it (or a blur) are one change of the year: the second would clear what the first said
  let yearRead = '';
  const yearChanged = () => { if (yearInp.value !== yearRead) fromFields('year'); };
  yearInp.addEventListener('change', yearChanged);
  yearInp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') yearChanged(); });
  const monthSel = select<string>([], '', () => fromFields('month'), 'Month');
  const daySel = select<string>([], '', () => fromFields('day'), 'Day');
  const eraField = field('Era', eraSel);
  const status = h('div', { class: 'field-hint cc-status', 'aria-live': 'polite' });
  const headline = h('div', { class: 'cc-headline' });
  const move = (k: number) => { const x = e + k; if (x >= Math.max(MIN_DAY, firstDay(cal)) && x <= MAX_DAY) { e = x; fillFields(); renderAll(); } };
  const nav = h('div', { class: 'actions cc-nav' }, // on phones the bar at the foot: a day back or on from anywhere in the page
    button('Day before', () => move(-1), { icon: 'ChevronLeft', variant: 'ghost' }),
    button('Today', () => { e = today; fillFields(); renderAll(); }, { icon: 'CalendarCheck' }),
    button('Day after', () => move(1), { icon: 'ChevronRight', variant: 'ghost' }));

  /** the year a field shows for a date: the era's year (Japanese), Minguo's, BE, or the calendar's own */
  const yearKeyOf = (d: CalDate) => (cal === 'japanese' ? d.year : d.key);
  function fillFields() {
    status.textContent = '';
    const d = dateOf(cal, e);
    eraField.hidden = cal !== 'japanese';
    if (!isDate(d)) {
      const f = firstDay(cal);
      if (e < f) { e = f; fillFields(); status.textContent = `${specOf(cal).name} dates begin on ${writeGreg(f)}: the date moved there.`; return; }
      status.textContent = d.out; return;
    }
    if (cal === 'japanese') {
      const eras = japaneseEras();
      clear(eraSel).append(...eras.map((x) => h('option', { value: x.name }, x.name)));
      eraSel.value = d.eraName ?? eras[eras.length - 1].name;
    }
    yearInp.value = yearRead = String(yearKeyOf(d));
    const [lo, hi] = cal === 'japanese' ? [1, 9999] : yearRange(cal);
    yearInp.min = String(lo); yearInp.max = String(hi);
    fillMonths(yearOf(cal, d.key)!, d.month.index);
    fillDays(yearOf(cal, d.key)!, d.month.index, d.day);
  }
  function fillMonths(y: YearInfo, pick: number) {
    clear(monthSel).append(...y.months.map((m) => h('option', { value: String(m.index) }, cal === 'chinese' || cal === 'dangi' ? `${m.name} (${zhMonth(m)})` : m.name)));
    monthSel.value = String(Math.min(pick, y.months.length));
  }
  function fillDays(y: YearInfo, mi: number, pick: number) {
    const m = y.months[mi - 1];
    clear(daySel).append(...Array.from({ length: m.days }, (_, i) => h('option', { value: String(i + 1) }, String(i + 1))));
    daySel.value = String(Math.min(pick, m.days));
  }
  /** the fields changed: the day they name (a day past a shorter month's end is its last, said) */
  function fromFields(what: 'year' | 'month' | 'day') {
    status.textContent = '';
    let key = parseInt(yearInp.value, 10);
    if (!Number.isFinite(key)) { status.textContent = 'Type a year.'; return; }
    if (cal === 'japanese') {
      const gy = japaneseYear(eraSel.value, key);
      if (gy === null || gy < 1873 || gy > 9999) { status.textContent = `There is no ${eraSel.value} ${key} here (Japan’s Gregorian dates begin in 1873, Meiji 6).`; return; }
      key = gy;
    }
    const y = yearOf(cal, key);
    if (!y) { const [lo, hi] = yearRange(cal); status.textContent = `There is no year ${yearInp.value} here: this calendar’s years run from ${lo} to ${hi} (1 – 9999 CE).`; return; }
    yearRead = yearInp.value;
    let mi = parseInt(monthSel.value, 10) || 1, day = parseInt(daySel.value, 10) || 1;
    const said: string[] = [];
    if (what === 'year') {
      // the same month in the new year: by name (a Hebrew Adar), number and leap (a Chinese month), else by its place
      const d0 = dateOf(cal, e);
      if (isDate(d0) && d0.key !== key) { const mm = monthIn(d0, y); mi = mm.month.index; if (mm.note) said.push(mm.note); }
      fillMonths(y, mi);
    }
    const m = y.months[Math.min(mi, y.months.length) - 1];
    if (day > m.days) { said.push(`${m.name} ${y.year} has ${m.days} days: the ${m.days}th.`); day = m.days; }
    fillDays(y, m.index, day);
    const x = dayOf(cal, key, m.index, day);
    if (typeof x === 'string') { status.textContent = x; return; }
    e = x;
    if (cal === 'japanese') { const c = japaneseCheck(eraSel.value, e); if (c) said.push(c); }
    status.textContent = said.join(' ');
    renderAll(false);
  }

  // ------------------------------------------------------------------------------------------------ the same day everywhere
  const listBox = h('div', { class: 'cc-list' });
  const moreBox = h('div', { class: 'cc-list' });
  const more = h('details', { class: 'cc-more' }, h('summary', null, 'More calendars and day counts'), moreBox);
  const aboutBox = h('div', { class: 'cc-about' });
  const about = h('details', { class: 'cc-more' }, h('summary', null, 'About the calendars'), aboutBox);
  aboutBox.append(...CALS.map((c) => h('p', null, h('strong', null, c.name + ': '), c.about)),
    h('p', null, h('strong', null, 'Where the dates come from: '), 'the browser’s own calendars (ICU), except where they are wrong: the Chinese calendar of 1901 – 2100 is the Hong Kong Observatory’s, the Korean of 1901 – 2049 the Korea Astronomy and Space Science Institute’s, and Umm al-Qura of 1343 – 1500 AH (1924 – 2077) Saudi Arabia’s tables. Measured in ICU 78: its Chinese calendar is a day off in 15 of those years (Chinese New Year 2027 on 7 February — it is the 6th), its Korean in 2017, its Umm al-Qura in 211 of the 600 months of 1451 – 1500 AH.'));
  const copyAllBtn = button('Copy all', () => copy(allText()), { icon: 'ClipboardCopy' });
  const shareBtn = 'share' in navigator && isMobile ? button('Share', async () => { try { await navigator.share({ title: 'Calendar Converter', text: allText() }); } catch (x: any) { if (x?.name !== 'AbortError') toast(errMsg(x), 'err'); } }, { icon: 'Share2' }) : null;
  const linkBtn = button('Copy a link to this date', () => copy(`${location.origin}${location.pathname}#/calendars?date=${isoOf(e)}${cal !== 'gregory' ? `&cal=${cal}` : ''}`), { icon: 'Link', variant: 'ghost' });

  function rowFor(id: CalId) {
    const s = specOf(id), d = dateOf(id, e);
    const row = h('div', { class: 'cc-row', 'data-cal': id });
    const name = h('div', { class: 'cc-name' }, s.name, id === cal ? h('span', { class: 'chip cc-chosen' }, 'the date you chose') : null);
    if (!isDate(d)) { row.append(name, h('div', { class: 'cc-none' }, d.out)); return row; }
    const text = writeDate(d), nat = nativeDate(id, e);
    const c = button('Copy', () => copy(text), { small: true, variant: 'ghost', icon: 'Copy' });
    c.setAttribute('aria-label', `Copy the ${s.short} date`);
    row.append(name, h('div', { class: 'cc-date' }, h('span', { class: 'cc-big' }, text), c));
    if (nat) row.append(h('div', { class: 'cc-native', lang: s.native!.lang, dir: s.native!.dir ?? 'ltr' }, nat));
    const notes = [...rowNotes(id, d), ...yearFacts(d)];
    if (notes.length) row.append(h('ul', { class: 'cc-notes' }, notes.map((n) => h('li', null, n))));
    return row;
  }
  function rowNotes(id: CalId, d: CalDate): string[] {
    const out: string[] = [];
    const s = specOf(id);
    if (s.sunset) out.push(`It begins at sunset the evening before, on ${writeGreg(e - 1)}.`);
    if (id === 'islamic-umalqura') {
      out.push('Saudi Arabia’s date. Where the crescent’s sighting begins the month — India, Pakistan, Bangladesh and others — it is often a day later.');
      if (d.key < 1343 || d.key > 1500) out.push(`Outside Saudi Arabia’s tables (1343 – 1500 AH): the browser’s reckoning${d.key < 1300 || d.key > 1600 ? ' — the tabular calendar' : ''}.`);
      else if (d.key < 1420) out.push('Before 1420 AH (1999) the published tables were made by other rules, and their copies differ by a day here and there.');
    }
    if (id === 'chinese' || id === 'dangi') {
      const sp = tableSpan(id)!;
      if (d.key < sp.years[0] || d.key > sp.years[1]) out.push(`Outside the ${id === 'chinese' ? 'Hong Kong Observatory’s' : 'Korea Astronomy and Space Science Institute’s'} tables (${sp.years[0]} – ${sp.years[1]}): the browser’s astronomical reckoning, which can be a day off.`);
    }
    if (id === 'gregory' && e < dayOfGreg(1582, 10, 15)) {
      const j = julianOf(e);
      out.push(`The Gregorian calendar began on 15 October 1582: this date is reckoned backwards. The Julian calendar of that time called this day ${j.d} ${GREG[j.m - 1]} ${j.y}.`);
    }
    if (id === 'julian') {
      const j = julianOf(e), diff = e - dayOfGreg(j.y, j.m, j.d);
      if (diff) out.push(`${plural(Math.abs(diff), 'day')} ${diff > 0 ? 'behind' : 'ahead of'} the Gregorian.`);
      else out.push('The same day and month as the Gregorian (as in the 200s CE).');
    }
    return out;
  }
  function countsRow() {
    const w = isoWeekOf(e), g = gregOf(e), yd = e - dayOfGreg(g.y, 1, 1) + 1, yl = dayOfGreg(g.y + 1, 1, 1) - dayOfGreg(g.y, 1, 1);
    const rel = e === today ? 'today' : e > today ? `in ${plural(e - today, 'day')}` : `${plural(today - e, 'day')} ago`;
    return h('div', { class: 'cc-row', 'data-cal': 'counts' },
      h('div', { class: 'cc-name' }, 'Day counts'),
      h('ul', { class: 'cc-notes cc-counts' },
        h('li', null, `Julian Day Number ${grouped(jdnOf(e))} (the day that begins at its noon, Universal Time); Modified Julian Date ${grouped(e + 40587)}.`),
        h('li', null, `ISO week ${w.y}-W${String(w.w).padStart(2, '0')}-${w.d} (week ${w.w}, a ${WEEKDAYS[weekdayOf(e)]}).`),
        h('li', null, `Day ${yd} of the ${yl} days of ${g.y}; ${rel}.`)));
  }
  function allText() {
    const lines = [writeGreg(e)];
    for (const s of CALS) {
      if (!supported(s.id)) continue;
      const d = dateOf(s.id, e);
      lines.push(`${s.name}: ${isDate(d) ? writeDate(d) + (s.sunset ? ` (from sunset on ${writeGreg(e - 1)})` : '') : '—'}`);
    }
    const w = isoWeekOf(e);
    lines.push(`Julian Day Number: ${grouped(jdnOf(e))}`, `ISO week: ${w.y}-W${String(w.w).padStart(2, '0')}-${w.d}`);
    return lines.join('\n');
  }

  // ------------------------------------------------------------------------------------------------ the month
  const monthTitle = h('h3', { class: 'cc-mtitle', 'aria-live': 'polite' });
  const underSel = select<CalId>([], under, (v) => { under = v; renderMonth(); }, 'Under each day');
  const gridBox = h('div', { class: 'cc-grid-box' });
  const monthKey = (d: CalDate) => ({ key: d.key, index: d.month.index });
  function stepMonth(k: number) {
    const d = dateOf(cal, e);
    if (!isDate(d)) return;
    let { key, index } = monthKey(d);
    index += k;
    let y = yearOf(cal, key);
    if (index < 1) { y = yearOf(cal, key - 1); if (!y) return; key--; index = y.months.length; }
    else if (y && index > y.months.length) { y = yearOf(cal, key + 1); if (!y) return; key++; index = 1; }
    if (!y) return;
    const m = y.months[index - 1], x = m.start + Math.min(d.day, m.days) - 1;
    if (x < Math.max(MIN_DAY, firstDay(cal)) || x > MAX_DAY) return;
    e = x; fillFields(); renderAll();
  }
  const monthNav = h('div', { class: 'cc-mnav' },
    button('Previous month', () => stepMonth(-1), { icon: 'ChevronLeft', variant: 'ghost', small: true }), monthTitle,
    button('Next month', () => stepMonth(1), { icon: 'ChevronRight', variant: 'ghost', small: true }));
  const titleOf = (d: CalDate) => {
    const y = d.year, m = d.month;
    switch (cal) {
      case 'japanese': return `${m.name}, ${d.eraName} ${y}`;
      case 'roc': return `${m.name}, Minguo ${y}`;
      case 'buddhist': return `${m.name} ${y} BE`;
      case 'chinese': return `${m.name} (${zhMonth(m)}), ${y} — ${cycleOf(d.key).zh}, the ${cycleOf(d.key).animal}`;
      case 'dangi': return `${m.name}, Dangi ${y + 2333}`;
      case 'julian': return `${m.name} ${y} (Julian)`;
      default: { const era = specOf(cal).era; return `${m.name} ${y}${era ? ' ' + era : ''}`; }
    }
  };
  function underLabel(x: number, first: boolean) {
    const d = dateOf(under, x);
    if (!isDate(d)) return '';
    const gl = under === 'gregory' || under === 'buddhist' || under === 'japanese' || under === 'roc';
    return d.day === 1 || first ? `${d.day} ${gl ? d.month.name.slice(0, 3) : d.month.name}` : String(d.day);
  }
  function renderMonth() {
    const d = dateOf(cal, e);
    clear(gridBox);
    if (!isDate(d)) return;
    const others = CALS.filter((c) => c.id !== cal && supported(c.id));
    if (under === cal || !others.some((c) => c.id === under)) under = cal === 'gregory' ? 'islamic-umalqura' : 'gregory';
    clear(underSel).append(...others.map((c) => h('option', { value: c.id }, c.name)));
    underSel.value = under;
    monthTitle.textContent = titleOf(d);
    const y = yearOf(cal, d.key)!, m = d.month, first = firstWeekday();
    // days of note of the month's calendar and of the one under it, marked on their days
    const feasts = new Map<number, string[]>(), sources: Array<[CalId, number]> = [[cal, d.key]];
    const u0 = dateOf(under, m.start), u1 = dateOf(under, m.start + m.days - 1);
    if (isDate(u0)) sources.push([under, u0.key]);
    if (isDate(u1) && (!isDate(u0) || u1.key !== u0.key)) sources.push([under, u1.key]);
    for (const [c, key] of sources) {
      for (const f of feastsOf(c, key)) if (f.e >= m.start && f.e < m.start + m.days) { const l = feasts.get(f.e) ?? []; if (!l.includes(f.name)) l.push(f.name); feasts.set(f.e, l); }
    }
    const lead = (weekdayOf(m.start) - first + 7) % 7;
    const table = h('table', { class: 'cc-grid', 'aria-label': `${titleOf(d)} — under each day: ${specOf(under).name}` });
    const head = h('tr', null);
    for (let i = 0; i < 7; i++) { const wd = WEEKDAYS[(first + i) % 7]; head.append(h('th', { scope: 'col', abbr: wd }, wd.slice(0, 3))); }
    table.append(h('thead', null, head));
    const body = h('tbody', null);
    let tr = h('tr', null);
    for (let i = 0; i < lead; i++) tr.append(h('td', { class: 'cc-empty' }));
    for (let k = 0; k < m.days; k++) {
      const x = m.start + k, ok = x >= Math.max(MIN_DAY, firstDay(cal)) && x <= MAX_DAY;
      const fe = feasts.get(x), ul = underLabel(x, k === 0), u = dateOf(under, x), here = dateOf(cal, x);
      // the name begins with what the button shows ("1 10 Dec": WCAG 2.5.3, Label in Name), then says it in full
      const name = [`${k + 1}${ul ? ` ${ul}` : ''}`, isDate(here) ? writeDate(here) : '', writeGreg(x),
        under !== 'gregory' && isDate(u) ? `${specOf(under).short}: ${writeDate(u)}` : '', x === today ? 'today' : '', ...(fe ?? [])].filter(Boolean).join(' — ');
      const btn = h('button', {
        type: 'button', class: ['cc-day', x === e && 'is-sel', x === today && 'is-today', fe && 'has-feast'],
        tabindex: x === e ? 0 : -1, 'aria-pressed': x === e ? 'true' : 'false', 'aria-current': x === today ? 'date' : null, disabled: ok ? null : '',
        'aria-label': name, title: fe ? fe.join(', ') : null, 'data-day': x,
      }, h('span', { class: 'cc-dnum' }, String(k + 1)), ' ', h('span', { class: 'cc-dunder' }, ul));
      btn.addEventListener('click', () => { e = x; fillFields(); renderAll(true); });
      btn.addEventListener('keydown', (ev) => {
        const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (ev.key in step) { ev.preventDefault(); const nx = e + step[ev.key]; if (nx >= Math.max(MIN_DAY, firstDay(cal)) && nx <= MAX_DAY) { e = nx; fillFields(); renderAll(true); } }
        else if (ev.key === 'PageUp' || ev.key === 'PageDown') { ev.preventDefault(); stepMonth(ev.key === 'PageUp' ? -1 : 1); focusDay(); }
        else if (ev.key === 'Home' || ev.key === 'End') { ev.preventDefault(); e = ev.key === 'Home' ? m.start : m.start + m.days - 1; fillFields(); renderAll(true); }
      });
      tr.append(h('td', null, btn));
      if ((lead + k + 1) % 7 === 0) { body.append(tr); tr = h('tr', null); }
    }
    if (tr.children.length) { while (tr.children.length < 7) tr.append(h('td', { class: 'cc-empty' })); body.append(tr); }
    table.append(body);
    gridBox.append(table);
    const lens = y.months.length;
    gridBox.append(h('p', { class: 'field-hint' }, `${m.name} has ${m.days} days${lens !== 12 ? ` — the year has ${lens} months` : ''}. ${feasts.size ? 'A dot marks a day of note. ' : ''}With the keyboard: the arrows move a day or a week, Page Up and Page Down a month.`));
  }
  function focusDay() { (gridBox.querySelector('.cc-day.is-sel') as HTMLElement | null)?.focus(); }

  // ------------------------------------------------------------------------------------------------ the year
  const yearTitle = h('h3', { class: 'cc-ytitle' });
  const yearBox = h('div', { class: 'cc-year' });
  function stepYear(k: number) {
    const d = dateOf(cal, e);
    if (!isDate(d)) return;
    const r = sameDateYears(d, 1, k)[0];
    if (r?.e == null || r.e < Math.max(MIN_DAY, firstDay(cal))) return;
    e = r.e; fillFields(); renderAll();
    if (r.note) status.textContent = r.note;
  }
  const yearNav = h('div', { class: 'cc-mnav' },
    button('Previous year', () => stepYear(-1), { icon: 'ChevronLeft', variant: 'ghost', small: true }), yearTitle,
    button('Next year', () => stepYear(1), { icon: 'ChevronRight', variant: 'ghost', small: true }));
  function renderYear() {
    clear(yearBox);
    const d = dateOf(cal, e);
    if (!isDate(d)) return;
    const y = yearOf(cal, d.key)!;
    if (cal === 'japanese') yearTitle.textContent = `The year ${d.eraName} ${d.year} (${gregOf(e).y})`;
    else if (cal === 'chinese') yearTitle.textContent = `The year ${cycleOf(d.key).zh} (${d.key}) — the ${cycleOf(d.key).element} ${cycleOf(d.key).animal}`;
    else if (cal === 'dangi') yearTitle.textContent = `The year Dangi ${d.key + 2333} (${d.key})`;
    else if (cal === 'roc') yearTitle.textContent = `The year Minguo ${d.year} (${gregOf(e).y})`;
    else if (cal === 'julian') yearTitle.textContent = `The year ${y.year} (Julian)`;
    else { const era = specOf(cal).era; yearTitle.textContent = `The year ${y.year}${era ? ' ' + era : ''}`; }
    const facts = yearFacts(d);
    yearBox.append(h('p', null, `${facts.join(' ')} From ${writeGreg(y.start)} to ${writeGreg(y.start + y.days - 1)}.`));
    if (!GREGORIAN_LIKE.includes(cal) && cal !== 'julian') {
      const t = h('table', { class: 'cc-table' }, h('caption', { class: 'sr-only' }, `The months of ${yearTitle.textContent}`),
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Month'), h('th', { scope: 'col' }, 'Begins'), h('th', { scope: 'col' }, 'Days'))),
        h('tbody', null, y.months.map((m) => h('tr', { class: m.index === d.month.index ? 'is-cur' : null },
          h('th', { scope: 'row' }, cal === 'chinese' || cal === 'dangi' ? `${m.name} (${zhMonth(m)})` : m.name),
          h('td', null, writeGreg(m.start)), h('td', null, String(m.days))))));
      yearBox.append(h('div', { class: 'cc-scroll' }, t));
    }
    const fs = feastsOf(cal, d.key);
    if (fs.length) {
      yearBox.append(h('h4', null, 'Days of note'),
        h('ul', { class: 'cc-feasts' }, fs.map((f) => h('li', null, h('strong', null, f.name), ` — ${writeGreg(f.e)}${specOf(cal).sunset ? ' (from sunset the evening before)' : ''}`))));
      yearBox.append(h('p', { class: 'field-hint' }, cal === 'islamic-umalqura' || cal === 'islamic-civil'
        ? 'By the calendar’s dates. Where a community follows the crescent’s sighting or its own announcement, that decides — often a day later.'
        : 'By the calendar’s dates; a community’s own rules and customs decide (how many days a feast is kept, in Israel or abroad).'));
    }
    const gy = gregOf(e).y, rows: HTMLElement[] = [];
    for (const [c, label] of NEW_YEARS) {
      if (!supported(c)) continue;
      for (const n of newYearsIn(c, gy)) {
        const dd = dateOf(c, n.e);
        const what = c === 'chinese' ? `${label} — ${cycleOf(n.key).zh}, the year of the ${cycleOf(n.key).animal}` : c === 'dangi' ? `${label} — Dangi ${n.key + 2333}`
          : c === 'julian' ? label : `${label} — ${isDate(dd) ? writeDate(dd) : ''}`;
        rows.push(h('li', { 'data-e': n.e }, h('strong', null, what), ` — ${writeGreg(n.e)}${specOf(c).sunset ? ' (from sunset the evening before)' : ''}`));
      }
    }
    rows.sort((a, b) => Number(a.dataset.e) - Number(b.dataset.e));
    if (rows.length) yearBox.append(h('h4', null, `New years in ${gy}`), h('ul', { class: 'cc-feasts' }, rows));
  }

  // ------------------------------------------------------------------------------------------------ every year
  const everySel = select<CalId>(EVERY.filter(supported).map((c): [CalId, string] => [c, specOf(c).name]), every, (v) => { every = v; everyCount = 10; renderEvery(); }, 'By the calendar');
  const everyBox = h('div', { class: 'cc-every' });
  function renderEvery() {
    clear(everyBox);
    const d = dateOf(every, e);
    if (!isDate(d)) { everyBox.append(note(d.out, 'info')); return; }
    const list = sameDateYears(d, everyCount);
    everyBox.append(h('p', null, 'The same date — ', h('strong', null, writeDate(d)), ` — in the coming years, by the ${specOf(every).name} calendar${specOf(every).sunset ? ' (each from sunset the evening before)' : ''}:`));
    const t = h('table', { class: 'cc-table' }, h('caption', { class: 'sr-only' }, `${writeDate(d)} in the coming years`),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Year'), h('th', { scope: 'col' }, 'Falls on'), h('th', { scope: 'col' }, 'Note'))),
      h('tbody', null, list.map((r) => h('tr', null, h('th', { scope: 'row' }, every === 'dangi' ? `Dangi ${r.year + 2333}` : `${r.year}${specOf(every).era ? ' ' + specOf(every).era : ''}`),
        h('td', null, r.e == null ? '—' : writeGreg(r.e)), h('td', { class: 'cc-note' }, r.note)))));
    everyBox.append(h('div', { class: 'cc-scroll' }, t));
    const listText = () => list.map((r) => `${r.year}: ${r.e == null ? '—' : writeGreg(r.e)}${r.note ? ` (${r.note})` : ''}`).join('\n');
    everyBox.append(h('div', { class: 'actions inline' },
      everyCount < 100 ? button('Show 10 more', () => { everyCount += 10; renderEvery(); }, { variant: 'ghost', icon: 'ChevronDown' }) : null,
      button('Copy the list', () => copy(`${writeDate(d)}, ${specOf(every).name} calendar\n${listText()}`), { variant: 'ghost', icon: 'Copy' })));
    if (every === 'hebrew') everyBox.append(h('p', { class: 'field-hint' }, 'A date in Adar comes back in Adar II in a leap year, and Adar I or II in Adar in a common one; the 30th of a month that has 29 days that year falls on its 29th. A community’s custom (a yahrzeit, a bar or bat mitzvah) may say otherwise.'));
    if (every === 'chinese' || every === 'dangi') everyBox.append(h('p', { class: 'field-hint' }, 'A date in a leap month comes back in the month of its number in years without it; the 30th in a month of 29 days, on its 29th.'));
  }

  // ------------------------------------------------------------------------------------------------ putting it together
  function renderAll(focus = false) {
    kept = { cal, e };
    const g = writeGreg(e);
    const ofNote: string[] = [];
    for (const c of CALS) {
      if (!supported(c.id) || c.id === 'islamic-civil') continue;
      const dd = dateOf(c.id, e);
      if (isDate(dd)) for (const f of feastsOf(c.id, dd.key)) if (f.e === e) ofNote.push(`${f.name} (${c.short})`);
    }
    clear(headline).append(h('span', { class: 'cc-hl-date' }, g),
      e === today ? h('span', { class: 'chip cc-today' }, 'Today') : h('span', { class: 'cc-rel' }, e > today ? `in ${plural(e - today, 'day')}` : `${plural(today - e, 'day')} ago`),
      ...(ofNote.length ? [h('span', { class: 'cc-of-note' }, ofNote.join(' · '))] : []));
    clear(listBox).append(...CALS.filter((c) => c.main && supported(c.id)).map((c) => rowFor(c.id)));
    clear(moreBox).append(...CALS.filter((c) => !c.main && supported(c.id)).map((c) => rowFor(c.id)), countsRow());
    renderMonth();
    renderYear();
    renderEvery();
    if (focus) focusDay();
  }

  root.append(
    card('A date in any calendar',
      h('div', { class: 'cc-fields' }, field('Calendar', calSel), eraField, field('Year', yearInp), field('Month', monthSel), field('Day', daySel)),
      status, nav,
      missing.length ? note(`This browser does not know these calendars, so they are left out: ${missing.join(', ')}.`, 'warn') : null),
    card('The same day in every calendar', headline, listBox, more, h('div', { class: 'actions inline cc-tools' }, copyAllBtn, shareBtn, linkBtn), about),
    card('The month', monthNav, h('div', { class: 'cc-under' }, field('Under each day', underSel)), gridBox),
    card(null, yearNav, yearBox),
    card('The same date every year', field('By the calendar', everySel), everyBox),
  );
  fillFields();
  renderAll();
};
