// Label & Sticker Sheets (#/labels; potentials #18) end to end. The sample addresses on Avery 5160 for an American browser, L7160 for a
// British one; the preview held to MuPDF's drawing of the saved PDF cell by cell (what is shown is what prints; a drawing moved by 1 mm
// is seen); the sheets of each paper and a sheet of one's own (what is wrong with it said, Save refused until it is right); a list in
// blocks or a line a label; one label repeated over two sheets; numbered asset tags with QR codes — every code read back by zbar from
// MuPDF's drawing of the file, and each number's text inside its own label; a spreadsheet (CSV) through a template — a column chip put
// in, an empty column's line dropped, Code 128 barcodes of a column read back; the start label (typed, and a click on the preview);
// ₹ and a wrong check digit said; zint fetched only with the first code, MuPDF only with Save; the choices kept while the page is open;
// nothing kept when the tab is left; WCAG 2.2 A / AA in both themes; the phone (one column, Save PDF in the bar at the foot, 44-px
// targets, no sideways scroll).
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { readPng } from '../lib/png.mjs';
import { readLabelCodes } from '../lib/labelcodes.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const K = 72 / 25.4;

export default async (ctx) => {
  const { base, page: newPage, ok, download, released, devices, info, tmp } = ctx;
  const mupdf = await import('mupdf');
  const sheets = JSON.parse(readFileSync(new URL('../../src/lib/labelsheets.json', import.meta.url), 'utf8')).sheets;
  const sheet = (id) => sheets.find((s) => s.id === id);
  const boxes = (s) => { const out = []; for (let r = 0; r < s.down; r++) for (let c = 0; c < s.across; c++) out.push([s.left + c * s.hp, s.top + r * s.vp, s.w, s.h]); return out; };
  const openPdf = (p) => mupdf.Document.openDocument(readFileSync(p), 'application/pdf');
  /** each label's codes, read by zbar from MuPDF's drawing of the file — label by label, as a scanner is pointed at one */
  const codesOf = (pdf, s, n, pageNo = 0) => readLabelCodes(mupdf, readFileSync(pdf), pageNo, boxes(s).slice(0, n), tmp);
  /** a page's lines of text with their boxes in mm */
  const linesOf = (pdf, pageNo = 0) => {
    const j = JSON.parse(openPdf(pdf).loadPage(pageNo).toStructuredText('preserve-whitespace').asJSON());
    return j.blocks.flatMap((b) => b.lines || []).map((l) => ({ text: l.text, x: l.bbox.x / K, y: l.bbox.y / K, w: l.bbox.w / K, h: l.bbox.h / K }));
  };
  const inLabel = (l, [x, y, w, h]) => l.x >= x - 0.2 && l.y >= y - 0.2 && l.x + l.w <= x + w + 0.2 && l.y + l.h <= y + h + 0.2;

  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const fetched = [];
  page.on('request', (r) => fetched.push(r.url()));
  await page.goto(`${base}#/labels`);
  await page.locator('.lb-canvas').waitFor();
  const n = (pg, k) => pg.evaluate((k) => +(document.querySelector('.tool-body')?.dataset[k] || 0), k);
  /** act, then wait until the preview is drawn again */
  const redraw = async (act, pg = page) => {
    const k = await n(pg, 'drawn');
    await act();
    await pg.waitForFunction((k) => +(document.querySelector('.tool-body')?.dataset.drawn || 0) > k, k, { timeout: 60000 });
    await pg.waitForTimeout(250); // a typed change waits 160 ms before it is drawn; let a second drawing land
  };
  await page.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
  const choose = (label, value, pg = page) => redraw(() => pg.getByRole('combobox', { name: label, exact: true }).selectOption(value), pg);
  const pick = (name, pg = page) => redraw(() => pg.getByRole('radio', { name, exact: true }).click(), pg);
  const flip = (label, on, pg = page) => redraw(async () => { const c = pg.getByRole('checkbox', { name: label }); if ((await c.isChecked()) !== on) await pg.locator('label.switch', { hasText: label }).click(); }, pg);
  const type = (label, value, pg = page) => redraw(() => pg.getByLabel(label, { exact: true }).fill(String(value)), pg);
  const infoLine = (pg = page) => pg.locator('.lb-info').textContent();
  const notes = (pg = page) => pg.locator('.lb-said').textContent();
  const save = async (pg = page) => {
    const p = await download(pg, () => pg.getByRole('button', { name: 'Save PDF', exact: true }).click());
    await pg.locator('.lb-done .note').waitFor();
    return p;
  };

  // ---------------------------------------------------------------- opening
  ok(/^3 labels on 1 page · US Letter · Avery 5160$/.test(await infoLine()), `an American browser: the sample on Avery 5160 (${await infoLine()})`);
  ok(await page.getByRole('combobox', { name: 'Sheet of labels' }).inputValue() === '5160', 'Avery 5160 chosen');
  ok(fetched.some((u) => /NotoSans_400Regular/.test(u)) && !fetched.some((u) => /zxing_full|mupdf/.test(u)),
    `at open: Noto Sans for the sample's words, no code engine and no PDF engine (${fetched.filter((u) => /\.(ttf|wasm)(\?|$)/.test(u)).map((u) => basename(u)).join(', ')})`);
  {
    const gb = await newPage({ viewport: { width: 1366, height: 900 }, locale: 'en-GB' });
    await gb.goto(`${base}#/labels`);
    await gb.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    ok(/^3 labels on 1 page · A4 · Avery L7160$/.test(await infoLine(gb)), `a British browser: A4, Avery L7160 (${await infoLine(gb)})`);
    const a4 = await gb.getByRole('combobox', { name: 'Sheet of labels' }).evaluate((s) => [...s.options].map((o) => o.value));
    ok(a4.length === sheets.filter((s) => s.page === 'a4').length + 1 && a4.at(-1) === 'custom', `A4: ${a4.length - 1} sheets and one of your own`);
    await gb.close();
  }

  // ---------------------------------------------------------------- the preview against the saved PDF
  const compare = async (pdf, { cell = 2, shift = 0, pageNo } = {}) => {
    const c = await page.evaluate(() => { const c = document.querySelector('.lb-canvas'); return { url: c.toDataURL('image/png'), scale: +c.dataset.scale, page: +c.dataset.page }; });
    const png = readPng(Buffer.from(c.url.slice(c.url.indexOf(',') + 1), 'base64'));
    const f = c.scale / K, pix = openPdf(pdf).loadPage(pageNo ?? c.page).toPixmap(mupdf.Matrix.scale(f, f), mupdf.ColorSpace.DeviceRGB, false, true);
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
    return { mean: +(sum / (nx * ny)).toFixed(2), max: Math.round(max), over, cells: nx * ny };
  };
  const same = (r) => r.mean < 1.5 && r.over <= Math.max(2, r.cells * 0.002);
  const said = (r) => `mean ${r.mean}, largest ${r.max}, ${r.over} of ${r.cells} cells over 16`;

  await redraw(() => page.getByRole('radio', { name: 'Close up', exact: true }).click());
  await flip('Show where the labels are (on the preview only)', false);
  await flip('Outlines of the labels (for a test print on plain paper)', true);
  await choose('Largest text', '14');
  {
    const pdf = await save();
    ok(basename(pdf).endsWith('labels-avery-5160.pdf') && fetched.some((u) => /mupdf/.test(u)), `saved as labels-avery-5160.pdf (${basename(pdf)}); MuPDF fetched for it`);
    const doc = openPdf(pdf), b = doc.loadPage(0).getBounds();
    ok(Math.abs(b[2] - 612) < 0.01 && Math.abs(b[3] - 792) < 0.01 && doc.countPages() === 1, `the file: 1 page of ${b[2]} × ${b[3]} pt (US Letter)`);
    const r = await compare(pdf), moved = await compare(pdf, { shift: 1 });
    ok(same(r), `the preview is MuPDF's drawing of the saved page, square for square (${said(r)})`);
    ok(!same(moved), `… and the check sees the drawing moved by 1 mm (${said(moved)})`);
    const s = sheet('5160'), lines = linesOf(pdf), bx = boxes(s);
    const names = ['Ananya Iyer', 'Rahul Mehta', 'Priya Nair'].map((t, i) => [t, lines.find((l) => l.text === t), bx[i]]);
    ok(names.every(([, l, box]) => l && inLabel(l, box)), `each address's first line inside its own label (${names.map(([t, l]) => `${t} at ${l ? `${l.x.toFixed(1)}, ${l.y.toFixed(1)}` : '—'}`).join('; ')})`);
  }
  await flip('Outlines of the labels (for a test print on plain paper)', false);

  // ---------------------------------------------------------------- the sheets
  await choose('Sheet of labels', '5167');
  ok(/^80 labels a sheet: 4 across × 20 down, 44\.45 mm × 12\.7 mm, rounded corners\. The same layout: Avery 5167, 8167\./.test(await page.locator('.lb-sheetinfo').textContent()),
    `a sheet described: ${await page.locator('.lb-sheetinfo').textContent()}`);
  await choose('Sheet of labels', '22805');
  ok(/OnlineLabels OL2681.*test page first/.test(await page.locator('.lb-a-sheet').textContent()), 'a sheet laid out as another maker\'s of its size asks for a test print');
  await redraw(() => page.getByRole('radio', { name: 'A4', exact: true }).click());
  ok(/· A4 · Avery L7160$/.test(await infoLine()), `A4 chosen: its first sheet (${await infoLine()})`);
  // a sheet of one's own: what is wrong with it is said, and Save waits for it
  await choose('Sheet of labels', 'custom');
  ok(await page.getByLabel('Labels across', { exact: true }).inputValue() === '3' && await page.getByLabel('Label width (mm)', { exact: true }).inputValue() === '63.5',
    'a sheet of your own starts from the sheet that was chosen');
  await type('Across, edge to edge (mm)', 50);
  ok(/overlap side by side/.test(await notes()) && await page.getByRole('button', { name: 'Save PDF' }).isDisabled(), `labels that would overlap are said, Save off (${await notes()})`);
  await type('Across, edge to edge (mm)', 66);
  await type('Labels down', 9);
  ok(/taller than A4/.test(await notes()), `a sheet taller than its page is said (${await notes()})`);
  await type('Labels down', 7);
  ok(!/overlap|taller/.test(await notes()) && !(await page.getByRole('button', { name: 'Save PDF' }).isDisabled()) && /your own sheet$/.test(await infoLine()), `put right: Save on (${await infoLine()})`);
  await page.getByRole('radio', { name: 'Inches', exact: true }).click(); // the units change the boxes, not the labels: nothing is drawn again
  ok(await page.getByLabel('Label width (in)', { exact: true }).inputValue() === '2.5', `in inches: 63.5 mm is ${await page.getByLabel('Label width (in)', { exact: true }).inputValue()} in`);
  await page.getByRole('radio', { name: 'Millimetres', exact: true }).click();
  await choose('Sheet of labels', 'l7160');

  // ---------------------------------------------------------------- a list, a line a label
  await pick('One line');
  await type('The labels', 'Meera\nKabir\tClass 4B\tRoll 12\n\nAnil');
  ok(/^3 labels on 1 page/.test(await infoLine()), `a line a label; a tab starts a new line of the label (${await infoLine()})`);
  await pick('A block of lines');

  // ---------------------------------------------------------------- one label, repeated
  await pick('One label, repeated');
  await type('The label', 'From: Ananya Iyer\n12, 4th Cross, Indiranagar\nBengaluru 560038 · ₹ 0 due');
  await type('Sheets to fill', 2);
  ok(/^42 labels on 2 pages · A4/.test(await infoLine()), `one label filling two sheets of 21 (${await infoLine()})`);
  ok(/₹ is written "Rs\."/.test(await notes()), `₹ said (${await notes()})`);
  await type('Start at label', 5);
  ok(/^38 labels on 2 pages/.test(await infoLine()), `from label 5: the first four left for a sheet already used (${await infoLine()})`);
  {
    // a click on the preview's eighth label starts there
    const c = await page.locator('.lb-canvas').evaluate((cv) => { const r = cv.getBoundingClientRect(); return { x: r.left, y: r.top, k: +cv.dataset.css }; });
    const s = sheet('l7160'), [x, y, w, h] = boxes(s)[7];
    await redraw(() => page.mouse.click(c.x + (x + w / 2) * c.k, c.y + (y + h / 2) * c.k));
    ok(await page.getByLabel('Start at label', { exact: true }).inputValue() === '8' && /^35 labels/.test(await infoLine()), `a click on label 8 of the preview starts there (${await infoLine()})`);
  }
  await type('Start at label', 1);

  // ---------------------------------------------------------------- numbered asset tags with QR codes
  ok(!fetched.some((u) => /zxing_full/.test(u)), 'no code engine before a code is chosen');
  await pick('Numbered');
  await type('How many labels', 21);
  await type('Lines above the number', 'Property of Kaveri Software');
  await choose('Code', 'QRCode');
  ok(fetched.some((u) => /zxing_full/.test(u)), 'zint fetched with the first code');
  ok(/The numbers: ASSET-0001, ASSET-0002, ASSET-0003/.test(await page.locator('[data-numbers]').textContent()), 'the numbers shown as they will be');
  {
    const pdf = await save(), s = sheet('l7160'), bx = boxes(s), lines = linesOf(pdf);
    const at = Array.from({ length: 21 }, (_, i) => lines.find((l) => l.text === `ASSET-${String(i + 1).padStart(4, '0')}`));
    ok(at.every((l, i) => l && inLabel(l, bx[i])), `each number inside its own label (${at.filter(Boolean).length} of 21)`);
    const each = codesOf(pdf, s, 21);
    if (each) {
      const right = each.filter((g, i) => g.length === 1 && g[0] === `ASSET-${String(i + 1).padStart(4, '0')}`).length;
      ok(right === 21, `zbar reads each label's QR code — its own number — from MuPDF's drawing of the file, label by label (${right} of 21)`);
    } else ok(true, 'zbarimg is not installed (apt install zbar-tools) — the codes not read back');
    const r = await compare(pdf);
    ok(same(r), `with QR codes, the preview is the saved page (${said(r)})`);
  }

  // ---------------------------------------------------------------- a spreadsheet through a template
  await pick('A spreadsheet');
  const csv = 'Name,Address,Address 2,City,PIN,SKU\nAnanya Iyer,"12, 4th Cross",,Bengaluru,560038,KAV-001\nRahul Mehta,Flat 7B,Bandra West,Mumbai,400050,KAV-002\nPriya Nair,21 Park Street,,Kolkata,700016,KAV-003\n';
  await redraw(() => page.locator('.tool-body input[type=file]').setInputFiles({ name: 'customers.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }));
  ok(/customers\.csv: 3 rows, 6 columns\./.test(await page.locator('[data-table]').textContent()), `the file read: ${await page.locator('[data-table]').textContent()}`);
  ok(await page.getByLabel('On each label', { exact: true }).inputValue() === '{Name}\n{Address}\n{Address 2}\n{City}\n{PIN}\n{SKU}', 'the first template: a column a line');
  await type('On each label', '{Name}\n{Address}\n{Address 2}\n{City} ');
  await redraw(() => page.getByRole('button', { name: '{PIN}', exact: true }).click());
  ok(await page.getByLabel('On each label', { exact: true }).inputValue() === '{Name}\n{Address}\n{Address 2}\n{City} {PIN}', 'a column chip puts {PIN} in at the caret');
  await choose('Code', 'Code128');
  ok(await page.getByLabel('The code holds', { exact: true }).inputValue() === '{Name}', 'the code holds the first column at first');
  await type('The code holds', '{SKU}');
  await pick('Above the text');
  {
    const pdf = await save(), lines = linesOf(pdf), bx = boxes(sheet('l7160'));
    const texts = lines.map((l) => l.text);
    ok(texts.includes('Bengaluru 560038') && texts.includes('Bandra West') && !texts.some((t) => /\{|^\s*$/.test(t)),
      `each row a label: {City} {PIN} on one line, an empty Address 2's line left out (${texts.filter((t) => /Bengaluru|Bandra|Kolkata/.test(t)).join(' · ')})`);
    const rahul = lines.find((l) => l.text === 'Rahul Mehta');
    ok(rahul && inLabel(rahul, bx[1]), 'the second row on the second label');
    const each = codesOf(pdf, sheet('l7160'), 3);
    if (each) ok(each.map((g) => g.join('+')).join() === 'KAV-001,KAV-002,KAV-003', `zbar reads each label's Code 128 barcode, its row's SKU (${each.map((g) => g.join('+')).join(', ')})`);
    else ok(true, 'zbarimg is not installed — the barcodes not read back');
  }
  await choose('Code', 'EAN13');
  await type('The code holds', '400638133393{PIN}');
  ok(/No code could be made for labels 1, 2 and 3: EAN-13 has 12 digits and a check digit \(13 in all\); this has 18\./.test(await notes()), `a code that cannot be made is said: ${await notes()}`);
  await choose('Code', 'none');

  // ---------------------------------------------------------------- back in the tab: kept; leaving keeps nothing
  await page.goto(`${base}#/paper`);
  await page.locator('.pp-canvas').waitFor();
  await page.goto(`${base}#/labels`);
  await page.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
  ok(await page.getByRole('radio', { name: 'A spreadsheet', exact: true }).getAttribute('aria-checked') === 'true' && /customers\.csv/.test(await page.locator('[data-table]').textContent())
    && await page.getByRole('combobox', { name: 'Sheet of labels' }).inputValue() === 'l7160', 'back in the tab: the spreadsheet, its template and the sheet as they were');
  const left = await released(page, 'labels');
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
    await pg.goto(`${base}#/labels`);
    await pg.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    await ax(pg, `the sample addresses, ${scheme}`);
    await pick('Numbered', pg);
    await choose('Code', 'QRCode', pg);
    await choose('Sheet of labels', 'custom', pg);
    await ax(pg, `numbered QR codes on a sheet of your own, ${scheme}`);
    ok(!pg.errors.length, `${scheme}: no page errors (${pg.errors.join(' | ')})`);
    await pg.close();
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage({ ...devices['iPhone 13'], bypassCSP: true });
    await ph.goto(`${base}#/labels`);
    await ph.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    const lay = await ph.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const bar = document.querySelector('.actions'), b = bar.getBoundingClientRect(), cv = r('.lb-canvas'), sc = r('.lb-scroll');
      return {
        wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        order: r('.lb-a-sheet').top < r('.lb-a-content').top && r('.lb-a-content').top < r('.lb-right').top && r('.lb-right').top < r('.lb-a-code').top && r('.lb-a-code').top < r('.lb-a-print').top,
        fixed: getComputedStyle(bar).position === 'fixed', bottom: Math.round(innerHeight - b.bottom), text: bar.textContent,
        fits: cv.width <= sc.width && cv.width > 250,
      };
    });
    ok(lay.wide, 'phone: nothing wider than the screen');
    ok(lay.order, 'phone: one column — the sheet, the labels, the preview, then the code, the text and printing');
    ok(lay.fixed && lay.bottom <= 1 && /Save PDF/.test(lay.text), `phone: Save PDF in the bar at the foot (${JSON.stringify({ fixed: lay.fixed, bottom: lay.bottom })})`);
    ok(lay.fits, 'phone: the whole page as wide as its box');
    await pick('A spreadsheet', ph);
    await redraw(() => ph.locator('.tool-body input[type=file]').setInputFiles({ name: 'customers.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }), ph);
    const small = await ph.evaluate(() => [...document.querySelectorAll('.lb-chip, .lb-nav, .tool-body .seg-btn, .tool-body select, .lb-more > summary')]
      .filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent?.trim() || e.getAttribute('aria-label') || e.tagName, Math.round(r.width), Math.round(r.height)]; })
      .filter(([, w, h]) => w < 44 || h < 44));
    ok(!small.length, `phone: every control at least 44 × 44 px (${small.map((s) => s.join(' ')).join(', ')})`);
    const pdf = await save(ph);
    ok(openPdf(pdf).countPages() === 1, 'phone: Save PDF gives the file');
    await ax(ph, 'phone');
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
    await ph.close();
  }
  info(`sheets: ${sheets.length} (${sheets.filter((s) => s.page === 'a4').length} A4, ${sheets.filter((s) => s.page === 'letter').length} US Letter)`);
};
