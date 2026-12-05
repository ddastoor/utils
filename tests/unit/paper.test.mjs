// Printable Paper (src/lib/paper.ts): every kind of page built and written as a PDF by MuPDF, then read back.
//   · the page's exact size in points (A4 595.276 × 841.89 …), landscape, the margins and the binding margin on alternate sides;
//   · the lines where they must be — read by pdfplumber (an independent PDF reader: tests/lib/paper_check.py, pip install pdfplumber):
//     a 5 mm grid's lines exactly 5 mm apart, its heavier lines every 10 squares, isometric lines at 30° / 90° / 150° and its dots
//     each 5 mm from its six neighbours, hexagons with sides of their length, staves of five lines, the handwriting guides and the
//     copybook's colours, the calligraphy hands' heights in nib widths, their slant and their nib ladder, punch marks, the check line;
//   · the planners' dates held to Python's calendar module and its ISO weeks;
//   · the tracing sheets: every glyph's strokes as hersheytext's SVG font draws them (read anew from the package's tarball), and the
//     model letters read back as the right letters by Tesseract;
//   · the words' widths against MuPDF's own measure of Noto Sans; pages drawn alike share one content stream; PrintScaling None;
//     Noto Sans embedded and subset (poppler's pdffonts).
// The preview's drawing and MuPDF's rendering of the PDF are compared in the e2e suite. PAPER_DUMP=<dir>: every kind's first page as a PNG.
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { execFileSync } from '../lib/child.mjs';

const K = 72 / 25.4;
const have = (c, a) => { try { execFileSync(c, a, { stdio: 'ignore' }); return true; } catch { return false; } };

export default async (t, { load, root }) => {
  const P = await load('/src/lib/paper.ts');
  const m = await import('mupdf');
  const fonts = JSON.parse(readFileSync(join(root, 'src/lib/strokefonts.json'), 'utf8'));
  const noto = { regular: readFileSync(join(root, 'public/vendor/fonts/NotoSans_400Regular.ttf')), bold: readFileSync(join(root, 'public/vendor/fonts/NotoSans_700Bold.ttf')) };
  const opts = (over = {}) => {
    const o = structuredClone(P.DEFAULTS);
    for (const [k, v] of Object.entries(over)) o[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...o[k], ...v } : v;
    return o;
  };
  const tmp = mkdtempSync(join(tmpdir(), 'paper-'));
  let n = 0;
  const make = (over) => { const o = opts(over), b = P.build(o, fonts), pdf = P.paperPdf(m, b, noto), file = join(tmp, `p${n++}.pdf`); writeFileSync(file, pdf); return { o, b, pdf, file }; };
  const plumber = have('python3', ['-I', '-c', 'import pdfplumber']);
  const read = (file) => JSON.parse(execFileSync('python3', ['-I', join(root, 'tests/lib/paper_check.py'), file], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  const near = (a, b, e = 0.002) => Math.abs(a - b) <= e;
  const uniq = (v, e = 0.002) => { const s = [...v].sort((a, b) => a - b), out = []; for (const x of s) if (!out.length || x - out[out.length - 1] > e) out.push(x); return out; };
  const dump = process.env.PAPER_DUMP;
  if (dump) mkdirSync(dump, { recursive: true });
  const shot = (name, pdf) => {
    if (!dump) return;
    const doc = m.PDFDocument.openDocument(pdf, 'application/pdf');
    writeFileSync(join(dump, `${name}.png`), doc.loadPage(0).toPixmap(m.Matrix.scale(2, 2), m.ColorSpace.DeviceRGB, false).asPNG());
  };

  // ---------------------------------------------------------------- the pages' sizes
  for (const [id, s] of Object.entries(P.SIZES)) for (const landscape of [false, true]) {
    const { pdf } = make({ kind: 'dots', size: id, landscape });
    const b = m.PDFDocument.openDocument(pdf, 'application/pdf').loadPage(0).getBounds();
    const w = landscape ? s.h : s.w, h = landscape ? s.w : s.h;
    t.ok(near(b[2], w * K, 0.001) && near(b[3], h * K, 0.001) && b[0] === 0 && b[1] === 0, `${s.name}${landscape ? ' landscape' : ''}: ${b[2]} × ${b[3]} pt (${w} × ${h} mm)`);
  }
  t.ok(P.lenLabel(5) === '5 mm' && P.lenLabel(6.35) === '¼ inch' && P.lenLabel(25.4 / 5) === '⅕ inch' && P.lenLabel(7.1) === '7.1 mm', 'lengths named: 5 mm, ¼ inch, ⅕ inch, 7.1 mm');
  {
    const b = P.build(opts({ kind: 'graph', graph: { spacing: 25.4 / 4, every: 4 }, size: 'letter' }));
    t.ok(b.file === 'graph-paper-quarter-inch-squares-us-letter.pdf' && /¼ inch squares — US Letter/.test(b.title), `named: ${b.file} — “${b.title}”`);
  }

  // ---------------------------------------------------------------- the words: Noto Sans's widths, MuPDF's own measure
  {
    const fR = new m.Font('NotoSans', noto.regular), fB = new m.Font('NotoSans-Bold', noto.bold);
    const mu = (f, s, size) => [...s].reduce((a, c) => a + f.advanceGlyph(f.encodeCharacter(c)), 0) * (size / K);
    const cases = ['Wednesday 9', 'December 2026', 'Top priorities', 'Page 12 of 30', 'Schedule', '28 December 2026 – 3 January 2027', 'Éléonore’s naïve café'];
    const worst = Math.max(...cases.flatMap((s) => [Math.abs(P.textWidth(s, 10) - mu(fR, s, 10)), Math.abs(P.textWidth(s, 10, true) - mu(fB, s, 10))]));
    t.ok(worst < 0.005, `words placed by Noto Sans's widths: ${cases.length} phrases within ${worst.toFixed(4)} mm of MuPDF's measure (regular and bold)`);
    t.ok(P.writable('Name – Date ‘x’ €5') && !P.writable('नमस्ते') && !P.writable('😀'), 'what WinAnsi can write is told apart from what it cannot');
  }

  if (!plumber) { t.ok(true, 'pdfplumber is not installed (pip install pdfplumber): the drawings are not read back here'); return; }

  // ---------------------------------------------------------------- graph paper
  {
    const { file, pdf } = make({ kind: 'graph', graph: { spacing: 5, every: 0 } });
    shot('graph5', pdf);
    const [pg] = read(file);
    const v = pg.lines.filter((l) => near(l[0], l[2]) && !near(l[1], l[3])), hz = pg.lines.filter((l) => near(l[1], l[3]) && !near(l[0], l[2]));
    const xs = uniq(v.map((l) => l[0])), ys = uniq(hz.map((l) => l[1]));
    // A4 less 10 mm margins: 190 × 277 mm → 38 × 55 squares of 5 mm, centred (1 mm left over above and below)
    const ok = xs.length === 39 && ys.length === 56 && xs.every((x, i) => near(x, (10 + 5 * i) * K)) && ys.every((y, i) => near(y, (11 + 5 * i) * K));
    t.ok(ok, `5 mm squares: ${xs.length} × ${ys.length} lines, each exactly 5 mm (14.173 pt) from the next, the grid centred in the margins (${xs[0]}, ${ys[0]} pt)`);
    t.ok(v.every((l) => near(Math.min(l[1], l[3]), 11 * K) && near(Math.max(l[1], l[3]), 286 * K)) && pg.lines.every((l) => near(l[4], 0.15 * K, 0.01)), 'every line the grid\'s full length, 0.15 mm wide');
  }
  {
    const { file } = make({ kind: 'graph', graph: { spacing: 1, every: 10 } });
    const [pg] = read(file);
    const v = pg.lines.filter((l) => near(l[0], l[2]) && !near(l[1], l[3]));
    const x0 = Math.min(...v.map((l) => l[0])), cls = new Map();
    for (const l of v) cls.set(Math.round((l[0] - x0) / K), l[4]);
    const major = [...cls].filter(([i]) => i % 10 === 0), medium = [...cls].filter(([i]) => i % 5 === 0 && i % 10), minor = [...cls].filter(([i]) => i % 5);
    t.ok(cls.size === 191 && major.every(([, w]) => near(w, 0.42 * K, 0.01)) && medium.every(([, w]) => near(w, 0.255 * K, 0.01)) && minor.every(([, w]) => near(w, 0.15 * K, 0.01)),
      `1 mm squares: 191 lines across, every 10th heavier (${major.length}), every 5th between (${medium.length}), the rest thin (${minor.length}); 270 mm down in whole centimetres`);
  }

  // ---------------------------------------------------------------- dots
  {
    const { file } = make({ kind: 'dots', dots: { spacing: 5, dot: 0.5 } });
    const [pg] = read(file);
    const d = pg.lines.filter((l) => near(l[0], l[2]) && near(l[1], l[3]));
    const xs = uniq(d.map((l) => l[0])), ys = uniq(d.map((l) => l[1]));
    t.ok(d.length === 39 * 56 && xs.every((x, i) => near(x, (10 + 5 * i) * K)) && ys.every((y, i) => near(y, (11 + 5 * i) * K)) && d.every((l) => near(l[4], 0.5 * K, 0.01)),
      `dot grid: ${d.length} dots 0.5 mm across, 5 mm apart both ways`);
  }

  // ---------------------------------------------------------------- lined paper, Cornell notes
  {
    const { file } = make({ kind: 'lined', lined: { spacing: 8, style: 'margin' } });
    const [pg] = read(file);
    const hz = pg.lines.filter((l) => near(l[1], l[3])), red = pg.lines.filter((l) => near(l[0], l[2]));
    const ys = uniq(hz.map((l) => l[1]));
    t.ok(ys.length === 34 && ys.every((y, i) => near(y, (18 + 8 * i) * K)) && hz.every((l) => near(Math.min(l[0], l[2]), 10 * K) && near(Math.max(l[0], l[2]), 200 * K)),
      `lined: ${ys.length} lines 8 mm apart from 8 mm below the top margin, margin to margin`);
    t.ok(red.length === 1 && near(red[0][0], 35 * K) && red[0][5].every((c, i) => near(c, [224, 102, 102][i] / 255, 0.002)), `the margin line red, ${(red[0]?.[0] / K).toFixed(2)} mm from the edge (25 mm in from the margin)`);
  }
  {
    const { file } = make({ kind: 'lined', lined: { spacing: 7.1, style: 'cornell' } });
    const [pg] = read(file);
    const heavy = pg.lines.filter((l) => l[4] > 0.3 * K), cue = heavy.find((l) => near(l[0], l[2])), sum = heavy.find((l) => near(l[1], l[3]));
    const words = pg.words.map((w) => w.text);
    t.ok(cue && sum && near(cue[0], (10 + 57) * K) && near(sum[1], (287 - 50.8) * K) && ['Cues', 'Notes', 'Summary'].every((w) => words.includes(w)),
      `Cornell notes: the cue column ${((cue?.[0] ?? 0) / K - 10).toFixed(1)} mm wide (30 % of 190 mm, at most 2½ in), the summary 50.8 mm (2 in) at the foot, the three parts named`);
  }

  // ---------------------------------------------------------------- isometric
  {
    const { file, b } = make({ kind: 'isometric', iso: { side: 5, style: 'lines', turn: 'vertical' } });
    const [pg] = read(file);
    const ang = pg.lines.map((l) => ((Math.atan2(l[3] - l[1], l[2] - l[0]) * 180) / Math.PI + 180) % 180);
    const kinds = { v: ang.filter((a) => near(a, 90, 0.01)).length, up: ang.filter((a) => near(a, 30, 0.01)).length, down: ang.filter((a) => near(a, 150, 0.01)).length };
    const vx = uniq(pg.lines.filter((l) => near(l[0], l[2])).map((l) => l[0]));
    const inside = pg.lines.every((l) => [l[0], l[2]].every((x) => x >= vx[0] - 0.002 && x <= vx[vx.length - 1] + 0.002) && [l[1], l[3]].every((y) => y >= 10 * K - 0.002 && y <= 287 * K + 0.002));
    t.ok(kinds.v + kinds.up + kinds.down === ang.length && kinds.up > 50 && kinds.down > 50 && vx.every((x, i) => !i || near(x - vx[i - 1], 2.5 * Math.sqrt(3) * K)) && inside,
      `isometric: ${kinds.v} lines upright ${(2.5 * Math.sqrt(3)).toFixed(3)} mm apart, ${kinds.up} at 30° and ${kinds.down} at 150°, every one inside the margins (${b.pages.length} page)`);
    // the triangles: both slanted lines cross an upright line at the same points, a side (5 mm) apart — three lines meet at every corner
    const xMid = vx[Math.floor(vx.length / 2)], at = pg.lines.filter((l) => !near(l[0], l[2]) && Math.min(l[0], l[2]) <= xMid + 0.001 && Math.max(l[0], l[2]) >= xMid - 0.001).map((l) => l[1] + ((xMid - l[0]) * (l[3] - l[1])) / (l[2] - l[0]));
    const cuts = uniq(at, 0.01), twice = cuts.filter((y) => at.filter((v) => near(v, y, 0.01)).length === 2).length;
    t.ok(cuts.length > 50 && cuts.every((y, i) => !i || near(y - cuts[i - 1], 5 * K, 0.01)) && twice >= cuts.length - 2,
      `the slanted lines meet an upright line every 5 mm, both at the same points (equilateral triangles of 5 mm sides): ${cuts.length} corners, ${twice} with both`);
  }
  {
    const { file } = make({ kind: 'isometric', iso: { side: 10, style: 'dots', turn: 'horizontal' } });
    const [pg] = read(file);
    const d = pg.lines.map((l) => [l[0] / K, l[1] / K]);
    const nearest = d.map((p, i) => Math.min(...d.filter((_, j) => j !== i).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))));
    const sixes = d.filter((p) => d.filter((q) => near(Math.hypot(p[0] - q[0], p[1] - q[1]), 10, 0.01)).length === 6).length;
    t.ok(nearest.every((v) => near(v, 10, 0.01)) && sixes > d.length / 3, `isometric dots (rows across): ${d.length} dots, each 10 mm from its nearest, ${sixes} with six neighbours at 10 mm`);
  }

  // ---------------------------------------------------------------- hexagons
  for (const turn of ['flat', 'pointy']) {
    const { file } = make({ kind: 'hex', hex: { side: 6, turn } });
    const [pg] = read(file);
    const len = pg.lines.map((l) => Math.hypot(l[2] - l[0], l[3] - l[1]) / K), ang = pg.lines.map((l) => Math.round((((Math.atan2(l[3] - l[1], l[2] - l[0]) * 180) / Math.PI) + 180) % 180));
    const want = turn === 'flat' ? [0, 60, 120] : [30, 90, 150];
    const key = (x, y) => `${Math.round(x * 100)},${Math.round(y * 100)}`, edges = new Set(), deg = new Map();
    let dup = 0;
    for (const l of pg.lines) {
      const a = key(l[0], l[1]), b = key(l[2], l[3]), id = a < b ? a + b : b + a;
      if (edges.has(id)) dup++; edges.add(id);
      deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1);
    }
    t.ok(len.every((v) => near(v, 6, 0.002)) && ang.every((a) => want.includes(a % 180)) && !dup && Math.max(...deg.values()) === 3,
      `hexagons (${turn} top): ${pg.lines.length} sides, each 6 mm, at ${want.join('°, ')}°, none drawn twice, three at a corner`);
  }

  // ---------------------------------------------------------------- music
  {
    const groups = (pg) => {
      const ys = uniq(pg.lines.filter((l) => near(l[1], l[3]) && Math.abs(l[2] - l[0]) > 100).map((l) => l[1]));
      const out = [[ys[0]]];
      for (let i = 1; i < ys.length; i++) { if (ys[i] - ys[i - 1] < 4 * K) out[out.length - 1].push(ys[i]); else out.push([ys[i]]); }
      return out;
    };
    const { file } = make({ kind: 'music', music: { kind: 'staff', height: 8, bars: 4 } });
    const [pg] = read(file), g = groups(pg);
    const bars = pg.lines.filter((l) => near(l[0], l[2]));
    t.ok(g.length > 8 && g.every((s) => s.length === 5 && s.every((y, i) => !i || near(y - s[i - 1], 2 * K))) && bars.length === g.length * 5,
      `music: ${g.length} staves of five lines 2 mm apart (8 mm high), four bars across each (${bars.length} bar lines)`);
    const tab = read(make({ kind: 'music', music: { kind: 'tab6', height: 8, bars: 0 } }).file)[0], gt = groups(tab);
    t.ok(gt.every((s) => s.length === 6 && s.every((y, i) => !i || near(y - s[i - 1], 2.6 * K))) && tab.words.filter((w) => /^[TAB]$/.test(w.text)).length === gt.length * 3,
      `guitar tablature: ${gt.length} sets of six lines 2.6 mm apart, “TAB” at each one's start`);
    const grand = read(make({ kind: 'music', music: { kind: 'grand', height: 7, bars: 0 } }).file)[0], gg = groups(grand);
    const joins = grand.lines.filter((l) => near(l[0], l[2]));
    const pairs = [];
    for (let i = 0; i + 1 < gg.length; i += 2) pairs.push([gg[i], gg[i + 1]]);
    t.ok(gg.length % 2 === 0 && pairs.every(([a, b]) => a.length === 5 && b.length === 5 && near(b[0] - a[4], 10.5 * K, 0.01)) && joins.length === pairs.length
      && joins.every((l, i) => near(Math.min(l[1], l[3]), pairs[i][0][0]) && near(Math.max(l[1], l[3]), pairs[i][1][4])),
      `grand staves: ${pairs.length} pairs of staves 10.5 mm apart, each pair joined at its start`);
  }

  // ---------------------------------------------------------------- handwriting guides
  {
    const { file } = make({ kind: 'handwriting', hand: { style: 'india', height: 10 } });
    const [pg] = read(file);
    const rows = [...pg.lines].sort((a, b) => a[1] - b[1]).map((l) => ({ y: l[1] / K, c: l[5][2] > 0.8 ? 'blue' : 'red' }));
    const sets = [];
    for (let i = 0; i + 3 < rows.length; i += 4) sets.push(rows.slice(i, i + 4));
    t.ok(rows.length % 4 === 0 && sets.every((s) => s.map((r) => r.c).join() === 'red,blue,blue,red' && s.every((r, i) => !i || near(r.y - s[i - 1].y, 5, 0.002)))
      && sets.every((s, i) => !i || near(s[0].y - sets[i - 1][3].y, 10, 0.002)), `Indian four-line copybook: ${sets.length} sets of red, blue, blue, red lines 5 mm apart, a letter's height (10 mm) between sets`);
  }
  {
    const { file } = make({ kind: 'handwriting', hand: { style: 'three', height: 15 } });
    const [pg] = read(file);
    const lines = [...pg.lines].sort((a, b) => a[1] - b[1]);
    const trip = [];
    for (let i = 0; i + 2 < lines.length; i += 3) trip.push(lines.slice(i, i + 3));
    t.ok(trip.length > 6 && trip.every(([a, b, c]) => near((b[1] - a[1]) / K, 7.5) && near((c[1] - b[1]) / K, 7.5) && !a[6] && b[6] && !c[6] && c[4] > a[4] * 1.5),
      `three-line guides: ${trip.length} rows — a top line, a dashed midline 7.5 mm under it, a heavier baseline 15 mm under the top`);
  }

  // ---------------------------------------------------------------- calligraphy
  {
    const { file } = make({ kind: 'calligraphy', callig: { hand: 'italic', nib: 3.8, slant: true } });
    const [pg] = read(file);
    const hz = pg.lines.filter((l) => near(l[1], l[3])), slants = pg.lines.filter((l) => !near(l[1], l[3]));
    const ys = uniq(hz.map((l) => l[1] / K), 0.01);
    const first = ys.slice(0, 5), d = first.map((y, i) => (i ? y - first[i - 1] : 0));
    // ascender, capitals (dashed), x-height, baseline, descender: 4 nib widths over the x-height, 7 over the baseline, 5 the x-height, 4 under
    t.ok(near(d[1], 2 * 3.8, 0.01) && near(d[2], 2 * 3.8, 0.01) && near(d[3], 5 * 3.8, 0.01) && near(d[4], 4 * 3.8, 0.01),
      `Italic with a 3.8 mm nib: ascenders 4, capitals 7, x-height 5, descenders 4 nib widths (${d.slice(1).map((v) => v.toFixed(2)).join(', ')} mm between the lines)`);
    const angle = slants.map((l) => Math.abs((Math.atan2(l[2] - l[0], l[3] - l[1]) * 180) / Math.PI)).map((a) => (a > 90 ? 180 - a : a));
    t.ok(slants.length > 10 && angle.every((a) => near(a, 7, 0.02)), `slant lines 7° from upright (${slants.length})`);
    const sq = pg.rects.filter((r) => r.fill);
    const rowSq = sq.filter((r) => r.box[1] >= first[0] * K - 0.01 && r.box[3] <= first[4] * K + 0.01);
    t.ok(rowSq.length === 13 && rowSq.every((r) => near((r.box[2] - r.box[0]) / K, 3.8, 0.01) && near((r.box[3] - r.box[1]) / K, 3.8, 0.01)),
      `the nib ladder: ${rowSq.length} squares a nib wide (3.8 mm) from the descender line to the ascender line`);
  }
  {
    const { file } = make({ kind: 'calligraphy', callig: { hand: 'copperplate', x: 6, slant: true } });
    const [pg] = read(file);
    const ys = uniq(pg.lines.filter((l) => near(l[1], l[3])).map((l) => l[1] / K), 0.01).slice(0, 4);
    const slants = pg.lines.filter((l) => !near(l[1], l[3])).map((l) => Math.abs((Math.atan2(l[2] - l[0], l[3] - l[1]) * 180) / Math.PI)).map((a) => (a > 90 ? 180 - a : a));
    t.ok(near(ys[1] - ys[0], 9, 0.01) && near(ys[2] - ys[1], 6, 0.01) && near(ys[3] - ys[2], 9, 0.01) && slants.every((a) => near(a, 35, 0.02)),
      'Copperplate, x-height 6 mm: 3 : 2 : 3 (9, 6, 9 mm), slant lines at 55° (35° from upright)');
  }

  // ---------------------------------------------------------------- the frame: binding margins, punch marks, the check line
  {
    const { file } = make({ kind: 'graph', binder: 'both', binderMm: 15, pages: 2, holes: 'iso2' });
    const pgs = read(file);
    const xs = pgs.map((pg) => uniq(pg.lines.filter((l) => near(l[0], l[2])).map((l) => l[0] / K), 0.01));
    t.ok(near(xs[0][0], 25 + (175 - 35 * 5) / 2, 0.01) && near(xs[1][xs[1].length - 1], 185, 0.01),
      `two-sided binding: page 1's grid starts 25 mm from the left edge (10 + 15), page 2's ends 25 mm from the right (${xs[0][0].toFixed(2)}, ${xs[1][xs[1].length - 1].toFixed(2)} mm)`);
    // a circle's centre: the middle of its curves' points (Bézier control points reach exactly to the circle's sides)
    const holes = pgs.map((pg) => pg.curves.map((c) => { const xs = c.pts.filter((_, i) => i % 2 === 0), ys = c.pts.filter((_, i) => i % 2); return [(Math.min(...xs) + Math.max(...xs)) / 2 / K, (Math.min(...ys) + Math.max(...ys)) / 2 / K]; }));
    t.ok(holes[0].length === 2 && holes[0].every(([x]) => near(x, 12, 0.3)) && near(Math.abs(holes[0][0][1] - holes[0][1][1]), 80, 0.3) && holes[1].every(([x]) => near(x, 198, 0.3)),
      `two punch holes 80 mm apart, 12 mm from the binding edge — the left on page 1, the right on page 2 (${holes[0].map(([x, y]) => `${x.toFixed(1)}, ${y.toFixed(1)}`).join(' / ')})`);
  }
  {
    const { file } = make({ kind: 'dots', check: true, numbers: true, pages: 3 });
    const pgs = read(file);
    const line = pgs[0].lines.find((l) => near(l[1], l[3]) && Math.abs(l[2] - l[0]) > 50);
    t.ok(line && near(Math.abs(line[2] - line[0]), 100 * K, 0.001) && pgs.every((pg, i) => pg.words.some((w) => w.text === `Page ${i + 1} of 3`)),
      `the check line exactly 100 mm (${line && Math.abs(line[2] - line[0]).toFixed(3)} pt); “Page n of 3” on each page`);
  }

  // ---------------------------------------------------------------- pages drawn alike share their content; the catalogue; the fonts
  {
    const { pdf } = make({ kind: 'graph', pages: 5 });
    const doc = m.PDFDocument.openDocument(pdf, 'application/pdf');
    const refs = Array.from({ length: 5 }, (_, i) => doc.findPage(i).get('Contents').asIndirect());
    const ps = doc.getTrailer().get('Root').get('ViewerPreferences').get('PrintScaling');
    t.ok(new Set(refs).size === 1 && ps.isName() && ps.asName() === 'None', `5 pages drawn alike share one content stream (object ${refs[0]}); PrintScaling None asks a reader to print at the actual size`);
  }
  if (have('pdffonts', ['-v'])) {
    const { file } = make({ kind: 'planner', plan: { page: 'week', start: '2026-12-08' } });
    const f = execFileSync('pdffonts', [file], { encoding: 'utf8' }).split('\n').slice(2).filter(Boolean);
    t.ok(f.length === 2 && f.every((l) => /^[A-Z]{6}\+NotoSans(-Bold)?\s/.test(l) && / yes\s+yes\s/.test(l)), `Noto Sans regular and bold embedded and subset (pdffonts):\n${f.join('\n')}`);
  }

  // ---------------------------------------------------------------- planners against Python's calendar
  const py = (code, ...args) => execFileSync('python3', ['-I', '-c', code, ...args], { encoding: 'utf8' });
  for (const [y, mo, monday] of [[2026, 12, true], [2027, 2, false], [2028, 2, true]]) {
    const { file } = make({ kind: 'planner', plan: { page: 'month', start: `${y}-${String(mo).padStart(2, '0')}-01`, count: 1, monday } });
    const [pg] = read(file);
    const want = JSON.parse(py('import calendar,json,sys; print(json.dumps(calendar.Calendar(0 if sys.argv[3]=="1" else 6).monthdayscalendar(int(sys.argv[1]), int(sys.argv[2]))))', String(y), String(mo), monday ? '1' : '0'));
    const vx = uniq(pg.lines.filter((l) => near(l[0], l[2])).map((l) => l[0])), hy = uniq(pg.lines.filter((l) => near(l[1], l[3])).map((l) => l[1]));
    const got = Array.from({ length: hy.length - 1 }, () => Array(7).fill(0));
    for (const w of pg.words) {
      if (!/^\d{1,2}$/.test(w.text)) continue;
      const c = vx.findIndex((x, i) => i < 7 && w.x0 >= x && w.x0 < vx[i + 1]), r = hy.findIndex((yy, i) => i < hy.length - 1 && w.top >= yy && w.top < hy[i + 1]);
      if (c >= 0 && r >= 0) got[r][c] = +w.text;
    }
    const heads = pg.words.filter((w) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/.test(w.text)).sort((a, b) => a.x0 - b.x0).map((w) => w.text);
    t.ok(JSON.stringify(got) === JSON.stringify(want) && heads[0] === (monday ? 'Mon' : 'Sun') && pg.words.some((w) => w.text === `${P.MONTHS[mo - 1]} ${y}`),
      `month ${P.MONTHS[mo - 1]} ${y} (weeks from ${monday ? 'Monday' : 'Sunday'}): every day in its column and row as Python's calendar puts it (${want.length} weeks)`);
  }
  for (const start of ['2026-12-08', '2026-12-28', '2027-01-03', '2027-03-29']) {
    const { file } = make({ kind: 'planner', plan: { page: 'week', start, count: 1, monday: true } });
    const [pg] = read(file);
    const want = JSON.parse(py(`import datetime,json,sys
d=datetime.date.fromisoformat(sys.argv[1]); m=d-datetime.timedelta(days=d.weekday()); s=m+datetime.timedelta(days=6)
M=lambda x: x.strftime('%B')
t=(f"{m.day} – {s.day} {M(s)} {s.year}" if m.month==s.month else f"{m.day} {M(m)} – {s.day} {M(s)} {s.year}") if m.year==s.year else f"{m.day} {M(m)} {m.year} – {s.day} {M(s)} {s.year}"
print(json.dumps({'title': t, 'week': f"Week {m.isocalendar()[1]}", 'days': [f"{(m+datetime.timedelta(days=i)).strftime('%A')} {(m+datetime.timedelta(days=i)).day}" for i in range(7)]}))`, start));
    const words = pg.words.map((w) => w.text);
    t.ok(words.includes(want.title) && words.includes(want.week) && want.days.every((d) => words.includes(d)), `week of ${start}: “${want.title}”, “${want.week}” and the seven days as Python's datetime names them`);
  }
  {
    const { file } = make({ kind: 'planner', plan: { page: 'day', start: '2026-12-31', count: 2, h24: true, from: 7, to: 20 } });
    const pgs = read(file);
    const want = py('import datetime; d=datetime.date(2026,12,31); print("|".join(x.strftime("%A")+"|"+str(x.day)+" "+x.strftime("%B")+" "+str(x.year) for x in (d, d+datetime.timedelta(days=1))))').trim().split('|');
    const hours = pgs[0].words.filter((w) => /^\d\d:00$/.test(w.text)).map((w) => w.text);
    t.ok(pgs[0].words.some((w) => w.text === want[0]) && pgs[0].words.some((w) => w.text === want[1]) && pgs[1].words.some((w) => w.text === want[2]) && pgs[1].words.some((w) => w.text === want[3])
      && hours.join() === '07:00,08:00,09:00,10:00,11:00,12:00,13:00,14:00,15:00,16:00,17:00,18:00,19:00', `days: ${want[0]} ${want[1]}, then ${want[2]} ${want[3]}; the schedule 07:00 – 19:00 by the hour`);
  }
  t.throws(() => P.build(opts({ kind: 'planner', plan: { page: 'month', start: '2026-02-30' } })), /first date/, 'a date that is none is refused');
  t.throws(() => P.build(opts({ kind: 'graph', size: 'a5', margin: 80 })), /Nothing fits/, 'margins that leave nothing are refused');

  // ---------------------------------------------------------------- tracing: the glyphs are hersheytext's, the model letters read right
  {
    const tgz = join(root, 'node_modules/.cache/superutils-paper/hersheytext-2.0.0.tgz');
    if (existsSync(tgz)) {
      const tar = gunzipSync(readFileSync(tgz)), files = new Map();
      for (let o = 0; o + 512 <= tar.length;) {
        const head = tar.subarray(o, o + 512); if (!head[0]) break;
        const name = head.subarray(0, 100).toString().replace(/\0.*$/s, ''), size = parseInt(head.subarray(124, 136).toString().replace(/\0.*$/s, '').trim(), 8);
        files.set(name, tar.subarray(o + 512, o + 512 + size).toString()); o += 512 + Math.ceil(size / 512) * 512;
      }
      let checked = 0, bad = [];
      for (const [key, file] of [['print', 'HersheySans1'], ['cursive', 'HersheyScript1']]) {
        const svg = files.get(`package/svg_fonts/${file}.svg`);
        for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789') {
          const tag = svg.match(new RegExp(`<glyph[^>]*unicode="${ch}"[^>]*>`))[0];
          const d = / d="([^"]*)"/.exec(tag)[1], nums = d.split(/[A-Za-z\s]+/).filter(Boolean).map(Number);
          const ours = P.glyphStrokes(fonts.fonts[key], ch).flat();
          const adv = +/horiz-adv-x="([\d.]+)"/.exec(tag)[1];
          if (ours.length !== nums.length || ours.some((v, i) => Math.abs(v - nums[i]) > 0.051) || fonts.fonts[key].glyphs[ch][0] !== adv) bad.push(`${key} ${ch}`);
          checked++;
        }
      }
      t.ok(!bad.length, `${checked} glyphs (A–Z, a–z, 0–9 in print and cursive) the strokes and advances of hersheytext's SVG fonts ${bad.join(', ')}`);
    } else t.ok(true, 'hersheytext\'s tarball is not cached (node scripts/make-stroke-fonts.mjs): its glyphs are not compared here');
  }
  {
    const { file, pdf, b } = make({ kind: 'tracing', trace: { content: 'caps', style: 'print', size: 20, rows: 1, look: 'dots' } });
    shot('trace', pdf);
    const pgs = read(file);
    const model = pgs[0].curves.filter((c) => !c.dash && c.color[0] < 0.3), dotted = pgs[0].curves.filter((c) => c.dash);
    t.ok(b.pages.length === 4 && model.length > 0 && dotted.length > model.length * 3 && dotted.every((c) => c.dash[0] === 0 && near(c.dash[1], 0.9 * 2.3 * K, 0.01) && near(c.lw, 0.9 * K, 0.01)),
      `A – Z at 20 mm: ${b.pages.length} pages; each row a model and dotted copies (dots 0.9 mm across, 2.07 mm apart)`);
    // a glyph's strokes as placed: the font's points scaled to the capitals' height (20 mm for 662 units) — an S and a cursive g, one
    // curved stroke each, read back by pdfplumber as polylines
    for (const [style, ch] of [['print', 'S'], ['cursive', 'g']]) {
      const f = fonts.fonts[style], sc = 20 / f.cap, G = P.glyphStrokes(f, ch);
      const [pg] = read(make({ kind: 'tracing', trace: { content: 'words', words: ch, style, size: 20, rows: 1, look: 'dots' } }).file);
      const cs = pg.curves.filter((v) => !v.dash).slice(0, G.length), ox = cs[0]?.pts[0], oy = cs[0]?.pts[1];
      const ok = cs.length === G.length && cs.every((c, k) => c.pts.length === G[k].length && c.pts.every((v, i) => near(i % 2 ? (oy - v) / K : (v - ox) / K, i % 2 ? (G[k][i] - G[0][1]) * sc : (G[k][i] - G[0][0]) * sc, 0.002)));
      t.ok(ok, `the model ${style} “${ch}” on the page is the font's at ${(sc * 1000).toFixed(2)} mm a thousand units: ${G.length} stroke(s), ${G.flat().length / 2} points, each within 2 µm`);
    }
    // OCR: each row's model letter cut out of MuPDF's rendering (the dotted copies made light grey and dropped by a threshold), the 26
    // set side by side at an ordinary text size (capitals about 40 px tall) and read by Tesseract as one line of text
    const grey = make({ kind: 'tracing', trace: { content: 'caps', style: 'print', size: 20, rows: 1, look: 'grey' } });
    const require = createRequire(import.meta.url);
    const { createWorker, OEM } = require('tesseract.js');
    const worker = await createWorker('eng', OEM.LSTM_ONLY, { langPath: join(root, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int'), gzip: true, cacheMethod: 'none' });
    await worker.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' });
    const doc = m.PDFDocument.openDocument(grey.pdf, 'application/pdf'), S = 40 / (20 * K), cuts = [];
    for (let i = 0; i < grey.b.pages.length; i++) {
      const pix = doc.loadPage(i).toPixmap(m.Matrix.scale(S, S), m.ColorSpace.DeviceGray, false), W = pix.getWidth(), px = pix.getPixels();
      for (const l of grey.b.pages[i].layers.filter((v) => v.color === '#3a3a3a' && v.polys?.length)) {
        const ys = l.polys.flatMap((p) => p.filter((_, j) => j % 2)), xs = l.polys.flatMap((p) => p.filter((_, j) => j % 2 === 0));
        const base = Math.max(...ys); // the capitals stand on the baseline: every cut from the same height above it, so the line's letters line up
        const x0 = Math.floor((Math.min(...xs) - 1) * K * S), x1 = Math.ceil((Math.max(...xs) + 1) * K * S), y0 = Math.floor((base - 21) * K * S), y1 = Math.ceil((base + 1) * K * S);
        cuts.push({ w: x1 - x0, h: y1 - y0, get: (x, y) => (px[(y0 + y) * W + x0 + x] < 150 ? 0 : 255) }); // the guides (#a9b4c2) and grey copies vanish
      }
    }
    const H = Math.max(...cuts.map((c) => c.h)) + 40, Wd = cuts.reduce((a, c) => a + c.w + 14, 26), line = Buffer.alloc(Wd * H, 255);
    let at = 20;
    for (const c of cuts) { for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) line[(20 + y) * Wd + at + x] = c.get(x, y); at += c.w + 14; }
    const r = await worker.recognize(Buffer.concat([Buffer.from(`P5\n${Wd} ${H}\n255\n`), line]));
    const ocrText = r.data.text.replace(/\s+/g, '');
    await worker.terminate();
    t.ok(ocrText === 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', `each row's model letter read back by Tesseract as the letter it is: “${ocrText}”`);
  }
  {
    const { b } = make({ kind: 'tracing', trace: { content: 'words', words: 'Aarav, नमस्ते\nSupercalifragilisticexpialidocious', style: 'cursive', size: 30, rows: 1 } });
    t.ok(b.notes.some((s) => /no shape for “न”/.test(s)) && b.notes.some((s) => /Supercalifragilisticexpialidocious” is set smaller/.test(s)),
      `notes: ${b.notes.join(' · ')}`);
  }
};
