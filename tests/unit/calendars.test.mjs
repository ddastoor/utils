// The Calendar Converter's engine (src/lib/calendars.ts: the browser's Intl — here Node's ICU — and the search back from a date to its
// day) against independent readings of every calendar (tests/fixtures/calendars/reference.json, scripts/make-calendar-reference.py):
// pyluach (Hebrew), convertdate (tabular Hijri, Indian National, Coptic, Julian, Julian Day Numbers, the Persian equinox), hijridate
// (Umm al-Qura's tables), jdatetime (the Persian 33-year rule), lunardate (the Hong Kong Observatory's Chinese tables),
// korean_lunar_calendar (KASI's Korean data) and Python's ISO weeks; then round trips, known answers and the rules of the tab.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export default async (t, { load, root }) => {
  const C = await load('/src/lib/calendars.ts');
  const ref = JSON.parse(readFileSync(join(root, 'tests/fixtures/calendars/reference.json'), 'utf8'));
  const net = JSON.parse(readFileSync(join(root, 'tests/fixtures/calendars/dotnet.json'), 'utf8'));
  // ICU's own reckoning, read straight from Intl (the engine replaces it where the official tables differ)
  const icuFmt = (cal) => new Intl.DateTimeFormat(`en-US-u-ca-${cal}-nu-latn`, { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
  const icuParts = (f, e) => { const p = Object.fromEntries(f.formatToParts(new Date(e * 864e5 + 432e5)).map((x) => [x.type, x.value])); return { y: +(p.relatedYear ?? p.year), m: p.month, d: +p.day }; };
  const icuMonthStarts = (cal, y0, y1, from) => {
    const f = icuFmt(cal), out = {};
    for (let e = from - 40; ; e++) { const p = icuParts(f, e); if (p.y > y1) break; if (p.y >= y0 && p.d === 1) out[`${p.y}/${parseInt(p.m)}`] = e; }
    return out;
  };
  const icuYearRaw = (cal, y) => {
    const f = icuFmt(cal), yi = C.yearOf(cal, y);
    let e = yi.start - 40; while (icuParts(f, e).y < y) e++;
    const start = e, lens = []; let leap = 0, cur = icuParts(f, e).m, n = 0;
    while (icuParts(f, e).y === y) { const p = icuParts(f, e); if (p.m !== cur) { lens.push(n); n = 0; cur = p.m; } if (/\D/.test(p.m)) leap = parseInt(p.m); n++; e++; }
    lens.push(n);
    return [start, leap, lens];
  };
  const show = (bad) => (bad.length ? ` — ${bad.length} wrong: ${bad.slice(0, 5).join(' | ')}` : '');
  const g = (y, m, d) => C.dayOfGreg(y, m, d);
  const iso = (e) => { const x = C.gregOf(e); return `${String(x.y).padStart(4, '0')}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`; };

  t.ok(['indian', 'islamic-umalqura', 'islamic-civil', 'hebrew', 'persian', 'chinese', 'dangi', 'coptic', 'ethiopic', 'japanese', 'roc', 'buddhist'].every((c) => C.supported(c)),
    `Node's ICU (${process.versions.icu}) knows every calendar the tab uses`);
  t.eq([C.MIN_DAY, C.MAX_DAY].map(iso), ['0001-01-01', '9999-12-31'], 'the range: 1 January 1 to 31 December 9999');

  // a reference given as years: the first year's first day and each year's length → each year's first day
  const startsOf = (first, start, lengths) => { const out = new Map(); let s = start; lengths.forEach((n, i) => { out.set(first + i, [s, n]); s += n; }); return out; };

  // ================================================================== Hebrew: pyluach, 5000 – 6499 AM
  {
    const bad = [], badMonths = [];
    const months = (len) => {
      const leap = len > 380, kind = len % 10; // 3 deficient, 4 regular, 5 complete
      const chesh = kind === 5 ? 30 : 29, kis = kind === 3 ? 29 : 30;
      return leap ? [30, chesh, kis, 29, 30, 30, 29, 30, 29, 30, 29, 30, 29] : [30, chesh, kis, 29, 30, 29, 30, 29, 30, 29, 30, 29];
    };
    for (const [y, [s, n]] of startsOf(ref.hebrew.first, ref.hebrew.start, ref.hebrew.lengths)) {
      const yi = C.yearOf('hebrew', y);
      if (!yi || yi.start !== s || yi.days !== n) { bad.push(`${y}: ${yi && iso(yi.start)} ${yi?.days} (pyluach: ${iso(s)} ${n})`); continue; }
      const want = months(n), got = yi.months.map((m) => m.days);
      if (got.join() !== want.join()) badMonths.push(`${y}: ${got.join(',')} (want ${want.join(',')})`);
    }
    t.ok(!bad.length, `Hebrew: the first day and length of all ${ref.hebrew.lengths.length} years ${ref.hebrew.first} – ${ref.hebrew.first + ref.hebrew.lengths.length - 1} AM as pyluach has them${show(bad)}`);
    t.ok(!badMonths.length, 'Hebrew: every month of those years as long as the year’s kind makes it (Cheshvan and Kislev by deficient / regular / complete, Adar I in leap years)' + show(badMonths));
    const leapY = C.yearOf('hebrew', 5784), common = C.yearOf('hebrew', 5785);
    t.eq([leapY.months.map((m) => m.name).join(','), common.months.map((m) => m.name).join(',')],
      ['Tishrei,Cheshvan,Kislev,Tevet,Shevat,Adar I,Adar II,Nisan,Iyar,Sivan,Tammuz,Av,Elul', 'Tishrei,Cheshvan,Kislev,Tevet,Shevat,Adar,Nisan,Iyar,Sivan,Tammuz,Av,Elul'],
      'Hebrew months named: Adar I and Adar II in a leap year (5784), Adar in a common one (5785)');
  }

  // ================================================================== Hijri, tabular: convertdate, 1 – 9600 AH
  {
    const c = ref['islamic-civil'], lengths = [...c.leap].map((x) => (x === '1' ? 355 : 354)), bad = [], badMonths = [];
    for (const [y, [s, n]] of startsOf(c.first, c.start, lengths)) {
      const yi = C.yearOf('islamic-civil', y);
      if (!yi || yi.start !== s || yi.days !== n) { bad.push(`${y}: ${yi && iso(yi.start)} ${yi?.days} (convertdate: ${iso(s)} ${n})`); continue; }
      const want = [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, n === 355 ? 30 : 29];
      if (yi.months.map((m) => m.days).join() !== want.join()) badMonths.push(`${y}`);
    }
    t.ok(!bad.length && !badMonths.length, `Hijri (tabular): all ${lengths.length} years 1 – 9600 AH — first day, length, months of 30 and 29 in turn — as convertdate reckons them${show(bad.concat(badMonths))}`);
  }

  // ================================================================== Hijri, Umm al-Qura: Saudi Arabia's tables (hijridate; .NET), 1343 – 1500 AH
  // ICU's own Umm al-Qura is not Saudi Arabia's: the engine carries the tables (src/lib/calendardata.ts) and is held here to hijridate,
  // whose tables it is made from, and to .NET's UmAlQuraCalendar, a reading of its own.
  {
    const u = ref['islamic-umalqura'], len = (ch) => ({ 8: 28, 9: 29, 0: 30, 1: 31 }[ch]);
    let s = u.start;
    const bad = [], tabled = {};
    for (let y = u.first, i = 0; y <= 1500; y++) {
      const yi = C.yearOf('islamic-umalqura', y), want = [];
      for (let m = 0; m < 12; m++, i++) want.push([s, len(u.months[i])]), (s += len(u.months[i]));
      tabled[y] = want;
      if (JSON.stringify(yi.months.map((m) => [m.start, m.days])) !== JSON.stringify(want)) bad.push(`${y}`);
    }
    t.ok(!bad.length, `Umm al-Qura: every month of 1343 – 1500 AH (1924 – 2077) as Saudi Arabia’s tables give it (hijridate) — months of 28 and 31 days in the 1340s and 1350s too${show(bad)}`);
    const netDiff = { modern: 0, early: 0 };
    for (let y = 1343; y <= 1500; y++) {
      const [s0, , lens] = net.umalqura[y];
      let x = s0;
      lens.forEach((n, m) => { if (tabled[y][m][0] !== x || tabled[y][m][1] !== n) netDiff[y >= 1420 ? 'modern' : 'early']++; x += n; });
    }
    t.ok(netDiff.modern === 0, `Umm al-Qura 1420 – 1500 AH (1999 – 2077): every month as .NET’s UmAlQuraCalendar has it too (${netDiff.modern} differ)`);
    t.ok(netDiff.early > 0, `Umm al-Qura before 1420 AH, reckoned by other rules then: .NET’s tables and hijridate’s differ in ${netDiff.early} of the 924 months of 1343 – 1419 (the tab says the sources differ before 1999)`);
    const icu = icuMonthStarts('islamic-umalqura', 1451, 1500, tabled[1451][0][0]);
    const icuOff = Object.entries(icu).filter(([k, v]) => { const [y, m] = k.split('/').map(Number); return tabled[y][m - 1][0] !== v; }).length;
    t.ok(true, `(ICU ${process.versions.icu}'s own Umm al-Qura begins ${icuOff} of the 600 months of 1451 – 1500 AH on another day than the two tables, which agree)`);
    const outside = [1200, 1299, 1601, 2000].filter((y) => JSON.stringify(C.yearOf('islamic-umalqura', y).months.map((m) => [m.start, m.days])) !== JSON.stringify(C.yearOf('islamic-civil', y).months.map((m) => [m.start, m.days])));
    t.ok(!outside.length, `Umm al-Qura outside 1300 – 1600 AH is the tabular calendar, as the tab says (${outside.join(', ') || 'none differ'})`);
    const y1342 = C.yearOf('islamic-umalqura', 1342), y1343 = C.yearOf('islamic-umalqura', 1343), y1501 = C.yearOf('islamic-umalqura', 1501), y1500 = C.yearOf('islamic-umalqura', 1500);
    t.eq([y1342.start + y1342.days === y1343.start, y1342.months.length, y1342.months[11].days, y1500.start + y1500.days === y1501.start],
      [true, 12, 28, true], 'where the tables meet ICU’s reckoning the years join without a gap or a day twice (ICU begins 1343 AH a day after the tables: its last month of 1342 is cut to 28 days)');
    const d = C.dateOf('islamic-umalqura', g(1924, 8, 1));
    t.eq([C.writeDate(d), C.writeDate(C.dateOf('islamic-umalqura', g(1924, 7, 31)))], ['1 Muharram 1343 AH', '28 Dhu al-Hijjah 1342 AH'], '1 August 1924 is 1 Muharram 1343 by the tables (ICU: 29 Dhu al-Hijjah), 31 July the 28th');
  }

  // ================================================================== Persian: the 33-year rule (jdatetime) and the equinox (convertdate)
  {
    const check = (r, name, until = Infinity) => {
      const lengths = [...r.leap].map((x) => (x === '1' ? 366 : 365)), bad = [];
      for (const [y, [s, n]] of startsOf(r.first, r.start, lengths)) {
        if (y > until) break;
        const yi = C.yearOf('persian', y);
        if (!yi || yi.start !== s || yi.days !== n) bad.push(`${y}: ${yi && iso(yi.start)} ${yi?.days} (${name}: ${iso(s)} ${n})`);
      }
      return bad;
    };
    const rule = check(ref.persian33, 'jdatetime', 1501), astro = check(ref.persianAstro, 'equinox');
    t.ok(!rule.length, `Persian 1 – 1501 SH (622 – 2123): every Nowruz and year length by the 33-year rule (jdatetime)${show(rule)}`);
    t.eq([C.yearOf('persian', 1502).days, ref.persian33.leap[1501], ref.persianAstro.leap[1502 - 1277]], [365, '1', '0'],
      'Persian 1502 SH: the 33-year rule makes it a leap year, the equinox (the official rule) does not — and ICU follows the equinox');
    t.ok(!astro.length, `Persian 1277 – 1699 SH (1898 – 2321): every Nowruz on the day of the March equinox at Tehran — the official rule — as convertdate reckons it${show(astro)}`);
    t.eq(C.yearOf('persian', 1405).months.map((m) => m.days).join(), '31,31,31,31,31,31,30,30,30,30,30,29', 'Persian months: six of 31, five of 30, Esfand 29 (30 in a leap year)');
  }

  // ================================================================== Indian National and Coptic (convertdate), Ethiopian (the Coptic + 276)
  for (const [cal, r, common] of [['indian', ref.indian, 365], ['coptic', ref.coptic, 365]]) {
    const lengths = [...r.leap].map((x) => (x === '1' ? common + 1 : common)), bad = [];
    for (const [y, [s, n]] of startsOf(r.first, r.start, lengths)) {
      const yi = C.yearOf(cal, y);
      if (!yi || yi.start !== s || yi.days !== n) bad.push(`${y}: ${yi && iso(yi.start)} ${yi?.days} (convertdate: ${iso(s)} ${n})`);
    }
    t.ok(!bad.length, `${cal === 'indian' ? 'Indian National' : 'Coptic'}: all ${lengths.length} years from year 1 — first day and length — as convertdate reckons them${show(bad)}`);
  }
  {
    const bad = [];
    for (let y = 277; y <= 9991; y++) {
      const a = C.yearOf('ethiopic', y), b = C.yearOf('coptic', y - 276);
      if (!a || !b || a.start !== b.start || a.days !== b.days) bad.push(String(y));
    }
    t.ok(!bad.length, `Ethiopian: years 277 – 9991 EC begin on the day of the Coptic year 276 earlier and are as long (the two calendars share their months)${show(bad)}`);
    t.eq([C.yearOf('indian', 1948).months.map((m) => m.days).join(), C.yearOf('indian', 1946).months[0].days], ['30,31,31,31,31,31,30,30,30,30,30,30', 31],
      'Indian National months: Chaitra 30 (31 in a leap year, 1946 Saka), five of 31, six of 30');
  }

  // ================================================================== Chinese (the Hong Kong Observatory; sxtwl; .NET) and Korean (KASI; .NET)
  // ICU's Chinese and Korean calendars are wrong in some years: the engine carries the official tables (src/lib/calendardata.ts) for
  // 1901 – 2100 and 1901 – 2049, held here to the tables they are made from and to two readings of their own.
  const lunisolar = (r) => { const out = {}; let s = r.start; r.years.forEach(([leap, m], i) => { const lens = [...m].map((x) => (x === '1' ? 30 : 29)); out[r.first + i] = [s, leap, lens]; s += lens.reduce((a, b) => a + b, 0); }); return out; };
  const engineYear = (cal, y) => { const yi = C.yearOf(cal, y); return yi && [yi.start, yi.months.find((m) => m.leap)?.number ?? 0, yi.months.map((m) => m.days)]; };
  const fromNet = (v) => [v[0], v[1] ? v[1] - 1 : 0, v[2]];
  for (const [cal, sources] of [['chinese', [['the Hong Kong Observatory’s tables (lunardate)', lunisolar(ref.chinese)], ['sxtwl (寿星天文历)', lunisolar(ref.chineseSxtwl)]]],
    ['dangi', [['KASI’s data (korean_lunar_calendar)', lunisolar(ref.dangi)]]]]) {
    for (const [name, years] of sources) {
      const bad = Object.entries(years).filter(([y, v]) => JSON.stringify(engineYear(cal, +y)) !== JSON.stringify(v)).map(([y]) => y);
      const ys = Object.keys(years).map(Number);
      t.ok(!bad.length, `${cal === 'chinese' ? 'Chinese' : 'Korean'}: every month of ${ys[0]} – ${ys[ys.length - 1]} — first day, length, leap month — as ${name} give${show(bad)}`);
    }
    const net0 = cal === 'chinese' ? net.chinese : net.korean, last = cal === 'chinese' ? 2100 : 2049;
    const netBad = Object.entries(net0).filter(([y]) => +y <= last).filter(([y, v]) => JSON.stringify(engineYear(cal, +y)) !== JSON.stringify(fromNet(v))).map(([y]) => y);
    t.eq(netBad, cal === 'chinese' ? ['2057'] : [], `${cal === 'chinese' ? 'Chinese' : 'Korean'}: .NET’s ${cal === 'chinese' ? 'ChineseLunisolarCalendar' : 'KoreanLunisolarCalendar'} agrees in every year to ${last}${cal === 'chinese' ? ' but 2057, whose 9th month begins at midnight on 28 September — .NET (and ICU) a day later than the Observatory and sxtwl' : ''}`);
    const icuBad = Object.keys(net0).filter((y) => +y <= last).filter((y) => { const v = icuYearRaw(cal, +y); return JSON.stringify(v) !== JSON.stringify(engineYear(cal, +y)); });
    t.ok(true, `(ICU ${process.versions.icu}'s ${cal === 'chinese' ? 'Chinese' : 'Korean'} calendar differs from the tables in ${icuBad.length} years: ${icuBad.join(', ')})`);
    const span = C.tableSpan(cal), before = C.yearOf(cal, span.years[0] - 1), after = C.yearOf(cal, span.years[1] + 1);
    t.eq([before.start + before.days, after.start], span.days, `${cal === 'chinese' ? 'Chinese' : 'Korean'}: the years before and after the table join it without a gap`);
  }
  {
    const e = g(2027, 2, 6), d = C.dateOf('chinese', e);
    t.eq([C.writeDate(d), C.nativeDate('chinese', e)], ['Day 1 of the 1st month — year of the Goat (丁未)', '丁未年正月初一'], 'Chinese New Year 2027 on 6 February, as the Hong Kong Observatory has it (ICU says the 7th)');
    t.eq(C.writeDate(C.dateOf('chinese', g(1954, 2, 3))), 'Day 1 of the 1st month — year of the Horse (甲午)', 'Chinese New Year 1954 on 3 February (ICU: the 4th)');
    t.eq(C.writeDate(C.dateOf('dangi', g(2017, 2, 26))), 'Day 1 of the 2nd month — Dangi 4350', 'Korean 2017: the 2nd month begins on 26 February, as KASI has it (ICU: the 27th)');
  }
  {
    const y = C.yearOf('chinese', 2025);
    t.eq(y.months.map((m) => m.name).join(', '), '1st month, 2nd month, 3rd month, 4th month, 5th month, 6th month, Leap 6th month, 7th month, 8th month, 9th month, 10th month, 11th month, 12th month',
      'Chinese 2025 (乙巳): a leap 6th month after the 6th, named so');
    t.eq([C.zhMonth(y.months[6]), C.zhMonth(y.months[11]), C.zhMonth(y.months[12])], ['闰六月', '冬月', '腊月'], 'the months’ Chinese names: 闰六月, 冬月, 腊月');
    t.eq([1, 10, 11, 19, 20, 21, 29, 30].map(C.zhDay).join(' '), '初一 初十 十一 十九 二十 廿一 廿九 三十', 'the days’ Chinese names');
    const c = C.cycleOf(2026), r = C.cycleOf(1984);
    t.eq([c.zh, c.pinyin, c.element, c.animal, c.yang, r.zh, r.animal, r.index], ['丙午', 'bǐng-wǔ', 'Fire', 'Horse', true, '甲子', 'Rat', 1],
      'the 60-year cycle: 2026 丙午 (bǐng-wǔ), the yang Fire Horse; 1984 甲子, the Rat, the cycle’s first year');
  }

  // ================================================================== Julian calendar, Julian Day Numbers (convertdate), ISO weeks (Python)
  {
    const bad = [];
    for (const [e, jy, jm, jd, jdn] of ref.julian) {
      const j = C.julianOf(e);
      if (j.y !== jy || j.m !== jm || j.d !== jd || C.dayOfJulian(jy, jm, jd) !== e || C.jdnOf(e) !== jdn) bad.push(`${iso(e)}: ${j.y}-${j.m}-${j.d} JD ${C.jdnOf(e)} (convertdate: ${jy}-${jm}-${jd} JD ${jdn})`);
    }
    t.ok(!bad.length, `Julian calendar and Julian Day Number of ${ref.julian.length} random days from 1 to 9999 CE, both ways, as convertdate reckons them${show(bad)}`);
  }
  {
    const r = ref.iso, bad = [];
    let s = r.start;
    for (let y = r.first, i = 0; i < r.long.length; y++, i++) {
      const a = C.isoWeekOf(s), b = C.isoWeekOf(s - 1), weeks = r.long[i] === '1' ? 53 : 52, c = C.isoWeekOf(s + weeks * 7 - 1);
      if (a.y !== y || a.w !== 1 || a.d !== 1 || c.y !== y || c.w !== weeks || c.d !== 7 || (y > 1 && (b.y !== y - 1 || b.d !== 7))) bad.push(`${y}`);
      s += weeks * 7;
    }
    t.ok(!bad.length, `ISO weeks: week 1 of each ISO year 1 – 9998 begins on the Monday Python gives, and the year has 52 or 53 weeks as Python says${show(bad)}`);
  }

  // ================================================================== a day → a date → the day, every calendar
  {
    const bad = [];
    let rng = 34;
    const rand = () => ((rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (const s of C.CALS) {
      const lo = C.firstDay(s.id), days = [];
      for (let i = 0; i < 400; i++) days.push(Math.floor(lo + rand() * (C.MAX_DAY - lo + 1)));
      for (let e = g(2026, 1, 1); e <= g(2026, 12, 31); e++) days.push(e);
      for (const e of days) {
        const d = C.dateOf(s.id, e);
        if (!C.isDate(d)) { bad.push(`${s.id} ${iso(e)}: ${d.out}`); continue; }
        let back;
        if (s.id === 'japanese') { const gy = C.japaneseYear(d.eraName, d.year); back = C.dayOf('japanese', gy, d.month.index, d.day); }
        else back = C.dayOf(s.id, d.key, d.month.index, d.day);
        if (back !== e) bad.push(`${s.id} ${iso(e)} → ${C.writeDate(d)} → ${typeof back === 'number' ? iso(back) : back}`);
      }
    }
    t.ok(!bad.length, `every calendar: 400 random days from its year 1 and every day of 2026 → the date → the same day again${show(bad)}`);
  }

  // ================================================================== known answers: 10 December 2026
  {
    const e = g(2026, 12, 10), w = (c) => { const d = C.dateOf(c, e); return C.isDate(d) ? C.writeDate(d) : d.out; };
    t.eq(C.CALS.map((s) => `${s.id}: ${w(s.id)}`), [
      'gregory: 10 December 2026', 'indian: 19 Agrahayana 1948 Saka', 'islamic-umalqura: 1 Rajab 1448 AH', 'islamic-civil: 29 Jumada al-Akhirah 1448 AH',
      'hebrew: 30 Kislev 5787 AM', 'persian: 19 Azar 1405 SH', 'chinese: Day 2 of the 11th month — year of the Horse (丙午)', 'buddhist: 10 December 2569 BE',
      'julian: 27 November 2026', 'japanese: Reiwa 8, 10 December', 'roc: Minguo 115, 10 December', 'dangi: Day 2 of the 11th month — Dangi 4359',
      'coptic: 1 Kiahk 1743 AM', 'ethiopic: 1 Tahsas 2019 EC',
    ], '10 December 2026 in every calendar');
    t.eq([C.WEEKDAYS[C.weekdayOf(e)], C.jdnOf(e), C.isoWeekOf(e), C.writeGreg(e)], ['Thursday', 2461385, { y: 2026, w: 50, d: 4 }, 'Thursday, 10 December 2026'],
      'its weekday, Julian Day Number 2,461,385 and ISO week 2026-W50-4');
    t.eq(C.nativeDate('hebrew', e), 'ל׳ בכסלו תשפ״ז', 'written in Hebrew: ל׳ בכסלו תשפ״ז');
    t.eq(C.nativeDate('japanese', e), '令和8年12月10日', 'written in Japanese: 令和8年12月10日');
    t.ok(/丙午/.test(C.nativeDate('chinese', e) ?? '') && /冬月初二/.test(C.nativeDate('chinese', e) ?? ''), `written in Chinese: ${C.nativeDate('chinese', e)}`);
    t.eq(C.nativeDate('gregory', e), null, 'the Gregorian has no native form of its own here');
    t.eq([C.nativeDate('islamic-civil', e), C.nativeDate('coptic', e), C.nativeDate('persian', e), C.nativeDate('roc', e), C.nativeDate('ethiopic', e)],
      ['٢٩ جمادى الآخرة ١٤٤٨ هـ', '١ كيهك ١٧٤٣', '۱۹ آذر ۱۴۰۵', '民國115年12月10日', '1 ታኅሣሥ 2019'],
      'the tabular Hijri in Saudi Arabia’s digits like Umm al-Qura’s; the Coptic without ICU’s Latin “AM” in Arabic text; Persian, Minguo, Ethiopic by Intl');
  }

  // ================================================================== Hebrew dates in Hebrew letters, held to ICU's full data (Node's)
  {
    // Chromium's reduced ICU data writes "57870330 12:00 PM" for the date style, so the tab writes them itself
    const he = new Intl.DateTimeFormat('he-u-ca-hebrew', { timeZone: 'UTC', dateStyle: 'long' });
    const icu = (e) => he.format(new Date(e * 86400000 + 43200000));
    if (icu(g(2026, 12, 10)) !== 'ל׳ בכסלו תשפ״ז') t.ok(true, `this Node's ICU writes ${icu(g(2026, 12, 10))}: the comparison needs full ICU data (skipped)`);
    else {
      const days = [];
      for (let e = g(2023, 9, 1); e < g(2029, 10, 1); e++) days.push(e); // every day of 5784 – 5789: leap and common years, Adar I and II
      for (let e = C.MIN_DAY; e <= C.MAX_DAY; e += 37) days.push(e); // across the whole range: other millennia, ICU's thousands
      const bad = days.filter((e) => C.nativeDate('hebrew', e) !== icu(e));
      t.eq(bad.slice(0, 5).map((e) => `${iso(e)}: ${C.nativeDate('hebrew', e)} ≠ ${icu(e)}`), [], `${days.length} days written in Hebrew exactly as ICU's full data writes them`);
    }
    t.eq([1, 9, 10, 15, 16, 19, 20, 30, 80, 99, 100, 115, 116, 180, 400, 500, 740, 780, 787, 900, 999].map(C.gematria),
      ['א׳', 'ט׳', 'י׳', 'ט״ו', 'ט״ז', 'י״ט', 'כ׳', 'ל׳', 'פ׳', 'צ״ט', 'ק׳', 'קט״ו', 'קט״ז', 'ק״ף', 'ת׳', 'ת״ק', 'תש״מ', 'תש״ף', 'תשפ״ז', 'תת״ק', 'תתקצ״ט'],
      'gematria: 15 and 16 as 9 + 6 and 9 + 7, geresh and gershayim, a final pe at the end (ICU’s only final letter)');
    t.eq([298, 304, 344, 698, 704, 744].map(C.gematria), ['רח״צ', 'ד״ש', 'שד״מ', 'תרח״צ', 'תש״ד', 'תשד״מ'], 'numbers that would spell murder, demon or destruction in another order, as ICU writes them');
    {
      // every number 1 – 999 as a year of the sixth millennium, against ICU's own
      const icuYear = (y) => { const d = new Date(Date.UTC(2000, 0, 1, 12)); d.setUTCFullYear(y - 3760, 0, 1); return he.format(d).split(' ').slice(2).join(' '); };
      if (icuYear(5787) === 'תשפ״ז') {
        const bad = []; for (let n = 1; n < 1000; n++) if (C.hebrewYear(5000 + n) !== icuYear(5000 + n)) bad.push(`${n}: ${C.hebrewYear(5000 + n)} ≠ ${icuYear(5000 + n)}`);
        t.eq(bad.slice(0, 5), [], 'every number from 1 to 999 in Hebrew letters as ICU writes it (the years 5001 – 5999)');
      }
    }
    t.eq([4999, 5000, 5001, 5787, 6001, 10000, 13760].map(C.hebrewYear), ['ד׳תתקצ״ט', 'ה׳ אלפים', 'א׳', 'תשפ״ז', 'ו׳א׳', 'י׳ אלפים', 'י״ג׳תש״ס'],
      'Hebrew years as ICU writes them: the sixth millennium without its thousands');
  }

  // ================================================================== Japanese eras, the ranges, the refusals
  {
    const eras = C.japaneseEras();
    t.eq(eras.map((x) => `${x.name} ${x.year} ${iso(x.start)}`), ['Meiji 1868 1873-01-01', 'Taishō 1912 1912-07-30', 'Shōwa 1926 1926-12-25', 'Heisei 1989 1989-01-08', 'Reiwa 2019 2019-05-01'],
      'the Japanese eras from 1873 (Meiji 6) as ICU knows them');
    t.eq([C.dateOf('japanese', g(1872, 12, 31)).out, C.dateOf('roc', g(1911, 12, 31)).out],
      ['Before 1873 Japan kept a lunisolar calendar, which this tab does not convert.', 'Before 1912, when the Minguo years begin.'], 'Japanese before 1873 and Minguo before 1912 are not converted, and said so');
    t.eq(C.japaneseCheck('Heisei', g(2019, 5, 1)), '1 May 2019 is in the Reiwa era (Reiwa 1), not Heisei.', 'a date past its era’s end is said (Heisei 31, 1 May → Reiwa 1)');
    t.eq(C.japaneseCheck('Reiwa', g(2019, 5, 1)), null, 'Reiwa 1, 1 May is in its era');
    t.eq([C.dateOf('islamic-civil', g(622, 7, 15)).out, C.dateOf('indian', g(79, 3, 21)).out, C.dateOf('coptic', g(284, 8, 28)).out],
      ['Before this calendar’s year 1, which begins on 19 July 622 (16 July 622 in the Julian calendar then in use).', 'Before this calendar’s year 1, which begins on 22 March 79 (24 March 79 in the Julian calendar then in use).', 'Before this calendar’s year 1, which begins on 29 August 284.'],
      'a day before a calendar’s year 1 has no date, and the first day is said');
    t.eq([C.dayOf('hebrew', 5785, 13, 1), C.dayOf('hebrew', 5786, 2, 30), C.dayOf('islamic-civil', 0, 1, 1).slice(0, 23), C.dayOf('chinese', 2026, 1, 31)],
      ['That year has 12 months.', 'Cheshvan 5786 has 29 days.', 'There is no year 0 here', '1st month 2026 has 30 days.'], 'dates that do not exist are refused, with the reason');
    t.eq([C.yearRange('hebrew'), C.yearRange('islamic-umalqura'), C.yearRange('chinese')], [[3761, 13760], [1, 9666], [1, 9999]], 'the years each calendar can be given in');
  }

  // ================================================================== the same date in the coming years
  {
    const d = C.dateOf('hebrew', g(2024, 2, 20)); // 11 Adar I 5784 (a leap year)
    const r = C.sameDateYears(d, 4);
    t.eq(r.map((x) => `${x.year} ${iso(x.e)} ${x.note}`), [
      '5785 2025-03-11 5785 is a common year: Adar.', '5786 2026-02-28 5786 is a common year: Adar.', '5787 2027-02-18 ', '5788 2028-03-09 5788 is a common year: Adar.',
    ], 'Hebrew: 11 Adar I comes back as 11 Adar in a common year, 11 Adar I in a leap year (said)');
    const a = C.sameDateYears(C.dateOf('hebrew', g(2026, 3, 3)), 2); // 14 Adar 5786 (common) → Adar II in 5787 (leap)
    t.eq(a.map((x) => `${x.year} ${iso(x.e)} ${x.note}`), ['5787 2027-03-23 5787 is a leap year: Adar II.', '5788 2028-03-12 '], 'Hebrew: 14 Adar of a common year is 14 Adar II in a leap year (Purim), said');
    const c = C.sameDateYears(C.dateOf('chinese', g(2025, 8, 1)), 2); // a day of the leap 6th month of 2025
    t.ok(c[0].note === '2026 has no Leap 6th month: 6th month.' && C.dateOf('chinese', c[0].e).month.name === '6th month', `Chinese: a day of the leap 6th month comes back in the 6th month (${c[0].note})`);
    const i30 = C.sameDateYears(C.dateOf('islamic-civil', C.yearOf('islamic-civil', 1447).months[0].start + 29), 2); // 30 Muharram
    t.ok(i30.every((x) => C.dateOf('islamic-civil', x.e).day === 30) && i30.every((x) => x.note === ''), 'Hijri (tabular): 30 Muharram every year (Muharram always has 30 days)');
    const i2 = C.sameDateYears(C.dateOf('islamic-civil', C.yearOf('islamic-civil', 1447).months[11].start + 29), 3); // 30 Dhu al-Hijjah 1447 (a leap year)
    t.ok(i2.some((x) => /has 29 days: the 29th/.test(x.note)), `Hijri: 30 Dhu al-Hijjah in a year whose last month has 29 days → the 29th, said (${i2.map((x) => x.note).join(' | ')})`);
  }

  // ================================================================== days of note, new years
  {
    const f = (cal, key) => C.feastsOf(cal, key).map((x) => `${x.name} ${iso(x.e)}`);
    t.eq(f('chinese', 2026).slice(0, 2), ['Spring Festival (Chinese New Year) 2026-02-17', 'Lantern Festival 2026-03-03'], 'Chinese New Year 2026 on 17 February, the Lantern Festival on 3 March');
    t.ok(f('chinese', 2026).includes('Mid-Autumn Festival 2026-09-25'), 'the Mid-Autumn Festival 2026 on 25 September');
    t.eq(f('hebrew', 5787).slice(0, 2), ['Rosh Hashanah 2026-09-12', 'Yom Kippur 2026-09-21'], 'Rosh Hashanah 5787 on 12 September 2026, Yom Kippur on 21 September');
    t.ok(f('hebrew', 5787).includes('Purim 2027-03-23') && f('hebrew', 5786).includes('Purim 2026-03-03'), 'Purim: 14 Adar II in a leap year (5787: 23 March 2027), 14 Adar in a common one (5786: 3 March 2026)');
    t.ok(f('persian', 1405)[0] === 'Nowruz (New Year) 2026-03-21', 'Nowruz 1405 on 21 March 2026');
    t.ok(f('julian', 2025)[0] === 'Orthodox Christmas (25 December, Julian) 2026-01-07', 'Orthodox Christmas (25 December 2025, Julian) on 7 January 2026');
    const two = C.newYearsIn('islamic-umalqura', 2008).map((x) => `${x.year} ${iso(x.e)}`);
    t.eq(two, ['1429 2008-01-10', '1430 2008-12-29'], 'two Islamic New Years in 2008 (Umm al-Qura): 10 January and 29 December');
    t.eq(C.newYearsIn('chinese', 2026).map((x) => iso(x.e)), ['2026-02-17'], 'the Chinese New Year of 2026');
  }

  // ================================================================== facts of a year
  {
    const fx = (cal, y, m, d) => C.yearFacts(C.dateOf(cal, g(y, m, d)));
    t.eq(fx('hebrew', 2024, 1, 1), ['A leap year, with Adar I and Adar II — 383 days (deficient).'], 'Hebrew 5784: a leap year of 383 days, deficient');
    t.eq(fx('chinese', 2025, 8, 1), ['乙巳 (yǐ-sì) — the year of the yin Wood Snake, year 42 of the 60-year cycle.', '13 months, 384 days — with a leap 6th month.'], 'Chinese 2025: 乙巳, the Wood Snake, 13 months with a leap 6th');
    t.eq([fx('persian', 2025, 1, 1)[0], fx('gregory', 2024, 6, 1)[0], fx('julian', 2025, 2, 1)[0]], ['A leap year: Esfand has 30 days.', 'A leap year (366 days).', 'A common year (365 days).'], 'leap years said');
  }

  // ================================================================== speed
  {
    C.clearCache();
    const t0 = performance.now();
    for (let y = 1950; y < 2050; y++) C.yearOf('chinese', y);
    const ms = performance.now() - t0;
    t.ok(ms < 2500, `a hundred Chinese years built in ${ms.toFixed(0)} ms (ICU's astronomy is the slowest calendar)`);
  }
};
