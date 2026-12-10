// DIGIPIN & Plus Codes (#/digipin, PC + phones; potentials #31): the tab end to end — nothing fetched until a place is given;
// every example read as what it is, each answer held to independent readers (India Post's own digipin.js run here; a Plus Code
// decoder written in this file: the code shown must hold the point shown); a short code beside a town; your location (and a
// short code made whole from it; refusals in words); several lines → a table and a CSV file; the QR code read back by zbar; the
// map links; Copy, Copy all and a link that opens the place again; the text kept while the page is open, your location not;
// nothing sent anywhere; WCAG 2.2 A / AA in both themes; the phone. The engine itself is held to Google's test data, Google's
// Python and India Post's code in the unit suite (tests/unit/digipin.test.mjs).
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { phoneLayout } from './_phone.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

// India Post's own encoder and decoder (CommonJS, run as it is)
const ip = { exports: {} };
new Function('module', 'exports', readFileSync(fileURLToPath(new URL('../fixtures/digipin/digipin.js', import.meta.url)), 'utf8'))(ip, ip.exports);
const { getDigiPin, getLatLngFromDigiPin } = ip.exports;
// a Plus Code's cell, worked out here from the specification (pairs of 20°, 1°, 0.05° …; then a 5 × 4 grid a digit)
const A = '23456789CFGHJMPQRVWX';
function olcBox(code) {
  const d = code.replace('+', '').replace(/0+$/, '');
  let lat = -90, lon = -180, res = 20;
  const pairs = Math.min(10, d.length);
  for (let i = 0; i < pairs; i += 2) { lat += A.indexOf(d[i]) * res; lon += A.indexOf(d[i + 1]) * res; if (i + 2 < pairs) res /= 20; }
  let h = res, w = res;
  for (let i = 10; i < d.length; i++) { h /= 5; w /= 4; const k = A.indexOf(d[i]); lat += Math.floor(k / 4) * h; lon += (k % 4) * w; }
  return { south: lat, west: lon, north: lat + h, east: lon + w };
}
const holds = (code, lat, lon) => { const b = olcBox(code); return lat >= b.south - 1e-9 && lat <= b.north + 1e-9 && lon >= b.west - 1e-9 && lon <= b.east + 1e-9; };
const HERE = { latitude: 13.11179621, longitude: 80.20264269, accuracy: 8 };

export default async ({ base, page: newPage, ok, download, devices, info }) => {
  const page = await newPage({ permissions: ['clipboard-read', 'clipboard-write', 'geolocation'], geolocation: HERE, viewport: { width: 1280, height: 900 } });
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.goto(base + '#/digipin');
  const box = page.getByLabel('A DIGIPIN, a Plus Code, coordinates or a map link');
  await box.waitFor();
  await page.waitForTimeout(400);
  ok(!asked.some((u) => /geo-[^/]*\.wasm|plusplaces/.test(u)), 'nothing of the engine or the towns fetched as the tab opens');
  const settle = async (text) => page.waitForFunction((t) => document.querySelector('.dp-out')?.dataset.for === t, text, { timeout: 30000 });
  const type = async (text) => { await box.fill(text); await settle(text); };
  const val = (kind) => page.locator(`.dp-code[data-kind="${kind}"] .dp-big`).first().getAttribute('data-value');
  const shown = async () => ({ digipin: await page.locator('.dp-code[data-kind="digipin"] .dp-big').count() ? await val('digipin') : null, plus: await val('plus'), coords: await val('coords') });
  const short = async () => { await page.locator('[data-short]').first().waitFor({ timeout: 30000 }); return page.locator('[data-short]').first().getAttribute('data-short'); };

  // ---- every example
  await page.getByRole('button', { name: 'A DIGIPIN', exact: true }).click(); await settle('4T396F42L7');
  let s = await shown(), want = getLatLngFromDigiPin('4T396F42L7');
  ok(s.digipin === '4T396F42L7' && s.coords === `${want.latitude}, ${want.longitude}`, `a DIGIPIN: its square's middle as India Post's own code gives it (${s.coords})`);
  const [la, lo] = s.coords.split(', ').map(Number);
  ok(holds(s.plus, la, lo) && s.plus.length === 11, `… its Plus Code ${s.plus} holds that point (a decoder written in the test)`);
  ok(asked.filter((u) => /geo-[^/]*\.wasm/.test(u)).length === 1, 'the engine fetched once, with the first place');
  ok(/Read as a DIGIPIN/.test(await page.locator('.dp-read').innerText()) && /a square of about 3\.8 m × 3\.7 m/.test(await page.locator('.dp-code[data-kind="digipin"]').innerText()), 'read as a DIGIPIN; its square about 3.8 m × 3.7 m');
  const sh = await short();
  ok(sh === `${s.plus.slice(4)} Chennai`, `the short form beside the city the point lies in: ${sh}`);
  ok(asked.filter((u) => /plusplaces/.test(u)).length === 1, 'the towns fetched once, for the short form');
  // how the DIGIPIN narrows it down
  await page.getByText('How the DIGIPIN narrows it down').click();
  const rows = await page.locator('.dp-levels tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent)));
  ok(rows.length === 10 && rows[0][0] === '4' && rows[9][0] === '4T396F42L7' && /km/.test(rows[0][1]) && /3\.8 m/.test(rows[9][1]), `ten characters, ten squares: ${rows[0].join(' — ')} … ${rows[9].join(' — ')}`);

  await page.getByRole('button', { name: 'A Plus Code', exact: true }).click(); await settle('7JWVJ675+HJ');
  s = await shown();
  const [pla, plo] = s.coords.split(', ').map(Number);
  ok(s.plus === '7JWVJ675+HJ' && holds('7JWVJ675+HJ', pla, plo) && s.digipin === getDigiPin(pla, plo), `a Plus Code: the middle of its cell (${s.coords}) and its DIGIPIN ${s.digipin} as India Post's code gives it`);
  ok(/7JWVJ675\+HJ\w/.test(await page.locator('[data-more]').getAttribute('data-more')) && holds(await page.locator('[data-more]').getAttribute('data-more'), pla, plo), 'a more exact code (11 digits) of the same point');

  await page.getByRole('button', { name: 'A short Plus Code', exact: true }).click(); await settle('J675+HJ New Delhi');
  s = await shown();
  ok(s.plus === '7JWVJ675+HJ' && /beside New Delhi: the whole code is 7JWVJ675\+HJ/.test(await page.locator('.dp-read').innerText()), 'a short code beside New Delhi → 7JWVJ675+HJ');
  ok((await short()) === 'J675+HJ New Delhi', 'its short form keeps the town typed');

  await page.getByRole('button', { name: 'Coordinates', exact: true }).click(); await settle('19.0760, 72.8777');
  s = await shown();
  ok(s.coords === '19.076000, 72.877700' && s.digipin === getDigiPin(19.076, 72.8777) && holds(s.plus, 19.076, 72.8777), `coordinates: DIGIPIN ${s.digipin} (India Post's code agrees), Plus Code ${s.plus} holds the point`);

  await page.getByRole('button', { name: 'Degrees', exact: true }).click(); await settle('28° 36′ 50″ N, 77° 12′ 32″ E');
  s = await shown();
  ok(s.coords === '28.613889, 77.208889' && s.digipin === getDigiPin(28 + 36 / 60 + 50 / 3600, 77 + 12 / 60 + 32 / 3600), `degrees, minutes and seconds: ${s.coords}, ${s.digipin}`);

  await page.getByRole('button', { name: 'A Google Maps link', exact: true }).click();
  await page.waitForFunction(() => /maps\.google|google\.com\/maps/.test(document.querySelector('.dp-out')?.dataset.for ?? ''), null, { timeout: 30000 });
  s = await shown();
  ok(s.coords === '18.921984, 72.834654' && s.digipin === getDigiPin(18.9219841, 72.8346543) && /the place it shows/.test(await page.locator('.dp-place').innerText()), `a Google Maps link: the place's own point (!3d…!4d…), not the map's middle — ${s.coords}`);

  // ---- the links that open it in a map
  await type('28.6139, 77.2090');
  const hrefs = await page.locator('.dp-links a').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')]));
  const g = hrefs.find((x) => x[0] === 'Google Maps'), o = hrefs.find((x) => x[0] === 'OpenStreetMap'), ap = hrefs.find((x) => x[0] === 'Apple Maps'), pc = hrefs.find((x) => x[0] === 'plus.codes');
  ok(g?.[1] === 'https://www.google.com/maps/search/?api=1&query=28.613900%2C77.209000' && o?.[1] === 'https://www.openstreetmap.org/?mlat=28.613900&mlon=77.209000#map=18/28.613900/77.209000'
    && /^https:\/\/maps\.apple\.com\/\?ll=28\.613900,77\.209000&q=/.test(ap?.[1] ?? '') && pc?.[1] === `https://plus.codes/${await val('plus')}` && hrefs.filter((x) => x[2] === '_blank').every((x) => /noopener/.test(x[3])),
    `links to Google Maps, OpenStreetMap, Apple Maps and plus.codes, opened in a new tab without the page (${hrefs.length})`);

  // ---- Copy, Copy all, the QR code
  await page.getByRole('button', { name: 'Copy the DIGIPIN' }).click();
  const dp = await val('digipin');
  ok((await page.evaluate(() => navigator.clipboard.readText())) === dp, `Copy gives the DIGIPIN (${dp})`);
  await page.getByRole('button', { name: 'Copy all', exact: true }).click();
  const all = await page.evaluate(() => navigator.clipboard.readText());
  ok(all.includes(`DIGIPIN: ${dp}`) && all.includes(`Plus Code: ${await val('plus')}`) && all.includes('Coordinates: 28.613900, 77.209000') && all.includes('https://www.google.com/maps/search/?api=1&query=28.613900%2C77.209000'), 'Copy all: the DIGIPIN, the Plus Code (with its short form), the coordinates and a map link');
  await page.locator('.dp-qr-img[data-text]').waitFor({ timeout: 30000 });
  ok((await page.locator('.dp-qr-img').getAttribute('data-text')) === 'https://www.google.com/maps/search/?api=1&query=28.613900%2C77.209000', 'the QR code holds a map link at first');
  const qrSel = page.getByLabel('What the QR code holds');
  await qrSel.selectOption('digipin');
  await page.waitForFunction((d) => document.querySelector('.dp-qr-img')?.dataset.text === d, dp);
  const png = await download(page, () => page.getByRole('button', { name: 'Save QR (PNG)' }).click());
  if (spawnSync('zbarimg', ['--version'], { encoding: 'utf8' }).status !== 0) ok(/digipin-.+-qr\.png$/.test(png) && readFileSync(png).subarray(1, 4).toString() === 'PNG', 'Save QR: a PNG (zbarimg is not installed — its code not read back)');
  else {
    let read = '';
    try { read = execFileSync('zbarimg', ['--raw', '-q', png], { encoding: 'utf8' }).trim(); } catch (e) { read = `zbarimg: ${e.message.split('\n')[0]}`; }
    ok(read === dp && /digipin-.+-qr\.png$/.test(png), `Save QR: a PNG whose code zbar reads as the DIGIPIN (${read})`);
  }
  await qrSel.selectOption('geo');
  await page.waitForFunction(() => document.querySelector('.dp-qr-img')?.dataset.text === 'geo:28.613900,77.209000');
  ok(true, 'the QR code can hold a geo: link');
  await qrSel.selectOption('link');

  // a link to the place opens it again
  await page.getByRole('button', { name: 'Copy a link to this place' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  ok(link === `${base.replace(/\/$/, '')}/#/digipin?q=${dp}` || link.endsWith(`#/digipin?q=${dp}`), `Copy a link to this place: …#/digipin?q=${dp}`);
  const again = await newPage();
  await again.goto(link);
  await again.waitForFunction((d) => document.querySelector('.dp-code[data-kind="digipin"] .dp-big')?.dataset.value === d, dp, { timeout: 30000 });
  ok(true, 'the link opens the tab on that place');

  // ---- what is no place, in words
  for (const [text, part] of [['4T396F42L0', 'is not a DIGIPIN character'], ['https://maps.app.goo.gl/abc123', 'This is a short link'], ['J675+HJ', 'Type the town after it'], ['J675+HJ Xyzzyville', 'is not a town this tab knows'], ['95, 200', 'are not a latitude and a longitude']]) {
    await type(text);
    const t = await page.locator('.dp-place').innerText();
    ok((await page.locator('.dp-place[data-problem]').count()) === 1 && t.includes(part), `“${text}”: ${t.split('\n')[0].slice(0, 110)}`);
  }

  // ---- your location
  await type('');
  await page.getByRole('button', { name: 'Use my location', exact: true }).click();
  await page.waitForFunction(() => /^\d+\.\d{6}, \d+\.\d{6}$/.test(document.querySelector('.dp-out')?.dataset.for ?? ''), null, { timeout: 30000 });
  const mine = await box.inputValue(), [ml, mo] = mine.split(', ').map(Number);
  s = await shown();
  ok(mine === '13.111796, 80.202643' && s.digipin === getDigiPin(ml, mo), `Use my location: the box gets your coordinates (${mine}), the DIGIPIN as India Post's code makes it (${s.digipin})`);
  const placeText = await page.locator('.dp-place').innerText();
  ok(/Your location, as the device measured it: within about 8\.0 m/.test(placeText) && /This is where you are/.test(placeText), 'the result says it is your location and how closely the device measured it');
  await type('4T396F42L7');
  ok(/from your location, to the/.test(await page.locator('.dp-from').innerText()), `another place: how far from you and which way (${await page.locator('.dp-from').innerText()})`);
  await type('4663+P3');
  ok(/Type the town after it \(4663\+P3 New Delhi\), or use your location/.test(await page.locator('.dp-place').innerText()) || (await val('plus')) === '7M524663+P3', 'a short code without a town …');
  await page.getByRole('button', { name: 'Use my location', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.dp-code[data-kind="plus"] .dp-big')?.dataset.value === '7M524663+P3', null, { timeout: 30000 });
  ok((await box.inputValue()) === '4663+P3' && /near your location: the whole code is 7M524663\+P3/.test(await page.locator('.dp-read').innerText()), '… made whole from your location (the box keeps the short code)');

  // refused, or too slow: said in words
  for (const [code, part] of [[1, 'Your location is blocked for this site'], [3, 'took too long'], [2, 'could not tell where it is']]) {
    const p = await newPage({ viewport: { width: 1280, height: 900 } });
    await p.addInitScript((c) => { navigator.geolocation.getCurrentPosition = (_ok, err) => setTimeout(() => err({ code: c, message: 'test' }), 10); }, code);
    await p.goto(base + '#/digipin');
    await p.getByRole('button', { name: 'Use my location', exact: true }).click();
    await p.waitForFunction((t) => document.querySelector('.dp-status')?.textContent.includes(t), part, { timeout: 30000 });
    ok(await p.getByRole('button', { name: 'Use my location', exact: true }).isEnabled(), `location error ${code}: “${(await p.locator('.dp-status').innerText()).slice(0, 80)}…”, the button free again`);
  }

  // ---- several lines → a table and a CSV file
  await type('4T396F42L7\nJ675+HJ New Delhi\nnot a place\n51.5007, -0.1246');
  const trs = await page.locator('.dp-rows tbody tr').evaluateAll((rs) => rs.map((r) => [...r.children].map((c) => c.textContent)));
  ok(trs.length === 4 && trs[0][4] === '4T396F42L7' && trs[1][5] === '7JWVJ675+HJ' && trs[2][1] === '—' && trs[3][4] === '' && /Outside India Post’s grid/.test(trs[3][6]), `four lines → four rows (a DIGIPIN, a short code, a line that is none, London without a DIGIPIN)`);
  ok(/4 lines · 3 read · 1 could not be/.test(await page.locator('.dp-status').innerText()), 'the line under the box counts them');
  const csvPath = await download(page, () => page.getByRole('button', { name: 'Download CSV' }).click());
  const csv = readFileSync(csvPath, 'utf8');
  const lines = csv.replace(/^﻿/, '').trim().split('\r\n');
  ok(csv.startsWith('﻿') && lines.length === 5 && lines[0] === 'Input,Read as,Latitude,Longitude,DIGIPIN,Plus Code,Note' && lines[1].startsWith('4T396F42L7,DIGIPIN,13.111780,80.202635,4T396F42L7,'), `the CSV file: a byte-order mark for Excel, the header and a row a line (${lines[1].slice(0, 60)}…)`);
  await page.getByRole('button', { name: 'Copy as a table' }).click();
  ok((await page.evaluate(() => navigator.clipboard.readText())).split('\n').length === 5, 'Copy as a table: tab-separated rows to paste into a spreadsheet');

  // ---- kept while the page is open (the text), not your location
  await type('28.6139, 77.2090');
  await page.goto(base + '#/qr'); await page.locator('.tool-body').first().waitFor();
  await page.goto(base + '#/digipin');
  await box.waitFor();
  await settle('28.6139, 77.2090');
  ok((await box.inputValue()) === '28.6139, 77.2090' && !(await page.locator('.dp-from').count()), 'the text and its place kept while the page is open (another tab and back); your location forgotten when the tab was left');

  // ---- nothing sent anywhere
  const hosts = new Set(asked.map((u) => new URL(u).host));
  ok([...hosts].every((hh) => hh === new URL(base).host), `nothing sent anywhere: every request to this site (${[...hosts].join(', ')})`);
  ok(!page.errors.length, `no page errors ${page.errors.slice(0, 3).join(' | ')}`);

  // ---- WCAG 2.2 A / AA with a place and with a table, light and dark
  const ax = await newPage({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  for (const scheme of ['light', 'dark']) {
    await ax.emulateMedia({ colorScheme: scheme });
    for (const text of ['J675+HJ New Delhi', '4T396F42L7\nhello\n51.5, -0.12']) {
      await ax.goto('about:blank'); await ax.goto(base + '#/digipin');
      const b = ax.getByLabel('A DIGIPIN, a Plus Code, coordinates or a map link'); await b.waitFor();
      await b.fill(text);
      await ax.waitForFunction((t) => document.querySelector('.dp-out')?.dataset.for === t, text, { timeout: 30000 });
      if (!text.includes('\n')) { await ax.locator('[data-short]').first().waitFor({ timeout: 30000 }); await ax.locator('.dp-qr-img[data-text]').waitFor({ timeout: 30000 }); }
      await ax.waitForFunction(() => !document.getAnimations().length);
      if (!(await ax.evaluate(() => !!window.axe))) await ax.addScriptTag({ content: AXE });
      const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
      ok(!v.length, `${scheme} theme, ${text.includes('\n') ? 'a table' : 'a place'} shown: no WCAG 2.2 A / AA violation ${v.join(' | ')}`);
    }
  }

  // ---- the phone
  const ph = await phoneLayout({ base, page: newPage, devices, ok }, 'digipin', {
    ready: '.dp-examples', buttons: ['Use my location', 'A DIGIPIN'],
    before: async (p) => { await p.getByRole('button', { name: 'A short Plus Code', exact: true }).click(); await p.waitForFunction(() => document.querySelector('.dp-out')?.dataset.for === 'J675+HJ New Delhi', null, { timeout: 30000 }); await p.locator('[data-short]').first().waitFor({ timeout: 30000 }); },
  });
  const small = await ph.locator('.dp-out button, .dp-out a, .dp-out select, .dp-out summary').evaluateAll((els) => els.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 20)));
  ok(!small.length, `phone: every control of the result at least 44 px tall (${small.join(', ')})`);
  info('the codes themselves are held to Google’s test data, Google’s Python and India Post’s code in tests/unit/digipin.test.mjs');
};
