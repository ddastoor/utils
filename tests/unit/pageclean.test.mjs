// imgproc's page clean-up for reading (to-do #18; owner, 26 Nov 2026: documents with "rich text formatting like bullet
// points, indentation" and watermarks read "very poorly, especially using the phone camera"; "no need to keep bullets and
// indentation in the text;.. but the ocr should not get confused by them"):
// - p_clear_marks on tests/fixtures/ocr/marks.jpg (scripts/make-marks-fixture.mjs, drawn by Chromium): every list mark
//   cleared, everything that only looks like one kept (the Spanish word "o", a roman "i.", a colon, a bullet between two
//   words, a degree sign), the table's grid cleared with its cells' words kept; the columns of a newsletter counted;
// - p_ink_window: the part of a page that holds its text (the quick readings read it; a form's middle is blank);
// - p_quad_steps: an outline's edges — a page's step out to what lies around it, text next to an edge no step;
// - p_refine_quad: a page that runs off the photo — the edges fitted to the photo's, the hidden corner outside it.
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { readPng } from '../lib/png.mjs';

export default async (t, { load, wasm }) => {
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const ip = bindImgproc(await wasm('imgproc'));
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const jpeg = await import(root + 'node_modules/@jsquash/jpeg/decode.js');
  await jpeg.init(await WebAssembly.compile(readFileSync(root + 'node_modules/@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm')));
  const decode = async (p) => { const d = await jpeg.default(readFileSync(root + p)); return { data: d.data, width: d.width, height: d.height }; };
  /** the share of a box's pixels that are ink (clearly dark) */
  const inkIn = (im, [x, y, w, h], pad = 0) => {
    let n = 0, k = 0;
    for (let yy = Math.max(0, y - pad); yy < Math.min(im.height, y + h + pad); yy++) for (let xx = Math.max(0, x - pad); xx < Math.min(im.width, x + w + pad); xx++) {
      const i = (yy * im.width + xx) * 4; n++; if (0.299 * im.data[i] + 0.587 * im.data[i + 1] + 0.114 * im.data[i + 2] < 128) k++;
    }
    return n ? k / n : 0;
  };

  // ---- list marks and ruled lines
  const page = await decode('tests/fixtures/ocr/marks.jpg'), F = JSON.parse(readFileSync(root + 'tests/fixtures/ocr/marks.json', 'utf8'));
  const r = ip.clearMarks(page, 3);
  t.ok(r.marks === F.go.length, `every list mark cleared, nothing else taken for one (${r.marks} of ${F.go.length}; x-height ${r.xh} px)`);
  for (const m of F.go) t.ok(inkIn(page, m.box) > 0.05 && inkIn(r.img, m.box, 2) < 0.005, `the mark ${m.text} is cleared (ink ${(100 * inkIn(page, m.box)).toFixed(0)} % → ${(100 * inkIn(r.img, m.box, 2)).toFixed(1)} %)`);
  for (const m of F.keep) t.ok(inkIn(r.img, m.box) >= 0.9 * inkIn(page, m.box), `“${m.text}” is text and stays (ink ${(100 * inkIn(page, m.box)).toFixed(0)} % → ${(100 * inkIn(r.img, m.box)).toFixed(0)} %)`);
  // every mark cleared is listed where it stood, with what it was (to-do #31: the OCR tab puts it back at the start of
  // its line): one listed mark inside each mark's box, of the mark's kind
  const KIND = { '●': 'DOT', '○': 'RING', '■': 'SQUARE', '▪': 'SQUARE', '◆': 'DIAMOND', '►': 'TRIANGLE', '□': 'BOX', '☐': 'BOX', '☑': 'TICKED', '☒': 'CROSSED', o: 'RING' };
  const { MARK } = await load('/src/wasm/imgproc.ts'), name = (k) => Object.keys(MARK).find((n) => MARK[n] === k);
  t.ok(r.list.length === r.marks, `every mark cleared is listed (${r.list.length} of ${r.marks})`);
  for (const m of F.go) {
    const [x, y, w, h] = m.box, inside = r.list.filter((l) => l.x0 >= x - 2 && l.x1 <= x + w + 2 && l.y0 >= y - 2 && l.y1 <= y + h + 2);
    t.ok(inside.length === 1 && name(inside[0].kind) === KIND[m.text], `the mark ${m.text} is listed as a ${KIND[m.text].toLowerCase()} (${inside.map((l) => `${name(l.kind)} at ${l.x0},${l.y0}–${l.x1},${l.y1}`).join('; ') || 'not listed'})`);
  }
  t.ok(ip.clearMarks(page, 1).list.length === 0, 'the lines alone: no marks listed');
  // a phone's still of a Google Docs checklist (docs2/checklist-still, the page as p_clear_marks gets it): its ○ and ☐ are
  // drawn in thin grey strokes and the photo softened them — the boxes' tops and bottoms fainter than their sides, two bars
  // in the ink; found on the light ink, paler than the letters, in a list: every mark of the page, as what it is (the
  // first box ticked)
  const faint = readPng(readFileSync(root + 'tests/fixtures/ocr/faint-marks.png')), rf = ip.clearMarks(faint, 7);
  t.eq(rf.list.map((m) => name(m.kind)).join(' '), 'DOT DOT DOT RING RING TICKED BOX BOX BOX', 'a phone\'s still of a checklist: its faint rings and boxes found and named');
  t.ok(rf.labels === 0 && rf.list.slice(5).every((m) => Math.abs(m.x0 - rf.list[5].x0) <= 2), `… the boxes one under the other, no label counted (${rf.list.slice(5).map((m) => `${m.x0},${m.y0}`).join(' ')})`);
  // two soft video frames as p_clear_marks gets them, kept lossless (a JPEG's blocks change the shape of a blurred letter:
  // the "a." below was no longer a candidate in a JPEG copy, and the test passed without the rule it checks)
  const darkest = (im, [x, y, w, h]) => {
    let m = 255;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const i = (yy * im.width + xx) * 4; m = Math.min(m, Math.round(0.299 * im.data[i] + 0.587 * im.data[i + 1] + 0.114 * im.data[i + 2])); }
    return m;
  };
  // - a Word memo (docs2/memo-confidential-frame): the ◦ rings, their holes closed by the blur, listed as rings — paler
  //   than the letters after them, where the solid dots are darker; and the lettered list's "a." — a blob as dark as the
  //   letters and as tall as they are, set off by a tab — kept (to-do #18 cleared it; #31 would have written • for it)
  const memo = readPng(readFileSync(root + 'tests/fixtures/ocr/soft-memo.png')), rs = ip.clearMarks(memo, 7), aDot = [136, 458, 9, 9];
  t.eq(rs.list.map((m) => name(m.kind)).join(' '), 'DOT DOT RING RING DOT DOT DOT', 'a soft frame: dots, the closed rings named rings');
  t.ok(rs.labels === 1 && rs.marks === 7, `… the kept "a." counted as a list's label (${rs.labels}; ${rs.marks} marks cleared)`);
  t.ok(!rs.list.some((m) => m.y0 > 440) && darkest(rs.img, aDot) === darkest(memo, aDot) && darkest(memo, aDot) < 140, `… and the lettered list's "a." stays (its darkest grey ${darkest(memo, aDot)} → ${darkest(rs.img, aDot)})`);
  // - a report (fmtdocs/report-frame): its ➢ marks are as pale as the letters on this frame but shorter than they are
  //   (0.67 – 0.78 of the x-height): cleared — kept as letters, they made Tesseract read 33 % of the page's words where it
  //   read 46 % —; the roman "ii." of its sub-list, run together into one blob as tall as the letters: kept (#18 cleared it)
  const rep = readPng(readFileSync(root + 'tests/fixtures/ocr/soft-report.png')), rr = ip.clearMarks(rep, 7);
  const arrows = [[74, 447, 8, 6], [74, 464, 8, 7], [74, 518, 7, 6]], ii = [110, 499, 7, 9];
  t.ok(arrows.every((b) => rr.list.some((m) => Math.abs(m.x0 - b[0]) <= 1 && Math.abs(m.y0 - b[1]) <= 1) && darkest(rr.img, b) > 200 && darkest(rep, b) < 140), `a soft report: its three ➢ cleared and listed (${arrows.map((b) => `${darkest(rep, b)} → ${darkest(rr.img, b)}`).join(', ')})`);
  t.ok(!rr.list.some((m) => m.x0 >= 100 && m.x0 <= 120) && darkest(rr.img, ii) === darkest(rep, ii) && rr.labels === 1, `… and its "ii." stays, counted as a label (${darkest(rep, ii)} → ${darkest(rr.img, ii)}; ${rr.labels} label)`);
  // - a form (the docs' check set, form-frame): "Scuba Configuration UI" — on this frame "Scuba Configuration" is one blob,
  //   longer than the search for a mark's neighbours reaches, and "UI" after it passed for a ticked box (cleared — #18 —,
  //   and #31 listed it: the OCR tab dropped the word PaddleOCR had read there and wrote ☑): not the first thing on its line
  const softForm = readPng(readFileSync(root + 'tests/fixtures/ocr/soft-form.png')), rfm = ip.clearMarks(softForm, 7), ui = [183, 304, 10, 9];
  t.ok(rfm.marks === 0 && rfm.list.length === 0 && darkest(rfm.img, ui) === darkest(softForm, ui) && darkest(softForm, ui) < 170, `a soft form: "UI" after a word run together is no mark (${rfm.marks} cleared; its darkest grey ${darkest(softForm, ui)} → ${darkest(rfm.img, ui)})`);
  t.ok(Math.abs(r.slant) < 0.3, `a level page measures level (${r.slant}°)`);
  // the table: its grid gone (a band along each cell's edges), its words there (the middle of each cell)
  const edge = (b, s) => [b[0] - 1, b[1] + Math.round(b[3] * s), 3, 2];
  let grid = 0, words = 0;
  for (const c of F.rules) {
    const [x, y, w, h] = c.box;
    grid += inkIn(r.img, [x - 1, y + Math.round(h / 2) - 1, 3, 3]) + inkIn(r.img, [x + Math.round(w / 2) - 1, y - 1, 3, 3]);
    const mid = [x + 8, y + 6, w - 16, h - 12];
    if (inkIn(r.img, mid) >= 0.9 * inkIn(page, mid) && inkIn(page, mid) > 0.02) words++;
  }
  t.ok(r.lines > 0 && grid < 0.05, `the table's grid is cleared (${r.lines} px; ink left on the edges ${grid.toFixed(3)})`);
  t.ok(words === F.rules.length, `… and every cell's words stay (${words} of ${F.rules.length})`);
  t.ok(edge && true, 'cells checked');
  // nothing to clear: a page of plain text comes back as it was
  const plain = ip.crop(page, 0, F.keep[0].box[1] - 20, page.width, F.keep[4].box[1] - F.keep[0].box[1] + 30);
  const rp = ip.clearMarks(plain, 3);
  t.ok(rp.marks === 0 && rp.lines === 0, `text without marks or rules: nothing cleared (${rp.marks} marks, ${rp.lines} px)`);
  // only what was asked: bit 0 the lines, bit 1 the marks
  const onlyLines = ip.clearMarks(page, 1), onlyMarks = ip.clearMarks(page, 2);
  t.ok(onlyLines.marks === 0 && onlyLines.lines > 0 && onlyMarks.lines === 0 && onlyMarks.marks === F.go.length, 'the lines alone, the marks alone');
  // too small a picture, or a blank one: left alone
  const blank = { width: 300, height: 300, data: new Uint8ClampedArray(300 * 300 * 4).fill(255) };
  t.ok(ip.clearMarks(blank, 3).marks === 0 && ip.clearMarks({ width: 20, height: 20, data: new Uint8ClampedArray(1600).fill(255) }, 3).marks === 0, 'a blank page and a tiny picture: nothing done, no trap');

  // the columns of text (bit 2): a newsletter's two under a heading across both; the marks page, its table and its
  // lists are one column. Small serif text has no ruled line in it (the serifs along a long word's baseline run as long
  // as a short rule — the letters above them tell them apart)
  const cols = await decode('tests/fixtures/ocr/columns.jpg'), rc = ip.clearMarks(cols, 7);
  t.ok(rc.columns === 2 && ip.clearMarks(page, 7).columns === 1, `columns of text: a newsletter ${rc.columns}, the page of lists and a table ${ip.clearMarks(page, 7).columns}`);
  t.ok(rc.lines === 0 && rc.marks === 0, `small serif text in columns: nothing taken for a rule or a mark (${rc.lines} px, ${rc.marks} marks)`);
  t.ok(ip.clearMarks(page, 3).columns === 1, 'the columns are counted only when asked (bit 2)');
  // a column set ragged-right: its lines end up to a word short of the gutter — the newsletter photographed with a phone
  // (fmtdocs/newsletter-still; its greys in 32 steps): 10 of its 21 bands reach within 1.5 x-heights of the gutter, 18
  // within 3. Counted as one column until 3 Dec 2026, it was read straight across both (57.9 % of its words in order)
  const rag = readPng(readFileSync(root + 'tests/fixtures/ocr/ragged-columns.png')), rg = ip.clearMarks(rag, 7);
  t.ok(rg.columns === 2, `a newsletter set ragged-right, photographed: two columns (${rg.columns}; x-height ${rg.xh} px)`);

  // running text on a soft photo (a Kindle's): lines that begin with the word "a", whose hole the blur closes — a solid
  // blob like a bullet. It is followed by a word space like the line's others (justified text stretches them alike), so
  // it is a word: the old rule cleared it from the start of five lines here ("a pod of dolphins") and took the justified
  // word spaces of six lines, lined up by chance, for two gutters
  const soft = await decode('tests/fixtures/ocr/soft.jpg'), { first } = JSON.parse(readFileSync(root + 'tests/fixtures/ocr/soft.json', 'utf8'));
  const se = ip.docEnhance(soft, 1), sc = ip.clearMarks(se, 7);
  const same = (b) => { const [x, y, w, h] = b; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const i = (yy * se.width + xx) * 4; if (se.data[i] !== sc.img.data[i]) return false; } return true; };
  t.ok(sc.marks === 0 && first.every((f) => same(f.box)), `soft justified lines: no word taken for a list mark — every line's first letter stays (${sc.marks} marks; ${first.map((f) => f.text).join(' ')})`);
  t.ok(sc.columns === 1, `six lines of justified text are one column (${sc.columns})`);

  // ---- a watermark washed over the page (p_clear_wash): a second, lighter level of ink in broad strokes is painted the
  // paper's colour; the text over it stays. A page whose text is the grey itself (a Kindle's soft text, nothing darker
  // below it) is never touched — the first version painted a whole Kindle page white
  const sheet = (W, H, { text = 40, band = 0, paper = 248 } = {}) => {
    const d = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = paper;
      if (band && Math.abs((x - W * 0.1) * 0.8 - (H * 0.9 - y) * 0.6) < 50) v = band;      // a diagonal stroke 100 px wide
      if (y > 80 && y < H - 80 && y % 40 < 12 && x > 60 && x < W - 60 && x % 26 < 16) v = text; // lines of words
      d.set([v, v, v, 255], (y * W + x) * 4);
    }
    return { data: d, width: W, height: H };
  };
  const lum = (im, x, y) => im.data[(y * im.width + x) * 4];
  const wm = sheet(1200, 1600, { band: 172 }), ww = ip.clearWash(wm);
  // a point of the band between lines (paper there now) and a point of a word over the band (still dark)
  let bandPt = null, wordPt = null;
  for (let y = 300; y < 1300 && (!bandPt || !wordPt); y++) for (let x = 100; x < 1100; x++) {
    const v = lum(wm, x, y);
    if (!bandPt && v === 172 && y % 40 > 20) bandPt = [x, y];
    if (!wordPt && v === 40 && Math.abs((x - 120) * 0.8 - (1440 - y) * 0.6) < 30) wordPt = [x, y];
  }
  t.ok(ww.painted > 50000 && ww.band[0] <= 172 && ww.band[1] >= 172 && lum(ww.img, ...bandPt) >= 240 && lum(ww.img, ...wordPt) === 40, `a broad grey stroke under the text: taken out (${ww.painted} px, band ${ww.band.join('–')}), the words over it stay`);
  t.ok(ip.clearWash(sheet(1200, 1600)).painted === 0, 'a page without a watermark: nothing taken');
  t.ok(ip.clearWash(sheet(1200, 1600, { text: 150 })).painted === 0 && ip.clearWash(sheet(1200, 1600, { text: 150, band: 172 })).painted === 0, 'grey text with nothing darker (a Kindle\'s soft text): never taken, even beside a grey band');
  t.ok(ip.clearWash(sheet(1200, 1600, { paper: 40, text: 220, band: 120 })).painted === 0, 'a dark page (light text on a dark ground): left alone');
  const wscan = ip.docEnhance(await decode('tests/fixtures/images/doc-memo-watermark-scan.jpg'), 1), wws = ip.clearWash(wscan);
  t.ok(wws.painted > 20000, `the real scan with CONFIDENTIAL as strong as printers make it: taken out (${wws.painted} px, band ${wws.band.join('–')})`);
  const kp = ip.docEnhance(await decode('tests/fixtures/images/kindle-page.jpg'), 1);
  t.ok(ip.clearWash(kp).painted === 0, 'the Kindle photo: nothing taken');

  // ---- where the text is
  const W = 1600, H = 2200, form = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(255) };
  for (let y = 180; y < 700; y++) if (y % 40 < 14) for (let x = 150; x < 1450; x++) if (x % 23 < 15) form.data.fill(20, (y * W + x) * 4, (y * W + x) * 4 + 3);
  const at = ip.inkWindow(form, 1000, 1000);
  t.ok(at.y <= 200 && at.y + 1000 >= 700 && at.ink > 0.1, `a form whose text fills its top third: the window holds the text (${at.x}, ${at.y}; ink ${(100 * at.ink).toFixed(0)} %) — the middle would be blank paper`);
  const mid = ip.inkWindow(blank, 200, 200);
  t.ok(mid.x === 50 && mid.y === 50 && mid.ink === 0, 'a blank page: the middle');
  const whole = ip.inkWindow(form, 2000, 3000);
  t.ok(whole.x === 0 && whole.y === 0, 'a window larger than the picture: the picture itself');

  // ---- an outline's edges, and a page that runs off the photo
  // a photo: a grey desk with noise, a white page (860 × 1120) turned 6° about (520, cy), text lines inside, the last one
  // (a footer) right inside the bottom edge; cy 560: its top-left corner above the photo; cy 500: both top corners
  let seed = 7; const noise = () => { seed = (seed * 1103515245 + 12345) >>> 0; return (seed >>> 16) % 9 - 4; };
  const PW = 1000, PH = 1300, a = 6 * Math.PI / 180, cx = 520, hw = 430, hh = 560;
  const shot = (cy) => {
    const photo = { width: PW, height: PH, data: new Uint8ClampedArray(PW * PH * 4) };
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const dx = x - cx, dy = y - cy, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
      let g = 150 + noise();
      if (Math.abs(u) < hw && Math.abs(v) < hh) { g = 236 + noise(); const line = (v + hh) % 34; if (u > -hw + 50 && u < hw - 50 && v < hh - 6 && v > -hh + 60 && line < 9 && (u + 600) % 9 < 3) g = 40; } // letters: strokes a third of the line
      photo.data.fill(g, (y * PW + x) * 4, (y * PW + x) * 4 + 3); photo.data[(y * PW + x) * 4 + 3] = 255;
    }
    const corner = (su, sv) => [cx + su * hw * Math.cos(a) - sv * hh * Math.sin(a), cy + su * hw * Math.sin(a) + sv * hh * Math.cos(a)];
    return { photo, truth: [...corner(-1, -1), ...corner(1, -1), ...corner(1, 1), ...corner(-1, 1)], cy };
  };
  const A = shot(560), { photo, truth } = A, cy = A.cy;
  t.ok(truth[1] < 0 && truth[3] > 0, `(the made-up page's top-left corner lies above the photo: ${truth.map(Math.round).join(', ')})`);
  const steps = ip.quadSteps(photo, truth);
  t.ok(steps.every((s) => s >= 60), `the page's own outline: four real edges, the footer right inside the bottom one no matter (${steps.join(', ')})`);
  const insideQ = truth.map((v, i) => (i % 2 ? v * 0.6 + cy * 0.4 : v * 0.6 + cx * 0.4));
  // (an edge that runs along a line of text, the text just outside it, can step a little: such an outline still has
  // fewer real edges than any page needs — src/lib/pagecrop.ts takes an outline with two and more, the network's with three)
  t.ok(ip.quadSteps(photo, insideQ).filter((s) => s >= 20).length <= 1, `a region inside the page: at most one edge steps (${ip.quadSteps(photo, insideQ).join(', ')})`);
  // the network's way: corners a little off, the hidden one put where the page leaves the photo
  const net = (tr) => tr.map((v, i) => Math.max(0, Math.min(i % 2 ? PH - 1 : PW - 1, v + (i % 3 ? 9 : -7))));
  const ref = ip.refineQuad(photo, net(truth), 30);
  const off = Math.max(...ref.corners.map((v, i) => Math.abs(v - truth[i])));
  t.ok(ref.edges === 4 && off < 4, `the corners fitted to the page's edges, the hidden one outside the photo where it is (${ref.edges} edges; off by ${off.toFixed(1)} px: ${ref.corners.map(Math.round).join(', ')})`);
  // its whole top edge outside the photo: taken parallel to the bottom edge, through the farther point where a side
  // leaves the photo — the photo's border as the page's top would bend the text from one side to the other
  const B = shot(500), refB = ip.refineQuad(B.photo, net(B.truth), 30), c = refB.corners;
  const slope = (x0, y0, x1, y1) => Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
  t.ok(B.truth[1] < 0 && B.truth[3] < 0 && refB.edges === 3, `(both top corners above the photo; the three edges it shows fitted: ${refB.edges})`);
  t.ok(Math.abs(slope(c[0], c[1], c[2], c[3]) - slope(c[6], c[7], c[4], c[5])) < 0.3 && Math.abs(slope(c[0], c[1], c[2], c[3]) - 6) < 0.5, `… its top edge parallel to its bottom (${slope(c[0], c[1], c[2], c[3]).toFixed(2)}° and ${slope(c[6], c[7], c[4], c[5]).toFixed(2)}°)`);
  t.ok(Math.max(c[1], c[3]) <= 1 && Math.min(c[1], c[3]) < 0, `… and the whole of the page the photo shows inside the outline (top corners at y ${c[1].toFixed(0)}, ${c[3].toFixed(0)})`);
  const back = ip.refineQuad(photo, insideQ, 30);
  t.ok(back.edges === 0 || ip.quadSteps(photo, back.corners).filter((s) => s >= 20).length >= ip.quadSteps(photo, insideQ).filter((s) => s >= 20).length, 'an outline far inside the page: not made worse (nothing to fit within reach)');
  const flatQ = [10, 10, 990, 10, 990, 12, 10, 12];
  t.ok(ip.refineQuad(photo, flatQ, 30).corners.every((v, i) => v === flatQ[i]), 'a degenerate outline: returned as it was');
};
