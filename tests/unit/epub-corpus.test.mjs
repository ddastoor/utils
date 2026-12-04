// PDF → EPUB on a corpus of PDFs, measured — the owner's rule (3 Dec 2026): "as I give you more pairs of EPUB and PDFs to
// test, whatever fixes you're making, apply these new fixes in the testing of the new PDFs also … make sure you don't introduce
// new bugs … each time you find a new bug in a new PDF and you fix it, … do a mini regression test on all the other PDFs I also
// gave you". The owner's papers are not committed (their licences): EPUB_CORPUS names them — a folder of PDFs, or a comma list;
// the repository's test PDFs are always measured too. For each PDF: the integrity check (tests/lib/epubwords.mjs) — words lost,
// sentence words inside formula pictures, maths pairs out of place, glyphs drawn in a formula's picture that its description does
// not name, drawings in no picture of the EPUB — and characters of the text that a reader's font may lack (outside WGL4).
// EPUB_SAVE=<file.json> keeps the numbers; EPUB_BASELINE=<file.json> fails every number that is worse than there. EPUB_ONLY=<name,…>
// measures only those PDFs.
//   EPUB_CORPUS=/path/to/papers EPUB_BASELINE=base.json node tests/unit.mjs epub-corpus
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const METRICS = ['lost', 'sentenceInPicture', 'misplaced', 'notDescribed', 'unsafe', 'mathsAsText', 'outOfOrder', 'inkLost'];
// (and what must not fall: citations linked to their references, footnote marks linked to their notes, the PDF's web links written as
// links — the owner, 3 Dec 2026: "I want, citations, footnotes, everything!!!"; beside them the PDF's own links to its citations,
// hyperref's "cite." ones, and its links to web addresses)
const GAINS = ['citesLinked', 'notesLinked', 'webLinked'];

export default async (t, { load, wasm }) => {
  const E = await load('/src/lib/pdf2epub.ts');
  const { bindTextcore } = await load('/src/wasm/textcore.ts');
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const { integrity } = await import('../lib/epubwords.mjs');
  const { unzipSync, strFromU8 } = await import('fflate');
  const m = await import('mupdf');
  const tc = bindTextcore(await wasm('textcore')), ip = bindImgproc(await wasm('imgproc'));
  const JPEG = readFileSync(new URL('../fixtures/images/coffee.jpg', import.meta.url));
  const engines = { m, tc, ip, jpeg: async () => new Uint8Array(JPEG) };
  // (EPUB_FORMULAS=text: formulas as text where it is exact — the other setting)
  const opts = { mode: 'reflow', width: 1236, grey: true, removeHeaders: true, labels: true, formulas: process.env.EPUB_FORMULAS === 'text' ? 'text' : 'pictures' };

  const fixtures = new URL('../fixtures/pdf/', import.meta.url).pathname;
  const files = ['maths-paper.pdf', 'maths-times.pdf', 'maths-sans.pdf', 'maths-lm.pdf', 'notes-paper.pdf', 'two-column-paper.pdf', 'federal-register-3p.pdf', 'side-by-side-subfig.pdf', 'jpeg.pdf'].map((f) => join(fixtures, f));
  for (const p of (process.env.EPUB_CORPUS || '').split(',').filter(Boolean)) {
    if (!existsSync(p)) { t.ok(false, `EPUB_CORPUS: ${p} is not there`); continue; }
    if (statSync(p).isDirectory()) files.push(...readdirSync(p).filter((f) => /\.pdf$/i.test(f)).sort().map((f) => join(p, f)));
    else files.push(p);
  }
  const only = (process.env.EPUB_ONLY || '').split(',').filter(Boolean);
  const base = process.env.EPUB_BASELINE && existsSync(process.env.EPUB_BASELINE) ? JSON.parse(readFileSync(process.env.EPUB_BASELINE, 'utf8')) : null;
  const out = {};
  for (const f of files) {
    const name = basename(f);
    if (only.length && !only.includes(name)) continue;
    const t0 = Date.now(), doc = m.Document.openDocument(readFileSync(f), 'application/pdf').asPDF();
    let r;
    try { r = await E.pdfToEpub(doc, opts, undefined, engines); } catch (e) { t.ok(false, `${name}: the conversion failed — ${e?.message || e}`); continue; }
    const c = integrity(doc, r.epub, r.report), z = unzipSync(r.epub);
    // characters of the text a reader's font may lack (the pictures' descriptions are not text)
    const unsafe = new Map();
    for (const [n, b] of Object.entries(z)) {
      if (!/p\d+\.xhtml$/.test(n)) continue;
      const text = strFromU8(b).replace(/<head>[\s\S]*?<\/head>/, '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ');
      for (const ch of text) if (!E.safeChar(ch)) unsafe.set(ch, (unsafe.get(ch) || 0) + 1);
    }
    let citesLinked = 0, notesLinked = 0, pdfCites = 0, webLinked = 0, pdfWeb = 0;
    for (const [n, b] of Object.entries(z)) {
      if (!/p\d+\.xhtml$/.test(n)) continue;
      const x = strFromU8(b);
      citesLinked += (x.match(/epub:type="noteref" href="[^"]*#ref-/g) || []).length;
      notesLinked += (x.match(/epub:type="noteref" href="[^"]*#fn-/g) || []).length;
      webLinked += (x.match(/<a class="url" href=/g) || []).length;
    }
    for (let i = 0; i < doc.countPages(); i++) {
      const pg = doc.loadPage(i);
      try { for (const l of pg.getLinks()) { const u = String(l.getURI() || ''); if (/^#(?:nameddest=)?cite\./.test(u)) pdfCites++; else if (l.isExternal() && /^(?:https?|ftp|mailto):/i.test(u)) pdfWeb++; } } finally { pg.destroy?.(); }
    }
    const res = { pages: c.pages.length, words: c.words, text: c.text, lost: c.lost, sentenceInPicture: c.sentenceInPicture, misplaced: c.misplaced, notDescribed: c.notDescribed, unsafe: [...unsafe.values()].reduce((a, b) => a + b, 0), mathsAsText: c.mathsAsText, ordered: c.ordered, outOfOrder: c.outOfOrder, inkLost: c.inkLost, inkArea: c.inkArea, citesLinked, pdfCites, notesLinked, webLinked, pdfWeb, figures: r.report.reduce((a, p) => a + (p.regions || []).filter((g) => g[0] === 'fig').length, 0), marks: r.report.reduce((a, p) => a + (p.regions || []).filter((g) => g[0] === 'mark').length, 0), seconds: Math.round((Date.now() - t0) / 100) / 10 };
    out[name] = res;
    const where = (k, x) => (x.word || x.pair || x.glyph) + (k === 'notDescribed' ? ` in ${x.alt}` : '');
    const detail = (k) => c.pages.flatMap((p) => (p[k] || []).slice(0, 4).map((x) => `p${p.page} ${where(k, x)}`)).slice(0, 10).join(', ');
    t.ok(true, `${name}: ${res.pages} pages, ${res.words} words (${res.text} as text) — lost ${res.lost}, sentence words in formula pictures ${res.sentenceInPicture}, misplaced ${res.misplaced} of ${c.pairs} pairs, not described ${res.notDescribed}, unsafe characters ${res.unsafe}${unsafe.size ? ` (${[...unsafe.keys()].join(' ')})` : ''}, maths glyphs as text ${res.mathsAsText}, out of order ${res.outOfOrder} of ${res.ordered}, drawings in no picture ${res.inkLost} (${res.inkArea} pt²); citations linked ${res.citesLinked} (the PDF links ${res.pdfCites}), notes linked ${res.notesLinked}, web links ${res.webLinked} (the PDF has ${res.pdfWeb}) — ${res.seconds} s`);
    for (const k of ['lost', 'sentenceInPicture', 'misplaced', 'notDescribed', 'mathsAsText']) if (res[k]) t.ok(true, `   ${k}: ${detail(k)}`);
    // (the pages read out of order: a fifth of their words or more)
    const disorder = c.pages.filter((p) => p.ordered >= 20 && p.outOfOrder >= 0.2 * p.ordered).map((p) => `p${p.page} ${p.outOfOrder}/${p.ordered}`);
    if (disorder.length) t.ok(true, `   out of order: ${disorder.slice(0, 12).join(', ')}`);
    if (res.inkLost) t.ok(true, `   drawings in no picture: ${c.pages.flatMap((p) => p.inkLost.slice(0, 3).map((x) => `p${p.page} [${x.box.join(', ')}] ${x.area} pt²`)).slice(0, 10).join(', ')}`);
    if (base?.[name]) for (const k of METRICS) {
      if (base[name][k] === undefined) continue;                          // (a measure the baseline did not have)
      const was = base[name][k];
      t.ok(res[k] <= was, `${name}: ${k} ${was} → ${res[k]}${res[k] < was ? ' (better)' : res[k] > was ? ' — WORSE' : ''}`);
    }
    if (base?.[name]) for (const k of GAINS) {
      if (base[name][k] === undefined) continue;
      const was = base[name][k];
      t.ok(res[k] >= was, `${name}: ${k} ${was} → ${res[k]}${res[k] > was ? ' (more)' : res[k] < was ? ' — FEWER' : ''}`);
    }
  }
  if (process.env.EPUB_SAVE) writeFileSync(process.env.EPUB_SAVE, JSON.stringify(out, null, 1));
};
