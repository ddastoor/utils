// The DIGIPIN & Plus Codes tab's engine (geo.wasm: codes.c and Google's olc.c with our exact floor, wasm/geo) against
// independent answers:
// - Plus Codes: Google's own test data (tests/fixtures/plus/*.csv — encoding with the integers each point is made from,
//   decoding, validity, short codes) and Google's own Python implementation, openlocationcode 1.0.1
//   (tests/fixtures/plus/reference.json, scripts/make-plus-reference.py; the integers worked out exactly in Python's decimal).
// - DIGIPIN: India Post's own JavaScript (tests/fixtures/digipin/digipin.js, github.com/INDIAPOST-gov/digipin) run beside it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export default async (t, { load, wasm, root }) => {
  const { bindGeo } = await load('/src/wasm/geo.ts');
  const g = bindGeo(await wasm('geo'));
  const csv = (name) => readFileSync(join(root, 'tests/fixtures/plus', name), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(','));
  const ref = JSON.parse(readFileSync(join(root, 'tests/fixtures/plus/reference.json'), 'utf8'));
  const show = (bad) => (bad.length ? ` — ${bad.length} wrong: ${bad.slice(0, 4).join(' | ')}` : '');

  // ================================================================== Plus Codes: Google's test data
  {
    const rows = csv('encoding.csv');
    const ints = [], codes = [];
    for (const [la, lo, li, gi, n, code] of rows) {
      const [x, y] = g.plusIntegers(parseFloat(la), parseFloat(lo));
      if (x !== Number(li) || y !== Number(gi)) ints.push(`${la}, ${lo} → ${x}, ${y} (Google: ${li}, ${gi})`);
      const c = g.plus(parseFloat(la), parseFloat(lo), Number(n));
      if (c !== code) codes.push(`${la}, ${lo} (${n}) → ${c} (Google: ${code})`);
    }
    t.ok(rows.length === 302 && !ints.length, `Google's encoding.csv: the integers of all ${rows.length} points as the typed decimals make them (Google's C floors 40.6 × 2.5e7 to 1014999999)${show(ints)}`);
    t.ok(!codes.length, `Google's encoding.csv: all ${rows.length} codes${show(codes)}`);
  }
  {
    const rows = csv('decoding.csv');
    const bad = [];
    for (const [code, n, s, w, nn, e] of rows) {
      const c = g.plusCell(code);
      const want = [s, w, nn, e].map(Number);
      if (!c || c.digits !== Number(n) || [c.south, c.west, c.north, c.east].some((v, i) => Math.abs(v - want[i]) > 1e-10)) bad.push(`${code} → ${c && [c.digits, c.south, c.west, c.north, c.east].join(', ')} (Google: ${n}, ${want.join(', ')})`);
    }
    t.ok(rows.length === 420 && !bad.length, `Google's decoding.csv: all ${rows.length} codes, their cells (within 1e-10°, the file's own rounding) and lengths${show(bad)}`);
  }
  {
    const rows = csv('validityTests.csv');
    const bad = rows.filter(([code, v, s, f]) => { const k = g.plusKind(code); return String(k.valid) !== v || String(k.short) !== s || String(k.full) !== f; }).map(([code]) => `${code}: ${JSON.stringify(g.plusKind(code))}`);
    t.ok(rows.length === 25 && !bad.length, `Google's validityTests.csv: valid, short and full for all ${rows.length} texts${show(bad)}`);
  }
  {
    const rows = csv('shortCodeTests.csv');
    const bad = [];
    for (const [full, la, lo, short, kind] of rows) {
      if (kind === 'S' || kind === 'B') { const s = g.plusShorten(full, Number(la), Number(lo)); if (s !== short) bad.push(`shorten ${full} near ${la}, ${lo} → ${s} (Google: ${short})`); }
      if (kind === 'R' || kind === 'B') { const r = g.plusRecover(short, Number(la), Number(lo)); if (r !== full) bad.push(`recover ${short} near ${la}, ${lo} → ${r} (Google: ${full})`); }
    }
    t.ok(rows.length === 19 && !bad.length, `Google's shortCodeTests.csv: all ${rows.length} rows shortened and recovered as Google says${show(bad)}`);
  }

  // ================================================================== Plus Codes: Google's Python implementation
  {
    let bad = [];
    for (const [la, lo, li, gi] of ref.integers) {
      const [x, y] = g.plusIntegers(parseFloat(la), parseFloat(lo));
      if (x !== li || y !== gi) bad.push(`${la}, ${lo} → ${x}, ${y} (exact: ${li}, ${gi})`);
    }
    t.ok(ref.integers.length === 1414 && !bad.length, `${ref.integers.length} points (typed decimals with 0 – 8 places, GPS doubles, cell edges at every length, the poles, the date line, −540°): the integers exactly as the typed decimal makes them${show(bad)}`);
    bad = ref.encode.filter(([la, lo, n, code]) => g.plus(parseFloat(la), parseFloat(lo), n) !== code).map(([la, lo, n, code]) => `${la}, ${lo} (${n}) → ${g.plus(parseFloat(la), parseFloat(lo), n)} (Python: ${code})`);
    t.ok(ref.encode.length === 1312 && !bad.length, `${ref.encode.length} encodings at every length (2 – 15 digits) as Google's Python makes them${show(bad)}`);
    bad = [];
    for (const [code, s, w, n, e, digits] of ref.decode) {
      const c = g.plusCell(code);
      if (!c || c.digits !== digits || Math.abs(c.south - s) > 1e-12 || Math.abs(c.west - w) > 1e-12 || Math.abs(c.north - n) > 1e-12 || Math.abs(c.east - e) > 1e-12) bad.push(`${code} → ${c && [c.digits, c.south, c.west, c.north, c.east].join(', ')} (Python: ${digits}, ${s}, ${w}, ${n}, ${e})`);
    }
    t.ok(ref.decode.length === 1000 && !bad.length, `${ref.decode.length} codes decoded (padded ones too): the cell within 1e-12° of Python's${show(bad)}`);
    bad = ref.shorten.filter(([code, la, lo, s]) => g.plusShorten(code, la, lo) !== s).map(([code, la, lo, s]) => `${code} near ${la}, ${lo} → ${g.plusShorten(code, la, lo)} (Python: ${s})`);
    t.ok(ref.shorten.length === 500 && !bad.length, `${ref.shorten.length} codes shortened from a place near them, far from them and across the date line, as Python does${show(bad)}`);
    bad = ref.recover.filter(([s, la, lo, code]) => g.plusRecover(s, la, lo) !== code).map(([s, la, lo, code]) => `${s} near ${la}, ${lo} → ${g.plusRecover(s, la, lo)} (Python: ${code})`);
    t.ok(ref.recover.length === 2000 && !bad.length, `${ref.recover.length} short codes made full again from the place they were shortened at (and cut by hand by 2, 4 or 6 digits), as Python does${show(bad)}`);
    bad = ref.valid.filter(([s, v, sh, f]) => { const k = g.plusKind(s); return k.valid !== v || k.short !== sh || k.full !== f; }).map(([s, v, sh, f]) => `${JSON.stringify(s)}: ${JSON.stringify(g.plusKind(s))} (Python: ${v} ${sh} ${f})`);
    t.ok(ref.valid.length === 2000 && !bad.length, `${ref.valid.length} texts of the alphabet, padding, separators and junk: valid, short and full as Python says${show(bad)}`);
  }
  // ---- known places and round trips
  t.eq(g.plus(28.6139, 77.209), '7JWVJ675+HJ', 'New Delhi (28.6139, 77.2090) → 7JWVJ675+HJ');
  t.eq(g.plus(28.6139, 77.209, 11), '7JWVJ675+HJ6', '… with 11 digits (Google\'s Python: 7JWVJ675+HJ6)');
  t.eq(g.plusShorten('7JWVJ675+HJ', 28.7, 77.1), 'J675+HJ', '… from 11 km away: J675+HJ');
  t.eq(g.plusShorten('7JWVJ675+HJ', 28.6, 77.2), '75+HJ', '… from 1.7 km away: 75+HJ (within 0.3 of the 0.05° cell)');
  t.eq(g.plusRecover('J675+HJ', 28.7, 77.1), '7JWVJ675+HJ', '… and back');
  t.eq(g.plusShorten('7J4V84WF+79G4MXG', 12.3456, 77.1234), '+79G4MXG', 'a 15-digit code shortened keeps all its digits (Google\'s C dropped the last: it reads 15 characters, forgetting the "+")');
  t.eq([g.plus(0, 0, 4), g.plus(-90, -180, 2), g.plus(90, 180, 2), g.plus(45, 540, 10), g.plus(45, -540, 10)].join(' '), '6FG20000+ 22000000+ C2000000+ 82Q22222+22 82Q22222+22', 'the origin, the corners of the world (90° N clipped inside, 180° E is 180° W), and a longitude of ±540° is −180° (Google\'s C made −540° a column past the last)');
  {
    let bad = [];
    for (let i = 0; i < 3000; i++) {
      const lat = -89.99 + Math.random() * 179.98, lon = -180 + Math.random() * 360, n = [2, 4, 6, 8, 10, 11, 12, 13, 14, 15][i % 10];
      const code = g.plus(lat, lon, n), c = g.plusCell(code);
      if (!c || !(c.south <= lat && lat < c.north + 1e-12 && c.west <= lon && lon < c.east + 1e-12)) bad.push(`${lat}, ${lon} (${n}) → ${code} → ${c && [c.south, c.west, c.north, c.east].join(', ')}`);
      if (n >= 10 && g.plus(c.lat, c.lon, n) !== code) bad.push(`${code}: its centre encodes as ${g.plus(c.lat, c.lon, n)}`);
      if (n >= 10) { const s = g.plusShorten(code, lat, lon); if (!s || g.plusRecover(s, lat, lon) !== code) bad.push(`${code} near itself: shortened ${s}, recovered ${s && g.plusRecover(s, lat, lon)}`); }
    }
    t.ok(!bad.length, `3,000 random points: each inside the cell its code decodes to, the centre gives the code back, a code shortened at its own place recovers there${show(bad)}`);
  }
  t.eq([g.plusCell(''), g.plusCell('hello'), g.plusCell('8FWC2345+G6G6G6G6G6G6G6G6'), g.plusShorten('J675+HJ', 28.6, 77.2), g.plusShorten('7JWV0000+', 28.6, 77.2), g.plusRecover('nonsense', 28.6, 77.2)].map(String).join(' '), 'null null [object Object] null null null', 'nothing, a word, a short code to shorten, a padded code to shorten, junk to recover: none (a code longer than 15 digits is read to its 15th, as Google reads it)');
  t.eq(g.plusCell('8FWC2345+G6G6G6G6G6G6G6G6').digits, 15, '… to 15 digits');
  t.eq(g.plusCell('7jwvj675+hj')?.digits, 10, 'lower case is read');

  // ================================================================== DIGIPIN: India Post's own JavaScript beside it
  // the file is CommonJS (module.exports) in a repository of ES modules: run as such, unchanged
  const ip = { exports: {} };
  new Function('module', 'exports', readFileSync(join(root, 'tests/fixtures/digipin/digipin.js'), 'utf8'))(ip, ip.exports);
  const ipCode = (lat, lon) => { try { return ip.exports.getDigiPin(lat, lon); } catch { return null; } };
  t.eq(g.digipin(13.11179621, 80.20264269), '4T396F42L7', 'India Post\'s README: 13.11179621, 80.20264269 → 4T396F42L7');
  { const c = g.digipinCell('4P3JK852C9'); t.eq(`${c.lat.toFixed(6)}, ${c.lon.toFixed(6)}`, '12.971601, 77.594584', 'India Post\'s README: 4P3JK852C9 → 12.971601, 77.594584'); }
  {
    const pts = [];
    const r = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < 20000; i++) pts.push([r(2.5, 38.5), r(63.5, 99.5)]);                                     // a GPS's doubles
    for (let i = 0; i < 6000; i++) { const p = 1 + (i % 8); pts.push([Number(r(2.5, 38.5).toFixed(p)), Number(r(63.5, 99.5).toFixed(p))]); } // typed
    for (let lv = 1; lv <= 10; lv++) {                                                                             // the grid's own lines at every level
      const step = 36 / 4 ** lv;
      for (let i = 0; i < 400; i++) {
        const la = 2.5 + step * Math.floor(Math.random() * (36 / step + 1)), lo = 63.5 + step * Math.floor(Math.random() * (36 / step + 1));
        pts.push([la, lo], [la, r(63.5, 99.5)], [r(2.5, 38.5), lo]);
      }
    }
    for (const la of [2.5, 38.5, 20.5]) for (const lo of [63.5, 99.5, 81.5]) pts.push([la, lo]);
    let bad = [], n = 0;
    for (const [la, lo] of pts) { const a = g.digipin(la, lo), b = ipCode(la, lo); n++; if (a !== b) bad.push(`${la}, ${lo} → ${a} (India Post: ${b})`); }
    t.ok(n > 38000 && !bad.length, `${n.toLocaleString('en')} points — a GPS's, typed with 1 – 8 places, on the grid's lines at all ten levels, the box's edges and corners: every DIGIPIN as India Post's own code makes it${show(bad)}`);
  }
  {
    const A = 'FC98J327K456LMPT';
    let bad = [];
    for (let i = 0; i < 20000; i++) {
      let code = ''; for (let k = 0; k < 10; k++) code += A[Math.floor(Math.random() * 16)];
      const c = g.digipinCell(code), w = ip.exports.getLatLngFromDigiPin(code);
      if (!c || c.lat.toFixed(6) !== w.latitude || c.lon.toFixed(6) !== w.longitude) { bad.push(`${code} → ${c && [c.lat.toFixed(6), c.lon.toFixed(6)].join(', ')} (India Post: ${w.latitude}, ${w.longitude})`); continue; }
      if (g.digipin(c.lat, c.lon) !== code) bad.push(`${code}: its centre ${c.lat}, ${c.lon} encodes as ${g.digipin(c.lat, c.lon)}`);
      const lv = c.levels;
      if (lv.length !== 10 || lv[9].south !== c.south || lv[9].north !== c.north || lv[9].west !== c.west || lv[9].east !== c.east) bad.push(`${code}: the tenth level is not the cell`);
      for (let k = 1; k < 10; k++) if (!(lv[k].south >= lv[k - 1].south - 1e-12 && lv[k].north <= lv[k - 1].north + 1e-12 && lv[k].west >= lv[k - 1].west - 1e-12 && lv[k].east <= lv[k - 1].east + 1e-12)) { bad.push(`${code}: level ${k + 1} outside level ${k}`); break; }
      const h = c.north - c.south, wd = c.east - c.west;
      if (Math.abs(h - 36 / 4 ** 10) > 1e-12 || Math.abs(wd - 36 / 4 ** 10) > 1e-12) bad.push(`${code}: a cell of ${h} × ${wd}°`);
    }
    t.ok(!bad.length, `20,000 random DIGIPINs decoded: the centre as India Post's code gives it (six decimals), the centre encodes back to the code, each level inside the one before, the cell 36 ÷ 4¹⁰ degrees a side${show(bad)}`);
  }
  {
    const c = g.digipinCell('4t396f42l7'), d = g.digipinCell('4T396F42L7');
    t.ok(c && c.lat === d.lat && c.lon === d.lon, 'lower case is read as India Post reads it');
  }
  t.eq([g.digipin(2.4999, 80), g.digipin(38.5001, 80), g.digipin(20, 63.4999), g.digipin(20, 99.5001), g.digipin(NaN, 80), g.digipin(20, Infinity)].map(String).join(' '), 'null null null null null null', 'outside India Post\'s box (2.5° – 38.5° N, 63.5° – 99.5° E), or not a number: no DIGIPIN (India Post\'s code says "out of range")');
  t.eq(['', '4T396F42L', '4T396F42L77', '4T396F42L0', '4T3-96F-42L7', '4T396F42LA'].map((s) => String(g.digipinCell(s))).join(' '), 'null null null null null null', 'nine or eleven characters, a 0, hyphens, a letter DIGIPIN does not use: not a DIGIPIN (the tab reads spaces and hyphens before it asks)');
  t.eq(['F', 'C', '9', '8', 'J', '3', '2', '7', 'K', '4', '5', '6', 'L', 'M', 'P', 'T'].map((ch) => g.digipin(...(() => { const c = g.digipinCell(ch.repeat(10)); return [c.lat, c.lon]; })())[0]).join(''), 'FC98J327K456LMPT', 'each of the 16 characters stands for its square of the 4 × 4 grid (north-west F … south-east T)');
  t.eq(g.version(), 20200, 'the geodesic part of the module is still there (geodesic.c 2.2.0)');

  // ================================================================== the tab's reading (src/lib/digipin.ts)
  const D = await load('/src/lib/digipin.ts');
  const r = (text) => D.readInput(text, g);
  const kindOf = (x) => (x ? (x.kind === 'problem' ? `problem: ${x.message}` : x.kind === 'coords' ? `coords ${x.lat}, ${x.lon}` : x.kind === 'plus' ? `plus ${x.code}${x.short ? ` short "${x.locality}"` : ''}` : `digipin ${x.code}`) : 'nothing');
  const reads = [
    ['4T396F42L7', 'digipin 4T396F42L7'], ['4t396f42l7', 'digipin 4T396F42L7'], ['4T3-96F-42L7', 'digipin 4T396F42L7'], ['4T3 96F 42L7', 'digipin 4T396F42L7'], ['DIGIPIN: 4T396F42L7', 'digipin 4T396F42L7'], ['Digi Pin 4T3-96F-42L7', 'digipin 4T396F42L7'],
    ['7JWVJ675+HJ', 'plus 7JWVJ675+HJ'], ['7jwvj675+hj', 'plus 7JWVJ675+HJ'], ['7JWVJ675+HJ New Delhi', 'plus 7JWVJ675+HJ'], ['J675+HJ New Delhi', 'plus J675+HJ short "New Delhi"'], ['Plus Code: J675+HJ, New Delhi, Delhi', 'plus J675+HJ short "New Delhi, Delhi"'],
    ['New Delhi J675+HJ', 'plus J675+HJ short "New Delhi"'], ['J675+HJ', 'plus J675+HJ short ""'], ['7JWV0000+', 'plus 7JWV0000+'],
    ['28.6139, 77.2090', 'coords 28.6139, 77.209'], ['28° 36′ 50″ N, 77° 12′ 32″ E', `coords ${28 + 36 / 60 + 50 / 3600}, ${77 + 12 / 60 + 32 / 3600}`], ['lat 28.6139 lon 77.2090', 'coords 28.6139, 77.209'], ['Latitude: 28.6139, Longitude: 77.2090', 'coords 28.6139, 77.209'],
    ['-33.8688, 151.2093', 'coords -33.8688, 151.2093'], ['@28.6139,77.2090', 'coords 28.6139, 77.209'],
    ['https://www.google.com/maps/place/Gateway+of+India/@18.9219,72.8320,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d18.9219841!4d72.8346543', 'coords 18.9219841, 72.8346543'],
    ['https://www.google.com/maps/@28.6139,77.2090,15z', 'coords 28.6139, 77.209'], ['https://www.google.com/maps/search/?api=1&query=28.6139%2C77.2090', 'coords 28.6139, 77.209'],
    ['https://maps.google.com/?q=28.6139,77.2090', 'coords 28.6139, 77.209'], ['https://www.google.com/maps/place/7JWVJ675%2BHJ', 'plus 7JWVJ675+HJ'], ['https://www.google.com/maps/place/J675%2BHJ+New+Delhi,+Delhi', 'plus J675+HJ short "New Delhi, Delhi"'],
    ['https://www.google.com/maps/search/28.6139,+77.2090', 'coords 28.6139, 77.209'],
    ['https://www.openstreetmap.org/?mlat=28.6139&mlon=77.2090#map=18/28.6139/77.2090', 'coords 28.6139, 77.209'], ['https://www.openstreetmap.org/#map=15/28.6139/77.2090', 'coords 28.6139, 77.209'],
    ['https://maps.apple.com/?ll=28.6139,77.2090&q=Here', 'coords 28.6139, 77.209'], ['geo:28.6139,77.2090', 'coords 28.6139, 77.209'], ['geo:0,0?q=28.6139,77.2090(Home)', 'coords 28.6139, 77.209'],
    ['https://plus.codes/7JWVJ675+HJ', 'plus 7JWVJ675+HJ'], ['https://www.bing.com/maps?cp=28.6139~77.2090&lvl=15', 'coords 28.6139, 77.209'], ['https://www.waze.com/ul?ll=28.6139%2C77.2090&navigate=yes', 'coords 28.6139, 77.209'],
    ['', 'nothing'], ['   ', 'nothing'],
  ];
  let bad = reads.filter(([text, want]) => kindOf(r(text)) !== want).map(([text, want]) => `${JSON.stringify(text)} → ${kindOf(r(text))} (want ${want})`);
  t.ok(!bad.length, `${reads.length} ways of giving a place: DIGIPINs as India Post writes them now and as they were written (hyphens, spaces, a label), Plus Codes whole and short with the town before or after, coordinates in decimals, degrees and with words, links of Google Maps (the place's own point before the map's middle), OpenStreetMap, Apple Maps, geo:, plus.codes, Bing, Waze${show(bad)}`);
  const problems = [
    ['4T396F42L0', '“0” is not a DIGIPIN character'], ['4T396F42L', 'A DIGIPIN has 10 characters; this has 9.'], ['4T396F42L77', 'A DIGIPIN has 10 characters; this has 11.'], ['4T396F4AB7', 'are not DIGIPIN characters'],
    ['XY12+34', 'is not a Plus Code'], ['120.5, 28.6', 'If the longitude came first, as GeoJSON writes it, swap them: 28.6, 120.5.'], ['95, 200', 'are not a latitude and a longitude'],
    ['https://maps.app.goo.gl/abc123', 'This is a short link'], ['https://goo.gl/maps/xyz', 'This is a short link'], ['https://what3words.com/filled.count.soap', 'what3words addresses'], ['///filled.count.soap', 'what3words addresses'],
    ['https://example.com/page', 'This link names no place'], ['hello there', 'Cannot read “hello there”'],
  ];
  bad = problems.filter(([text, part]) => { const x = r(text); return !(x && x.kind === 'problem' && x.message.includes(part)); }).map(([text, part]) => `${JSON.stringify(text)} → ${kindOf(r(text))} (want a problem with "${part}")`);
  t.ok(!bad.length, `${problems.length} lines that are no place, each said in words: a 0 in a DIGIPIN, nine and eleven characters, letters DIGIPIN does not use, a "+" code of the wrong letters, the longitude first, numbers out of range, short links (they cannot be followed: nothing is sent), what3words, a page without a place, words${show(bad)}`);
  t.ok(r('4T3-96F-42L7').notes.some((n) => /older way/.test(n)) && r('4T3 96F 42L7').notes.some((n) => /one run of its 10 characters/.test(n)) && !r('4T396F42L7').notes.length, 'a DIGIPIN written the older way (XXX-XXX-XXXX) or with spaces is read, and the tab says India Post writes it as one run of 10 now');
  t.ok(r('https://www.google.com/maps/@28.6139,77.2090,15z').notes.some((n) => /middle of the map/.test(n)) && r('https://www.google.com/maps/place/x/@1,2,17z/data=!3d18.92!4d72.83').notes.every((n) => !/middle/.test(n)), 'a link that names only the map’s middle says so; the place’s own point does not');

  // ================================================================== towns, short codes, sizes
  const P = await D.loadPlaces();
  t.ok(P.towns.length > 18000 && P.towns.filter((x) => x.cc === 'IN').length > 7000, `${P.towns.length.toLocaleString('en')} towns (${P.towns.filter((x) => x.cc === 'IN').length.toLocaleString('en')} in India) from GeoNames`);
  const fp = (text) => { const f = D.findPlace(P, text); return f ? `${f.town.name} ${f.town.cc}` : 'none'; };
  const finds = [['New Delhi', 'New Delhi IN'], ['new delhi', 'New Delhi IN'], ['New Delhi, Delhi', 'New Delhi IN'], ['Connaught Place, New Delhi, Delhi, India', 'New Delhi IN'], ['Bombay', 'Mumbai IN'], ['bengaluru', 'Bengaluru IN'], ['Bangalore', 'Bengaluru IN'],
    ['Paris', 'Paris FR'], ['Paris France', 'Paris FR'], ['Cambridge, United States', 'Cambridge US'], ['Cambridge, UK', 'Cambridge GB'], ['São Paulo', 'São Paulo BR'], ['sao paulo', 'São Paulo BR'], ['Zurich', 'Zürich CH'], ['Xyzzyville', 'none']];
  bad = finds.filter(([text, want]) => fp(text) !== want).map(([text, want]) => `${text} → ${fp(text)} (want ${want})`);
  t.ok(!bad.length, `${finds.length} towns found as people write them: the first part that names one ("Connaught Place, New Delhi …"), other names (Bombay, Bangalore), accents or not, a country after it (Cambridge, UK)${show(bad)}`);
  const sf = D.shortForm(g, P, '7JWVJ675+HJ');
  t.ok(sf && sf.short === 'J675+HJ' && Math.abs(sf.town.lat - 28.6139) < 0.3 && Math.abs(sf.town.lon - 77.209) < 0.3 && g.plusRecover(sf.short, sf.town.lat, sf.town.lon) === '7JWVJ675+HJ', `7JWVJ675+HJ made short beside the nearest town: ${sf?.text} — and that town gives the whole code back`);
  {
    const named = [[13.11179621, 80.20264269, 'Chennai'], [28.6139, 77.209, 'Delhi'], [28.4595, 77.0266, 'Gurugram'], [28.57, 77.32, 'Noida'], [18.9219841, 72.8346543, 'Mumbai'], [12.9716, 77.5946, 'Bengaluru'], [51.5007, -0.1246, 'London, United Kingdom'], [40.7484, -73.9857, 'New York, United States']];
    const got = named.map(([la, lo]) => D.shortForm(g, P, g.plus(la, lo))?.text.replace(/^\S+ /, '') ?? 'none');
    t.eq(got.join(' | '), named.map((x) => x[2]).join(' | '), 'a short code is named after the city its point lies in (India Post’s own example in Chennai, not a village GeoNames lists inside the city; Westminster in London), a satellite town after itself (Gurugram, Noida — not Delhi), the country after a town abroad');
  }
  t.eq(D.shortForm(g, P, g.plus(0, 0, 10)), null, 'in the Gulf of Guinea at 0°, 0° no town is within 0.3°: no short code');
  t.eq(D.shortForm(g, P, '7JWV0000+'), null, 'a padded code is not made short');
  {
    let fails = [], made = 0;
    for (let i = 0; i < 400; i++) {
      const town = P.towns[Math.floor(Math.random() * P.towns.length)];
      const lat = town.lat + (Math.random() - 0.5) * 0.4, lon = town.lon + (Math.random() - 0.5) * 0.4;
      if (Math.abs(lat) > 85) continue;
      const code = g.plus(lat, lon, 10 + (i % 3)), f = D.shortForm(g, P, code);
      if (!f) continue;
      made++;
      const back = D.findPlace(P, `${f.town.name}${f.town.cc === 'IN' ? '' : `, ${P.countries[f.town.cc]}`}`);
      const whole = back && g.plusRecover(f.short, back.town.lat, back.town.lon);
      if (g.plusRecover(f.short, f.town.lat, f.town.lon) !== code) fails.push(`${code}: ${f.text} does not give it back`);
      else if (back && back.town === f.town && whole !== code) fails.push(`${code}: ${f.text} found again gives ${whole}`);
    }
    t.ok(made > 300 && !fails.length, `${made} codes near random towns made short beside the nearest town: each short code with its town gives the whole code back${show(fails)}`);
  }
  {
    const s = await D.resolveInput(r('J675+HJ New Delhi'), g, null, D.loadPlaces);
    t.ok(s.plus === '7JWVJ675+HJ' && /beside New Delhi/.test(s.read) && D.shortForm(g, P, s.plus, s.town)?.text === 'J675+HJ New Delhi' && D.shortForm(g, P, s.plus)?.text === 'J675+HJ Delhi', `J675+HJ New Delhi → ${s.plus} (${s.read}); its short form keeps the town typed (else Delhi, the city the point lies in)`);
    const s2 = await D.resolveInput(r('J675+HJ'), g, null, D.loadPlaces), s3 = await D.resolveInput(r('J675+HJ'), g, { lat: 28.5, lon: 77.3 }, D.loadPlaces);
    t.ok(/short Plus Code: it names a place only beside a town/.test(s2.problem) && s3.plus === '7JWVJ675+HJ' && /near your location/.test(s3.read), 'a short code alone asks for a town or your location; with your location it is made whole from there');
    const s4 = await D.resolveInput(r('J675+HJ Xyzzyville'), g, null, D.loadPlaces);
    t.ok(/“Xyzzyville” is not a town this tab knows/.test(s4.problem), 'a town the list does not have is said');
    const s5 = await D.resolveInput(r('4T396F42L7'), g, null, D.loadPlaces);
    t.ok(s5.digipin === '4T396F42L7' && g.digipin(s5.lat, s5.lon) === '4T396F42L7' && s5.plus === g.plus(s5.lat, s5.lon, 10), `a DIGIPIN → the middle of its square (${s5.lat}, ${s5.lon}), its Plus Code ${s5.plus}`);
    const s6 = await D.resolveInput(r('51.5007, -0.1246'), g, null, D.loadPlaces);
    t.ok(s6.digipin === null && s6.plus === g.plus(51.5007, -0.1246), 'London: no DIGIPIN (outside India Post’s grid), its Plus Code');
    const rows = await Promise.all(['4T396F42L7', 'J675+HJ New Delhi', 'hello', '51.5007, -0.1246'].map((l) => D.rowOf(l, g, null, D.loadPlaces)));
    t.eq(rows.map((x) => [x.read, x.digipin, x.plus, x.lat == null ? '' : 'yes'].join('/')).join(' | '), `DIGIPIN/4T396F42L7/${s5.plus}/yes | Short Plus Code/${g.digipin(...(() => { const c = g.plusCell('7JWVJ675+HJ'); return [c.lat, c.lon]; })())}/7JWVJ675+HJ/yes | —/// | Coordinates//${s6.plus}/yes`, 'several lines → a row each');
    const csv = D.rowsCsv([...rows, { input: 'a "quoted", line', read: '—', lat: null, lon: null, digipin: '', plus: '', note: 'x' }]);
    t.ok(csv.startsWith('﻿Input,Read as,Latitude,Longitude,DIGIPIN,Plus Code,Note\r\n') && csv.includes('"a ""quoted"", line"') && csv.endsWith('\r\n'), 'the CSV: a byte-order mark for Excel, the header, quotes doubled, CRLF');
  }
  {
    const c = g.digipinCell('4T396F42L7'), s = D.cellSize(g, c);
    t.ok(Math.abs(s.h - 3.8) < 0.05 && Math.abs(s.w - 3.8 * Math.cos(c.lat * Math.PI / 180)) < 0.06, `a DIGIPIN’s square at ${c.lat.toFixed(2)}° N: ${D.sizeText(s)} (36° ÷ 4¹⁰ of latitude and of longitude)`);
    const p = D.cellSize(g, g.plusCell('7JWVJ675+HJ')), p11 = D.cellSize(g, g.plusCell('7JWVJ675+HJ6'));
    t.ok(Math.abs(p.h - 13.85) < 0.1 && Math.abs(p.w - 12.2) < 0.2 && Math.abs(p11.h - 2.77) < 0.05 && Math.abs(p11.w - 3.05) < 0.1, `a 10-digit Plus Code at New Delhi: ${D.sizeText(p)}; 11 digits: ${D.sizeText(p11)}`);
    t.eq([0.0044, 0.05, 0.5, 3.81, 13.9, 244, 3900, 62500, 1001000].map(D.fmtLen).join(' | '), '4.4 mm | 5.0 cm | 50 cm | 3.8 m | 14 m | 244 m | 3.9 km | 63 km | 10,01 km'.replace('10,01 km', (1001).toLocaleString('en-IN') + ' km'), 'lengths in words');
    t.eq(D.fromYou(g, { lat: 28.6139, lon: 77.209 }, 28.6239, 77.219), `${D.fmtLen(g.inverse(28.6139, 77.209, 28.6239, 77.219).metres)} from your location, to the north-east.`, 'how far from you, and which way');
  }
  t.eq(D.mapLinks(28.6139, 77.209, '4T396F42L7').map((x) => x[1]).join(' '), 'https://www.google.com/maps/search/?api=1&query=28.613900%2C77.209000 https://www.openstreetmap.org/?mlat=28.613900&mlon=77.209000#map=18/28.613900/77.209000 https://maps.apple.com/?ll=28.613900,77.209000&q=4T396F42L7', 'the map links');
  t.eq(D.qrText('geo', { lat: 28.6139, lon: 77.209, plus: '7JWVJ675+HJ', digipin: null }) + ' ' + D.qrText('digipin', { lat: 28.6139, lon: 77.209, plus: '7JWVJ675+HJ', digipin: null }), 'geo:28.613900,77.209000 https://www.google.com/maps/search/?api=1&query=28.613900%2C77.209000', 'the QR code’s text: a geo: link; a DIGIPIN where there is none falls back to the map link');
};
