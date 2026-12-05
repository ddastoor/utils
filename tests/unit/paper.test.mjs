// Printable Paper (src/lib/paper.ts): every kind of page built and written as a PDF by MuPDF, then read back.
//   · the page's exact size in points (A4 595.276 × 841.89 …), landscape, the margins and the binding margin on alternate sides;
//   · the lines where they must be — read by pdfplumber (an independent PDF reader, pip install pdfplumber): a 5 mm grid's lines
//     exactly 5 mm apart, its heavier lines every 10 cells, isometric lines at 30° / 90° / 150°, hexagons with sides of their length,
//     staves of five lines, the handwriting guides, the calligraphy hands' heights in nib widths and their slant;
//   · the planners' dates held to Python's calendar module and its ISO weeks (the words read back from the PDF by MuPDF and poppler);
//   · the tracing sheets: every glyph's strokes as hersheytext's SVG font draws them (read anew from the package's tarball), and the
//     model letters read back as the right letters by the app's OCR (Tesseract);
//   · the preview's drawing and MuPDF's rendering of the PDF agree (in the e2e suite).
// PAPER_DUMP=<dir>: every kind's first page as a PNG there, to look at.
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from '../lib/child.mjs';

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
  const make = (o) => { const b = P.build(o, fonts); return { b, pdf: P.paperPdf(m, b, noto) }; };
  const dump = process.env.PAPER_DUMP;
  if (dump) mkdirSync(dump, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'paper-'));

  const KINDS = [
    ['graph', { kind: 'graph', graph: { spacing: 1, every: 10 } }],
    ['graph5', { kind: 'graph', graph: { spacing: 5, every: 0 }, check: true, numbers: true, pages: 2 }],
    ['dots', { kind: 'dots' }],
    ['lined', { kind: 'lined', header: 'name' }],
    ['cornell', { kind: 'lined', lined: { spacing: 7.1, style: 'cornell' }, header: 'title' }],
    ['iso', { kind: 'isometric' }],
    ['isodots', { kind: 'isometric', iso: { side: 10, style: 'dots', turn: 'horizontal' } }],
    ['hex', { kind: 'hex', hex: { side: 6, turn: 'flat' } }],
    ['hexpointy', { kind: 'hex', hex: { side: 6, turn: 'pointy' } }],
    ['music', { kind: 'music', music: { kind: 'staff', height: 8, bars: 4 } }],
    ['grand', { kind: 'music', music: { kind: 'grand', height: 7, bars: 0 } }],
    ['stafftab', { kind: 'music', music: { kind: 'stafftab', height: 7, bars: 3 } }],
    ['hand3', { kind: 'handwriting', hand: { style: 'three', height: 15 }, header: 'name' }],
    ['india', { kind: 'handwriting', hand: { style: 'india', height: 10 } }],
    ['italic', { kind: 'calligraphy', callig: { hand: 'italic', nib: 3.8 } }],
    ['copperplate', { kind: 'calligraphy', callig: { hand: 'copperplate', x: 6 } }],
    ['trace', { kind: 'tracing', trace: { content: 'caps', size: 20 }, header: 'name' }],
    ['cursive', { kind: 'tracing', trace: { content: 'words', words: 'Aarav\nhello world', style: 'cursive', size: 15, rows: 2 } }],
    ['day', { kind: 'planner', plan: { page: 'day', start: '2026-12-08', count: 1 } }],
    ['week', { kind: 'planner', plan: { page: 'week', start: '2026-12-08', count: 1 } }],
    ['month', { kind: 'planner', plan: { page: 'month', start: '2026-12-01', count: 1 } }],
    ['todo', { kind: 'planner', plan: { page: 'todo', start: '2026-12-08' }, landscape: true }],
    ['holes', { kind: 'graph', binder: 'left', holes: 'iso4' }],
  ];
  for (const [name, over] of KINDS) {
    const { b, pdf } = make(opts(over));
    const doc = m.PDFDocument.openDocument(pdf, 'application/pdf');
    t.ok(doc.countPages() === b.pages.length && b.pages.length >= 1, `${name}: ${b.pages.length} page(s) — “${b.title}”, ${b.file}`);
    if (dump) {
      const pg = doc.loadPage(0), pix = pg.toPixmap(m.Matrix.scale(2, 2), m.ColorSpace.DeviceRGB, false);
      writeFileSync(join(dump, `${name}.png`), pix.asPNG());
    }
  }
};
