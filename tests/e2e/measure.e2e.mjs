// Measure from a Photo (#/measure, PC + phones; potentials #80) end to end, on the photos of scripts/make-measure-photos.py
// (tests/fixtures/measure: drawn through a pinhole camera — every corner's place in the photo and every object's size in mm known):
// nothing of the engines before a photo; the page finder finds a large A4 sheet by itself and the corners sit on it; a small sheet on a
// wall it leaves alone and one tap on the sheet finds it; a window's width and height, a book's area, a 55-inch TV, a rug from a floor
// tile — each the scene's own size, inside the range the tab gives; lengths; the units; a point dragged with its loupe; a tap on a
// handle places a point; the reference turned; the reference by four taps; a custom reference; the keyboard; the photo saved with
// its measurements and the surface drawn straight (the window square in it, where it lies on the wall); the measurements copied;
// leaving the tab; WCAG 2.2 A / AA in both themes; the phone (its bar, a pinch).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { imageInfo, decodeInPage } from '../lib/imgcheck.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/measure/${n}`, import.meta.url));

export default async (ctx) => {
  const { base, page: newPage, ok, download, devices, released } = ctx;
  const truth = JSON.parse(readFileSync(FX('truth.json'), 'utf8'));
  const P = truth.photos;
  const page = await newPage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = [];
  // the engines: imgproc, the page finder's worker and network, ONNX Runtime, metacore (the EXIF) — not the tab's own code
  page.on('request', (r) => { const u = r.url(); if (/imgproc[^/]*\.wasm|pagefind\.worker|doccorner|\.onnx|ort-wasm|metacore[^/]*\.wasm/i.test(u)) asked.push(u.replace(/^.*\//, '')); });
  await page.goto(`${base}#/measure`);
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.waitForTimeout(500);
  ok(!asked.length, `nothing of the engines (imgproc, the page finder, ONNX Runtime) is fetched before a photo is chosen (${asked.join(', ')})`);

  // ---------------------------------------------------------------- helpers
  const canvas = page.locator('canvas.ms-canvas');
  const ds = (pg = page) => pg.locator('canvas.ms-canvas').evaluate((el) => ({ ...el.dataset }));
  /** a point of the photo (its pixels) → the page's (CSS px) */
  const at = async (u, v, pg = page) => { const d = await ds(pg), b = await pg.locator('canvas.ms-canvas').boundingBox(); return [b.x + (u - +d.ox) * +d.s, b.y + (v - +d.oy) * +d.s]; };
  /** a point of the photo brought into the part of the window that shows it (below the sticky tab rows, above a phone's bar) */
  const inView = async (u, v, pg = page) => {
    let [x, y] = await at(u, v, pg);
    const [top, bottom] = await pg.evaluate(() => {
      const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--navh')) || 0;
      const bar = [...document.querySelectorAll('.actions')].find((a) => a.getClientRects().length && getComputedStyle(a).position === 'fixed');
      return [nav + 14, (bar ? bar.getBoundingClientRect().top : innerHeight) - 14];
    });
    if (y < top || y > bottom) { await pg.evaluate((d) => window.scrollBy(0, d), y - (top + bottom) / 2); [x, y] = await at(u, v, pg); }
    return [x, y];
  };
  const tap = async (u, v, pg = page) => { const [x, y] = await inView(u, v, pg); await pg.mouse.click(x, y); await pg.waitForTimeout(60); };
  const quadNow = async (pg = page) => { const q = (await ds(pg)).quad; return q ? q.split(',').map(Number) : null; };
  const off = (q, t) => Math.max(...[0, 1, 2, 3].map((i) => Math.hypot(q[2 * i] - t[2 * i], q[2 * i + 1] - t[2 * i + 1])));
  const said = (pg = page) => pg.locator('.ms-said').innerText();
  const hint = () => page.locator('.ms-hint').innerText();
  const items = (pg = page) => pg.locator('.ms-item').evaluateAll((els) => els.map((li) => ({ kind: li.dataset.kind, val: li.querySelector('.ms-val').textContent, more: li.querySelector('.ms-more')?.textContent || '' })));
  const nums = (s) => (s.match(/-?\d[\d,]*(\.\d+)?/g) || []).map((x) => +x.replace(/,/g, ''));
  const tool = (name, pg = page) => pg.getByRole('button', { name, exact: true }).click();
  /** a photo chosen; resolves once the reference has been looked for (found, or not found by itself) */
  const open = async (name, pg = page) => {
    const before = await pg.locator('.ms-said').innerText().catch(() => '');
    await pg.locator('input[type=file]').first().setInputFiles(FX(`${name}.jpg`));
    await pg.waitForFunction((b) => { const t = document.querySelector('.ms-said')?.textContent || ''; return t !== b && /(: found|not found by itself)/.test(t); }, before, { timeout: 90000 });
    return pg.locator('.ms-said').innerText();
  };
  const clearAll = async (pg = page) => { while (await pg.locator('.ms-item').count()) { await pg.locator('.ms-item button').first().click(); await pg.waitForTimeout(30); } };

  // ---------------------------------------------------------------- a large A4 sheet on a desk: the page finder finds it by itself
  {
    const s = await open('desk-a4'), q = await quadNow(), e = q ? off(q, P['desk-a4'].refCorners) : Infinity;
    ok(/^The A4 sheet: found/.test(s) && e < 1, `a large A4 sheet is found by the page finder, its corners snapped within ${e.toFixed(2)} px of where they are ("${s}")`);
    ok(asked.some((u) => /imgproc/.test(u)), `imgproc is fetched with the first photo (${asked.join(', ')})`);
    ok(/^A4 sheet/.test(await page.locator('.ms-ref select').evaluate((el) => el.options[el.selectedIndex].text)), 'the reference is an A4 sheet at first');
    // the phone beside it: Width × height by its corners
    await tool('Width × height');
    const ph = P['desk-a4'].items[0];
    for (let i = 0; i < 4; i++) await tap(ph.corners[2 * i], ph.corners[2 * i + 1]);
    const [it] = await items(), [w, h] = nums(it.val);
    ok(it.kind === 'rect' && /^\d+\.\d × \d+\.\d cm$/.test(it.val) && Math.abs(w - 7.15) < 0.12 && Math.abs(h - 14.7) < 0.15, `the phone lying beside the sheet: ${it.val} (truly 7.15 × 14.7 cm)`);
    ok(/^95 % sure: width ± [\d.]+ cm, height ± [\d.]+ cm · diagonal 16\.\d cm — a 6″ screen$/.test(it.more), `its sureness said for each side, its diagonal and, a phone's shape, its screen size (${it.more})`);
    await clearAll();
  }

  // ---------------------------------------------------------------- a small A4 sheet on a wall: one tap finds it; a window's size
  {
    const W = P['wall-a4'];
    const s = await open('wall-a4');
    ok(/not found by itself/.test(s) && !(await quadNow()), `a sheet this small is not taken from the page finder — the tab asks for a tap ("${s}")`);
    ok(/^Tap the A4 sheet — anywhere on it — to find it, or tap its four corners\.$/.test(await hint()), `the line says what to do (${await hint()})`);
    // a tap on the wall, away from the sheet: no sheet there — it counts as a first corner
    await tap(300, 300);
    ok(/^Corner 2 of 4 of the A4 sheet/.test(await hint()), `a tap on the wall finds nothing and is taken as the first of four corners (${await hint()})`);
    await page.keyboard.press('Escape'); // (the canvas is not focused: a cancel by the button)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await tap(...W.tap);
    const q = await quadNow(), e = q ? off(q, W.refCorners) : Infinity;
    ok(/^The A4 sheet: found where you tapped, its corners snapped to its edges/.test(await said()) && e < 1,
      `one tap on the sheet finds it, its corners within ${e.toFixed(2)} px (${await said()})`);
    // its label on the photo: the sheet upright (210 along its first side)
    ok((await page.locator('.ms-warn').innerText()).includes('Snapped to its edges (4 of 4)'), 'the line under the reference says its four edges were snapped to');
    await tool('Width × height');
    for (let i = 0; i < 4; i++) await tap(W.items[0].corners[2 * i], W.items[0].corners[2 * i + 1]);
    let [it] = await items();
    const [w, h] = nums(it.val), more = it.more, pm = more.match(/width ± ([\d.]+) cm, height ± ([\d.]+) cm/);
    ok(Math.abs(w - 120) < 2.4 && Math.abs(h - 135) < 2.7, `the window: ${it.val} (truly 120.0 × 135.0 cm, within 2 %)`);
    ok(pm && Math.abs(w - 120) <= +pm[1] && Math.abs(h - 135) <= +pm[2] && !/screen/.test(more), `its true size inside the ranges given, and it is not taken for a screen (${more})`);
    ok(/^Corner 1 of|Tap the four corners of a window/.test(await hint()), `after the fourth corner the line asks for the next shape (${await hint()})`);
    // the units
    const unitSel = page.locator('select').filter({ has: page.locator('option', { hasText: 'ft + in' }) });
    await unitSel.selectOption('ftin');
    [it] = await items();
    ok(/^3 ft 11(¼|½|¾)? in × 4 ft 5(¼|½|¾)? in$/.test(it.val) || /^3 ft 1\d(¼|½|¾)? in × 4 ft \d(¼|½|¾)? in$/.test(it.val), `in feet and inches: ${it.val}`);
    await unitSel.selectOption('m');
    [it] = await items();
    ok(/^1\.\d\d × 1\.\d\d m$/.test(it.val), `in metres: ${it.val}`);
    await unitSel.selectOption('cm');
    // a length along the window's top
    await tool('Length');
    const c = W.items[0].corners;
    await tap(c[0], c[1]); await tap(c[2], c[3]);
    let all = await items();
    const len = nums(all[1].val)[0];
    ok(all.length === 2 && all[1].kind === 'line' && Math.abs(len - 120) < 3, `a length along its top: ${all[1].val} — ${all[1].more}`);
    // a point dragged (the length's end, drawn over the window's corner): moved 60 px to the left along the top, then put back
    const pre = await items(), before = nums(pre[1].val)[0];
    const [x2, y2] = await inView(c[2], c[3]);
    await page.mouse.move(x2, y2); await page.mouse.down();
    await page.mouse.move(x2 - 20, y2, { steps: 4 });
    await page.mouse.move(x2 - 60, y2, { steps: 4 }); await page.mouse.up();
    const after = await items(), shorter = nums(after[1].val)[0];
    ok(shorter < before - 15 && after[0].val === pre[0].val, `the length's end dragged to the left: ${before} → ${shorter} cm (the window's corner under it left where it was: ${after[0].val})`);
    await page.mouse.move(x2 - 60, y2); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 6 }); await page.mouse.up();
    const back = nums((await items())[1].val)[0];
    ok(Math.abs(back - before) < 1.5, `and back: ${back} cm`);
    // the area of the window
    await tool('Area');
    for (let i = 0; i < 4; i++) await tap(c[2 * i], c[2 * i + 1]);
    ok(await page.getByRole('button', { name: 'Close the shape', exact: true }).isVisible(), '"Close the shape" offered from the third corner on');
    await tap(c[0], c[1]); // the first corner again closes it
    all = await items();
    const area = nums(all[2].val)[0];
    ok(all[2].kind === 'area' && /m²$/.test(all[2].val) && Math.abs(area - 1.62) < 0.06 && /perimeter 5\d\d\.\d cm|perimeter 50\d\.\d cm/.test(all[2].more), `the window's area by tapping round it: ${all[2].val} (truly 1.62 m²) — ${all[2].more}`);
    // a tap on a point (no drag) places a new point there: Length from the window's top-left corner
    await tool('Length');
    await tap(c[0], c[1]); await tap(c[6], c[7]);
    all = await items();
    ok(all.length === 4 && Math.abs(nums(all[3].val)[0] - 135) < 3, `a tap on a corner already marked starts a new length there — the window's left side: ${all[3].val}`);
    // the photo saved with its measurements
    const shot = await download(page, () => page.getByRole('button', { name: 'Save the picture', exact: true }).click());
    const info = imageInfo(shot);
    ok(/wall-a4-measured\.jpg$/.test(shot) && info.type === 'jpeg' && info.width === 1800 && info.height === 1350, `saved as wall-a4-measured.jpg, at the photo's own size (${info.width} × ${info.height})`);
    const mid = [(W.refCorners[0] + W.refCorners[2]) / 2 / 1799, (W.refCorners[1] + W.refCorners[3]) / 2 / 1349];
    const dec = await decodeInPage(page, shot, [mid]);
    ok(dec.px[0][0] > 200 && dec.px[0][2] < 130, `the reference's outline drawn on it in yellow (the middle of its top edge: ${dec.px[0].slice(0, 3)})`);
    // the measurements copied
    await page.getByRole('button', { name: 'Copy the measurements', exact: true }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    ok(/^Measured from a photo against the A4 sheet in it \(210 × 297 mm\):/.test(text) && /\n1\. Width × height: 1\d\d\.\d × 13\d\.\d cm \(width ± [\d.]+ cm, height ± [\d.]+ cm\), diagonal 1\d\d\.\d cm/.test(text) && /\n3\. Area: 1\.\d\d m²/.test(text),
      `the measurements copied as text:\n${text}`);
    // the shapes over the window taken off (an area's tint would colour it), the window's own outline kept
    for (let i = 0; i < 3; i++) await page.locator('.ms-item').nth(1).locator('button').click();
    // the surface drawn straight: the window square, where it lies on the wall
    await page.getByRole('button', { name: 'Draw it straight', exact: true }).click();
    await page.locator('.ms-straight-canvas').waitFor();
    const sd = await page.locator('.ms-straight-canvas').evaluate((el) => ({ ...el.dataset, w: el.width, h: el.height }));
    /** the straight picture's colour at a point of the wall, in mm from the sheet's top-left corner */
    const wallAt = (pts) => page.locator('.ms-straight-canvas').evaluate((el, pts) => {
      const g = el.getContext('2d'), { x0, y0, mpp } = el.dataset;
      return pts.map(([x, y]) => [...g.getImageData(Math.round((x - +x0) / +mpp), Math.round((y - +y0) / +mpp), 1, 1).data]);
    }, pts);
    // the sheet at X 520..730, Y −80..217 of the wall; the window at X −900..300, Y −700..650 — relative to the sheet's corner:
    const rel = (X, Y) => [X - 520, Y + 80];
    const pts = [rel(-300, -670), rel(-300, 620), rel(-870, -25), rel(270, -25), rel(-600, -25), rel(0, -25), rel(-1000, -25), rel(450, -400)];
    const col = await wallAt(pts);
    const frame = col.slice(0, 4).every(([r, g, b]) => r > 215 && Math.abs(r - b) < 18), glass = col.slice(4, 6).every(([r, g, b]) => b > r - 5 || g > r), wallC = col.slice(6).every(([r, g, b]) => r > b + 25);
    ok(frame && glass && wallC, `drawn straight (${sd.w} × ${sd.h} px, ${(+sd.mpp).toFixed(2)} mm a pixel): the window's frame at the middle of each of its four sides, its glass inside, the wall outside — where they are on the wall (${col.map((c) => c.slice(0, 3).join('/')).join(', ')})`);
    const straight = await download(page, () => page.getByRole('button', { name: 'Save the straight picture', exact: true }).click());
    ok(/wall-a4-straight\.jpg$/.test(straight) && imageInfo(straight).width === sd.w, `the straight picture saved (${imageInfo(straight).width} × ${imageInfo(straight).height})`);
    await clearAll();
  }

  // ---------------------------------------------------------------- a bank card on a table: a book's area
  {
    const T = P['table-card'];
    await page.locator('.ms-ref select').first().selectOption('card').catch(() => {});
    const s = await open('table-card');
    if (!(await quadNow())) await tap(...T.tap);
    const e = off(await quadNow(), T.refCorners);
    ok(e < 1, `the card found (${/found/.test(s) ? 'by the page finder' : 'from a tap'}), its corners within ${e.toFixed(2)} px`);
    await tool('Area');
    const b = T.items[0].corners;
    for (let i = 0; i < 4; i++) await tap(b[2 * i], b[2 * i + 1]);
    await page.getByRole('button', { name: 'Close the shape', exact: true }).click();
    const [it] = await items(), a = nums(it.val)[0];
    ok(it.kind === 'area' && /cm²$/.test(it.val) && Math.abs(a - 348.1) < 7, `the book's area: ${it.val} (truly 348.1 cm², 15.2 × 22.9 cm) — ${it.more}`);
    await clearAll();
  }

  // ---------------------------------------------------------------- a TV beside a sheet lying across; the reference turned
  {
    const T = P['tv-a4'];
    await page.locator('.ms-ref select').first().selectOption('a4');
    await open('tv-a4');
    if (!(await quadNow())) await tap(...T.tap);
    ok(off(await quadNow(), T.refCorners) < 1, 'the sheet beside the TV found from a tap');
    await tool('Width × height');
    const c = T.items[0].corners;
    for (let i = 0; i < 4; i++) await tap(c[2 * i], c[2 * i + 1]);
    let [it] = await items();
    const [w, h] = nums(it.val);
    ok(Math.abs(w - 121.76) < 2.5 && Math.abs(h - 68.49) < 1.4 && /a 55″ screen/.test(it.more), `the TV's screen: ${it.val}, ${it.more} (truly 121.8 × 68.5 cm, a 55-inch screen) — the sheet read as lying across`);
    await page.getByRole('button', { name: 'Turn it', exact: true }).click();
    [it] = await items();
    const warn = await page.locator('.ms-warn').innerText();
    ok(/off an A4 sheet’s/.test(warn) && nums(it.val)[0] < 100, `"Turn it" takes the sheet the other way round: the shape said to be off (${warn.split('\n')[0]}), the screen ${it.val}`);
    await page.getByRole('button', { name: 'Turn it', exact: true }).click();
    await clearAll();
  }

  // ---------------------------------------------------------------- a rug from a floor tile; a size of one's own; the corners by hand
  {
    const F = P['floor-tile'];
    await page.locator('.ms-ref select').first().selectOption('tile600');
    await open('floor-tile');
    if (!(await quadNow())) await tap(...F.tap);
    ok(off(await quadNow(), F.refCorners) < 1, 'a floor tile found from a tap: its own edges, not the far side of the joints round it');
    await tool('Width × height');
    const c = F.items[0].corners;
    for (let i = 0; i < 4; i++) await tap(c[2 * i], c[2 * i + 1]);
    let [it] = await items();
    let [w, h] = nums(it.val);
    ok(Math.abs(w - 160) < 3.2 && Math.abs(h - 230) < 4.6 && !/screen/.test(it.more), `the rug beside it: ${it.val} (truly 160.0 × 230.0 cm) — not taken for a screen — ${it.more}`);
    // the same tile as "something else of a size I know", 600 × 600
    await page.locator('.ms-ref select').first().selectOption('custom');
    await page.getByRole('spinbutton', { name: 'Its width in mm' }).fill('600');
    await page.getByRole('spinbutton', { name: 'Its height in mm' }).fill('600');
    await page.waitForTimeout(200);
    [it] = await items();
    [w, h] = nums(it.val);
    ok(Math.abs(w - 160) < 3.2 && Math.abs(h - 230) < 4.6, `a reference of one's own size (600 × 600 mm): the same rug, ${it.val}`);
    // the reference by four taps a few pixels off its corners: snapped onto them
    await page.getByRole('button', { name: 'Tap its corners', exact: true }).click();
    const R = F.refCorners, jit = [2.5, -2, -2.5, 2, 2, 2.5, -2, -2.5];
    for (let i = 0; i < 4; i++) await tap(R[2 * i] + jit[2 * i], R[2 * i + 1] + jit[2 * i + 1]);
    const e = off(await quadNow(), R);
    ok(/its corners tapped, its corners snapped to its edges/.test(await said()) && e < 1, `the tile's four corners tapped a few pixels off, snapped within ${e.toFixed(2)} px (${await said()})`);
    await clearAll();
  }

  // ---------------------------------------------------------------- the keyboard: a crosshair, Enter places, the arrows move
  {
    await tool('Length');
    await canvas.focus();
    await page.keyboard.press('Enter');
    for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Enter');
    const all = await items();
    ok(all.length === 1 && all[0].kind === 'line' && nums(all[0].val)[0] > 0, `with the keyboard alone: Enter, the arrows, Enter — a length (${all[0]?.val})`);
    // a point picked up with Enter and moved with the arrows
    const v0 = nums(all[0].val)[0];
    await page.keyboard.press('Enter'); // on the length's end: picked up
    for (let i = 0; i < 8; i++) await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Enter');
    const v1 = nums((await items())[0].val)[0];
    ok(v1 > v0, `the end picked up with Enter and moved with the arrows: ${v0} → ${v1} cm`);
    const s0 = +(await ds()).s;
    await page.keyboard.press('+');
    ok(+(await ds()).s > s0 * 1.3, 'the + key zooms in');
    await page.keyboard.press('0');
    ok(Math.abs(+(await ds()).s - s0) < 1e-6, '0 shows the whole photo again');
    await clearAll();
  }

  // ---------------------------------------------------------------- WCAG 2.2 A / AA in both themes, a photo open with measurements
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await ax.goto(`${base}#/measure`);
    await ax.waitForSelector('input[type=file]', { state: 'attached' });
    await open('floor-tile', ax);
    if (!(await quadNow(ax))) await tap(...P['floor-tile'].tap, ax);
    await ax.locator('.ms-ref select').selectOption('tile600');
    await ax.getByRole('button', { name: 'Width × height', exact: true }).click();
    const c = P['floor-tile'].items[0].corners;
    for (let i = 0; i < 4; i++) await tap(c[2 * i], c[2 * i + 1], ax);
    await ax.addScriptTag({ content: AXE });
    const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!v.length && (await items(ax)).length === 1, `axe-core, ${scheme} theme: no WCAG 2.2 A / AA violation with a photo and a measurement open (${v.join(' | ')})`);
    await ax.close();
  }

  // ---------------------------------------------------------------- leaving the tab
  {
    const kept = await released(page, 'measure');
    ok(!kept.length, `leaving the tab lets go of everything it made (${kept.join(', ')})`);
    ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);
  }

  // ---------------------------------------------------------------- the phone: the tools in the bar at the foot, a pinch, a tap on a handle
  {
    const ph = await newPage(devices['iPhone 13']);
    await ph.goto(`${base}#/measure`);
    await ph.waitForSelector('input[type=file]', { state: 'attached' });
    await open('tv-a4', ph);
    if (!(await quadNow(ph))) await tap(...P['tv-a4'].tap, ph);
    ok(off(await quadNow(ph), P['tv-a4'].refCorners) < 1.2, 'phone: the sheet found from a tap');
    const bar = await ph.evaluate(() => { const a = document.querySelector('.ms-tools'); const r = a.getBoundingClientRect(); return { fixed: getComputedStyle(a).position === 'fixed', bottom: Math.round(innerHeight - r.bottom), small: [...a.querySelectorAll('.btn')].filter((b) => b.getBoundingClientRect().height < 44).length }; });
    ok(bar.fixed && bar.bottom <= 2 && !bar.small, `phone: Length, Width × height and Area in the bar at the foot, each at least 44 px tall (${JSON.stringify(bar)})`);
    // Width × height: the TV's BR corner lies near the sheet's BL handle — a tap there places a point, it does not grab the handle
    await ph.getByRole('button', { name: 'Width × height', exact: true }).click();
    const c = P['tv-a4'].items[0].corners;
    for (let i = 0; i < 4; i++) await tap(c[2 * i], c[2 * i + 1], ph);
    const [it] = await items(ph);
    ok(it && /a 55″ screen/.test(it.more), `phone: the TV's four corners tapped at the whole photo's size — ${it?.val}, ${it?.more}`);
    // a pinch from 80 to 160 px apart: twice the zoom
    const s0 = +(await ds(ph)).s, b = await ph.locator('canvas.ms-canvas').boundingBox(), M = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const cdp = await ph.context().newCDPSession(ph), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, force: 0.5, radiusX: 5, radiusY: 5 })) });
    await touch('touchStart', [[M.x - 40, M.y, 1], [M.x + 40, M.y, 2]]);
    for (const dd of [50, 60, 70, 80]) await touch('touchMove', [[M.x - dd, M.y, 1], [M.x + dd, M.y, 2]]);
    await touch('touchEnd', []);
    await ph.waitForTimeout(200);
    const s1 = +(await ds(ph)).s;
    ok(Math.abs(s1 / s0 - 2) < 0.05, `phone: a pinch from 80 to 160 px apart zooms in twice (${(s1 / s0).toFixed(3)} ×)`);
    ok((await items(ph)).length === 1, 'phone: the pinch placed no point');
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: no sideways scroll');
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
  }
};
