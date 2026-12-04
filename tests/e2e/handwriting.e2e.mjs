// Handwriting Analysis (#/handwriting, PC + phones; potentials #103) end to end, on the pages of scripts/make-hand-pages.py
// (tests/fixtures/hand: handwriting fonts written onto paper and photographed through a pinhole camera, scanned, held sideways, from
// close up — every line, word, letter height, slant, gap and margin known): nothing of the engines before a photo; the page found and its
// corners on the paper's own; its paper told by its shape (A4, US Letter) and chosen by hand (A5, another size); each page's measures
// as written; a scan (no page in it: the whole picture, A4's shape); a page photographed sideways and one upside down, turned upright;
// a close-up (no page edges: sizes against the letters' height), and one held sideways; the corners moved by the keys and found
// again; turned by hand (the turn stands); a photo without writing; the newest photo wins; the marks drawn on the page; the report
// copied (with its "for fun" disclaimer); the page saved; leaving the tab; WCAG 2.2 A / AA in both themes; the phone.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, isAbsolute } from 'node:path';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (n) => fileURLToPath(new URL(`../fixtures/hand/${n}`, import.meta.url));
const IMG = (n) => fileURLToPath(new URL(`../fixtures/images/${n}`, import.meta.url));

export default async (ctx) => {
  const { base, page: newPage, ok, download, devices, released } = ctx;
  const truth = JSON.parse(readFileSync(FX('truth.json'), 'utf8'));
  const page = await newPage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = [];
  page.on('request', (r) => { const u = r.url(); if (/imgproc[^/]*\.wasm|pagefind\.worker|doccorner|\.onnx|ort-wasm|metacore[^/]*\.wasm/i.test(u)) asked.push(u.replace(/^.*\//, '')); });
  await page.goto(`${base}#/handwriting`);
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.waitForTimeout(500);
  ok(!asked.length, `nothing of the engines (imgproc, the page finder, ONNX Runtime) is fetched before a photo is chosen (${asked.join(', ')})`);

  // ---------------------------------------------------------------- helpers
  const ds = (pg = page) => pg.evaluate(() => ({ ...(document.querySelector('[data-measured]')?.dataset || {}) }));
  const count = async (pg = page) => +((await ds(pg)).measured || 0);
  /** wait for the next measurement after `before` */
  const next = (before, pg = page) => pg.waitForFunction((b) => +(document.querySelector('[data-measured]')?.dataset.measured || 0) > b, before, { timeout: 120000 });
  /** a photo chosen (a fixture's name, or { name, mimeType, buffer }); resolves once it has been measured */
  const open = async (f, pg = page) => {
    const before = await count(pg);
    await pg.locator('input[type=file]').first().setInputFiles(typeof f === 'string' ? (isAbsolute(f) ? f : FX(f)) : f);
    await next(before, pg);
    await pg.waitForTimeout(150);
  };
  /** the rows shown: label (without its note) → value; and the summary line */
  const rows = (pg = page) => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('.hw-row')].map((r) => {
    const l = r.querySelector('.hw-label'); return [l.childNodes[0].textContent.trim(), r.querySelector('.hw-value').textContent.trim()];
  })));
  const summary = (pg = page) => pg.locator('.hw-summary').innerText();
  const status = (pg = page) => pg.locator('.hw-status').innerText();
  /** the numbers of a text ("−14.3°", "3.4 mm (1.24 × …)", "67 % / 32 % / 1 %") */
  const nums = (s) => (String(s).replace(/−/g, '-').match(/[-+]?\d+(\.\d+)?/g) || []).map(Number);
  const lw = (s) => { const m = s.match(/^(\d+) lines?, (\d+) words?/); return m ? { lines: +m[1], words: +m[2] } : { lines: 0, words: 0 }; };
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const rel = (a, b, tol) => Math.abs(a - b) <= tol * Math.abs(b);
  /** a fixture photo turned q quarters clockwise (drawn in the page; JPEG) */
  const turned = async (file, q, name) => ({
    name, mimeType: 'image/jpeg',
    buffer: Buffer.from(await page.evaluate(async ({ b64, q }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const img = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      const c = document.createElement('canvas'), sw = q % 2;
      c.width = sw ? img.height : img.width; c.height = sw ? img.width : img.height;
      const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate((q * Math.PI) / 2); g.drawImage(img, -img.width / 2, -img.height / 2);
      const u8 = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92))).arrayBuffer());
      let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return btoa(s);
    }, { b64: readFileSync(FX(file)).toString('base64'), q }), 'base64'),
  });
  /** the measures of a page against its truth (sizes in mm when `mm`) */
  const check = async (what, tr, { mm = true, words = 0.05, pg = page } = {}) => {
    const r = await rows(pg), s = lw(await summary(pg)), out = [];
    out.push([`${s.lines} lines (truth ${tr.lines})`, s.lines === tr.lines]);
    out.push([`${s.words} words (truth ${tr.words})`, rel(s.words, tr.words, words) || (words > 0.2 && s.words >= 0.7 * tr.words)]);
    out.push([`slant ${r['The letters lean']} (truth ${tr.slantDeg.toFixed(1)}°)`, near(nums(r['The letters lean'])[0], tr.slantDeg, 1.5)]);
    if (mm) {
      out.push([`letter height ${r['Letter height (the small letters: a, e, m, o …)']} (truth ${tr.xHeightMm.toFixed(2)} mm)`, rel(nums(r['Letter height (the small letters: a, e, m, o …)'])[0], tr.xHeightMm, 0.08)]);
      out.push([`lines ${nums(r['Between lines'])[0]} mm apart (truth ${tr.lineSpacingMm.toFixed(2)})`, rel(nums(r['Between lines'])[0], tr.lineSpacingMm, 0.04)]);
      out.push([`left margin ${nums(r.Left)[0]} mm (truth ${tr.leftMarginMm.toFixed(1)})`, near(nums(r.Left)[0], tr.leftMarginMm, 1.6)]);
      if (tr.font !== 'homemade') out.push([`words ${nums(r['Between words'])[0]} mm apart (truth ${tr.wordGapMm.toFixed(2)})`, near(nums(r['Between words'])[0], tr.wordGapMm, 0.08 * tr.wordGapMm + 0.06)]);
    } else {
      out.push([`words ${nums(r['Between words'])[0]} letter heights apart (truth ${(tr.wordGapMm / tr.xHeightMm).toFixed(2)})`, rel(nums(r['Between words'])[0], tr.wordGapMm / tr.xHeightMm, 0.12)]);
      out.push(['no millimetres', !Object.values(r).some((v) => /\bmm\b/.test(v)) && !('Left' in r)]);
    }
    const bad = out.filter((x) => !x[1]);
    ok(!bad.length, `${what}: ${out.map((x) => x[0]).join(', ')}${bad.length ? ` — off: ${bad.map((x) => x[0]).join('; ')} (${(await summary(pg)).split('\n')[0]}; ${JSON.stringify(await ds(pg))})` : ''}`);
  };
  /** the corners found against the truth (px of the photo) */
  const cornersOff = async (tr, pg = page) => {
    const q = (await ds(pg)).quad.split(',').map(Number);
    return Math.max(...[0, 1, 2, 3].map((i) => Math.hypot(q[2 * i] - tr.corners[2 * i], q[2 * i + 1] - tr.corners[2 * i + 1])));
  };

  // ---------------------------------------------------------------- a page photographed on a desk: found, A4, measured
  {
    const tr = truth.kalam;
    await open('kalam.jpg');
    const d = await ds();
    ok(d.paper === 'a4' && d.turns === '0', `kalam: the page found and taken for A4, upright (${JSON.stringify({ paper: d.paper, turns: d.turns })})`);
    const off = await cornersOff(tr);
    ok(off < 12, `kalam: its corners found on the paper's own, within ${off.toFixed(1)} px of a 2,100 px photo`);
    ok(/^The page: found/.test(await status()), `kalam: "${await status()}"`);
    await check('kalam (A4)', tr);
    const r = await rows();
    ok(/to the right/.test(await page.locator('.hw-row', { hasText: 'The letters lean' }).innerText()), 'kalam: its slant named "to the right"');
    ok(nums(r['Letters joined to the next'])[0] <= 15, `kalam: printed letters, ${r['Letters joined to the next']} joined`);
    ok(near(nums(r['Top / bottom'])[0], tr.topMarginMm, 1.6), `kalam: top margin ${r['Top / bottom']} (truth ${tr.topMarginMm.toFixed(1)} mm)`);
    ok(near(nums(r.Right)[0], tr.rightMarginMm, 2.1), `kalam: right margin ${r.Right} (truth ${tr.rightMarginMm.toFixed(1)} mm, the last line left out)`);
    ok(rel(nums(r['Stroke width'])[0], tr.strokeMmPixels, 0.2), `kalam: strokes ${r['Stroke width']} wide (truth ${tr.strokeMmPixels.toFixed(2)} mm)`);
    // the reading, under its disclaimer
    const fun = await page.locator('.card', { hasText: 'What graphology reads into it' }).innerText();
    ok(/For fun only/.test(fun) && /have not shown that graphology can read character/.test(fun) && /A right slant is read as/.test(fun),
      'kalam: the reading under "For fun only … studies have not shown that graphology can read character", the slant read');
    // the page drawn with what was measured: the baselines in red
    const red = () => page.locator('canvas.hw-page').evaluate((c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) n++;
      return { n, w: c.width, h: c.height, lines: c.dataset.lines };
    });
    const withMarks = await red();
    await page.locator('label.switch', { hasText: 'Show what was measured' }).click();
    const without = await red();
    ok(withMarks.n > 2000 && without.n < 50 && withMarks.lines === '15' && withMarks.w <= 900,
      `the page drawn (${withMarks.w} × ${withMarks.h}) with its 15 baselines in red (${withMarks.n} red pixels; ${without.n} with the marks off)`);
    await page.locator('label.switch', { hasText: 'Show what was measured' }).click();
  }

  // ---------------------------------------------------------------- the report copied; the page saved
  {
    await page.getByRole('button', { name: 'Copy the report' }).click();
    await page.waitForTimeout(200);
    const text = await page.evaluate(() => navigator.clipboard.readText());
    ok(/15 lines/.test(text) && /A4/.test(text) && /Letter height/.test(text) && /For fun only/.test(text) && /A right slant is read as/.test(text),
      `Copy the report: the measures, the paper, the reading and its disclaimer (${text.length} characters)`);
    const path = await download(page, () => page.getByRole('button', { name: 'Save the page' }).click());
    const buf = readFileSync(path), name = basename(path).replace(/^\d+-/, '');
    ok(name === 'kalam-handwriting.jpg' && buf[0] === 0xff && buf[1] === 0xd8 && buf.length > 50000, `Save the page: ${name}, a JPEG of ${buf.length} bytes`);
  }

  // ---------------------------------------------------------------- US Letter by its shape; A5 chosen by hand; another size
  {
    const tr = truth['shadows-letter'];
    await open('shadows-letter.jpg');
    const d = await ds();
    ok(d.paper === 'letter', `shadows: taken for US Letter by its shape (${d.paper}, the page ${(await cornersOff(tr)).toFixed(1)} px off its corners)`);
    await check('shadows (US Letter)', tr);
  }
  {
    const tr = truth['caveat-a5'];
    await open('caveat-a5.jpg');
    ok((await ds()).paper === 'a4', 'caveat: an A5 page has A4\'s shape — taken for A4 until A5 is chosen');
    const sel = page.getByRole('combobox', { name: 'Paper' });
    let before = await count();
    await sel.selectOption('a5'); await next(before);
    ok(/measured on A5/.test(await summary()), `caveat: "${(await summary()).split('\n')[0]}"`);
    await check('caveat (A5 chosen)', tr);
    const asA5 = await rows();
    // another size: 148 × 210 mm is A5 again
    before = await count();
    await sel.selectOption('custom'); await next(before);
    const w = page.getByLabel('Width (mm)'), h = page.getByLabel('Height (mm)');
    ok(await w.isVisible() && await h.isVisible(), 'Another size…: width and height boxes');
    before = await count(); await w.fill('148'); await next(before);
    before = await count(); await h.fill('210'); await next(before);
    const asCustom = await rows();
    ok(asCustom['Letter height (the small letters: a, e, m, o …)'] === asA5['Letter height (the small letters: a, e, m, o …)'] && asCustom.Left === asA5.Left,
      `Another size, 148 × 210 mm: the same as A5 (${asCustom['Letter height (the small letters: a, e, m, o …)']}, left ${asCustom.Left})`);
    before = await count(); await w.fill('20'); await page.waitForTimeout(900);
    ok(await count() === before, 'Another size: a width under 50 mm is not taken');
    before = await count(); await sel.selectOption('a5'); await next(before);
  }

  // ---------------------------------------------------------------- a flatbed scan: the whole picture is the page
  {
    const tr = truth['homemade-scan'];
    await open('homemade-scan.jpg');
    const d = await ds();
    // (A5 was chosen for the last photo: A4's shape, so the reader's choice stays — said on the page)
    ok(d.paper === 'a5' && /whole picture \(a scan/.test(await status()) && /measured on A5/.test(await summary()),
      `the scan: the whole picture is the page; A5, chosen for the photo before, kept (A4's shape) (${d.paper}; "${await status()}")`);
    const before = await count();
    await page.getByRole('combobox', { name: 'Paper' }).selectOption('a4'); await next(before);
    await check('the scan (joined writing)', tr, { words: 0.3 });
    ok(nums((await rows())['Letters joined to the next'])[0] >= 60, `the scan: joined writing, ${(await rows())['Letters joined to the next']}`);
  }

  // ---------------------------------------------------------------- sideways and upside down: turned upright
  {
    const tr = truth['indie-sideways'];
    await open('indie-sideways.jpg');
    const d = await ds();
    ok(d.turns % 2 === 1 || d.turns === '1' || d.turns === '3', `held sideways: turned a quarter (${d.turns})`);
    ok(/lay sideways in the photo: turned upright/.test(await status()), `held sideways: "${await status()}"`);
    await check('held sideways', tr);
  }
  {
    await open(await turned('kalam.jpg', 2, 'kalam-upside-down.jpg'));
    ok((await ds()).turns === '2' && /upside down: turned over/.test(await status()), `upside down: turned over ("${await status()}")`);
    await check('kalam upside down', truth.kalam);
  }

  // ---------------------------------------------------------------- a close-up: no page edges, sizes against the letters' height
  {
    const tr = truth['cedarville-close'];
    await open('cedarville-close.jpg');
    ok((await ds()).paper === 'part' && /no page edges/.test(await status()), `the close-up: part of a page ("${await status()}")`);
    ok(await page.locator('.quad-wrap').isHidden(), 'the close-up: no corners to drag');
    const s = lw(await summary()), r = await rows();
    ok(s.lines >= 8 && near(nums(r['The letters lean'])[0], tr.slantDeg, 1.5), `the close-up: ${s.lines} lines, slant ${r['The letters lean']} (truth ${tr.slantDeg.toFixed(1)}°)`);
    ok(rel(nums(r['Between words'])[0], tr.wordGapMm / tr.xHeightMm, 0.12) && !Object.values(r).some((v) => /\bmm\b/.test(v)) && !('Left' in r),
      `the close-up: words ${r['Between words']} apart (truth ${(tr.wordGapMm / tr.xHeightMm).toFixed(2)}), no millimetres, no margins`);
    const upright = r['The letters lean'];
    // held sideways: the lines found running down, the photo turned
    await open(await turned('cedarville-close.jpg', 1, 'close-sideways.jpg'));
    const r2 = await rows();
    ok((await ds()).paper === 'part' && near(nums(r2['The letters lean'])[0], nums(upright)[0], 1) && lw(await summary()).lines >= 8,
      `the close-up held sideways: turned (${(await ds()).turns}), slant ${r2['The letters lean']} as upright ${upright}`);
    // a paper chosen for it: the whole photo, its corners to drag
    const before = await count();
    await page.getByRole('combobox', { name: 'Paper' }).selectOption('a4'); await next(before);
    ok(await page.locator('.quad-wrap').isVisible() && /drag the corners/.test(await status()), `a paper chosen for a close-up: the whole photo's corners to drag ("${await status()}")`);
  }

  // ---------------------------------------------------------------- the corners by the keys, found again; turned by hand
  {
    await open('kalam.jpg');
    const first = await rows(), q0 = (await ds()).quad;
    const tl = page.getByRole('slider', { name: 'Top-left corner' });
    let before = await count();
    await tl.focus();
    for (let i = 0; i < 4; i++) await tl.press('Shift+ArrowRight');
    await next(before); await page.waitForTimeout(600);
    const moved = await rows();
    ok((await ds()).quad !== q0 && /set by hand/.test(await status()) && moved.Left !== first.Left,
      `a corner moved by the keys: measured again ("${await status()}"; left ${first.Left} → ${moved.Left})`);
    before = await count();
    await page.getByRole('button', { name: 'Find the page again' }).click(); await next(before);
    ok((await rows()).Left === first.Left && /^The page: found/.test(await status()), `Find the page again: back on the page (left ${(await rows()).Left})`);
    // turned by hand: the reader's turn stands — twice is upside down, and the page then reads upside down (few tall letters, many tails)
    before = await count();
    await page.getByRole('button', { name: 'Turn a quarter' }).click(); await next(before);
    ok((await ds()).turns === '1', `Turn a quarter: turned (${(await ds()).turns}), not turned back`);
    before = await count();
    await page.getByRole('button', { name: 'Turn a quarter' }).click(); await next(before);
    const flipped = await rows(), [t0, b0] = nums(first['Top / bottom']), [t1, b1] = nums(flipped['Top / bottom']);
    ok((await ds()).turns === '2' && near(t1, b0, 3) && near(b1, t0, 3), `Turn a quarter twice: upside down as asked — top / bottom ${first['Top / bottom']} → ${flipped['Top / bottom']}`);
    for (const k of [3, 0]) { before = await count(); await page.getByRole('button', { name: 'Turn a quarter' }).click(); await next(before); }
    ok((await ds()).turns === '0' && (await rows())['The letters lean'] === first['The letters lean'], 'four quarter turns: upright again, as first measured');
  }

  // ---------------------------------------------------------------- a photo without writing; the newest photo wins
  {
    await open(IMG('coffee.jpg'));
    const st = await status();
    ok(/No handwriting was found/.test(st) && await page.locator('.hw-sections').isHidden(), `a photo of coffee: "${st}"`);
    const before = await count();
    await page.locator('input[type=file]').first().setInputFiles(FX('kalam.jpg'));
    await page.waitForTimeout(80);
    await page.locator('input[type=file]').first().setInputFiles(FX('patrick-left.jpg'));
    await next(before); await page.waitForTimeout(3000);
    const s = lw(await summary());
    ok(s.lines === truth['patrick-left'].lines, `two photos in a row: the newest measured (${s.lines} lines, patrick's ${truth['patrick-left'].lines})`);
    await check('patrick (ruled paper, a left slant)', truth['patrick-left']);
  }

  // ---------------------------------------------------------------- WCAG 2.2 A / AA in both themes, a page measured
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await ax.goto(`${base}#/handwriting`);
    await ax.waitForSelector('input[type=file]', { state: 'attached' });
    await open('kalam.jpg', ax);
    await ax.addScriptTag({ content: AXE });
    const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!v.length, `axe-core, ${scheme} theme: no WCAG 2.2 A / AA violation (${v.join(' | ')})`);
    await ax.close();
  }

  // ---------------------------------------------------------------- leaving the tab
  {
    const kept = await released(page, 'handwriting');
    ok(!kept.length, `leaving the tab lets go of everything it made (${kept.map((b) => b.type).join(', ')})`);
    ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage(devices['iPhone 13']);
    await ph.goto(`${base}#/handwriting`);
    await ph.waitForSelector('input[type=file]', { state: 'attached' });
    ok(await ph.getByRole('button', { name: 'Use camera' }).count() === 1, 'phone: "Use camera" beside the picker');
    await open('indie-sideways.jpg', ph);
    const bar = await ph.evaluate(() => {
      const a = [...document.querySelectorAll('.actions')].find((x) => x.getClientRects().length);
      const r = a.getBoundingClientRect(), b = a.querySelector('.btn').getBoundingClientRect();
      return { fixed: getComputedStyle(a).position === 'fixed', bottom: Math.round(innerHeight - r.bottom), h: Math.round(b.height), text: a.textContent.trim() };
    });
    ok(bar.fixed && bar.bottom <= 2 && bar.h >= 44 && /Save the page/.test(bar.text), `phone: Save the page in the bar at the foot, ${bar.h} px tall (${JSON.stringify(bar)})`);
    await check('phone: held sideways', truth['indie-sideways'], { pg: ph });
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: no sideways scroll');
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
  }
};
