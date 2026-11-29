// Old Photo Album Scanner (#/album, PC + phones; potentials #98) end to end, on the photos of scripts/make-album-photos.py
// (tests/fixtures/album: drawn through a pinhole camera — every print's corners known, the glossy print as it is without its glare):
// nothing of the engines before a photo; four shots of a glossy print → the print found in each by itself (its corners within a pixel),
// joined → the saved JPEG (decoded by MuPDF in Node) against the print as the first shot's camera sees it without glare, and where each
// shot shone; Hold to compare shows the first shot's glare; a shot's corners moved by the keys and snapped back; a shot removed; the print
// turned; the edges trimmed; several prints — four on a table, three on an album page (one under black photo corners, one faded), three
// on a scanner's lid — each found where it is, saved one by one and all as a .zip (read by fflate), a print turned, added and removed,
// faded colours restored; leaving the tab; WCAG 2.2 A / AA in both themes; the phone.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { imageInfo } from '../lib/imgcheck.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/album/${n}`, import.meta.url));
const IMG = (n) => fileURLToPath(new URL(`../fixtures/images/${n}`, import.meta.url));

export default async (ctx) => {
  const { base, page: newPage, ok, download, devices, released } = ctx;
  const truth = JSON.parse(readFileSync(FX('truth.json'), 'utf8'));
  const mupdf = await import('mupdf');
  /** a JPEG or PNG (a path or bytes) decoded by MuPDF: RGBA */
  const decode = (src) => {
    const pm = new mupdf.Image(typeof src === 'string' ? readFileSync(src) : src).toPixmap(), w = pm.getWidth(), h = pm.getHeight(), n = pm.getNumberOfComponents(), px = pm.getPixels();
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0, j = 0; j < data.length; i += n, j += 4) { data[j] = px[i]; data[j + 1] = px[i + 1]; data[j + 2] = px[i + 2]; data[j + 3] = 255; }
    return { data, width: w, height: h };
  };
  /** bilinear resize (pixel centres at i + ½); `crop` a share taken off each side first */
  const resize = (img, w, h, crop = 0) => {
    const out = new Uint8ClampedArray(w * h * 4), x0 = crop * img.width, y0 = crop * img.height, sw = img.width * (1 - 2 * crop), sh = img.height * (1 - 2 * crop);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = Math.min(img.width - 1, Math.max(0, x0 + ((x + 0.5) / w) * sw - 0.5)), v = Math.min(img.height - 1, Math.max(0, y0 + ((y + 0.5) / h) * sh - 0.5));
      const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy, jx = Math.min(img.width - 1, ix + 1), jy = Math.min(img.height - 1, iy + 1);
      for (let c = 0; c < 3; c++) {
        const a = img.data[4 * (iy * img.width + ix) + c], b = img.data[4 * (iy * img.width + jx) + c], d = img.data[4 * (jy * img.width + ix) + c], e = img.data[4 * (jy * img.width + jx) + c];
        out[4 * (y * w + x) + c] = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
      }
      out[4 * (y * w + x) + 3] = 255;
    }
    return { data: out, width: w, height: h };
  };
  /** the mean |difference| per channel after each channel of `a` is fitted to `b` by a gain and an offset (the room's light, white balance),
   *  over the pixels `keep` picks */
  const fitted = (a, b, keep = () => true) => {
    const n = a.width * a.height; let total = 0, m = 0;
    for (let c = 0; c < 3; c++) {
      let sx = 0, sy = 0, sxx = 0, sxy = 0, k = 0;
      for (let i = 0; i < n; i++) if (keep(i)) { const x = a.data[4 * i + c], y = b.data[4 * i + c]; sx += x; sy += y; sxx += x * x; sxy += x * y; k++; }
      const g = (k * sxy - sx * sy) / (k * sxx - sx * sx), o = (sy - g * sx) / k;
      for (let i = 0; i < n; i++) if (keep(i)) { total += Math.abs(a.data[4 * i + c] * g + o - b.data[4 * i + c]); m++; }
    }
    return total / Math.max(1, m);
  };
  const plain = (a, b) => { let s = 0; for (let i = 0; i < a.width * a.height; i++) for (let c = 0; c < 3; c++) s += Math.abs(a.data[4 * i + c] - b.data[4 * i + c]); return s / (3 * a.width * a.height); };
  const off = (q, t) => Math.max(...[0, 1, 2, 3].map((i) => Math.hypot(q[2 * i] - t[2 * i], q[2 * i + 1] - t[2 * i + 1])));
  /** the found quads matched to the truth's prints by their middles: the worst corner of each */
  const matchAll = (found, prints) => prints.map((p) => {
    const mid = (q) => [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4], [cx, cy] = mid(p.corners);
    const f = found.slice().sort((a, b) => Math.hypot(mid(a)[0] - cx, mid(a)[1] - cy) - Math.hypot(mid(b)[0] - cx, mid(b)[1] - cy))[0];
    return { name: p.name, err: f ? off(f, p.corners) : Infinity };
  });

  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const asked = [];
  page.on('request', (r) => { const u = r.url(); if (/imgproc[^/]*\.wasm|album\.worker/i.test(u)) asked.push(u.replace(/^.*\//, '')); });
  await page.goto(`${base}#/album`);
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.waitForTimeout(400);
  ok(!asked.length, `nothing of the engines (imgproc, the scanner's worker) is fetched before a photo is chosen (${asked.join(', ')})`);

  const out = page.locator('canvas.al-out');
  /** a switch of the mode shown set on or off (its label clicked, as a person does) */
  const setSwitch = async (text, on, pg = page) => {
    const l = pg.locator('label.switch:visible', { hasText: text }).first();
    if ((await l.locator('input').isChecked()) !== on) await l.click();
  };
  /** waits for the joined print to settle; its size */
  const settled = async (pg = page) => {
    await pg.waitForFunction(() => { const c = document.querySelector('canvas.al-out'); return c && c.dataset.size && !c.dataset.busy; }, null, { timeout: 120000 });
    return pg.locator('canvas.al-out').getAttribute('data-size');
  };
  const report = () => page.locator('.al-report').innerText();
  const G = truth.glare, [TW, TH] = G.truthSize, truePrint = decode(FX(G.truth));
  const glareIn = (k) => { const [mx, my] = G.shots[k].lampMm, px = (mx / G.mm[0]) * TW, py = (my / G.mm[1]) * TH, r = 0.13 * TW; return (i) => Math.hypot((i % TW) - px, Math.floor(i / TW) - py) < r; };

  // ---------------------------------------------------------------- four shots of a glossy print, the glare taken out
  {
    await page.locator('input[type=file]').first().setInputFiles([1, 2, 3, 4].map((i) => FX(`glare-${i}.jpg`)));
    await settled();
    // the whole print, to compare with the truth (the edges' trim is looked at below)
    await setSwitch('Trim the edges', false);
    const size = await settled();
    ok(asked.some((u) => /imgproc/.test(u)) && asked.some((u) => /album\.worker/.test(u)), `the worker and imgproc are fetched with the first shot (${asked.join(', ')})`);
    const r = await report();
    ok(/^4 of 4 shots joined — [\d.]+ % of the print taken from the other shots where shot 1 shone/.test(r), `all four shots joined, the first one's glare taken from the others ("${r.split('\n')[0]}")`);
    ok((r.match(/glare on [\d.]+ % of the print — left out there/g) || []).length === 4, `each shot's glare named (${r.replace(/\n/g, ' | ')})`);
    // the print found in each shot by itself, its corners where they are
    const errs = [];
    for (let k = 0; k < 4; k++) {
      await page.getByRole('button', { name: new RegExp(`^Shot ${k + 1}:`) }).click();
      const q = (await page.locator('canvas.al-shot').getAttribute('data-corners')).split(',').map(Number);
      errs.push(off(q, G.shots[k].corners));
    }
    ok(errs.every((e) => e < 1.5), `the print found in each shot by itself, its corners within ${errs.map((e) => e.toFixed(2)).join(', ')} px of where they are`);
    // saved: the print without its glare, against the print as the first shot's camera sees it with none
    const f = await download(page, () => page.getByRole('button', { name: 'Save picture' }).click());
    const info = imageInfo(f), saved = decode(f), small = resize(saved, TW, TH);
    ok(info.type === 'jpeg' && `${info.width}×${info.height}` === size && /glare-1-scan\.jpg$/.test(f), `saved as glare-1-scan.jpg, ${info.width} × ${info.height} as shown (${size})`);
    const whole = fitted(small, truePrint), near = [0, 1, 2, 3].map((k) => fitted(small, truePrint, glareIn(k)));
    ok(whole < 4, `the saved print against the truth: ${whole.toFixed(2)} levels on average`);
    ok(near.every((d) => d < 7), `where each shot shone, the saved print is ${near.map((d) => d.toFixed(1)).join(', ')} levels from the truth`);
    // Hold to compare: the first shot alone, with its glare
    const bright = () => page.evaluate(([fx, fy]) => {
      const c = document.querySelector('canvas.al-out'), g = c.getContext('2d'), x = Math.round(fx * c.width), y = Math.round(fy * c.height), d = g.getImageData(x - 10, y - 10, 20, 20).data;
      let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      return s / (d.length / 4);
    }, [G.shots[0].lampMm[0] / G.mm[0], G.shots[0].lampMm[1] / G.mm[1]]);
    const b0 = await bright();
    const cmp = page.getByRole('button', { name: 'Hold to compare' });
    await cmp.scrollIntoViewIfNeeded();
    const bb = await cmp.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
    const b1 = await bright();
    await page.mouse.up(); await page.waitForTimeout(50);
    const b2 = await bright();
    ok(b1 > b0 + 40 && Math.abs(b2 - b0) < 1, `Hold to compare shows the first shot alone — its glare (${b0.toFixed(0)} → ${b1.toFixed(0)} → ${b2.toFixed(0)})`);
  }

  // ---------------------------------------------------------------- a shot's corners moved by the keys, snapped back; a shot removed; turned; trimmed
  {
    await page.getByRole('button', { name: /^Shot 2:/ }).click();
    const corners = async () => (await page.locator('canvas.al-shot').getAttribute('data-corners')).split(',').map(Number);
    const h = page.getByRole('slider', { name: 'Top-left corner' }).first();
    await h.focus();
    for (let i = 0; i < 4; i++) await h.press('ArrowRight');
    await h.press('ArrowDown');
    const moved = await corners();
    ok(off(moved, G.shots[1].corners) > 20, `the arrow keys move a corner (${off(moved, G.shots[1].corners).toFixed(1)} px)`);
    await settled();
    await page.getByRole('button', { name: 'Snap to its edges' }).first().click();
    await page.waitForTimeout(300);
    const back = await corners();
    ok(off(back, G.shots[1].corners) < 2, `Snap to its edges puts it back on the print's corner (${off(back, G.shots[1].corners).toFixed(2)} px)`);
    await settled();
    await page.getByRole('button', { name: /^Shot 4:/ }).click();
    await page.getByRole('button', { name: 'Remove this shot' }).click();
    await settled();
    ok(/^3 of 3 shots joined/.test(await report()), `a shot removed: ${(await report()).split('\n')[0]}`);
    const [w, hh] = (await settled()).split('×').map(Number);
    await page.getByRole('button', { name: 'Turn the print a quarter to the right' }).click();
    const [w2, h2] = (await settled()).split('×').map(Number);
    ok(w2 === hh && h2 === w, `turned a quarter: ${w} × ${hh} → ${w2} × ${h2}`);
    const f = await download(page, () => page.getByRole('button', { name: 'Save picture' }).click());
    const turned = decode(f), want = { width: TH, height: TW, data: new Uint8ClampedArray(TW * TH * 4) };
    for (let y = 0; y < TW; y++) for (let x = 0; x < TH; x++) want.data.set(truePrint.data.subarray(4 * ((TH - 1 - x) * TW + y), 4 * ((TH - 1 - x) * TW + y) + 4), 4 * (y * TH + x));
    const d = fitted(resize(turned, TH, TW), want);
    ok(d < 5, `the turned print saved turned clockwise: ${d.toFixed(2)} levels from the truth turned`);
    await page.getByRole('button', { name: 'Turn the print a quarter to the left' }).click();
    await settled();
    // trimmed: a sliver off every side, the rest where it was
    await setSwitch('Trim the edges', true);
    const ts = await settled();
    const ft = await download(page, () => page.getByRole('button', { name: 'Save picture' }).click());
    const tr = decode(ft), dt = fitted(resize(tr, TW, TH), resize(truePrint, TW, TH, 0.006));
    ok(dt < 4, `trimmed (${ts}): ${dt.toFixed(2)} levels from the truth with 0.6 % off each side`);
  }

  // ---------------------------------------------------------------- several prints: four on a table
  await page.getByRole('radio', { name: 'Several prints at once' }).click();
  const sheet = page.locator('canvas.al-sheet');
  const boxes = async () => ((await sheet.getAttribute('data-boxes')) || '').split(';').filter(Boolean).map((b) => b.split(',').map(Number));
  const openSheet = async (name) => {
    await page.locator('input[type=file]').nth(1).setInputFiles(FX(name));
    await page.waitForFunction((n) => document.querySelector('canvas.al-sheet')?.dataset.name === n && document.querySelectorAll('.al-print').length > 0 && document.querySelectorAll('.al-print img').length === document.querySelectorAll('.al-print').length, name, { timeout: 90000 });
    await page.waitForTimeout(300);
  };
  {
    await openSheet('table.jpg');
    const found = await boxes(), m = matchAll(found, truth.table.prints);
    ok(found.length === 4 && m.every((x) => x.err < 3), `four prints on a table found, their corners within ${m.map((x) => `${x.name} ${x.err.toFixed(2)}`).join(', ')} px`);
    // all saved as a .zip
    const z = await download(page, () => page.getByRole('button', { name: 'Save all prints' }).click());
    const files = unzipSync(new Uint8Array(readFileSync(z))), names = Object.keys(files).sort();
    ok(/table-prints\.zip$/.test(z) && names.join(',') === 'table-print-1.jpg,table-print-2.jpg,table-print-3.jpg,table-print-4.jpg', `all four saved in table-prints.zip (${names.join(', ')})`);
    const cat = decode(files['table-print-2.jpg']), chelsea = decode(IMG('chelsea.png'));
    const dc = fitted(resize(cat, chelsea.width, chelsea.height), chelsea);
    ok(dc < 10, `the cat print saved straight: ${dc.toFixed(2)} levels from the picture it was printed from (${cat.width} × ${cat.height})`);
    ok(await page.locator('.result-row').count() === 4, 'the saved prints listed under Saved');
    // print 2 turned and saved on its own
    await page.getByRole('button', { name: 'Turn print 2 a quarter to the right' }).click();
    await page.waitForTimeout(600);
    const one = await download(page, () => page.getByRole('button', { name: 'Save print 2' }).click());
    const t1 = decode(one), want = { width: chelsea.height, height: chelsea.width, data: new Uint8ClampedArray(chelsea.width * chelsea.height * 4) };
    for (let y = 0; y < chelsea.width; y++) for (let x = 0; x < chelsea.height; x++) want.data.set(chelsea.data.subarray(4 * ((chelsea.height - 1 - x) * chelsea.width + y), 4 * ((chelsea.height - 1 - x) * chelsea.width + y) + 4), 4 * (y * chelsea.height + x));
    const dt = fitted(resize(t1, want.width, want.height), want);
    ok(t1.height > t1.width && dt < 10, `print 2 turned a quarter and saved alone: ${t1.width} × ${t1.height}, ${dt.toFixed(2)} levels from its picture turned`);
    // a print added (its corners dragged), and removed
    await page.getByRole('button', { name: 'Add a print' }).click();
    ok((await boxes()).length === 5 && (await page.locator('.al-print').count()) === 5, 'Add a print: a fifth, its corners to drag');
    await page.getByRole('button', { name: 'Remove this print' }).click();
    ok((await boxes()).length === 4, 'Remove this print: four again');
    // a tap on another print chooses it
    const p3 = truth.table.prints[2].corners, sz = (await sheet.getAttribute('data-size')).split('×').map(Number);
    const cx = (p3[0] + p3[2] + p3[4] + p3[6]) / 4, cy = (p3[1] + p3[3] + p3[5] + p3[7]) / 4;
    await sheet.scrollIntoViewIfNeeded();
    const bb2 = await sheet.boundingBox();
    await page.mouse.click(bb2.x + (cx / sz[0]) * bb2.width, bb2.y + (cy / sz[1]) * bb2.height);
    ok((await page.locator('.al-print.sel .al-num').innerText()) === '3', 'a tap on a print chooses it');
  }

  // ---------------------------------------------------------------- an album page: photo corners over one print, one faded
  {
    await openSheet('album.jpg');
    const found = await boxes(), m = matchAll(found, truth.album.prints);
    ok(found.length === 3 && m.every((x) => x.err < 3), `three prints on a black album page found — one under photo corners — within ${m.map((x) => `${x.name} ${x.err.toFixed(2)}`).join(', ')} px`);
    const coffee = decode(IMG('coffee.png')), fp = truth.album.prints[2], bx = fp.border / fp.mm[0] + 0.01, by = fp.border / fp.mm[1] + 0.01;
    const inner = (img) => { // the picture inside the print's white border
      const w = Math.round(img.width * (1 - 2 * bx)), h = Math.round(img.height * (1 - 2 * by)), out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) out.set(img.data.subarray(4 * ((y + Math.round(img.height * by)) * img.width + Math.round(img.width * bx)), 4 * ((y + Math.round(img.height * by)) * img.width + Math.round(img.width * bx) + w)), 4 * y * w);
      return { data: out, width: w, height: h };
    };
    const faded = decode(await download(page, () => page.getByRole('button', { name: 'Save print 3' }).click()));
    await setSwitch('Restore faded colours', true);
    await page.waitForTimeout(800);
    const restored = decode(await download(page, () => page.getByRole('button', { name: 'Save print 3' }).click()));
    const d0 = plain(resize(inner(faded), coffee.width, coffee.height), coffee), d1 = plain(resize(inner(restored), coffee.width, coffee.height), coffee);
    ok(d1 < 0.6 * d0, `the faded print's colours restored: ${d1.toFixed(1)} levels from its picture (faded ${d0.toFixed(1)})`);
    await setSwitch('Restore faded colours', false);
  }

  // ---------------------------------------------------------------- a scanner's lid
  {
    await openSheet('flatbed.jpg');
    const found = await boxes(), m = matchAll(found, truth.flatbed.prints);
    ok(found.length === 3 && m.every((x) => x.err < 3), `three prints on a scanner's white lid found, within ${m.map((x) => `${x.name} ${x.err.toFixed(2)}`).join(', ')} px`);
  }

  // ---------------------------------------------------------------- WCAG 2.2 A / AA in both themes, a print joined and prints found
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await ax.goto(`${base}#/album`);
    await ax.waitForSelector('input[type=file]', { state: 'attached' });
    await ax.locator('input[type=file]').first().setInputFiles([FX('glare-1.jpg'), FX('glare-2.jpg')]);
    await settled(ax);
    await ax.addScriptTag({ content: AXE });
    const run = () => ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    const v1 = await run();
    await ax.getByRole('radio', { name: 'Several prints at once' }).click();
    await ax.locator('input[type=file]').nth(1).setInputFiles(FX('album.jpg'));
    await ax.waitForFunction(() => document.querySelectorAll('.al-print img').length === 3, null, { timeout: 90000 });
    const v2 = await run();
    ok(!v1.length && !v2.length, `axe-core, ${scheme} theme: no WCAG 2.2 A / AA violation in either mode (${[...v1, ...v2].join(' | ')})`);
    await ax.close();
  }

  // ---------------------------------------------------------------- leaving the tab
  {
    const kept = await released(page, 'album');
    ok(!kept.length, `leaving the tab lets go of everything it made (${kept.map((b) => b.type).join(', ')})`);
    ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage(devices['iPhone 13']);
    await ph.goto(`${base}#/album`);
    await ph.waitForSelector('input[type=file]', { state: 'attached' });
    await ph.locator('input[type=file]').first().setInputFiles([FX('glare-1.jpg'), FX('glare-3.jpg')]);
    await settled(ph);
    const bar = await ph.evaluate(() => {
      const a = [...document.querySelectorAll('.actions')].find((x) => x.getClientRects().length);
      const r = a.getBoundingClientRect(), b = a.querySelector('.btn').getBoundingClientRect();
      return { fixed: getComputedStyle(a).position === 'fixed', bottom: Math.round(innerHeight - r.bottom), h: Math.round(b.height), text: a.textContent.trim() };
    });
    ok(bar.fixed && bar.bottom <= 2 && bar.h >= 44 && /Save/.test(bar.text), `phone: Save in the bar at the foot, ${bar.h} px tall (${JSON.stringify(bar)})`);
    ok(/^2 of 2 shots joined/.test(await ph.locator('.al-report').innerText()), 'phone: two shots joined');
    await ph.getByRole('radio', { name: 'Several prints at once' }).click();
    await ph.locator('input[type=file]').nth(1).setInputFiles(FX('table.jpg'));
    await ph.waitForFunction(() => document.querySelectorAll('.al-print img').length === 4, null, { timeout: 90000 });
    ok(true, 'phone: four prints found on the table');
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: no sideways scroll');
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
  }
};
