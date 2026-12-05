// Label & Sticker Sheets (src/lib/labels.ts): the sheets, what goes on the labels, the text fitted in each label, the codes drawn by
// zint as rectangles, the pages — and the PDF that MuPDF writes of them (src/lib/vecpage.ts), read back by independent readers:
//   · the sheets: every label on its page, as many as the sheet says, the layouts the makers publish (labelsheets.json);
//   · a typed list, one label repeated, numbered labels and a spreadsheet's rows through a template — known answers;
//   · the text fitting: 600 random texts in boxes of every size — every line inside the box's width, the lines inside its height, the
//     words in order, cut with "…" only when even the smallest size cannot hold them;
//   · the codes: zint's SVG read as rectangles that are exactly its module matrix (`symbol`), for QR, Data Matrix and six barcodes;
//   · the pages: each label's words and code inside its label (less its padding), the start label, copies, outlines, the nudge, round
//     labels' words inside the circle;
//   · the PDF: its pages A4 or US Letter in points, every label's outline where the sheet says, read by pdfplumber (tests/lib/paper_check.py,
//     pip install pdfplumber), every word inside its label; every code read back from MuPDF's drawing of the page by zbar (zbarimg) and,
//     for Data Matrix (zbar has none), by zxing-cpp's reader.
// LABELS_DUMP=<dir>: the test pages as PNGs.
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from '../lib/child.mjs';
import { readLabelCodes } from '../lib/labelcodes.mjs';

const K = 72 / 25.4;
const have = (c, a) => { try { execFileSync(c, a, { stdio: 'ignore' }); return true; } catch { return false; } };

export default async (t, { load, root }) => {
  const L = await load('/src/lib/labels.ts');
  const V = await load('/src/lib/vecpage.ts');
  const B = await load('/src/lib/barcodes.ts');
  const m = await import('mupdf');
  const z = await import('zxing-wasm/full');
  await z.prepareZXingModule({ overrides: { wasmBinary: readFileSync(join(root, 'node_modules/zxing-wasm/dist/full/zxing_full.wasm')) }, fireImmediately: true });
  const noto = { regular: readFileSync(join(root, 'public/vendor/fonts/NotoSans_400Regular.ttf')), bold: readFileSync(join(root, 'public/vendor/fonts/NotoSans_700Bold.ttf')) };
  const tmp = mkdtempSync(join(tmpdir(), 'labels-'));
  const dump = process.env.LABELS_DUMP;
  if (dump) mkdirSync(dump, { recursive: true });
  const opts = (sheet, over = {}) => ({ ...structuredClone(L.DEFAULTS), sheet, ...over });
  const content = (over = {}) => ({ ...structuredClone(L.CONTENT), ...over });
  /** the codes the labels need, made as the tab makes them (checkBarcode first, then zint) */
  const codes = new Map();
  const make = async (kind, items) => {
    for (const it of items) {
      if (!it.code || codes.has(L.codeKey(kind, it.code))) continue;
      let value = it.code;
      if (!L.TWO_D.includes(kind)) { const c = B.checkBarcode(kind, it.code); if (c.error) { codes.set(L.codeKey(kind, it.code), new Error(c.error)); continue; } value = c.value; }
      const r = await z.writeBarcode(value, { format: kind, scale: 1, withHRT: true, options: L.TWO_D.includes(kind) ? L.utf8Opts(value) : '', ...(kind === 'QRCode' ? { ecLevel: 'M' } : {}) });
      codes.set(L.codeKey(kind, it.code), r.error ? new Error(r.error) : L.codeFromSvg(r.svg));
    }
  };
  const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;

  // ---------------------------------------------------------------- the sheets
  t.ok(L.SHEETS.length >= 2 && new Set(L.SHEETS.map((s) => s.id)).size === L.SHEETS.length, `${L.SHEETS.length} sheets, every id once`);
  for (const s of L.SHEETS) {
    const P = L.PAGES[s.page], bad = L.sheetProblems(s);
    const boxes = L.labelBoxes(s), inside = boxes.every(([x, y, w, h]) => x >= -0.01 && y >= -0.01 && x + w <= P.w + 0.01 && y + h <= P.h + 0.01);
    t.ok(!bad.length && inside && boxes.length === s.across * s.down && +s.name.match(/^\d+/)?.[0] === boxes.length,
      `${s.id} (${s.codes}): ${boxes.length} labels of ${s.w} × ${s.h} mm inside ${P.name}${bad.length ? ` — ${bad.join(' ')}` : ''}`);
  }
  // a sheet of one's own: what is wrong is said
  {
    const own = { ...L.sheetById('5160'), id: 'custom' };
    t.ok(!L.sheetProblems(own).length, 'a copy of a good sheet has no problem');
    t.ok(/overlap side by side/.test(L.sheetProblems({ ...own, hp: own.w - 1 }).join(' ')), 'labels that overlap side by side are said');
    t.ok(/taller than US Letter/.test(L.sheetProblems({ ...own, down: 11 }).join(' ')), 'a sheet taller than its page is said');
    t.ok(/wider than US Letter/.test(L.sheetProblems({ ...own, left: 20 }).join(' ')), 'a sheet wider than its page is said');
    t.ok(/whole numbers/.test(L.sheetProblems({ ...own, across: 2.5 }).join(' ')) && /at least 5/.test(L.sheetProblems({ ...own, w: 3 }).join(' ')), 'fractions of labels and tiny labels are refused');
  }

  // ---------------------------------------------------------------- what goes on the labels
  t.eq(L.listLabels('A\nB\n\n\nC\r\nD\n  \nE\n', 'blocks'), [['A', 'B'], ['C', 'D'], ['E']], 'a list in blocks: blank lines (and CR LF) between labels');
  t.eq(L.listLabels('A\nB\t1\t\tX\n\n', 'lines'), [['A'], ['B', '1', 'X']], 'a line a label; a row pasted from a spreadsheet: a cell a line');
  t.eq(L.withCode(['Name', 'https://x.in/1'], 'last', '', false, 'QRCode'), { lines: ['Name'], code: 'https://x.in/1' }, 'the code holds the last line, taken off the text');
  t.eq(L.withCode(['Name', 'https://x.in/1'], 'last', '', true, 'QRCode'), { lines: ['Name', 'https://x.in/1'], code: 'https://x.in/1' }, '… or printed too');
  t.eq(L.withCode(['A', 'B'], 'all', '', true, 'QRCode').code, 'A\nB', 'a QR code holds all the lines');
  t.eq(L.withCode(['A', 'B'], 'all', '', true, 'Code128').code, 'A B', 'a barcode holds them on one line');
  t.eq(L.withCode(['A'], 'own', 'https://s.in', true, 'QRCode'), { lines: ['A'], code: 'https://s.in' }, 'a code of its own');
  t.eq(L.withCode(['A'], 'all', '', true, 'none'), { lines: ['A'] }, 'no code: nothing for one');
  {
    const n = L.numberedLabels({ prefix: 'INV-', start: 7, count: 3, step: 5, digits: 4, suffix: '/26', lines: 'Acme Pvt Ltd\n' });
    t.eq(n.items, [{ lines: ['Acme Pvt Ltd', 'INV-0007/26'], code: 'INV-0007/26' }, { lines: ['Acme Pvt Ltd', 'INV-0012/26'], code: 'INV-0012/26' }, { lines: ['Acme Pvt Ltd', 'INV-0017/26'], code: 'INV-0017/26' }], 'numbered: prefix, zeros, step, suffix, a line above');
    t.eq(L.numberedLabels({ prefix: '', start: -1, count: 3, step: 1, digits: 2, suffix: '', lines: '' }).items.map((i) => i.code), ['-01', '00', '01'], 'numbers below zero keep their sign');
    const big = L.numberedLabels({ prefix: '', start: 1, count: 99999, step: 1, digits: 0, suffix: '', lines: '' });
    t.ok(big.items.length === L.MAX_LABELS && /At most 5,000/.test(big.notes.join(' ')), `at most ${L.MAX_LABELS} labels, said`);
    const far = L.numberedLabels({ prefix: '', start: Number.MAX_SAFE_INTEGER - 1, count: 5, step: 1, digits: 0, suffix: '', lines: '' });
    t.ok(far.items.length === 2 && /beyond/.test(far.notes.join(' ')), 'numbers beyond what is exact stop, said');
  }
  {
    const rows = [['Name', 'Address', 'Address 2', 'City', 'PIN', 'SKU'], ['Ananya Iyer', '12, 4th Cross', null, 'Bengaluru', 560038, 'A-1'], [null, null, null, null, null, null], ['Rahul Mehta', 'Flat 7B', 'Bandra West', 'Mumbai', 400050, 'B-2']];
    t.ok(L.looksLikeHeader(rows) && !L.looksLikeHeader(rows.slice(1)) && !L.looksLikeHeader([['1', '2'], ['3', '4']]), 'a first row of names is told from a row of data');
    const tab = { name: 'x.xlsx', rows, header: true, template: '', codeTemplate: '{SKU}' };
    tab.template = L.defaultTemplate(tab);
    t.eq(tab.template, '{Name}\n{Address}\n{Address 2}\n{City}\n{PIN}\n{SKU}', 'the first template: a column a line');
    tab.template = '{name}\n{Address}\n{Address 2}\n{City} – {PIN}\nTel: {Phone}';
    const r = L.tableLabels(tab, true);
    t.eq(r.items, [{ lines: ['Ananya Iyer', '12, 4th Cross', 'Bengaluru – 560038', 'Tel: {Phone}'], code: 'A-1' }, { lines: ['Rahul Mehta', 'Flat 7B', 'Bandra West', 'Mumbai – 400050', 'Tel: {Phone}'], code: 'B-2' }],
      'a row a label: columns by name (any case), an empty line dropped, an empty row left out, a column not there printed as typed');
    t.ok(/No column is named “Phone”/.test(r.notes.join(' ')), `a column not there is said: ${r.notes.join(' ')}`);
    const noHead = L.tableLabels({ ...tab, header: false, template: '{A} {E}', codeTemplate: '{F}' }, true);
    t.eq(noHead.items[0], { lines: ['Name PIN'], code: 'SKU' }, 'without names the letters: {A} {E}');
    t.eq(L.tableLabels({ ...tab, template: '{B}' }, false).items[1], { lines: ['Flat 7B'] }, 'the letters work with names too');
  }
  {
    const s = L.sheetById('5160');
    t.eq(L.labelsOf(content({ source: 'same', same: 'Hello', sheets: 2 }), s, 5, 'none').items.length, 60 - 5, 'one label repeated: to the end of 2 sheets from label 6');
    t.eq(L.labelsOf(content({ source: 'same', same: '  ', sheets: 1 }), s, 0, 'none').items.length, 0, 'an empty label: none');
  }

  // ---------------------------------------------------------------- the text fitted in a box
  {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const words = ['A', 'to', 'Iyer', 'Indiranagar', 'Bengaluru', '560038', 'Flat 7B', 'Apartments', 'supercalifragilistic', 'https://example.com/very/long/path/to/an/item', '₹500', 'Rs.', '—', '4th', 'Cross,'];
    let bad = 0, cut = 0;
    for (let i = 0; i < 600; i++) {
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => words[Math.floor(rnd() * words.length)]).join(' '));
      const w = 8 + rnd() * 90, h = 6 + rnd() * 60, max = [8, 10, 12, 18, 28][Math.floor(rnd() * 5)], bold = rnd() < 0.5;
      const f = L.fitText(lines, w, h, max, bold);
      const widthOk = f.lines.every(([s, b]) => V.textWidth(s, f.size, b) <= w + 1e-6);
      const height = f.lines.length * f.size * 1.18 / K - 0.18 * f.size / K;
      const heightOk = height <= h + 1e-6;
      const sizeOk = f.size <= max && f.size >= 5;
      const joined = f.lines.map(([s]) => s).join(' ').replace(/\s+/g, ''), src = lines.join(' ').replace(/\s+/g, '');
      const orderOk = f.cut ? src.startsWith(joined.replace(/…$/, '')) : joined === src;
      if (f.cut) cut++;
      if (!(widthOk && heightOk && sizeOk && orderOk)) { bad++; if (bad < 4) t.ok(false, `box ${w.toFixed(1)} × ${h.toFixed(1)} mm, ${max} pt: ${JSON.stringify(f)}`); }
    }
    t.ok(bad === 0, `600 random texts in random boxes: every line inside the width, the lines inside the height, the words in order (${cut} cut with "…")`);
    const big = L.fitText(['Hi'], 50, 30, 36, false), small = L.fitText(['A much longer line of text that will not fit'], 30, 30, 36, false);
    t.ok(big.size === 36 && small.size < 36 && !small.cut, `a short text keeps the largest size (${big.size} pt); a long one is made smaller (${small.size} pt) and wrapped (${small.lines.length} lines)`);
    const tiny = L.fitText(['one two three four five six seven eight nine ten eleven twelve'], 10, 4, 12, false);
    t.ok(tiny.cut && tiny.size === 5 && tiny.lines.at(-1)[0].endsWith('…'), `too much for the box: 5 pt, cut with "…" (${JSON.stringify(tiny.lines)})`);
  }

  // ---------------------------------------------------------------- the codes: zint's SVG as rectangles = its module matrix
  for (const [kind, text] of [['QRCode', 'https://example.com/asset/0001'], ['DataMatrix', 'ASSET-0001'], ['Code128', 'ABC-123'], ['EAN13', '4006381333931'], ['UPCA', '036000291452'], ['EAN8', '96385074'], ['Code39', 'ABC 123'], ['ITF', '12345678']]) {
    const r = await z.writeBarcode(text, { format: kind, scale: 1, withHRT: true });
    const c = L.codeFromSvg(r.svg), sym = r.symbol;
    // where the matrix starts in the drawing: the quiet zone round it
    let x0 = Infinity, y0 = Infinity;
    for (let i = 0; i < c.rects.length; i += 4) { x0 = Math.min(x0, c.rects[i]); y0 = Math.min(y0, c.rects[i + 1]); }
    let firstX = Infinity, firstY = Infinity;
    for (let y = 0; y < sym.height; y++) for (let x = 0; x < sym.width; x++) if (sym.data[y * sym.width + x] === 0) { firstX = Math.min(firstX, x); firstY = Math.min(firstY, y); }
    const ox = x0 - firstX, oy = y0 - firstY;
    const drawn = new Uint8Array(sym.width * sym.height);
    let outside = 0;
    for (let i = 0; i < c.rects.length; i += 4) for (let y = c.rects[i + 1]; y < c.rects[i + 1] + c.rects[i + 3]; y++) for (let x = c.rects[i]; x < c.rects[i] + c.rects[i + 2]; x++) {
      const mx = x - ox, my = y - oy;
      if (mx < 0 || my < 0 || mx >= sym.width || my >= sym.height) outside++; else drawn[my * sym.width + mx]++;
    }
    let wrong = outside;
    for (let i = 0; i < drawn.length; i++) if ((sym.data[i] === 0) !== (drawn[i] === 1)) wrong++;
    t.ok(wrong === 0 && c.w > sym.width, `${kind}: zint's drawing read as ${c.rects.length / 4} rectangles, exactly its ${sym.width} × ${sym.height} modules inside a ${c.w} × ${c.h} quiet zone${c.texts.length ? `; its digits "${c.texts.map((x) => x.text).join(' ')}"` : ''}`);
  }

  // ---------------------------------------------------------------- the pages
  const inBox = (x0, y0, x1, y1, [bx, by, bw, bh], e = 0.02) => x0 >= bx - e && y0 >= by - e && x1 <= bx + bw + e && y1 <= by + bh + e;
  const wordBox = (w) => { const width = V.textWidth(w.text, w.size, w.bold), x = w.align === 'c' ? w.x - width / 2 : w.align === 'r' ? w.x - width : w.x; return [x, w.y - 0.73 * w.size / K, x + width, w.y + 0.27 * w.size / K]; };
  /** the label (index) a point lies in */
  const which = (boxes, x, y) => boxes.findIndex(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y >= by && y <= by + bh);
  for (const s of L.SHEETS) {
    const per = s.across * s.down, items = Array.from({ length: per + 3 }, (_, i) => ({ lines: [`Label ${i + 1}`, 'Second line of the label', 'PIN 560038'] }));
    const b = L.build(opts(s, { start: 2 }), items, codes);
    const boxes = L.labelBoxes(s);
    const inner = boxes.map(([x, y, w, h]) => (s.shape === 'circle' ? (() => { const side = Math.min(w, h) / Math.SQRT2; return [x + (w - side) / 2, y + (h - side) / 2, side, side]; })() : [x + 2, y + 2, w - 4, h - 4]));
    let wrong = 0;
    const first = new Map();
    b.pages.forEach((p, pi) => p.words.forEach((w) => {
      const [x0, y0, x1, y1] = wordBox(w), i = which(boxes, (x0 + x1) / 2, (y0 + y1) / 2);
      if (i < 0 || !inBox(x0, y0, x1, y1, inner[i])) wrong++;
      const n = /^Label (\d+)$/.exec(w.text)?.[1];
      if (n) first.set(+n, [pi, i]);
    }));
    const st = Math.min(2, per - 1), pages = Math.ceil((st + per + 3) / per);
    const order = [...first.entries()].every(([n, [pi, i]]) => pi * per + i === st + n - 1);
    t.ok(b.pages.length === pages && wrong === 0 && first.size === per + 3 && order, `${s.id}: ${per + 3} labels from label ${st + 1} on ${pages} pages, every word inside its label${s.shape === 'circle' ? ' (the square inside the circle)' : ''}, each label where it should be${wrong ? ` — ${wrong} words outside` : ''}`);
  }
  {
    const s = L.sheetById('l7160') || L.SHEETS[0], boxes = L.labelBoxes(s);
    const b = L.build(opts(s, { copies: 3, outline: true, dx: 1.5, dy: -0.8, align: 'center', boldFirst: true }), [{ lines: ['Bold one', 'plain'] }, { lines: ['Two'] }], codes);
    const firsts = b.pages[0].words.filter((w) => w.bold).length, c0 = b.pages[0].words[0];
    t.ok(b.labels === 6 && firsts === 6 && b.pages[0].words.length === 9, `each label 3 times (6 labels), the first line bold (${firsts})`);
    t.ok(near(c0.x, boxes[0][0] + 1.5 + boxes[0][2] / 2, 1e-9) && c0.align === 'c', 'centred: on the label\'s middle, moved 1.5 mm right');
    const ol = b.pages[0].layers.find((l) => l.dash);
    const r0 = ol?.rects ? ol.rects.slice(0, 4) : null, p0 = ol?.polys?.[0];
    const at = r0 ? [r0[0], r0[1]] : p0 ? [Math.min(...p0.filter((_, i) => i % 2 === 0)), Math.min(...p0.filter((_, i) => i % 2 === 1))] : null;
    t.ok(at && near(at[0], boxes[0][0] + 1.5, 1e-6) && near(at[1], boxes[0][1] - 0.8, 1e-6), `the outlines drawn, moved with everything (${at})`);
    t.ok(!L.build(opts(s), [{ lines: ['x'] }], codes).pages[0].layers.length, 'no outlines unless asked for');
  }
  {
    // codes beside, above and alone: inside the label, apart from the text
    const s = L.sheetById('l7160') || L.SHEETS[0], boxes = L.labelBoxes(s), items = [{ lines: ['ASSET-0001', 'Laptop, 3rd floor'], code: 'https://example.com/a/1' }];
    await make('QRCode', items);
    for (const place of ['beside', 'above', 'alone']) {
      const p = L.build(opts(s, { code: 'QRCode', place }), items, codes).pages[0];
      const r = p.layers.find((l) => l.fill).rects;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < r.length; i += 4) { x0 = Math.min(x0, r[i]); y0 = Math.min(y0, r[i + 1]); x1 = Math.max(x1, r[i] + r[i + 2]); y1 = Math.max(y1, r[i + 1] + r[i + 3]); }
      const inside = inBox(x0, y0, x1, y1, [boxes[0][0] + 2, boxes[0][1] + 2, boxes[0][2] - 4, boxes[0][3] - 4]);
      const apart = p.words.every((w) => { const [a, b2, c2, d] = wordBox(w); return c2 <= x0 + 1e-6 || a >= x1 - 1e-6 || d <= y0 + 1e-6 || b2 >= y1 - 1e-6; });
      t.ok(inside && apart && (place === 'alone' ? !p.words.length : p.words.length === 2) && near(x1 - x0, y1 - y0, 0.01), `a QR code ${place === 'alone' ? 'alone' : `${place} the text`}: square, inside the label, the words clear of it (${[inside, apart, p.words.length, (x1 - x0).toFixed(3), (y1 - y0).toFixed(3)]} ${JSON.stringify(p.words.map(wordBox))} ${[x0, y0, x1, y1].map((v) => v.toFixed(2))})`);
    }
  }
  {
    // notes: ₹ written "Rs.", other scripts, a code that cannot be made, codes too small
    const s = L.sheetById('l7160') || L.SHEETS[0];
    const items = [{ lines: ['Price ₹500'] }, { lines: ['नमस्ते'] }];
    const b = L.build(opts(s), items, codes);
    t.ok(b.pages[0].words[0].text === 'Price Rs. 500' && b.notes.some((n) => /Rs\./.test(n)) && b.notes.some((n) => /print as "\?"/.test(n)), `₹ as "Rs.", another script said: ${b.notes.join(' | ')}`);
    const ean = [{ lines: ['x'], code: '4006381333932' }];
    await make('EAN13', ean);
    const e = L.build(opts(s, { code: 'EAN13' }), ean, codes);
    t.ok(e.notes.some((n) => /check digit 1/.test(n)), `a wrong check digit is said: ${e.notes.join(' | ')}`);
    const long = [{ lines: ['A'], code: 'X'.repeat(80) }];
    await make('Code128', long);
    const small = L.build(opts(s, { code: 'Code128', place: 'beside' }), long, codes);
    t.ok(small.notes.some((n) => /narrowest bar is 0\.\d\d mm/.test(n)), `a barcode too small to scan is said: ${small.notes.join(' | ')}`);
    t.ok(/Type the labels/.test(L.build(opts(s), [], codes).notes.join(' ')), 'nothing to print: said');
  }

  // ---------------------------------------------------------------- the PDF, read back
  const plumber = have('python3', ['-I', '-c', 'import pdfplumber']);
  const zbar = have('zbarimg', ['--version']);
  const pdfOf = (b, name) => {
    const bytes = V.pagesPdf(m, b.pages, { title: b.title, creator: 'SuperUtils Label & Sticker Sheets', fonts: b.pages.some((p) => p.words.length) ? noto : undefined });
    const file = join(tmp, name);
    writeFileSync(file, bytes);
    return { bytes, file };
  };
  const pngOf = (bytes, page, dpi, name) => {
    const doc = m.PDFDocument.openDocument(bytes, 'application/pdf');
    const png = doc.loadPage(page).toPixmap(m.Matrix.scale(dpi / 72, dpi / 72), m.ColorSpace.DeviceRGB, false).asPNG();
    const file = join(tmp, name);
    writeFileSync(file, png);
    if (dump) writeFileSync(join(dump, name), png);
    return file;
  };
  for (const id of ['l7160', '5160', 'l7651', '5167']) {
    const s = L.sheetById(id);
    if (!s) continue;
    const per = s.across * s.down, items = L.listLabels(Array.from({ length: per }, (_, i) => `Name ${i + 1}\nStreet ${i + 1}`).join('\n\n'), 'blocks').map((l) => ({ lines: l }));
    const b = L.build(opts(s, { outline: true }), items, codes);
    const { bytes, file } = pdfOf(b, `${id}.pdf`);
    const doc = m.PDFDocument.openDocument(bytes, 'application/pdf'), bounds = doc.loadPage(0).getBounds(), P = L.PAGES[s.page];
    t.ok(near(bounds[2], P.w * K, 0.001) && near(bounds[3], P.h * K, 0.001), `${id}: the page ${bounds[2]} × ${bounds[3]} pt (${P.name})`);
    if (!plumber) { t.ok(true, 'pdfplumber is not installed (pip install pdfplumber) — the read-back skipped'); continue; }
    const [pg] = JSON.parse(execFileSync('python3', ['-I', join(root, 'tests/lib/paper_check.py'), file], { encoding: 'utf8', maxBuffer: 1 << 28 }));
    const boxes = L.labelBoxes(s).map(([x, y, w, h]) => [x * K, y * K, w * K, h * K]);
    // outlines: rectangles (square corners) or curves (rounded, round) — each label's outline where the sheet puts it
    const outl = s.shape === 'rect' ? pg.rects.filter((r) => r.stroke).map((r) => r.box) : pg.curves.map((c) => { const xs = c.pts.filter((_, i) => i % 2 === 0), ys = c.pts.filter((_, i) => i % 2 === 1); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
    const found = boxes.filter(([x, y, w, h]) => outl.some((o) => near(o[0], x, 0.06) && near(o[1], y, 0.06) && near(o[2], x + w, 0.06) && near(o[3], y + h, 0.06))).length;
    t.ok(found === per, `${id}: pdfplumber finds every label's outline where the sheet puts it (${found} of ${per})`);
    const words = pg.words.filter((w) => /^(Name|Street) \d+$/.test(w.text));
    const right = words.filter((w) => { const n = +w.text.split(' ')[1] - 1, [x, y, bw, bh] = boxes[n]; return w.x0 >= x && w.x1 <= x + bw && w.top >= y && w.bottom <= y + bh; }).length;
    t.ok(words.length === 2 * per && right === words.length, `${id}: pdfplumber reads every label's two lines inside that label (${right} of ${2 * per})`);
  }
  // a whole sheet of numbered asset tags: 21 QR codes beside their text, every one read back — label by label, as a scanner is pointed
  // at one label (zbar misses some codes of a whole sheet in one picture: each label alone it reads)
  {
    const s = L.sheetById('l7160'), n = L.numberedLabels({ prefix: 'ASSET-', start: 1, count: 21, step: 1, digits: 4, suffix: '', lines: 'Property of Kaveri Software' });
    await make('QRCode', n.items);
    const b = L.build(opts(s, { code: 'QRCode', place: 'beside' }), n.items, codes);
    const { bytes } = pdfOf(b, 'assets.pdf');
    const png = pngOf(bytes, 0, 400, 'assets.png');
    const zx = await z.readBarcodes(new Blob([readFileSync(png)], { type: 'image/png' }), { formats: ['QRCode'], maxNumberOfSymbols: 40 });
    t.ok(zx.length === 21 && zx.map((x) => x.text).sort().join() === n.items.map((i) => i.code).join(), `a sheet of 21 asset tags: zxing-cpp reads all 21 QR codes in the page's drawing (${zx.length})`);
    const each = readLabelCodes(m, bytes, 0, L.labelBoxes(s), tmp);
    if (each) {
      const right = each.filter((got, i) => got.length === 1 && got[0] === n.items[i].code).length;
      t.ok(right === 21, `… and zbar reads each label's own code, label by label (${right} of 21)`);
    } else t.ok(true, 'zbarimg is not installed (apt install zbar-tools) — the labels not read one by one');
  }
  // every code read back from MuPDF's drawing of the page
  for (const [kind, texts, reader] of [
    ['QRCode', ['https://example.com/asset/0001', 'Ananya Iyer\n12, 4th Cross, Indiranagar\nBengaluru 560038', 'WIFI:S:Home;T:WPA;P:secret;;',
      // not plain ASCII: written as UTF-8 under ECI 26 — without it zint wrote "—" in Windows-1252 (ECI 22) and "é" in ISO-8859-1, which
      // zbar read as U+0097 and readers that assume UTF-8 read wrong
      'Café Müller — Straße 5', 'नमस्ते ₹500'], 'zbar'],
    ['Code128', ['ABC-123', 'INV-2026-0042'], 'zbar'], ['EAN13', ['4006381333931', '890123456789'], 'zbar'], ['UPCA', ['036000291452'], 'zbar'],
    ['Code39', ['ASSET 7'], 'zbar'], ['ITF', ['12345678'], 'zbar'], ['DataMatrix', ['ASSET-0001', 'Rack 7, shelf B'], 'zxing'],
  ]) {
    const s = L.sheetById('l7163') || L.sheetById('l7160') || L.SHEETS[0];
    const items = texts.map((x, i) => ({ lines: [`Label ${i + 1}`], code: x }));
    await make(kind, items);
    const b = L.build(opts(s, { code: kind, place: L.TWO_D.includes(kind) ? 'beside' : 'above' }), items, codes);
    const { bytes } = pdfOf(b, `${kind}.pdf`);
    const want = texts.map((x) => (kind === 'EAN13' && x.length === 12 ? x + B.gs1Check(x) : kind === 'UPCA' ? x : x));
    const png = pngOf(bytes, 0, 400, `${kind}.png`);
    let got = null;
    if (reader === 'zbar') {
      if (!zbar) { t.ok(true, `zbarimg is not installed (apt install zbar-tools) — ${kind} skipped`); continue; }
      const each = readLabelCodes(m, bytes, 0, L.labelBoxes(s).slice(0, texts.length), tmp);
      const own = each.every((g, i) => g.length === 1); // each label's code in that label, and only one
      got = own ? each.map((g) => g[0]) : each.flat();
    } else {
      const img = readFileSync(png);
      const r = await z.readBarcodes(new Blob([img], { type: 'image/png' }), { formats: [kind], maxNumberOfSymbols: 20 });
      got = r.map((x) => x.text);
    }
    const norm = (v) => (kind === 'UPCA' ? v.replace(/^0(?=\d{12}$)/, '') : v);
    const same = reader === 'zbar' ? got.map(norm).join('|') === want.join('|') : [...got].map(norm).sort().join('|') === [...want].sort().join('|');
    t.ok(same, `${kind}: ${reader === 'zbar' ? 'zbar' : 'zxing-cpp\'s reader'} reads every code back from MuPDF's drawing of the page at 400 dpi${reader === 'zbar' ? ', label by label, each in its own label' : ''} (${got.length} of ${want.length}: ${got.map((x) => JSON.stringify(x)).join(', ')})`);
  }
};
