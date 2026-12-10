// Calendar Converter (#/calendars, PC + phones; potentials #34): the tab end to end in Chromium — whose ICU data is not Node's
// (Chromium's reduced data writes "57870330 12:00 PM" for a Hebrew date in Hebrew, for one) — every calendar's date for 24 days
// from 1 CE to 9999 held to the Python references (pyluach's Hebrew years, convertdate's tabular Hijri, Coptic and Indian years,
// hijridate's Umm al-Qura, jdatetime's and the equinox's Persian years, the Hong Kong Observatory's Chinese and KASI's Korean
// months, convertdate's Julian days — tests/fixtures/calendars/reference.json, months and days worked out here); the dates in
// their own scripts; a date typed in another calendar (a Hebrew leap month, a Japanese era, a month too short); the day buttons;
// the month (a click, the arrow keys, Page Up / Down, Home / End, the second calendar under each day, days of note); the year
// and the new years; the same date every year; Copy, Copy all, a link that opens the date again; kept while the page is open;
// nothing fetched beyond the tab, nothing sent anywhere; WCAG 2.2 A / AA in both themes; the phone. The engine itself is held to
// the same references over every year in the unit suite (tests/unit/calendars.test.mjs).
import { readFileSync } from 'node:fs';
import { phoneLayout } from './_phone.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const REF = JSON.parse(readFileSync(new URL('../fixtures/calendars/reference.json', import.meta.url), 'utf8'));

// ---------------------------------------------------------------------------------------------- the expected dates, worked out here
const DAY = 86400000;
const dayOfGreg = (y, m, d) => { const t = new Date(Date.UTC(2000, m - 1, d)); t.setUTCFullYear(y, m - 1, d); return Math.round(t / DAY); };
const gregOf = (e) => { const t = new Date(e * DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
const iso = (e) => { const g = gregOf(e); return `${String(g.y).padStart(4, '0')}-${String(g.m).padStart(2, '0')}-${String(g.d).padStart(2, '0')}`; };
const GREG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (e) => WEEKDAYS[(((e + 4) % 7) + 7) % 7];
const writeGreg = (e) => { const g = gregOf(e); return `${weekday(e)}, ${g.d} ${GREG[g.m - 1]} ${g.y}`; };
const ISL = ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhu al-Qadah', 'Dhu al-Hijjah'];
const IND = ['Chaitra', 'Vaisakha', 'Jyaistha', 'Asadha', 'Sravana', 'Bhadra', 'Asvina', 'Kartika', 'Agrahayana', 'Pausa', 'Magha', 'Phalguna'];
const PER = ['Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar', 'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'];
const COP = ['Tout', 'Baba', 'Hator', 'Kiahk', 'Toba', 'Amshir', 'Baramhat', 'Baramouda', 'Bashans', 'Paona', 'Epep', 'Mesra', 'Nasie'];
const ETH = ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'];
const ANIMALS = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
const ord = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const cyc = (y) => { const i = (((y - 4) % 60) + 60) % 60; return { zh: '甲乙丙丁戊己庚辛壬癸'[i % 10] + '子丑寅卯辰巳午未申酉戌亥'[i % 12], animal: ANIMALS[i % 12] }; };

/** a day in a calendar whose years are given by their lengths (in days) and whose months follow from the year: [year, month index, day] */
function walk(first, start, yearLen, monthsOf, e) {
  let y = first, s = start;
  if (e < s) return null;
  for (;;) { const n = yearLen(y); if (n == null) return null; if (e < s + n) break; s += n; y++; }
  let k = e - s, i = 0;
  for (const len of monthsOf(y)) { if (k < len) return [y, i, k + 1]; k -= len; i++; }
  return null;
}
const flag = (r, y) => (y - r.first >= 0 && y - r.first < r.leap.length ? r.leap[y - r.first] === '1' : null);
function hebrew(e) {
  const r = REF.hebrew, len = (y) => r.lengths[y - r.first];
  const at = walk(r.first, r.start, len, (y) => {
    const n = len(y), leap = n > 355, kind = n % 10; // 3 deficient, 4 regular, 5 complete
    return [30, kind === 5 ? 30 : 29, kind === 3 ? 29 : 30, 29, 30, ...(leap ? [30, 29] : [29]), 30, 29, 30, 29, 30, 29];
  }, e);
  if (!at) return null;
  const names = len(at[0]) > 355 ? ['Tishrei', 'Cheshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar I', 'Adar II', 'Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul']
    : ['Tishrei', 'Cheshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul'];
  return `${at[2]} ${names[at[1]]} ${at[0]} AM`;
}
function civil(e) {
  const r = REF['islamic-civil'];
  const at = walk(r.first, r.start, (y) => (flag(r, y) == null ? null : 354 + flag(r, y)), (y) => [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29 + flag(r, y)], e);
  return at && `${at[2]} ${ISL[at[1]]} ${at[0]} AH`;
}
function umalqura(e) {
  const r = REF['islamic-umalqura'], lens = [...r.months].map((c) => ({ 8: 28, 9: 29, 0: 30, 1: 31 })[c]);
  const at = walk(r.first, r.start, (y) => { const i = (y - r.first) * 12; return i + 12 <= lens.length ? lens.slice(i, i + 12).reduce((a, b) => a + b) : null; },
    (y) => lens.slice((y - r.first) * 12, (y - r.first) * 12 + 12), e);
  return at && `${at[2]} ${ISL[at[1]]} ${at[0]} AH`;
}
function persian(e) {
  // jdatetime's 33-year rule to 1276, the equinox at Tehran (convertdate) from 1277: ICU follows both (the unit suite)
  const a = REF.persianAstro, b = REF.persian33, leap = (y) => (y >= a.first ? flag(a, y) : flag(b, y));
  const at = walk(b.first, b.start, (y) => (leap(y) == null ? null : 365 + leap(y)), (y) => [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29 + leap(y)], e);
  return at && `${at[2]} ${PER[at[1]]} ${at[0]} SH`;
}
function indian(e) {
  const r = REF.indian;
  const at = walk(r.first, r.start, (y) => (flag(r, y) == null ? null : 365 + flag(r, y)), (y) => [30 + flag(r, y), 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 30], e);
  return at && `${at[2]} ${IND[at[1]]} ${at[0]} Saka`;
}
function coptic(e, eth) {
  const r = REF.coptic;
  const at = walk(r.first, r.start, (y) => (flag(r, y) == null ? null : 365 + flag(r, y)), (y) => [...Array(12).fill(30), 5 + flag(r, y)], e);
  return at && (eth ? `${at[2]} ${ETH[at[1]]} ${at[0] + 276} EC` : `${at[2]} ${COP[at[1]]} ${at[0]} AM`);
}
function lunar(r, e, dangi) {
  const yearLen = (y) => { const x = r.years[y - r.first]; return x ? [...x[1]].reduce((a, c) => a + (c === '1' ? 30 : 29), 0) : null; };
  const at = walk(r.first, r.start, yearLen, (y) => [...r.years[y - r.first][1]].map((c) => (c === '1' ? 30 : 29)), e);
  if (!at) return null;
  // the leap month follows the month of its number: in a year whose leap month is L, the (L + 1)th month is the leap L
  const L = r.years[at[0] - r.first][0], i = at[1], leap = L > 0 && i === L, n = L > 0 && i >= L ? i : i + 1;
  const c = cyc(at[0]);
  return `Day ${at[2]} of the ${leap ? 'leap ' : ''}${ord(n)} month — ${dangi ? `Dangi ${at[0] + 2333}` : `year of the ${c.animal} (${c.zh})`}`;
}
function julian(e) {
  const c = e + 2440588 + 32082, d = Math.floor((4 * c + 3) / 1461), e2 = c - Math.floor((1461 * d) / 4), m = Math.floor((5 * e2 + 2) / 153);
  const D = e2 - Math.floor((153 * m + 2) / 5) + 1, M = m + 3 - 12 * Math.floor(m / 10), Y = d - 4800 + Math.floor(m / 10);
  return `${D} ${GREG[M - 1]} ${Y}`;
}
const ERAS = [['Reiwa', 2019, dayOfGreg(2019, 5, 1)], ['Heisei', 1989, dayOfGreg(1989, 1, 8)], ['Shōwa', 1926, dayOfGreg(1926, 12, 25)], ['Taishō', 1912, dayOfGreg(1912, 7, 30)], ['Meiji', 1868, dayOfGreg(1873, 1, 1)]];
function expected(e) {
  const g = gregOf(e), era = ERAS.find(([, , s]) => e >= s);
  return {
    gregory: `${g.d} ${GREG[g.m - 1]} ${g.y}`, indian: indian(e), 'islamic-umalqura': umalqura(e), 'islamic-civil': civil(e), hebrew: hebrew(e), persian: persian(e),
    chinese: lunar(REF.chinese, e, false), buddhist: `${g.d} ${GREG[g.m - 1]} ${g.y + 543} BE`, julian: julian(e),
    japanese: era ? `${era[0]} ${g.y - era[1] + 1}, ${g.d} ${GREG[g.m - 1]}` : null, roc: g.y >= 1912 ? `Minguo ${g.y - 1911}, ${g.d} ${GREG[g.m - 1]}` : null,
    dangi: lunar(REF.dangi, e, true), coptic: coptic(e, false), ethiopic: coptic(e, true),
  };
}
// 24 days from 1 CE to 9999: today's neighbours, the years where ICU is wrong (Chinese New Year 1954 and 2027, Korea 2017), leap
// months (Adar I and II, a Chinese leap month), the tables' first and last days, Umm al-Qura's 28- and 31-day months, the calendar's
// epochs, the Gregorian reform, the range's ends
const DAYS = [
  [2026, 12, 10], [2027, 2, 6], [2027, 2, 5], [1954, 2, 3], [2017, 2, 26], [2017, 2, 25], [2024, 3, 11], [2027, 3, 23], [2025, 7, 25], [2023, 3, 22],
  [1901, 2, 19], [1901, 2, 18], [2048, 12, 31], [1924, 8, 1], [1926, 12, 25], [2077, 10, 1], [1582, 10, 15], [1582, 10, 4], [622, 7, 19], [79, 3, 22],
  [284, 8, 29], [1, 1, 1], [9999, 12, 31], [2100, 1, 1],
].map(([y, m, d]) => dayOfGreg(y, m, d));
// the Julian days of convertdate's reference (five of its 2,000)
const JULIAN = REF.julian.filter((_, i) => i % 400 === 7);

export default async ({ base, page: newPage, ok, devices, info }) => {
  const page = await newPage({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1280, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  const big = (cal) => page.locator(`.cc-row[data-cal="${cal}"] .cc-big`).first();
  // textContent: the rows of "More calendars" are in a closed <details>, whose text Chromium's innerText gives as ""
  const rowText = (cal) => page.locator(`.cc-row[data-cal="${cal}"]`).first().textContent();
  const open = async (e, cal) => {
    await page.goto(`${base}#/calendars?date=${iso(e)}${cal ? `&cal=${cal}` : ''}`);
    const g = gregOf(e);
    await page.waitForFunction((t) => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === t, `${g.d} ${GREG[g.m - 1]} ${g.y}`, { timeout: 30000 });
  };

  // ---- opens on today, nothing fetched but the tab
  await page.goto(base + '#/calendars');
  await big('gregory').waitFor({ timeout: 30000 });
  const today = await page.evaluate(() => { const n = new Date(); return [n.getFullYear(), n.getMonth() + 1, n.getDate()]; });
  const te = dayOfGreg(...today);
  ok((await big('gregory').textContent()) === `${today[2]} ${GREG[today[1] - 1]} ${today[0]}` && /Today/.test(await page.locator('.cc-headline').innerText()),
    `opens on today, the browser's own date (${iso(te)}), marked Today`);
  await page.waitForTimeout(300);
  const files = asked.filter((u) => /\/assets\//.test(u)).map((u) => u.split('/').pop().replace(/-[\w-]{8}\./, '.'));
  ok(!asked.some((u) => /\.wasm|vendor\/|models\/|data\//.test(u)), `nothing but code fetched as it opens — no engine, model or data (${files.join(', ')})`);

  // ---- every calendar for 24 days, held to the references
  const misses = [];
  let checked = 0;
  for (const e of DAYS) {
    await open(e);
    const want = expected(e);
    for (const [cal, w] of Object.entries(want)) {
      if (w == null) continue; // outside the reference's years (the unit suite says what the browser gives there)
      const got = (await page.locator(`.cc-row[data-cal="${cal}"] .cc-big`).count()) ? await big(cal).textContent() : (await rowText(cal)).replace(/\s+/g, ' ');
      checked++;
      if (got !== w) misses.push(`${iso(e)} ${cal}: ${got} ≠ ${w}`);
    }
  }
  ok(!misses.length, `${checked} dates of ${DAYS.length} days in 14 calendars as the references give them ${misses.slice(0, 4).join(' | ')}`);
  for (const [e, y, m, d] of JULIAN) { await open(e); ok((await big('julian').textContent()) === `${d} ${GREG[m - 1]} ${y}`, `${iso(e)} in the Julian calendar: ${d} ${GREG[m - 1]} ${y} (convertdate)`); }

  // what the tab says where a calendar has no date
  await open(dayOfGreg(1, 1, 1));
  ok(/Before this calendar’s year 1, which begins on 19 July 622 \(16 July 622 in the Julian calendar then in use\)\./.test(await rowText('islamic-civil')),
    `1 January 1 CE: before the Hijri year 1 — ${(await rowText('islamic-civil')).split('\n').pop()}`);
  ok(/Before 1873 Japan kept a lunisolar calendar/.test(await rowText('japanese')) && /Before 1912, when the Minguo years begin\./.test(await rowText('roc')), 'before 1873 no Japanese date, before 1912 no Minguo one — said');
  ok((await big('hebrew').textContent()) === '18 Tevet 3761 AM' && (await big('julian').textContent()) === '3 January 1', 'the Hebrew date of 1 CE (18 Tevet 3761, as ICU and pyluach have it) and the Julian (3 January 1)');

  // ---- 10 December 2026: the notes and the dates in their own scripts
  await open(dayOfGreg(2026, 12, 10));
  const natives = {};
  for (const el of await page.locator('.cc-row').all()) {
    const cal = await el.getAttribute('data-cal'), n = el.locator('.cc-native');
    if (await n.count()) natives[cal] = [await n.textContent(), await n.getAttribute('lang'), await n.getAttribute('dir')];
  }
  ok(JSON.stringify(natives) === JSON.stringify({
    'islamic-umalqura': ['١ رجب ١٤٤٨ هـ', 'ar', 'rtl'], 'islamic-civil': ['٢٩ جمادى الآخرة ١٤٤٨ هـ', 'ar', 'rtl'], hebrew: ['ל׳ בכסלו תשפ״ז', 'he', 'rtl'], persian: ['۱۹ آذر ۱۴۰۵', 'fa', 'rtl'],
    chinese: ['丙午年冬月初二', 'zh-Hans', 'ltr'], buddhist: ['10 ธันวาคม 2569', 'th', 'ltr'], japanese: ['令和8年12月10日', 'ja', 'ltr'], roc: ['民國115年12月10日', 'zh-Hant', 'ltr'],
    dangi: ['병오년 11월 2일', 'ko', 'ltr'], coptic: ['١ كيهك ١٧٤٣', 'ar', 'rtl'], ethiopic: ['1 ታኅሣሥ 2019', 'am', 'ltr'],
  }), `each date in its own script, language and direction: ${Object.values(natives).map((x) => x[0]).join(' · ')}`);
  ok(/begins at sunset the evening before, on Wednesday, 9 December 2026/.test(await rowText('hebrew')) && /Saudi Arabia’s date/.test(await rowText('islamic-umalqura')),
    'the Hebrew and Hijri days begin at sunset the evening before; Umm al-Qura is Saudi Arabia’s, the sighting elsewhere often a day later');
  ok(/13 days behind the Gregorian\./.test(await rowText('julian')) && /丙午 \(bǐng-wǔ\) — the year of the yang Fire Horse, year 43 of the 60-year cycle/.test(await rowText('chinese')),
    'the Julian 13 days behind; the Chinese year: 丙午, the yang Fire Horse, 43rd of the cycle');
  await page.getByText('More calendars and day counts').click();
  ok(/Julian Day Number 2,461,385 .*Modified Julian Date 61,384\./s.test(await rowText('counts')) && /ISO week 2026-W50-4/.test(await rowText('counts')) && /Day 344 of the 365 days of 2026/.test(await rowText('counts')),
    'day counts: JDN 2,461,385, MJD 61,384, ISO 2026-W50-4, day 344 of 365');
  await page.goto(`${base}#/calendars?date=1954-02-03`);
  await page.waitForFunction(() => document.querySelector('.cc-row[data-cal="chinese"] .cc-big')?.textContent?.startsWith('Day 1 of the 1st month'), null, { timeout: 30000 });
  ok(/Spring Festival \(Chinese New Year\) \(Chinese\)/.test(await page.locator('.cc-headline').innerText()), 'Chinese New Year 1954 on 3 February, a day of note in the headline (the Hong Kong Observatory; ICU says the 4th)');

  // ---- a date typed in another calendar
  await open(dayOfGreg(2026, 12, 10));
  const calSel = page.getByLabel('Calendar', { exact: true }), yearInp = page.getByLabel('Year', { exact: true }), monthSel = page.getByLabel('Month', { exact: true }), daySel = page.getByLabel('Day', { exact: true });
  const status = () => page.locator('.cc-status').textContent();
  await calSel.selectOption('hebrew');
  ok((await yearInp.inputValue()) === '5787' && (await monthSel.locator('option:checked').textContent()) === 'Kislev' && (await daySel.inputValue()) === '30', 'the Hebrew calendar chosen: the fields show 30 Kislev 5787');
  const opts = await monthSel.locator('option').allTextContents();
  ok(opts.includes('Adar I') && opts.includes('Adar II') && opts.length === 13, `5787 is a leap year: 13 months, Adar I and Adar II (${opts.join(', ')})`);
  await monthSel.selectOption({ label: 'Adar II' }); await daySel.selectOption('14');
  await page.waitForFunction(() => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '23 March 2027');
  ok(/Purim \(Hebrew\)/.test(await page.locator('.cc-headline').innerText()), '14 Adar II 5787 → Tuesday, 23 March 2027: Purim, a day of note');
  await yearInp.fill('5788'); await yearInp.press('Enter');
  await page.waitForFunction(() => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '12 March 2028');
  ok((await monthSel.locator('option:checked').textContent()) === 'Adar' && /5788 is a common year: Adar\./.test(await status()), `the next year is common: Adar II becomes Adar, 14 Adar 5788 = 12 March 2028 — “${await status()}”`);
  // a month too short for the day: find a year whose Cheshvan has 29 days
  const short = (() => { for (let y = 5786; y < 5800; y++) { const n = REF.hebrew.lengths[y - REF.hebrew.first]; if (n % 10 !== 5) return y; } })();
  await yearInp.fill('5787'); await yearInp.press('Enter');
  await monthSel.selectOption({ label: 'Cheshvan' }); await daySel.selectOption('1');
  const long = (() => { for (let y = 5786; y < 5800; y++) if (REF.hebrew.lengths[y - REF.hebrew.first] % 10 === 5) return y; })();
  await yearInp.fill(String(long)); await yearInp.press('Enter');
  await daySel.selectOption('30');
  await yearInp.fill(String(short)); await yearInp.press('Enter');
  await page.waitForFunction(() => /has 29 days/.test(document.querySelector('.cc-status')?.textContent ?? ''));
  ok((await daySel.inputValue()) === '29' && (await big('hebrew').textContent()) === `29 Cheshvan ${short} AM`, `30 Cheshvan ${long} → ${short}: “${await status()}” — the 29th`);
  // a Japanese era
  await calSel.selectOption('japanese');
  await page.getByLabel('Era', { exact: true }).selectOption('Heisei');
  await yearInp.fill('31'); await yearInp.press('Enter');
  await monthSel.selectOption({ label: 'May' }); await daySel.selectOption('1');
  await page.waitForFunction(() => /Reiwa era/.test(document.querySelector('.cc-status')?.textContent ?? ''));
  ok((await status()) === '1 May 2019 is in the Reiwa era (Reiwa 1), not Heisei.' && (await big('gregory').textContent()) === '1 May 2019', `Heisei 31, 1 May → 1 May 2019, said to be Reiwa 1: “${await status()}”`);
  await yearInp.fill('1'); await yearInp.press('Enter');
  await page.waitForFunction(() => /Japan’s Gregorian dates begin in 1873/.test(document.querySelector('.cc-status')?.textContent ?? '') || document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '1 May 1989');
  info(`Heisei 1, 1 May: ${await big('gregory').textContent()} — ${await status()}`);
  await calSel.selectOption('persian');
  await yearInp.fill('99999'); await yearInp.press('Enter');
  ok(/There is no year 99999 here: this calendar’s years run from \d+ to \d+/.test(await status()), `a year out of range is said: “${await status()}”`);

  // ---- the day buttons
  await open(dayOfGreg(2026, 12, 31));
  await page.getByRole('button', { name: 'Day after', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '1 January 2027');
  await page.getByRole('button', { name: 'Day before', exact: true }).click();
  await page.getByRole('button', { name: 'Day before', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '30 December 2026');
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await page.waitForFunction((t) => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === t, `${today[2]} ${GREG[today[1] - 1]} ${today[0]}`);
  ok(true, 'Day after, Day before (twice) and Today move the date: 31 Dec 2026 → 1 Jan 2027 → 30 Dec 2026 → today');

  // ---- the month: a grid of buttons, the second calendar under each day, the keys, days of note
  await open(dayOfGreg(2026, 12, 10), 'islamic-umalqura');
  ok((await page.locator('.cc-mtitle').textContent()) === 'Rajab 1448 AH', `the month of the calendar chosen: ${await page.locator('.cc-mtitle').textContent()}`);
  const days = page.locator('.cc-day');
  const rajab = { 8: 28, 9: 29, 0: 30, 1: 31 }[REF['islamic-umalqura'].months[(1448 - 1343) * 12 + 6]];
  ok((await days.count()) === rajab && (await page.locator('.cc-day.is-sel .cc-dnum').textContent()) === '1', `Rajab 1448 has ${rajab} days in Saudi Arabia’s tables; the 1st is chosen`);
  ok((await page.locator('.cc-day.is-sel .cc-dunder').textContent()) === '10 Dec' && (await days.nth(1).locator('.cc-dunder').textContent()) === '11', 'under each day its Gregorian date (10 Dec, 11 …)');
  await days.nth(26).click();
  await page.waitForFunction(() => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '5 January 2027');
  ok(await days.nth(26).evaluate((b) => b === document.activeElement && b.getAttribute('aria-pressed') === 'true'), 'a click on the 27th chooses it (5 January 2027) and keeps the focus there');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '13 January 2027');
  const shaban = await page.locator('.cc-mtitle').textContent(), d13 = await page.locator('.cc-day.is-sel .cc-dnum').textContent();
  await page.keyboard.press('PageDown');
  await page.waitForFunction(() => document.querySelector('.cc-mtitle')?.textContent === 'Ramadan 1448 AH');
  ok(shaban === 'Shaban 1448 AH' && await page.evaluate(() => document.activeElement?.classList.contains('is-sel')) && (await page.locator('.cc-day.is-sel .cc-dnum').textContent()) === d13,
    `→ and ↓ move a day and a week, over the month's end (13 Jan 2027, ${d13} Shaban); Page Down the next month (Ramadan, its ${d13}th), the focus on the day`);
  await page.keyboard.press('Home');
  await page.waitForFunction(() => document.querySelector('.cc-day.is-sel .cc-dnum')?.textContent === '1');
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.querySelector('.cc-day.is-sel')?.closest('tbody')?.querySelectorAll('.cc-day').length === Number(document.querySelector('.cc-day.is-sel .cc-dnum')?.textContent));
  ok(true, 'Home and End: the month’s first and last day');
  await page.getByLabel('Under each day', { exact: true }).selectOption('hebrew');
  const first = page.locator('.cc-day').first(), x1 = Number(await first.getAttribute('data-day')), h1 = hebrew(x1).split(' ');
  ok((await first.locator('.cc-dunder').textContent()) === `${h1[0]} ${h1.slice(1, -2).join(' ')}` && (await page.locator('.cc-day').nth(1).locator('.cc-dunder').textContent()) === hebrew(x1 + 1).split(' ')[0],
    `the Hebrew date under each day instead (${await first.locator('.cc-dunder').textContent()}, as pyluach's years give it)`);
  let eid = dayOfGreg(2027, 2, 20); while (umalqura(eid) !== '1 Shawwal 1448 AH') eid++;
  await open(eid, 'islamic-umalqura');
  const feast = page.locator('.cc-day.has-feast').first();
  ok((await feast.getAttribute('title')) === 'Eid al-Fitr' && /Eid al-Fitr/.test(await feast.getAttribute('aria-label')) && Number(await feast.getAttribute('data-day')) === eid,
    `Shawwal 1448: Eid al-Fitr marked on its day, ${writeGreg(eid)} — ${await feast.getAttribute('aria-label')}`);

  // ---- the year, the new years, the same date every year
  await open(dayOfGreg(2026, 12, 10));
  const yt = await page.locator('.cc-year').innerText();
  ok(/Chinese New Year — 丙午, the year of the Horse — Tuesday, 17 February 2026/.test(yt) && /Rosh Hashanah \(Jewish New Year\) — 1 Tishrei 5787 AM — Saturday, 12 September 2026 \(from sunset the evening before\)/.test(yt)
    && /Nowruz \(Persian New Year\) — 1 Farvardin 1405 SH — Saturday, 21 March 2026/.test(yt), 'new years in 2026: the Chinese on 17 February, Nowruz on 21 March, Rosh Hashanah on 12 September (from sunset)');
  await page.getByRole('button', { name: 'Next year', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '10 December 2027');
  await calSel.selectOption('hebrew');
  await page.getByRole('button', { name: 'Previous year', exact: true }).click();
  const prevYear = hebrew(dayOfGreg(2027, 12, 10)).replace('5788', '5787');
  await page.waitForFunction((t) => document.querySelector('.cc-row[data-cal="hebrew"] .cc-big')?.textContent === t, prevYear);
  ok(true, `Next year (Gregorian: 10 December 2027) and Previous year (Hebrew): ${prevYear}`);
  await open(dayOfGreg(2027, 2, 6));
  await page.getByLabel('By the calendar', { exact: true }).selectOption('chinese');
  const rows = page.locator('.cc-every tbody tr');
  ok((await rows.count()) === 10, '10 coming years of 1st month, day 1 (Chinese)');
  const want = []; for (let y = 2028; y <= 2037; y++) for (let e = dayOfGreg(y, 1, 15); e < dayOfGreg(y, 3, 1); e++) if (lunar(REF.chinese, e, false)?.startsWith('Day 1 of the 1st month')) { want.push(writeGreg(e)); break; }
  const got = await rows.locator('td:nth-child(2)').allTextContents();
  ok(JSON.stringify(got) === JSON.stringify(want), `Chinese New Year 2028 – 2037 as the Hong Kong Observatory has them: ${got.slice(0, 3).join(', ')} …`);
  await page.getByRole('button', { name: 'Show 10 more', exact: true }).click();
  ok((await rows.count()) === 20, 'Show 10 more: 20 years');
  await page.getByRole('button', { name: 'Copy the list', exact: true }).click();
  const list = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  ok(list.split('\n').length === 21 && list.startsWith('Day 1 of the 1st month — year of the Goat (丁未), Chinese (lunar) calendar'), `Copy the list: the date, then a line a year (${list.split('\n')[1]})`);

  // ---- Copy, Copy all, a link
  await open(dayOfGreg(2026, 12, 10));
  await page.getByRole('button', { name: 'Copy the Hebrew date', exact: true }).click();
  ok((await page.evaluate(() => navigator.clipboard.readText())) === '30 Kislev 5787 AM', 'Copy beside a date copies it');
  await page.getByRole('button', { name: 'Copy all', exact: true }).click();
  const all = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'); // Windows' clipboard keeps CRLF
  ok(all.startsWith('Thursday, 10 December 2026\nGregorian: 10 December 2026\n') && /Hebrew: 30 Kislev 5787 AM \(from sunset on Wednesday, 9 December 2026\)/.test(all) && /Julian Day Number: 2,461,385/.test(all), 'Copy all: every calendar a line, the sunset said, the day counts');
  await calSel.selectOption('persian');
  await page.getByRole('button', { name: 'Copy a link to this date', exact: true }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  ok(link.endsWith('#/calendars?date=2026-12-10&cal=persian'), `a link to the date and the calendar: …${link.slice(-40)}`);
  const again = await newPage({ viewport: { width: 1280, height: 900 } });
  await again.goto(link.replace(/^.*#/, base + '#'));
  await again.waitForFunction(() => document.querySelector('.cc-row[data-cal="gregory"] .cc-big')?.textContent === '10 December 2026', null, { timeout: 30000 });
  ok((await again.getByLabel('Calendar', { exact: true }).inputValue()) === 'persian' && (await again.getByLabel('Year', { exact: true }).inputValue()) === '1405', 'the link opens the date in another page, in the Persian calendar (1405)');
  await again.close();

  ok(!asked.some((u) => /\.wasm/.test(u)), 'no WebAssembly fetched: the browser’s own calendars and the tables in the tab');

  // ---- kept while the page is open
  await page.goto(base + '#/dates'); await page.locator('.tool-body .card').first().waitFor();
  await page.goto(base + '#/calendars'); await big('gregory').waitFor();
  ok((await big('gregory').textContent()) === '10 December 2026' && (await calSel.inputValue()) === 'persian', 'the date and the calendar kept while the page is open (another tab and back)');

  // ---- nothing sent anywhere
  const hosts = new Set(asked.map((u) => new URL(u).host));
  ok([...hosts].every((hh) => hh === new URL(base).host), `nothing sent anywhere: every request to this site (${[...hosts].join(', ')})`);
  ok(!page.errors.length, `no page errors ${page.errors.slice(0, 3).join(' | ')}`);

  // ---- WCAG 2.2 A / AA, light and dark
  const ax = await newPage({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  for (const scheme of ['light', 'dark']) {
    await ax.emulateMedia({ colorScheme: scheme });
    await ax.goto('about:blank'); await ax.goto(base + '#/calendars?date=2027-03-10&cal=islamic-umalqura');
    await ax.locator('.cc-day').first().waitFor({ timeout: 30000 });
    await ax.getByText('More calendars and day counts').click(); await ax.getByText('About the calendars').click();
    if (!(await ax.evaluate(() => !!window.axe))) await ax.addScriptTag({ content: AXE });
    const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!v.length, `${scheme} theme: no WCAG 2.2 A / AA violation ${v.join(' | ')}`);
  }

  // ---- the phone
  const ph = await phoneLayout({ base, page: newPage, devices, ok }, 'calendars', { ready: '.cc-row', buttons: ['Day before', 'Today', 'Day after'] });
  const bar = await ph.locator('.cc-nav').evaluate((el) => getComputedStyle(el).position);
  ok(bar === 'fixed', 'phone: Day before, Today and Day after in the bar at the foot');
  const small = await ph.locator('.cc-day, .cc-mnav button, .cc-row button').evaluateAll((els) => els.filter((e) => e.getClientRects().length && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)).map((e) => e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20)));
  ok(!small.length, `phone: every day of the month and every button at least 44 × 44 px (${small.slice(0, 4).join(', ')})`);
  info('the engine is held to the references over every year in tests/unit/calendars.test.mjs');
};
