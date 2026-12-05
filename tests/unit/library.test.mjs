// PDF Library Search (src/lib/library.ts, src/lib/libindex.ts) under Node, on the real engines: MuPDF (the site's) reads
// the files and SQLite's official WebAssembly build keeps them in an FTS5 index. Known answers for the query builder, the
// words broken at a line's end and the marks; then a library of the repository's files — PDFs (tests/fixtures/library from
// scripts/make-library-fixtures.py: words broken by hand at known places, page labels, a password, a scan, a damaged file;
// the Federal Register's pages; the two-column paper), e-books (EPUB, MOBI, FictionBook, text) and Office files (Word,
// Excel, PowerPoint) — searched: every test word on exactly the pages truth.json says; every word of the e-books' own word
// lists found in its book; every word poppler's pdftotext reads on a PDF's page (recorded in poppler.json) found on that page; the boxes marked on a
// page where MuPDF's own search finds the word.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const F = (p) => fileURLToPath(new URL(`../fixtures/${p}`, import.meta.url));
const TRUTH = JSON.parse(readFileSync(F('library/truth.json'), 'utf8'));
const BOOKS = JSON.parse(readFileSync(F('ebooks/index.json'), 'utf8'));

export default async (t, { load, root }) => {
  const L = await load('/src/lib/library.ts');
  const X = await load('/src/lib/libindex.ts');
  const req = createRequire(join(root, 'package.json'));
  globalThis.sqlite3ApiConfig = { warn: () => {}, error: () => {}, log: () => {}, debug: () => {} };
  const S = await (await import(req.resolve('@sqlite.org/sqlite-wasm'))).default({ print: () => {}, printErr: () => {} });
  const m = await import('mupdf');
  m.setLog({ warning: () => {}, error: () => {} });

  // ---------------------------------------------------------------- what a search means to FTS5
  const q = (s, o) => L.parseQuery(s, o)?.match ?? null;
  t.eq(q('harbour ledger'), '"harbour" AND "ledger"', 'words: all of them needed');
  t.eq(q('harbour ledger', { any: true }), '("harbour" OR "ledger")', 'any: one of them is enough');
  t.eq(q('"spring tides" keeper'), '"spring tides" AND "keeper"', 'a phrase in quotes stays a phrase');
  t.eq(q('“spring tides”'), '"spring tides"', 'curly quotes are quotes');
  t.eq(q('harbour -ledger -"spring tides"'), '"harbour" NOT "ledger" NOT "spring tides"', '-word and -"phrase" leave pages out');
  t.eq(q('harbour −ledger'), '"harbour" NOT "ledger"', 'a minus sign leaves out too');
  t.eq(q('-ledger'), null, 'only words to leave out: nothing to look for');
  t.eq(q('invoi*'), '"invoi"*', 'word* is a beginning');
  t.eq(q('harbour invoi', { typing: true }), '"harbour" AND "invoi"*', 'while typing, the last word is a beginning');
  t.eq(q('harbour invoi ', { typing: true }), '"harbour" AND "invoi"', '… not once a space follows it');
  t.eq(q('"spring tid', { typing: true }), '"spring tid"', '… nor a phrase still being typed');
  t.eq(q('e-mail'), '"e-mail"', 'a word with a hyphen goes as typed (FTS5 cuts it into "e" "mail", a phrase)');
  t.eq(q('AND OR NEAR(a b) col:x'), '"AND" AND "OR" AND "NEAR(a" AND "b)" AND "col:x"', 'FTS5 syntax typed is words, in quotes');
  t.eq(q('say "hi'), '"say" AND "hi"', 'an unclosed quote: the phrase to the end');
  t.eq(q('a"b'), '"a""b"', 'a quote inside a word is doubled for FTS5');
  t.eq(q('--- ...'), null, 'only signs: nothing to look for');
  t.eq(q(''), null, 'nothing typed');

  // ---------------------------------------------------------------- words broken at a line's end
  const voc = L.vocabulary(['a well-known keeper', 'the processing of ledgers', 'Ortiz-León wrote']);
  const pit = (s) => L.pageIndexText(s, voc);
  t.eq(pit('the process-\ning of'), { body: 'the processing of', alt: 'process ing' }, 'a word broken at a line\'s end is made whole, its parts kept apart for the search');
  t.eq(pit('the well-\nknown pattern'), { body: 'the well-known pattern', alt: '' }, 'a compound the document writes inside a line keeps its hyphen');
  t.eq(pit('Dr. Ortiz-\nLeón'), { body: 'Dr. Ortiz-León', alt: '' }, 'a hyphen before a capital stays (a name)');
  t.eq(pit('a self-\nevident case'), { body: 'a selfevident case', alt: 'self evident' }, 'a compound written nowhere else: made whole, and its parts searchable');
  t.eq(pit('soft­\nhyphen'), { body: 'softhyphen', alt: '' }, 'a soft hyphen always joins');
  t.eq(pit('x-\n2 and y-\n'), { body: 'x-\n2 and y-\n', alt: '' }, 'a hyphen before a digit or at the text\'s end is left as it is');
  t.eq(pit('résumé'), { body: 'résumé', alt: '' }, 'text composed (NFC)');

  // ---------------------------------------------------------------- the words of a page and the boxes to mark
  const chars = (lines) => lines.flatMap((s, line) => [...s].map((c, k) => ({ c, line, quad: [k * 10, line * 20, k * 10 + 9, line * 20, k * 10, line * 20 + 12, k * 10 + 9, line * 20 + 12] })));
  const pw = L.pageWords(chars(['the process-', 'ing of Ortiz-', 'León ledgers.']));
  t.eq(pw.map((w) => w.norm), ['the', 'process', 'ing', 'of', 'ortiz', 'leon', 'ledgers'], 'the page\'s words, folded, each inside its line');
  t.ok(pw[1].broken && pw[4].broken && !pw[0].broken, 'a word followed by a hyphen at its line\'s end is marked as going on');
  t.eq(L.marksOn(pw, [['processing']]), [[40, 0, 109, 12], [0, 20, 29, 32]], '"processing" marked on both lines');
  t.eq(L.marksOn(pw, [['ortiz', 'leon']]), [[70, 20, 119, 32], [0, 40, 39, 52]], '"Ortiz-León" marked as its two parts');
  t.eq(L.marksOn(pw, [['ledgers'], ['ledgers']]), [[50, 40, 119, 52]], 'a run once, wherever it stands');
  t.eq(L.marksOn(pw, [['processing'], ['process']]), [[40, 0, 109, 12], [0, 20, 29, 32]], 'a place once, though two runs find it (“process” inside “processing” broken over two lines)');
  t.eq(L.marksOn(pw, [['harbour']]), [], 'a word not on the page: nothing');
  t.eq(L.markedRuns('the \u0002process\u0003 of \u0002spring tides\u0003'), [['process'], ['spring', 'tides']], 'FTS5\'s marked runs, folded');
  t.eq(L.snippetParts('…the  \u0002tides\u0003 of\nthe'), [['…the ', false], ['tides', true], [' of the', false]], 'a snippet\'s pieces, white space evened out');
  const g = L.groupHits([[L.rowOf(2, 5), -3], [L.rowOf(1, 9), -4], [L.rowOf(2, 1), -2.5], [L.rowOf(1, 0), -0.1], [L.rowOf(2, 7), -2]]);
  t.eq(g.map((x) => [x.file, x.pages, x.best]), [[2, [1, 5, 7], [5, 1, 7]], [1, [0, 9], [9, 0]]], 'files ordered by their three best pages, pages in order');
  t.eq(X.nameWords('Papers/Smith2021QuantumNotes.pdf'), 'Papers/Smith2021QuantumNotes.pdf\nSmith 2021 Quantum Notes.pdf', 'a file\'s name cut where letters meet digits and small letters capitals');

  // ---------------------------------------------------------------- the files
  const open = (p, pw) => X.openLib(m, new Uint8Array(readFileSync(F(p))), p.replace(/^.*\//, ''), pw);
  const h = open('library/hyphens.pdf');
  t.eq([h.format, h.flow, h.pages, h.title, h.author], ['PDF', false, 4, 'The Harbour Survey', 'Mira Halden'], 'a PDF: its pages, title and author');
  t.eq([0, 1, 2, 3].map((i) => h.label(i)), TRUTH['hyphens.pdf'].labels, 'its page labels (i, ii, 1, 2)');
  t.eq(h.contents.map((c) => [c.title, c.page]), TRUTH['hyphens.pdf'].contents.map((c, i) => [c, i]), 'its bookmarks with their pages');
  const thr = (f) => { try { f(); return null; } catch (e) { return e; } };
  const e1 = thr(() => open('library/locked.pdf')), e2 = thr(() => open('library/locked.pdf', 'wrong')), ok = thr(() => open('library/locked.pdf', 'library'));
  t.ok(e1 instanceof X.NeedsPassword && !e1.wrong && e2 instanceof X.NeedsPassword && e2.wrong && ok === null, 'a locked PDF asks for its password; a wrong one is said; the right one opens it');
  for (const [p, re] of [['library/damaged.pdf', /damaged PDF/], ['ebooks/drm.epub', /locked with .* can be searched here/], ['ebooks/comic.cbz', /comic: its pages are pictures/], ['sheets/password.xlsx', /locked with a password, or one in the old format/], ['ebooks/drm.mobi', /DRM/], ['sheets/base.xls', /old format/]]) {
    const e = thr(() => open(p));
    t.ok(e && re.test(e.message) && !(e instanceof X.NeedsPassword), `${p}: refused in words — ${e?.message}`);
  }
  const kinds = { 'ebooks/novel.epub': 'EPUB', 'ebooks/book.mobi': 'MOBI', 'ebooks/tale.fb2': 'FictionBook', 'ebooks/plain.txt': 'text', 'library/memo.docx': 'Word', 'library/talk.pptx': 'PowerPoint', 'sheets/base.xlsx': 'Excel', 'docs/sections.docx': 'Word', 'sheets/bank.xls': 'web page' };
  for (const [p, k] of Object.entries(kinds)) {
    const d = open(p);
    t.ok(d.format === k && d.flow && d.pages >= 1 && d.size(0)[0] === X.BOOK_PAGE.w, `${p}: ${k}, laid out on the library's pages (${d.pages})`);
    d.destroy();
  }

  // ---------------------------------------------------------------- the library indexed
  const files = ['library/hyphens.pdf', 'library/talk.pptx', 'library/memo.docx', 'library/scan.pdf', 'pdf/federal-register-3p.pdf', 'pdf/two-column-paper.pdf', 'pdf/cites-paper.pdf',
    'ebooks/novel.epub', 'ebooks/book.mobi', 'ebooks/tale.fb2', 'ebooks/plain.txt', 'ebooks/old.epub', 'docs/sections.docx', 'sheets/base.xlsx'];
  const idx = X.makeIndex(S);
  const docs = new Map();
  const t0 = performance.now();
  let indexed = 0;
  for (const [id, p] of files.entries()) {
    const d = open(p);
    const raw = Array.from({ length: d.pages }, (_, i) => d.text(i));
    const v = L.vocabulary(raw);
    idx.addPages(id, raw.map((r, i) => ({ page: i, ...L.pageIndexText(r, v) })));
    idx.addName(id, p, d.title, d.author);
    docs.set(id, { p, d, raw });
    indexed += d.pages;
  }
  const ms = performance.now() - t0;
  t.ok(idx.stats().pages === indexed, `${indexed} pages of ${files.length} files indexed in ${ms.toFixed(0)} ms (${idx.stats().bytes.toLocaleString('en-GB')} bytes)`);
  const scan = docs.get(3);
  t.ok(scan.raw.every((r) => !r.trim()), 'a scan: its page has no text (the tab says so)');

  const fileIds = (p) => files.indexOf(p);
  const find = (w, o) => { const pq = L.parseQuery(w, o); return pq ? idx.search(pq.match) : []; };
  const pagesIn = (rows, id) => rows.filter(([r]) => L.fileOf(r) === id).map(([r]) => L.pageOf(r)).sort((a, b) => a - b);
  for (const [name, tr] of Object.entries(TRUTH)) {
    if (!tr.find || name === 'locked.pdf') continue;
    const id = fileIds(`library/${name}`);
    for (const [w, want] of Object.entries(tr.find)) t.eq(pagesIn(find(w), id), want, `${name}: “${w}” on pages ${JSON.stringify(want)}`);
  }
  // every word of an e-book's own word list is found in that book
  for (const [b, key] of [['novel.epub', 'words'], ['book.mobi', 'words'], ['old.epub', 'words'], ['plain.txt', 'words']]) {
    const id = fileIds(`ebooks/${b}`), words = [...new Set(BOOKS[b][key].map((w) => String(w).toLowerCase()).filter((w) => /^[\p{L}\p{N}][\p{L}\p{N}'’-]*$/u.test(w)))];
    const missing = words.filter((w) => !pagesIn(find(`"${w}"`), id).length);
    t.ok(missing.length === 0, `${b}: every one of its ${words.length} different words found in it${missing.length ? ` — missing: ${missing.slice(0, 12).join(', ')}` : ''}`);
  }
  // every word pdftotext reads on a page of a PDF is found on that page (poppler, an independent reader: its text recorded in
  // tests/fixtures/library/poppler.json by scripts/make-library-reference.mjs — `pdftotext -raw`, the words in the order of the page, no word
  // broken at a line's end joined — so that the check runs where poppler is not installed)
  const POP = JSON.parse(readFileSync(F('library/poppler.json'), 'utf8'));
  for (const p of ['pdf/federal-register-3p.pdf', 'pdf/two-column-paper.pdf', 'pdf/cites-paper.pdf', 'library/hyphens.pdf']) {
    const id = fileIds(p), n = docs.get(id).d.pages;
    let checked = 0;
    const missing = [];
    t.ok(POP.pages[p]?.length === n, `${p}: poppler's text of each of its ${n} pages recorded (${POP.poppler})`);
    for (let i = 0; i < n; i++) {
      // its words (ligatures written out, hyphens between words), and each word broken at a line's end, whole or as its parts
      const text = (POP.pages[p]?.[i] ?? '').normalize('NFKC');
      const words = new Set(text.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^\d+$/.test(w)));
      for (const b of text.matchAll(/(\p{L}+)[-\u2010\u00ad]\n(\p{Ll}+)/gu)) {
        checked++;
        if (!pagesIn(find(`"${b[1]}${b[2]}"`), id).includes(i) && !pagesIn(find(`"${b[1]} ${b[2]}"`), id).includes(i)) missing.push(`${b[1]}-${b[2]}@${i}`);
      }
      for (const w of words) { checked++; if (!pagesIn(find(`"${w}"`), id).includes(i)) missing.push(`${w}@${i}`); }
    }
    t.ok(missing.length === 0 && checked > 50, `${p}: all ${checked} words poppler reads on its pages found there${missing.length ? ` — missing: ${missing.slice(0, 12).join(', ')}` : ''}`);
  }
  // the stems: Porter's endings, and accents folded
  t.ok(pagesIn(find('ledger'), fileIds('library/hyphens.pdf')).join() === '0,1,2,3', '“ledger” finds “ledgers”');
  t.ok(pagesIn(find('fathom'), fileIds('library/hyphens.pdf')).join() === '2', '“fathom” finds “fathoms”');
  // names, titles and authors
  const nm = (w) => idx.names(L.parseQuery(w).match).map((x) => files[x.file]);
  t.eq(nm('talk'), ['library/talk.pptx'], 'a file found by its name');
  t.eq(nm('Venkataraman'), ['library/memo.docx'], 'a file found by its author (the Word file\'s properties)');
  t.eq(nm('harbour survey'), ['library/hyphens.pdf'], 'a PDF found by its title');
  t.ok(idx.names(L.parseQuery('gannet').match)[0].title.includes('\u0002Gannet\u0003'), 'the words marked in the title');
  // snippets and marks
  const id0 = fileIds('library/hyphens.pdf'), mq = L.parseQuery('processing ledgers').match;
  const sn = idx.snippets(mq, [L.rowOf(id0, 0)]).get(L.rowOf(id0, 0));
  t.ok(/\u0002processing\u0003/.test(sn) && /\u0002ledgers\u0003/.test(sn), `the snippet marks the words: ${JSON.stringify(sn)}`);
  const hl = idx.highlight(mq, L.rowOf(id0, 0));
  const runs = L.markedRuns(hl);
  t.ok(runs.some((r) => r.join() === 'processing') && runs.some((r) => r.join() === 'ledgers'), 'highlight() marks every place of the words on the page');
  const words0 = L.pageWords(docs.get(id0).d.chars(0));
  const boxes = L.marksOn(words0, runs);
  // MuPDF's own search (an independent finder) for the same words
  const page0 = m.Document.openDocument(readFileSync(F('library/hyphens.pdf')), 'application/pdf').loadPage(0);
  const mu = [...page0.search('ledgers'), ...page0.search('processing')].map((qs) => qs.map((qd) => [Math.min(qd[0], qd[4]), Math.min(qd[1], qd[3]), Math.max(qd[2], qd[6]), Math.max(qd[5], qd[7])]));
  const inside = (b) => mu.flat().some((r) => b[0] >= r[0] - 1 && b[2] <= r[2] + 1 && b[1] >= r[1] - 1 && b[3] <= r[3] + 1);
  t.ok(boxes.length === 4 && boxes.every(inside), `the boxes marked (${boxes.length}: “process” and “ing” on two lines, “ledgers” twice) stand where MuPDF's search finds the words`);
  // a page that matches through `alt` only: "self-evident" — the page is found; the marks fall back to the page's words
  const id3 = L.rowOf(id0, 3), sq = L.parseQuery('self-evident').match;
  t.ok(idx.search(sq).some(([r]) => r === id3), '“self-evident” (written “self-” / “evident”) found');
  const alt = L.marksOn(L.pageWords(docs.get(id0).d.chars(3)), [['self', 'evident']]);
  t.ok(alt.length === 2, 'and marked on its two lines from the words of the search');
  // removing a file
  idx.remove(fileIds('library/talk.pptx'));
  t.eq(pagesIn(find('Skellig'), fileIds('library/talk.pptx')), [], 'a file removed: its pages are not found any more');
  t.eq(nm('talk'), [], '… nor its name');
  // a book's place for the EPUB Reader
  const nv = docs.get(fileIds('ebooks/novel.epub')).d;
  t.ok(nv.anchor(3).length > 20 && nv.contents.length >= 7, `a book's page has an anchor (${JSON.stringify(nv.anchor(3).slice(0, 40))}) and its contents their pages`);
  for (const { d } of docs.values()) d.destroy();
  idx.close();
};
