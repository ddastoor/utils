// Printable Paper (#/paper; potentials #97) end to end. Every kind of paper chosen in the tab, drawn in its preview and saved as a PDF —
// and the preview held to MuPDF's drawing of the saved file, cell by cell (squares of 2 mm at the close-up's 4 px a mm: what is shown is
// what prints; a drawing moved by 1 mm is seen); the options reaching the file (the paper and its orientation, pages, a binding margin on
// alternate sides, the lines' colour); pages drawn alike sharing one content stream; the planners' months and weeks in the file's text;
// letter tracing (its letters' shapes fetched only then; a word set smaller to fit; letters without a shape said); the kinds a radio group
// the arrow keys move through; a length typed out of range refused; US Letter for an American browser, A4 for others; the choices kept
// while the page is open; nothing kept when the tab is left; WCAG 2.2 A / AA in both themes; the phone (one column, the preview under the
// kinds, Save PDF in the bar at the foot, no sideways scroll, 44-px targets).
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { readPng } from '../lib/png.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const K = 72 / 25.4;

export default async (ctx) => {
  const { base, page: newPage, ok, download, released, devices, info } = ctx;
  const mupdf = await import('mupdf');
  const openPdf = (p) => mupdf.Document.openDocument(readFileSync(p), 'application/pdf');

  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const fetched = [];
  page.on('request', (r) => fetched.push(r.url()));
  await page.goto(`${base}#/paper`);
  await page.locator('.pp-canvas').waitFor();
  const n = (pg, k) => pg.evaluate((k) => +(document.querySelector('.tool-body')?.dataset[k] || 0), k);
  /** act, then wait until the preview is drawn again (and a moment for a second drawing: a page that grew changes the box) */
  const redraw = async (act, pg = page) => {
    const k = await n(pg, 'drawn');
    await act();
    await pg.waitForFunction((k) => +(document.querySelector('.tool-body')?.dataset.drawn || 0) > k, k, { timeout: 60000 });
    await pg.waitForTimeout(150);
  };
  await page.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
  const kind = (name, pg = page) => redraw(() => pg.getByRole('radio', { name, exact: true }).click(), pg);
  const choose = (label, value, pg = page) => redraw(() => pg.getByRole('combobox', { name: label, exact: true }).selectOption(value), pg);
  const pick = (group, name, pg = page) => redraw(() => pg.getByRole('group', { name: group, exact: true }).getByRole('radio', { name, exact: true }).click(), pg);
  const flip = (label, on, pg = page) => redraw(async () => { const c = pg.getByRole('checkbox', { name: label }); if ((await c.isChecked()) !== on) await pg.locator('label.switch', { hasText: label }).click(); }, pg);
  const infoLine = (pg = page) => pg.locator('.pp-info').textContent();
  const pageNo = (pg = page) => pg.locator('.pp-pageno').textContent();
  const save = async (pg = page) => {
    const p = await download(pg, () => pg.getByRole('button', { name: 'Save PDF', exact: true }).click());
    await pg.locator('.pp-done .note').waitFor();
    return p;
  };

  // ---------------------------------------------------------------- opening
  const kinds = page.getByRole('radiogroup', { name: 'Kind of paper' }).getByRole('radio');
  ok(await kinds.count() === 10 && await page.getByRole('radio', { name: 'Graph', exact: true }).getAttribute('aria-checked') === 'true',
    `ten kinds of paper as a radio group, Graph chosen (${await kinds.count()})`);
  ok(/Graph paper — 5 mm squares — US Letter · 1 page · 215\.9 × 279\.4 mm/.test(await infoLine()), `an American browser starts on US Letter: ${await infoLine()}`);
  ok(await pageNo() === 'Page 1 of 1' && await page.getByRole('button', { name: 'Previous page' }).isDisabled() && await page.getByRole('button', { name: 'Next page' }).isDisabled(),
    'one page: Previous and Next off');
  ok(/Preview of page 1 of 1: Graph paper — 5 mm squares — US Letter/.test(await page.locator('.pp-canvas').getAttribute('aria-label')), 'the preview is named for what it shows');
  ok(!fetched.some((u) => /\.(ttf|woff2?|wasm)(\?|$)|strokefonts/.test(u)), `nothing heavy at open: ${fetched.filter((u) => /\.(ttf|woff2?|wasm)|strokefonts/.test(u)).map((u) => basename(u)).join(', ') || 'no font, engine or stroke font'}`);
  {
    const gb = await newPage({ viewport: { width: 1366, height: 900 }, locale: 'en-GB' });
    await gb.goto(`${base}#/paper`);
    await gb.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    ok(/A4 · 1 page · 210 × 297 mm/.test(await infoLine(gb)), `a British browser starts on A4: ${await infoLine(gb)}`);
    await gb.close();
  }

  // the kinds: a radio group the arrow keys, Home and End move through
  await page.getByRole('radio', { name: 'Graph', exact: true }).focus();
  await redraw(() => page.keyboard.press('ArrowRight'));
  const focused = () => page.evaluate(() => document.activeElement?.textContent);
  ok(await focused() === 'Dot grid' && await page.getByRole('radio', { name: 'Dot grid' }).getAttribute('aria-checked') === 'true', `→ chooses the next kind and keeps the focus (${await focused()})`);
  await redraw(() => page.keyboard.press('End'));
  ok(await focused() === 'Planner', `End: the last kind (${await focused()})`);
  await redraw(() => page.keyboard.press('ArrowRight'));
  ok(await focused() === 'Graph', `→ on the last goes round to the first (${await focused()})`);
  const tabStops = await kinds.evaluateAll((r) => r.filter((x) => x.tabIndex === 0).length);
  ok(tabStops === 1, `one tab stop among the kinds (${tabStops})`);

  // ---------------------------------------------------------------- the preview against the saved PDF
  // the preview's pixels and MuPDF's drawing of the file's same page at the preview's scale, both made grey the same way, averaged over
  // cells of `cell` mm: the mean and the largest difference of a cell (0 – 255) and the cells more than 16 apart; `shift` moves MuPDF's
  // drawing that many mm to the right and down (the check must see it)
  const compare = async (pdf, { cell = 2, shift = 0 } = {}) => {
    const c = await page.evaluate(() => { const c = document.querySelector('.pp-canvas'); return { url: c.toDataURL('image/png'), scale: +c.dataset.scale, page: +c.dataset.page }; });
    const png = readPng(Buffer.from(c.url.slice(c.url.indexOf(',') + 1), 'base64'));
    const f = c.scale / K, pix = openPdf(pdf).loadPage(c.page).toPixmap(mupdf.Matrix.scale(f, f), mupdf.ColorSpace.DeviceRGB, false, true);
    const W = pix.getWidth(), H = pix.getHeight(), st = pix.getStride(), d = pix.getPixels().slice();
    const cs = cell * c.scale, sh = Math.round(shift * c.scale);
    const nx = Math.floor(Math.min(png.width, W) / cs), ny = Math.floor(Math.min(png.height, H) / cs);
    let sum = 0, max = 0, over = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = Math.round(i * cs), x1 = Math.round((i + 1) * cs), y0 = Math.round(j * cs), y1 = Math.round((j + 1) * cs);
      let a = 0, b = 0, k = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const p = (y * png.width + x) * 4, xs = Math.min(W - 1, Math.max(0, x - sh)), ys = Math.min(H - 1, Math.max(0, y - sh)), q = ys * st + xs * 3;
        a += 0.3 * png.data[p] + 0.59 * png.data[p + 1] + 0.11 * png.data[p + 2];
        b += 0.3 * d[q] + 0.59 * d[q + 1] + 0.11 * d[q + 2];
        k++;
      }
      const e = Math.abs(a - b) / k;
      sum += e; if (e > max) max = e; if (e > 16) over++;
    }
    return { mean: +(sum / (nx * ny)).toFixed(2), max: Math.round(max), over, cells: nx * ny, size: [png.width, png.height, W, H] };
  };
  const same = (r) => r.mean < 1.5 && r.over <= Math.max(2, r.cells * 0.002);
  const said = (r) => `mean ${r.mean}, largest ${r.max}, ${r.over} of ${r.cells} cells over 16`;

  // close up (4 px a mm) and black lines of 0.4 mm: a line missing or moved shows in its cells
  await redraw(() => page.getByRole('radio', { name: 'Close up', exact: true }).click());
  {
    const w = await page.locator('.pp-canvas').evaluate((c) => parseFloat(c.style.width));
    ok(Math.abs(w - 215.9 * 4) < 0.01 && await page.locator('.pp-scroll.close').count() === 1, `Close up: the page at 4 px a mm (${w} px wide), in a box of its own that scrolls`);
  }
  await redraw(() => page.getByRole('radio', { name: 'Black', exact: true }).click());
  await choose('Line weight', '0.4');

  const files = {};
  const kindsToCheck = [
    ['Graph', async () => { await choose('Heavier lines', '2'); await choose('At the top', 'name'); await flip('Page numbers', true); await flip('A 100 mm line at the foot', true); }],
    ['Dot grid', async () => {}],
    ['Lined', async () => { await pick('Layout', 'Cornell notes'); }],
    ['Isometric', async () => {}],
    ['Hexagons', async () => { await pick('Hexagons', 'Pointed top'); }],
    ['Music', async () => { await choose('Staves', 'grand'); await choose('Bar lines', '4'); }],
    ['Handwriting', async () => { await choose('Lines', 'india'); }],
    ['Calligraphy', async () => {}],
    ['Letter tracing', async () => {}],
    ['Planner', async () => { await redraw(() => page.getByLabel('The first month').fill('2026-12-01')); }],
  ];
  for (const [name, setUp] of kindsToCheck) {
    if (name === 'Letter tracing') {
      const before = fetched.length;
      await kind(name);
      ok(fetched.slice(before).some((u) => /strokefonts/.test(u)) && !fetched.slice(0, before).some((u) => /strokefonts/.test(u)), 'the tracing letters\' shapes are fetched when Letter tracing is first chosen');
    } else await kind(name);
    await setUp();
    const title = (await infoLine()).split(' · ')[0];
    const pdf = await save();
    files[name] = pdf;
    const doc = openPdf(pdf), pages = doc.countPages(), [x0, y0, x1, y1] = doc.loadPage(0).getBounds();
    const want = await n(page, 'pages');
    ok(pages === want && Math.abs(x1 - x0 - 612) < 0.01 && Math.abs(y1 - y0 - 792) < 0.01,
      `${name}: the PDF's ${pages} page(s) of ${+(x1 - x0).toFixed(2)} × ${+(y1 - y0).toFixed(2)} pt as the tab says (${want}, US Letter 612 × 792)`);
    const fileName = basename(pdf).replace(/^\d+-/, '');
    ok(/^[a-z0-9-]+\.pdf$/.test(fileName) && fileName.endsWith('-us-letter.pdf'), `${name}: saved as ${fileName} (${title})`);
    const r = await compare(pdf);
    ok(same(r), `${name}: the preview is MuPDF's drawing of the saved page, square for square (${said(r)})`);
    if (name === 'Graph' || name === 'Lined' || name === 'Letter tracing') {
      const moved = await compare(pdf, { shift: 1 });
      ok(!same(moved) && moved.mean > r.mean * 3, `${name}: … and the check sees the drawing moved by 1 mm (${said(moved)}; in place: mean ${r.mean})`);
    }
  }
  {
    // the graph page's words: the name and date line at the top, "Page 1 of 1", the check line's words
    const t = openPdf(files.Graph).loadPage(0).toStructuredText('').asText();
    ok(/Name/.test(t) && /Date/.test(t) && /This line is 100 mm long/.test(t) && !/Page 1 of 1/.test(t), `the graph page's words are text in the file (a single page has no page number): ${t.replace(/\s+/g, ' ').slice(0, 160)}`);
    const t2 = openPdf(files.Planner).loadPage(0).toStructuredText('').asText();
    ok(/December 2026/.test(t2) && /Mon/.test(t2) && /\b31\b/.test(t2), 'the planner\'s month: December 2026, its weekdays and days');
  }

  // ---------------------------------------------------------------- more pages, a binding margin, other paper
  await kind('Graph');
  await choose('Paper', 'a5');
  await pick('Orientation', 'Landscape');
  await choose('For a binder or file', 'both');
  await choose('Punch holes', 'iso2');
  await redraw(() => page.getByLabel('Pages', { exact: true }).fill('3'));
  ok(await pageNo() === 'Page 1 of 3' && /A5 landscape · 3 pages · 210 × 148 mm/.test(await infoLine()), `three pages of A5 across: ${await pageNo()} · ${await infoLine()}`);
  await redraw(() => page.getByRole('button', { name: 'Next page' }).click());
  ok(await pageNo() === 'Page 2 of 3' && !(await page.getByRole('button', { name: 'Previous page' }).isDisabled()), `Next: ${await pageNo()}`);
  {
    const pdf = await save();
    const doc = openPdf(pdf);
    const [, , w, hgt] = doc.loadPage(0).getBounds();
    ok(doc.countPages() === 3 && Math.abs(w - 595.276) < 0.01 && Math.abs(hgt - 419.528) < 0.01, `the file: 3 pages of ${w.toFixed(2)} × ${hgt.toFixed(2)} pt (A5 across)`);
    const r = await compare(pdf);
    ok(same(r), `page 2 (the binding margin on the right): the preview is the file's page 2 (${said(r)})`);
    ok(/Page 2 of 3/.test(doc.loadPage(1).toStructuredText('').asText()), 'page 2 is numbered "Page 2 of 3"');
  }
  await flip('Page numbers', false);
  {
    // two-sided without page numbers: odd pages alike, even pages alike — the odd pages share a content stream, and the even ones theirs
    const doc = openPdf(await save());
    const refs = [0, 1, 2].map((i) => doc.loadPage(i).getObject().get('Contents').asIndirect());
    ok(refs[0] === refs[2] && refs[0] !== refs[1], `pages drawn alike share one drawing in the file (contents ${refs.join(', ')})`);
    const ps = doc.getTrailer().get('Root').get('ViewerPreferences').get('PrintScaling');
    ok(ps && ps.asName() === 'None', 'the file asks a reader to print it at its size (PrintScaling /None)');
  }
  await choose('For a binder or file', 'none');
  await choose('Paper', 'letter');
  await pick('Orientation', 'Portrait');
  await redraw(() => page.getByLabel('Pages', { exact: true }).fill('1'));

  // a length typed: out of range refused, in range taken
  await page.getByRole('combobox', { name: 'Squares', exact: true }).selectOption('other'); // nothing changes until a length is typed
  const other = page.getByLabel('Squares in millimetres');
  await other.fill('0.2');
  await page.waitForTimeout(300);
  ok(await other.evaluate((e) => !e.validity.valid && /From 0.5 to 50 mm/.test(e.validationMessage)) && /5 mm squares/.test(await infoLine()), 'Other: 0.2 mm is refused with the range, the squares stay 5 mm');
  await redraw(() => other.fill('3'));
  ok(/Graph paper — 3 mm squares/.test(await infoLine()), `Other: 3 mm taken (${await infoLine()})`);
  await choose('Squares', '5');

  // ---------------------------------------------------------------- the planners
  await kind('Planner');
  await redraw(() => page.getByLabel('How many months').fill('3'));
  {
    const doc = openPdf(await save());
    const t = [0, 1, 2].map((i) => doc.loadPage(i).toStructuredText('').asText());
    ok(doc.countPages() === 3 && /December 2026/.test(t[0]) && /January 2027/.test(t[1]) && /February 2027/.test(t[2]), 'three months from December 2026: December, January, February, a page each');
  }
  await pick('Page', 'Week');
  await redraw(() => page.getByLabel('The first date').fill('2026-12-31'));
  {
    const t = openPdf(await save()).loadPage(0).toStructuredText('').asText();
    ok(/28 December 2026 – 3 January 2027/.test(t) && /Week 53/.test(t), `the week of 31 December 2026: 28 December 2026 – 3 January 2027, ISO week 53 (${t.replace(/\s+/g, ' ').slice(0, 90)})`);
  }
  await pick('Page', 'Day');
  await flip('24-hour clock', true);
  {
    const t = openPdf(await save()).loadPage(0).toStructuredText('').asText();
    ok(/Thursday/.test(t) && /31 December 2026/.test(t) && /06:00/.test(t) && /21:00/.test(t) && !/\b(5|05):00/.test(t), `a day page: Thursday, 31 December 2026, the hours from 06:00 to 21:00 (${t.replace(/\s+/g, ' ').slice(0, 80)})`);
  }
  await page.getByLabel('The first date').fill('');
  await page.waitForTimeout(300);
  ok(/Choose the first date of the planner/.test(await page.locator('.pp-said').textContent()) && await page.getByRole('button', { name: 'Save PDF' }).isDisabled(),
    'no first date: said, and Save off');
  await redraw(() => page.getByLabel('The first date').fill('2026-12-31'));

  // ---------------------------------------------------------------- letter tracing: words of one's own
  await kind('Letter tracing');
  // words of one's own, the box still empty: no page — what to do said, Save off (it used to throw while drawing nothing)
  await page.getByRole('combobox', { name: 'Letters', exact: true }).selectOption('words');
  await page.getByLabel('Words to trace').waitFor();
  await page.waitForTimeout(300);
  ok(/Type the words or names to trace/.test(await page.locator('.pp-said').textContent()) && await page.getByRole('button', { name: 'Save PDF' }).isDisabled()
    && await page.locator('.pp-canvas').isHidden() && !page.errors.length, `words not typed yet: said, no preview, Save off (${page.errors.join(' | ')})`);
  await redraw(() => page.getByLabel('Words to trace').fill('Asha\nनमस्ते\nSupercalifragilisticexpialidocious'));
  {
    const s = await page.locator('.pp-said').textContent();
    ok(/have no shape for “न”/.test(s) && /left out/.test(s), `a letter without a shape is said: ${s.slice(0, 120)}`);
    ok(/“Supercalifragilisticexpialidocious” is set smaller to fit a row/.test(s), 'a word too long for a row is set smaller, and said');
  }
  await pick('Style', 'Cursive');
  {
    const pdf = await save();
    const r = await compare(pdf);
    ok(same(r), `cursive words: the preview is the saved page (${said(r)})`);
  }
  await choose('Letters', 'caps');
  await pick('Style', 'Print');

  // ---------------------------------------------------------------- kept while the page is open, and let go when the tab is left
  await kind('Hexagons');
  await page.evaluate(() => { location.hash = '#/'; });
  await page.locator('.tile').first().waitFor();
  await page.evaluate(() => { location.hash = '#/paper'; });
  await page.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
  ok(await page.getByRole('radio', { name: 'Hexagons', exact: true }).getAttribute('aria-checked') === 'true' && await page.getByRole('radio', { name: 'Close up', exact: true }).getAttribute('aria-checked') === 'true'
    && await page.getByRole('radio', { name: 'Black', exact: true }).getAttribute('aria-checked') === 'true',
    'back in the tab: the kind, the close-up and the colour as they were');
  const left = await released(page, 'paper');
  ok(!left.length, `leaving the tab keeps nothing (${left.length} blob URLs)`);
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);

  // ---------------------------------------------------------------- WCAG 2.2 A / AA, both themes
  const ax = async (pg, what) => {
    await pg.evaluate(() => window.scrollTo(0, 0));
    await pg.waitForTimeout(150);
    await pg.addScriptTag({ content: AXE });
    const r = await pg.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    const v = r.violations.map((x) => `${x.id} (${x.nodes.length}: ${x.nodes.slice(0, 3).map((n) => `${n.target} — ${String(n.failureSummary).replace(/\s+/g, ' ').slice(0, 220)}`).join(' | ')})`);
    ok(!v.length, `${what}: no WCAG 2.2 A / AA violations (${v.join('; ')})`);
  };
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(`${base}#/paper`);
    await pg.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    await ax(pg, `graph paper, ${scheme}`);
    await kind('Planner', pg);
    await pick('Page', 'Day', pg);
    await ax(pg, `a day planner, ${scheme}`);
    await kind('Letter tracing', pg);
    await pg.getByRole('combobox', { name: 'Letters', exact: true }).selectOption('words');
    await redraw(() => pg.getByLabel('Words to trace').fill('Meera'), pg);
    await ax(pg, `letter tracing with words, ${scheme}`);
    ok(!pg.errors.length, `${scheme}: no page errors (${pg.errors.join(' | ')})`);
    await pg.close();
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage({ ...devices['iPhone 13'], bypassCSP: true }); // axe-core is put in as a script of its own
    await ph.goto(`${base}#/paper`);
    await ph.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    const lay = await ph.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const bar = document.querySelector('.actions'), b = bar.getBoundingClientRect(), cv = r('.pp-canvas'), sc = r('.pp-scroll');
      return {
        wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        order: r('.pp-a-kinds').top < r('.pp-right').top && r('.pp-right').top < r('.pp-a-opts').top && r('.pp-a-opts').top < r('.pp-a-page').top,
        fixed: getComputedStyle(bar).position === 'fixed', bottom: Math.round(innerHeight - b.bottom), text: bar.textContent,
        fits: cv.width <= sc.width && cv.width > 250,
      };
    });
    ok(lay.wide, 'phone: nothing wider than the screen');
    ok(lay.order, 'phone: one column — the kinds, the preview under them, then the options and the page');
    ok(lay.fixed && lay.bottom <= 1 && /Save PDF/.test(lay.text), `phone: Save PDF in the bar at the foot (${JSON.stringify({ fixed: lay.fixed, bottom: lay.bottom })})`);
    ok(lay.fits, 'phone: the whole page as wide as its box');
    const small = await ph.evaluate(() => [...document.querySelectorAll('.pp-kind, .pp-sw, .pp-any, .pp-nav, .tool-body .seg-btn, .tool-body select')]
      .filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent?.trim() || e.getAttribute('aria-label') || e.tagName, Math.round(r.width), Math.round(r.height)]; })
      .filter(([, w, h]) => w < 44 || h < 44));
    ok(!small.length, `phone: every control at least 44 × 44 px (${small.map((s) => s.join(' ')).join(', ')})`);
    const pdf = await save(ph);
    ok(openPdf(pdf).countPages() === 1, 'phone: Save PDF gives the file');
    await ax(ph, 'phone');
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
    await ph.close();
  }
  info(`files: ${Object.entries(files).map(([k, v]) => `${k} ${basename(v).replace(/^\d+-/, '')}`).join(' · ')}`);
};
