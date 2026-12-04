// PDF → EPUB engine (src/lib/pdf2epub.ts) in Node on its own engines (MuPDF, textcore.wasm, imgproc.wasm; the JPEG
// encoder is a stand-in that records what it was given). The owner's rule (21 Nov 2026): what stands side by side in a page
// is laid out top to bottom, each piece under "Page N, part K"; tables and display equations are pictures, a formula in a
// sentence a small picture in the line, raised and lowered marks <sup> / <sub>. Reading order held to poppler's pdftotext
// (tests/fixtures/epub/reference.json — `python3 scripts/make-epub-reference.py`) on a two-column paper, three pages of
// the Federal Register (three columns, gutters of 7.5 pt, a stamp in the margin) and an OCR'd scan; generated PDFs for
// bold run-in headings, broken Unicode maps, unreadable formulas, bookmarks, the language, stamps, sideways and huge
// pages; the W3C's epubcheck on the EPUBs where it is installed (EPUBCHECK=/path/epubcheck.jar, or under /opt/epubcheck*).
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';

const P = (n) => fileURLToPath(new URL(`../fixtures/pdf/${n}`, import.meta.url));
const REF = JSON.parse(readFileSync(new URL('../fixtures/epub/reference.json', import.meta.url), 'utf8')).files;
const JPEG = readFileSync(new URL('../fixtures/images/coffee.jpg', import.meta.url));
const jar = process.env.EPUBCHECK || ['/opt/epubcheck', '/opt/epubcheck-dl'].flatMap((d) => (existsSync(d) ? readdirSync(d).map((x) => `${d}/${x}/epubcheck.jar`).concat(`${d}/epubcheck.jar`) : [])).find((x) => existsSync(x));
const java = (() => { try { execFileSync('java', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

// words of a text, and how many of `ours` come in the order of `ref` (longest common subsequence)
const words = (s) => s.toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
const lcs = (a, b) => { let prev = new Uint16Array(b.length + 1), cur = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) { for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); [prev, cur] = [cur, prev]; } return prev[b.length]; };
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const pdfStr = (s) => s.replace(/[\\()]/g, (c) => '\\' + c);

export default async (t, { load, wasm }) => {
  const E = await load('/src/lib/pdf2epub.ts');
  const { bindTextcore } = await load('/src/wasm/textcore.ts');
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const m = await import('mupdf');
  const tc = bindTextcore(await wasm('textcore')), ip = bindImgproc(await wasm('imgproc'));
  const drawn = [];
  const engines = { m, tc, ip, jpeg: async (img, grey) => { let dark = 0; for (let i = 0; i < img.data.length; i += 4) if (img.data[i] + img.data[i + 1] + img.data[i + 2] < 300) dark++; drawn.push({ w: img.width, h: img.height, grey, dark, ...(img.height <= 400 ? { img } : {}) }); return new Uint8Array(JPEG); } };
  const open = (b) => m.Document.openDocument(b, 'application/pdf').asPDF();
  // (formulas as text where they are exact — the setting; picture mode, the default since the owner's word of 3 Dec 2026, has a
  // section of its own below)
  const base = { mode: 'reflow', width: 1236, grey: true, removeHeaders: true, labels: true, formulas: 'text' };
  const tmp = mkdtempSync(join(tmpdir(), 'pdf2epub-'));
  let n = 0;
  const convert = async (doc, o = {}) => {
    drawn.length = 0;
    const r = await E.pdfToEpub(doc, { ...base, ...o }, undefined, engines), z = unzipSync(r.epub), text = (k) => strFromU8(z[k]);
    const opf = text('OEBPS/content.opf'), spine = [...opf.matchAll(/<itemref idref="pg(\d+)"\/>/g)].map((x) => `OEBPS/p${x[1].padStart(4, '0')}.xhtml`);
    const pages = spine.map(text), plain = (x) => unesc(x.replace(/<p class="pgno">[^<]*<\/p>|<h4 class="part">[^<]*<\/h4>|<title>[^<]*<\/title>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
    const f = join(tmp, `e${++n}.epub`); writeFileSync(f, r.epub);
    return { ...r, z, text, opf, pages, plain, f, drawn: [...drawn], nav: text('OEBPS/nav.xhtml'), ncx: text('OEBPS/toc.ncx') };
  };
  const check = (e, what) => {
    // every text file is XML that XML 1.0 allows; and epubcheck has nothing to say
    const bad = Object.entries(e.z).filter(([k, v]) => /\.(xhtml|opf|ncx|xml)$/.test(k) && /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/u.test(strFromU8(v)));
    t.eq(bad.map(([k]) => k), [], `${what}: no character XML forbids`);
    if (!jar || !java) return;
    const rep = join(tmp, `check${n}.json`);
    try { execFileSync('java', ['-jar', jar, e.f, '--json', rep], { stdio: 'ignore' }); } catch { /* exit 1 when it found something */ }
    const msgs = (JSON.parse(readFileSync(rep, 'utf8')).messages || []).filter((x) => x.severity !== 'USAGE' && x.severity !== 'INFO');
    t.eq(msgs.map((x) => `${x.severity} ${x.ID} ${x.message} ${x.locations?.[0]?.path || ''}`), [], `${what}: epubcheck finds no error and no warning`);
  };
  const order = (e, ref) => { const a = words(e.pages.map(e.plain).join(' ')), b = words(ref.join(' ')); const l = lcs(a, b); return { inOrder: l / a.length, found: l / b.length, a: a.length, b: b.length }; };

  // a hyphen at a line's end: the document's own words decide ("re-" + "gion" joined, "lattice-" + "constrained" kept); a compound
  // that goes on with another hyphen keeps it ("point-" + "of-interest" — it was joined to "pointof-interest", arXiv 2612.04070)
  {
    const v = { words: new Map([['region', 2], ['lattice', 3], ['constrained', 2]]), hyph: new Set(['lattice-constrained']) };
    t.ok(!E.keepsHyphen('re', 'gion', v) && E.keepsHyphen('lattice', 'constrained', v) && E.keepsHyphen('point', 'of', v, '-interest visit') && E.keepsHyphen('state', 'of', undefined, '-the-art')
      && !E.keepsHyphen('point', 'of', v, ' interest') && !E.keepsHyphen('experi', 'ment', undefined, ''), 'a hyphen at a line\'s end: joined, kept by the document\'s words, kept in a compound that goes on with another hyphen');
  }

  // ── reading order against poppler ───────────────────────────────────────────────────────────────────────────────
  // (poppler reads this one wrong — the top of the right column before the left one's heading — so it is held to the
  // order its generator wrote, scripts/make-paper-pdf.mjs)
  const paper = await convert(open(readFileSync(P('two-column-paper.pdf'))));
  const marks = ['Reading Order in Two-Column Documents', 'A. Researcher and B. Scientist', 'Abstract. Columns make', '1 Introduction', 'We measured the effect in a small experiment with twelve readers', 'Figure 1: A cat reading', '2 Method', '3 Results', '4 Conclusion', 'The converter keeps both columns in order.'];
  const all = paper.pages.map(paper.plain).join('\n'), at = marks.map((k) => all.indexOf(k));
  t.ok(at.every((v, i) => v >= 0 && (i === 0 || v > at[i - 1])), `two-column paper: title, authors, abstract, the left column (heading, text, figure, caption), the right column, page 2 in order (${at})`);
  t.ok(/<h4 class="part">Page 1, part 1<\/h4>\s*<h2>Reading Order in Two-Column Documents<\/h2>[\s\S]*<h4 class="part">Page 1, part 2<\/h4>[\s\S]*1 Introduction[\s\S]*Figure 1: A cat reading[\s\S]*<h4 class="part">Page 1, part 3<\/h4>[\s\S]*2 Method/.test(paper.pages[0]), 'two-column paper (the owner\'s rule): the title band is part 1, the left column part 2 (with its figure), the right column part 3');
  t.ok(/<h4 class="part">Page 2, part 1<\/h4>[\s\S]*<h4 class="part">Page 2, part 2<\/h4>/.test(paper.pages[1]) && !/Page 2, part 3/.test(paper.pages[1]), 'page 2: its two columns are parts 1 and 2');
  // (the authors' line, in italics and starting "A.", is no italic subsection title — "A. Proof of …" of IEEE's papers)
  t.ok(/<p><i>A\. Researcher and B\. Scientist<\/i><\/p>/.test(paper.pages[0]), `two-column paper: the authors' line a paragraph in italics, not a heading (${(paper.pages[0].match(/<[^>]+>A\. Researcher[^\n]{0,40}/) || [''])[0]})`);
  t.eq(paper.report.map((r) => r.columns), [2, 2], 'two-column paper: two columns on each page');
  t.eq(paper.report.map((r) => r.parts), [3, 2], 'two-column paper: three parts on page 1, two on page 2');
  check(paper, 'two-column paper');
  const fr = await convert(open(readFileSync(P('federal-register-3p.pdf'))));
  const of = order(fr, REF['federal-register-3p.pdf']);
  t.ok(of.inOrder > 0.9 && of.found > 0.85, `Federal Register: ${(100 * of.inOrder).toFixed(1)} % of the words in poppler's order (it was 55 % while gutters had to be 8 pt), ${(100 * of.found).toFixed(1)} % found`);
  t.eq(fr.report.slice(1).map((r) => r.columns), [3, 3], 'Federal Register pages 2 and 3: three columns — the stamp in the margin is not one');
  // nothing of the PDF left out (the owner, 3 Dec 2026: "don't leave out any material from the pdf.. I want, citations ,
  // footnotes, everything!!!"): the stamp up the margin is a note at the end of its page, a running head is kept the first
  // time it is seen, the number a page prints is in its marker
  t.ok(fr.pages.slice(1).every((x) => /<p class="margin">jbell on DSKJLSW7X2PROD with PROPOSALS<\/p>\s*<\/section>/.test(x)), 'nothing left out: the stamp running up the margin is a note at the end of its page');
  t.ok(/<h4 class="part">Page 2, part 1<\/h4>\s*<p>Hatta International Airport in Jakarta, Indonesia, resulting in 189 fatalities\./.test(fr.pages[1]) && /Page 2, part 3<\/h4>/.test(fr.pages[1]), 'page 2 starts with the top of its first column, part 1 of 3');
  t.eq(fr.report.map((r) => r.tables), [0, 0, 0], 'Federal Register: the rule under the masthead with three columns of text below it is no table (rows of column lines are no table rows)');
  t.ok(/<p class="pgno">Page 2 \(printed 47699\)<\/p>\s*<p class="rh">Federal Register \/ Vol\. 85, No\. 152 \/ Thursday, August 6, 2020 \/ Proposed Rules<\/p>/.test(fr.pages[1]) && /<p class="pgno">Page 3 \(printed 47700\)<\/p>/.test(fr.pages[2]) && !/Federal Register \/ Vol\. 85/.test(fr.pages[2]), 'the running head kept once (page 2), not repeated (page 3); each page\'s printed number in its marker');
  // (the printer's slug at the foot differs from page to page — each page's frame number, "Frm 00002" —: kept on each page)
  const frames = fr.pages.map((x) => (/<p class="rh">VerDate[^<]*?Frm (\d+)/.exec(x) || [])[1]);
  t.ok(frames.every(Boolean) && new Set(frames).size === frames.length, `the printer's slug at the foot kept on every page, each with its own frame number (${frames.join(', ')})`);
  check(fr, 'Federal Register');
  const frKeep = await convert(open(readFileSync(P('federal-register-3p.pdf'))), { removeHeaders: false, pages: [1] });
  t.ok(/<p class="margin">jbell on DSKJLSW7X2PROD with PROPOSALS<\/p>\s*<\/section>/.test(frKeep.pages[0]) && frKeep.report[0].columns === 3, 'with running headers kept: the stamp is a note at the end of the page, the columns are still three');
  // a scanned book with an OCR text layer (pypdf's Vicksburg sample): every page stays its picture and the OCR text is not
  // used (owner, 21 Nov 2026: "maintain original images as images … Don't do OCR of any sort")
  const vb = await convert(open(readFileSync(P('vicksburg-ocr.pdf'))));
  t.ok(vb.report.length === 6 && vb.report.every((r) => r.how === 'image' && r.note === 'scanned page — kept as its picture'), `OCR'd scan: every page kept as its picture (${JSON.stringify(vb.report.map((r) => [r.how, r.note]))})`);
  t.ok(vb.pages.every((p) => (p.match(/<img /g) || []).length === 1 && /alt="page"/.test(p)), 'each scanned page is one picture of the whole page');
  t.ok(!/vicksburg|dangerous|quarters|siege/i.test(vb.pages.map(vb.plain).join(' ')), 'no word of the OCR layer is in the book');
  t.ok(vb.drawn.length === 6 && vb.drawn.every((d) => d.w >= 1236 && !d.grey), `each scan (a picture over a picture: drawn as the page shows them) in colour, at least as wide as the screen (${JSON.stringify(vb.drawn.map((d) => [d.w, d.grey]))})`);

  // ── generated PDFs ──────────────────────────────────────────────────────────────────────────────────────────────
  // pages: { box, rotate, content, fonts }; F1 Helvetica, F2 Helvetica-Bold
  const mk = (pages, also) => {
    const d = new m.PDFDocument(), F1 = d.addSimpleFont(new m.Font('Helvetica')), F2 = d.addSimpleFont(new m.Font('Helvetica-Bold'));
    for (const p of pages) d.insertPage(-1, d.addPage(p.box || [0, 0, 612, 792], p.rotate || 0, d.addObject({ Font: { F1, F2, ...(p.fonts?.(d) || {}) }, ...(p.res?.(d) || {}) }), p.content));
    also?.(d);
    return open(d.saveToBuffer('compress').asUint8Array());
  };
  const para = (x, y, lines, font = 'F1', size = 11, lead = 14) => `BT /${font} ${size} Tf ${x} ${y} Td ${lines.map((l, i) => `${i ? `0 -${lead} Td ` : ''}(${pdfStr(l)}) Tj`).join(' ')} ET`;
  const filler = (k, w = 9) => Array.from({ length: k }, (_, i) => Array.from({ length: w }, (_, j) => `w${i}x${j}`).join(' '));

  // a bold run-in heading is part of its paragraph; a bold line of its own is a heading
  const runin = mk([{ content: [
    para(72, 720, ['Results'], 'F2', 13),
    para(72, 690, filler(4)),
    'BT /F2 11 Tf 72 620 Td (Theorem 1.) Tj /F1 11 Tf ( Let x be a real number such that) Tj ET',
    para(72, 606, ['x is greater than zero and the proof follows at once.']),
  ].join('\n') }]);
  const er = await convert(runin);
  t.ok(/<h3>Results<\/h3>/.test(er.pages[0]), 'a bold line of its own is a heading');
  t.ok(/<p><b>Theorem 1\.<\/b> Let x be a real number such that x is greater than zero and the proof follows at once\.<\/p>/.test(er.pages[0]) && !/<h\d>Theorem/.test(er.pages[0]), `a line that only starts with a bold word stays in its paragraph, the bold word marked bold (${er.pages[0].match(/<p>[^\n]*Theorem[^\n]*/)?.[0]})`);
  t.ok(!/Theorem 1\.Let/.test(er.pages[0]), 'the space between a bold and a regular span is kept');

  // a ToUnicode map that gives control characters, U+FFFF and C1 controls: the XHTML stays XML
  const cmap = (pairs) => `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n${pairs.length} beginbfchar\n${pairs.map(([c, u]) => `<${c}> <${u}>`).join('\n')}\nendbfchar\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n`;
  const fontWith = (pairs) => (d) => ({ F3: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding', ToUnicode: d.addStream(cmap(pairs), {}) }) });
  // (MuPDF gives U+FFFF as it is — it made the page unreadable XML; it replaces U+0001 and U+0085 by the letter)
  const ctl = mk([{ fonts: fontWith([['41', '0001'], ['42', 'FFFF'], ['43', '0085'], ['44', '000B']]), content: [para(72, 720, filler(3)), para(72, 660, ['Hello ABCD world, this line goes on for a while.'], 'F3')].join('\n') }]);
  t.ok(E.readPage(ctl.loadPage(0), 612, 792).lines.some((l) => l.text.includes('\uFFFF')), 'MuPDF gives the U+FFFF of the broken map');
  const ec = await convert(ctl);
  t.ok(/Hello AC\s+world, this line goes on/.test(ec.plain(ec.pages[0])) && !ec.pages[0].includes('\uFFFF'), `text with characters XML forbids: they are left out, the rest is kept (${JSON.stringify(ec.plain(ec.pages[0]).slice(-60))})`);
  check(ec, 'control characters');
  // a paragraph of a right-to-left script (Hebrew drawn right to left, as a word processor writes it; its letters by a font's Unicode
  // map): it says so — dir="rtl", a reader sets it from the right — and reads in its order; the Latin paragraph after it does not
  {
    const HEB = 'אבגדהוזחטיכלמנסעפצקרשת', CODES = 'ABCDEFGHIJKLMNOPQRSTUV', hv = new m.Font('Helvetica');
    const pairs = [...CODES].map((k, i) => [k.charCodeAt(0).toString(16).toUpperCase(), HEB.codePointAt(i).toString(16).toUpperCase().padStart(4, '0')]);
    const ops = ['BT /F3 11 Tf'], adv = (k) => hv.advanceGlyph(hv.encodeCharacter(k.charCodeAt(0)), 0) * 11;
    const rtlLine = (y, words) => { let x = 540; for (const [wi, w] of words.entries()) for (const k of (wi ? ' ' : '') + w) { x -= adv(k); ops.push(`1 0 0 1 ${x.toFixed(2)} ${y} Tm (${k}) Tj`); } };
    const W1 = ['ABC', 'DEFG', 'HIJ', 'KLMNO', 'PQ', 'RSTUV', 'ABCD', 'EF', 'GHI', 'JKLM', 'NOP', 'QRS', 'TUV', 'ABC', 'DEFG', 'HIJ'], W2 = ['KLMNO', 'PQ', 'RSTUV'];
    rtlLine(700, W1); rtlLine(686, W2); ops.push('ET');
    const heb = mk([{ fonts: (d) => ({ F3: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding', ToUnicode: d.addStream(cmap([...pairs, ['20', '0020']]), {}) }) }),
      content: [para(72, 740, filler(2)), ops.join('\n'), para(72, 640, ['A paragraph of Latin text after the Hebrew one, set from the left.'])].join('\n') }]);
    const eh = await convert(heb), hp = eh.pages[0], said = (ws) => ws.map((w) => [...w].map((k) => HEB[CODES.indexOf(k)]).join('')).join(' ');
    t.ok(hp.includes(`<p dir="rtl">${said([...W1, ...W2])}</p>`) && /<p>A paragraph of Latin text after the Hebrew one, set from the left\.<\/p>/.test(hp), `a right-to-left paragraph: dir="rtl", in its order; the Latin one after it as it was (${hp.match(/<p dir[^\n]*/)?.[0]?.slice(0, 120)})`);
    check(eh, 'a right-to-left paragraph');
  }
  // the check reads a right-to-left line in its order: MuPDF gives its pieces left to right, each piece's words right to left; an
  // English phrase on the line keeps its own order (arXiv 2612.03484, pp. 5, 18: its Arabic words, read right by the conversion,
  // were counted out of order)
  {
    const { rtlOrder } = await import('../lib/epubwords.mjs');
    const wd = (w, x0, x1) => ({ t: w, box: [x0, 700, x1, 710], base: 708, size: 10 });
    const row = [wd('דהו', 160, 190), wd('אבג', 120, 150), wd('reads', 200, 225), wd('on', 228, 238), wd('page', 241, 260), wd('זחט', 360, 390), wd('יכל', 320, 350), { ...wd('latin', 72, 100), base: 690 }];
    t.eq(rtlOrder(row).map((w) => w.t), ['זחט', 'יכל', 'reads', 'on', 'page', 'דהו', 'אבג', 'latin'], 'the check orders a right-to-left line right to left, piece by piece, an English phrase in it whole; other lines as they are');
  }
  // a word broken at a page's foot goes on at the next page's top: written whole on the first page, and the check finds both halves
  // ("Trotter-" + "ized" of arXiv 2612.03554, pp. 13 – 14)
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const pp = mk([{ content: para(72, 720, [...filler(3), 'the mitigated probabilities are given for the Trot-']) }, { content: para(72, 720, ['terized circuit and for the polar one as well.', ...filler(3).map((l) => l.replace(/w/g, 'v'))]) }]);
    const ep = await convert(pp), cp = integrity(pp, ep.epub, ep.report);
    t.ok(/for the Trotterized/.test(ep.pages[0]) && cp.lost === 0, `a word broken over two pages: whole on the first, nothing lost (${cp.lost} lost: ${JSON.stringify(cp.pages.flatMap((q) => q.lost))})`);
  }
  t.eq(E.xmlText('a\u0001b\uFFFFc\u0085d\uD800e\u{1F600}\u000Bf\tg'), 'abcde\u{1F600}f\tg', 'xmlText drops what XML 1.0 forbids and the C1 controls, keeps emoji and tabs');
  t.eq(E.xmlText('\u200B two\u200B words \uFEFFand\u2060 a link\u200Bpath'), ' two words and a link\u200Bpath', 'xmlText drops a zero-width space, word joiner or no-break space that stands alone (arXiv 2612.00113: 93 on lines of their own), keeps one inside a word');

  // an unreadable formula (a font that maps to U+FFFD) is a picture in its place; text before and after stays text
  const fffd = (d) => fontWith([['41', 'FFFD'], ['42', 'FFFD']])(d);
  const formula = mk([{ fonts: fffd, content: [para(72, 720, filler(3)), para(150, 668, ['AB = BBA'], 'F3', 14), para(72, 640, filler(3).map((l) => l.replace(/w/g, 'v')))].join('\n') }]);
  const ef = await convert(formula);
  const fp = ef.pages[0];
  t.ok(/w0x0[\s\S]*<div class="fig"><img[^>]*\/><\/div>[\s\S]*v0x0/.test(fp) && !/�/.test(fp), 'an unreadable formula line: a picture between the paragraphs, no U+FFFD in the text');
  t.ok(ef.drawn.length === 1 && ef.drawn[0].dark > 50 && ef.drawn[0].h < ef.drawn[0].w, `the picture holds the formula (${JSON.stringify(ef.drawn)})`);
  const mostly = mk([{ fonts: fffd, content: [para(72, 720, Array(12).fill('ABABAB BABA ABBA BAB AB')).replace(/\/F1/, '/F3'), para(72, 540, ['A short readable line'])].join('\n') }]);
  const em = await convert(mostly);
  t.ok(em.drawn.length === 1 && !/A short readable line/.test(em.pages[0]), 'a column that is mostly unreadable: one picture of the whole column');
  check(ef, 'formula picture');

  // ── the owner's PDFs of 21 Nov 2026, in small: what made them come out badly ───────────────────────────────────────
  // raised and lowered marks (a text rise MuPDF's origin does not show): <sup> / <sub>, no space before them
  const scr = await convert(mk([{ content: ['BT /F1 11 Tf 72 700 Td (Energy is E = mc) Tj /F1 7 Tf 4 Ts (2) Tj 0 Ts /F1 11 Tf ( and water is H) Tj /F1 7 Tf -3 Ts (2) Tj 0 Ts /F1 11 Tf (O, see the note) Tj /F1 7 Tf 4 Ts (1) Tj 0 Ts /F1 11 Tf (.) Tj ET', para(72, 680, filler(2))].join('\n') }]));
  t.ok(/E = mc<sup>2<\/sup> and water is H<sub>2<\/sub>O, see the note<sup>1<\/sup>\./.test(scr.pages[0]), `raised and lowered marks: <sup> / <sub> in their line (${(scr.pages[0].match(/Energy[^\n]*/) || [''])[0].slice(0, 160)})`);
  // a formula in a font without a Unicode map inside a sentence: a small picture in the line, sized in em, no U+FFFD
  const inl = await convert(mk([{ fonts: fffd, content: [para(72, 720, filler(2)), 'BT /F1 11 Tf 72 680 Td (The first paper on ) Tj /F3 11 Tf (ABAB) Tj /F1 11 Tf ( was published in 1905 and is still read.) Tj ET', para(72, 666, ['by many people who study the history of physics.'])].join('\n') }]));
  t.ok(/The first paper on <img src="images\/i0001\.jpg" class="m" alt="formula" style="height:[\d.]+em;width:[\d.]+em;vertical-align:-[\d.]+em"\/> was published in 1905/.test(inl.pages[0]) && !/\uFFFD/.test(inl.pages[0]), 'a formula without text inside a sentence: a picture in the line, the sentence goes on');
  // (at three times a Paperwhite's text size, about 170 px to the em, so that it stays sharp in a large font; the picture is
  // the formula's ink — capitals about 0.7 em — not the line's band, which held the lines above and below)
  const hEm = +(/class="m" alt="formula" style="height:([\d.]+)em/.exec(inl.pages[0]) || [])[1];
  t.ok(inl.drawn.length === 1 && hEm > 0.6 && hEm < 1 && Math.abs(inl.drawn[0].h / hEm / (3 * 1236 / 22) - 1) < 0.05 && inl.drawn[0].dark > 20, `… drawn once, as tall as its ink (${hEm} em), three times as sharp: about 170 px to the em (${JSON.stringify(inl.drawn)})`);
  // a formula in a line taller than a line and a half (a 40 pt glyph in 11 pt text): a line of its own inside the paragraph,
  // the sentence going on after it (the owner was told so, 29 Nov 2026)
  const tallF = await convert(mk([{ fonts: fffd, content: [para(72, 720, filler(2)), 'BT /F1 11 Tf 72 662 Td (The value of ) Tj /F3 40 Tf (AB) Tj /F1 11 Tf ( is large and the sentence goes on) Tj ET', para(72, 640, ['after it with more words on the next line.'])].join('\n') }]));
  t.ok(/The value of <img src="images\/i0001\.jpg" class="m own" alt="formula" style="width:[\d.]+em;max-width:100%;height:auto"\/> is large and the sentence goes on after it/.test(tallF.pages[0]), `a formula in a line taller than a line and a half: on a line of its own inside the paragraph, the sentence goes on after it (${(tallF.pages[0].match(/The value of[\s\S]{0,300}/) || [''])[0]})`);
  t.ok(/img\.own \{ display: block;/.test(tallF.text('OEBPS/style.css')), '… a line of its own by the style sheet');
  check(tallF, 'a tall formula in a line');
  // a glyph set into a run of spaces of a line and drawn before it — Word's chart legends put a letter of Cambria Math there,
  // "0 < v < 0.8 PSS25 Detectability": the line went back left after it and the letter was read after the legend (arXiv
  // 2612.01848, p. 10)
  const holeP = await convert(mk([{ content: [para(72, 720, filler(3)), 'BT /F1 11 Tf 119 680 Td (v) Tj ET', 'BT /F1 11 Tf 100 680 Td (0 <    < 0.8 PSS25 Detectability) Tj ET', para(72, 640, filler(3))].join('\n') }]));
  t.ok(holeP.pages[0].includes('0 &lt; v &lt; 0.8 PSS25 Detectability') && !/Detectability v/.test(holeP.pages[0]), `a glyph in a run of spaces of a line, drawn before it: read in its place (${(holeP.pages[0].match(/w2x8.{0,80}/) || [''])[0]})`);
  // a paragraph opened with a large initial letter (IEEE's \IEEEPARstart: a "T" two lines tall, the lines beside it set in): its lines
  // stay lines — the next lines are not a small fraction's denominator under the first (its text "small" next to the initial
  // letter), and "critical" and "role" are not run together (arXiv 2612.03513, p. 1)
  const dropP = await convert(mk([{ content: [para(72, 760, filler(3)), 'BT /F1 30 Tf 72 700 Td (T) Tj ET', para(94, 712, ['URN-TAKING is essential for achieving smooth inter-', 'action in spoken dialogue systems, where timely re-'], 'F1', 10, 12),
    para(72, 688, ['sponses and natural backchannels play a critical', 'role in the conversation, and the models of it learn', 'to predict when each of the speakers will talk next.']), para(72, 600, filler(3))].join('\n') }]));
  t.ok(/play a critical role in the conversation/.test(dropP.plain(dropP.pages[0])) && /timely responses and/.test(dropP.plain(dropP.pages[0])), `a paragraph opened with a large initial letter: its lines one after another (${(dropP.plain(dropP.pages[0]).match(/URN.{0,200}/) || [''])[0]})`);
  // a display at the foot of each of two columns, side by side under the columns' last lines of words, with a caption across the
  // page above (a line of words spans the gap between them): two pictures, each in its column — joined across the gutter into one,
  // the columns were read across (arXiv 2611.10333, p. 3). The columns' lines set justified to their edges (x 49–300 and 312–563),
  // as IEEEtran sets them; the left display, with its number, ends at its column's edge, the right one starts 3 em away; each
  // column is drawn with its display, as a two-column PDF draws them
  const helv = new m.Font('Helvetica'), wdH = (l) => [...l].reduce((a, c) => a + helv.advanceGlyph(helv.encodeCharacter(c.codePointAt(0)), 0), 0) * 10;
  const just = (x, y, lines) => lines.map((l, i) => `BT /F1 10 Tf ${i < lines.length - 1 ? ((251 - wdH(l)) / (l.match(/ /g) || []).length).toFixed(3) : 0} Tw ${x} ${y - 12 * i} Td (${pdfStr(l)}) Tj ET`).join('\n');
  const footP = await convert(mk([{ fonts: (d) => ({ F3: d.addSimpleFont(new m.Font('Symbol')) }), content: [
    para(49, 740, ['Fig. 1. A caption that runs across the whole page, wider than either of the two columns below it, as figures do.'], 'F1', 10, 12),
    just(49, 700, ['The hedge ratios of the five estimators come from', 'one rolling window of returns and one market factor,', 'so that the five differ only in the loss each takes', 'to fit the line; none of them sees the returns ahead', 'of the date of the hedge, and each is fitted again at', 'every date as the window moves on by a day. The five', 'are then joined into one, with equal weights or with the', 'learned weights of the criterion. Collect the five as']),
    'BT /F3 10 Tf 118 596 Td (b = \\(b1, b2, b3, b4, b5, b6, b7, b8, b9\\) .) Tj ET', 'BT /F1 10 Tf 283 596 Td (\\(10\\)) Tj ET',
    just(312, 700, ['Each criterion ranks the five candidates by the loss', 'it gives on the realized residual of the next date;', 'the rank of a candidate is the place of its loss in', 'the five losses on that date for that stock, from the', 'smallest to the largest; a lower rank is a better hedge', 'on that date. A model learns to predict the ranks from', 'the features of the stock and of the market on the day,', 'and the predicted ranks give the weights of the hedge,']),
    'BT /F3 10 Tf 331 596 Td (r = s - t + u - w + x,  k = 1, 2, 3) Tj ET', 'BT /F1 10 Tf 545.2 596 Td (\\(14\\)) Tj ET'].join('\n') }]));
  {
    const x = footP.pages[0], pics = [...x.matchAll(/<div class="fig"><img [^>]*alt="equation"/g)].map((mm) => mm.index);
    t.ok(pics.length === 2 && x.indexOf('Collect the five as') < pics[0] && pics[0] < x.indexOf('Each criterion ranks') && x.indexOf('weights of the hedge,') < pics[1] && /\(14\)/.test(x.slice(pics[1])), `displays at the foot of two columns: two pictures, each after its column's words (${footP.plain(x).slice(0, 300)})`);
  }
  // a display equation and its number: one picture, the number as text beside it
  const disp = await convert(mk([{ fonts: fffd, content: [para(72, 720, filler(3)), para(220, 660, ['ABBA = BAAB'], 'F3', 12), para(520, 660, ['(3)']), para(72, 620, filler(3).map((l) => l.replace(/w/g, 'v')))].join('\n') }]));
  t.ok(/w0x0[\s\S]*<div class="fig"><img src="[^"]+" alt="equation" style="width:[\d.]+em;max-width:100%;height:auto"\/><\/div>\s*<p class="eqno">\(3\)<\/p>[\s\S]*v0x0/.test(disp.pages[0]) && disp.report[0].equations === 1, 'a numbered equation: one picture sized in em, then its number, between the paragraphs');
  // a diagram beside a numbered equation in a page of one column (arXiv 2612.02695, p. 13: a Feynman diagram, then "= …" (66), the
  // sentence after them): the equation is widened for the reading order across the diagram — there is no column gutter between them —
  // and the sentence follows the equation's number (it was read between the diagram and its equation: the rule that keeps a table or
  // an equation from being widened across a figure beside it is for a figure in another column only)
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const Y = (top) => 792 - top, s = 9.17;
    const beside = mk([{ fonts: fffd, content: [
      para(97, 720, filler(4), 'F1', s, 12), para(267, Y(197), ['ABBA = BAAB'], 'F3', 11), para(499, Y(197), ['(65)'], 'F1', s),
      para(97, Y(215), ['The remaining terms lead to a one-graviton, two-scalar interaction vertex'], 'F1', s),
      `1 w 218 ${Y(225)} m 258 ${Y(255)} l S 258 ${Y(255)} m 298 ${Y(225)} l S`,
      `1 w 258 ${Y(255)} m ${Array.from({ length: 8 }, (_, k) => `${258 + (k % 2 ? 6 : -6)} ${Y(258 + 3.6 * (k + 1)).toFixed(1)} l`).join(' ')} S`,
      para(303, Y(259), ['= BAAB ABBA'], 'F3', 11), para(499, Y(257), ['(66)'], 'F1', s),
      para(97, Y(300), ['where the vertex is given explicitly by'], 'F1', s),
      para(140, Y(335), ['ABBA + BAAB = AB'], 'F3', 12), para(499, Y(335), ['(67)'], 'F1', s),
      para(97, Y(380), filler(3).map((l) => l.replace(/w/g, 'v')), 'F1', s, 12),
    ].join('\n') }]);
    const be = await convert(beside), bx = be.pages[0].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
    t.ok(/interaction vertex<\/p>\s*<div class="fig"><img alt="figure"\/><\/div>\s*<div class="fig"><img alt="equation"\/><\/div>\s*<p class="eqno">\(66\)<\/p>\s*<p>where the vertex is given explicitly by<\/p>/.test(bx),
      `a diagram beside a numbered equation in one column: the diagram, the equation, its number, then the sentence after them (${be.plain(bx).slice(150, 330)})`);
    const bc = integrity(beside, be.epub, be.report);
    t.ok(bc.outOfOrder === 0 && bc.lost === 0, `a diagram beside a numbered equation: nothing out of order, nothing lost (${bc.outOfOrder} out of order)`);
  }
  // a table drawn with rules as Word does (thin filled rectangles), its caption above: one picture, the caption text
  const rowsT = [['Phase', 'a', 'c', 'Reference'], ['TcB2', '2.917', '3.325', 'This work'], ['Tc2B', '5.451', '4.585', 'Tao et al.'], ['Tc3B', '2.737', '6.543', 'This work']], xsT = [80, 180, 260, 340];
  const tbl = await convert(mk([{ content: [para(72, 720, ['Table 1. Values compared with the literature.']), '0 g 72 700 360 0.8 re f', ...rowsT.map((r, i) => r.map((c, j) => `BT /F1 10 Tf ${xsT[j]} ${686 - i * 16 - (i ? 6 : 0)} Td (${c}) Tj ET`).join('\n')), '0 g 72 676 360 0.5 re f', '0 g 72 620 360 0.8 re f', para(72, 590, filler(2))].join('\n') }]));
  t.ok(tbl.report[0].tables === 1 && /<p>Table 1\. Values compared with the literature\.<\/p>\s*<div class="fig tbl"><img [^>]*alt="table"/.test(tbl.pages[0]) && !/Tao et al\.|5\.451/.test(tbl.plain(tbl.pages[0])) && /w0x0/.test(tbl.pages[0]), `a ruled table: one picture, its cells not in the text, the caption and the text after it kept (${JSON.stringify(tbl.report[0])})`);
  const tblFoot = await convert(mk([{ content: ['0 g 72 700 360 0.8 re f', ...rowsT.map((r, i) => r.map((c, j) => `BT /F1 10 Tf ${xsT[j]} ${686 - i * 16 - (i ? 6 : 0)} Td (${c}) Tj ET`).join('\n')), '0 g 72 676 360 0.5 re f'].join('\n') }]));
  t.ok(tblFoot.report[0].tables === 1 && !/Tao et al\./.test(tblFoot.plain(tblFoot.pages[0])), 'a table without its bottom rule (it goes on on the next page): its rows below the last rule are in it');
  // a booktabs table at the head of a page, wider than half the page: its top rule and the rule under its header stand in the top
  // tenth of the page, where a running head's rules do — taken for those, the rule under the header was ink inside the table, which
  // was dropped as a figure and its cells read as loose text ("DDDD", "MMMMgpt-4o –…": arXiv 2611.38183, p. 4); the same table under a
  // running head and its rule on every page: the head's rule stays the head's, out of the table
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const rowsH = [['Policy', 'Base', 'Retry', 'Judge', 'Avg'], ['D', 'gpt-4o', '90', '91', '91.5'], ['D', 'gpt-4.1', '83', '89', '86.0'], ['M', 'gpt-4o', '85', '87', '87.0'], ['M', 'gpt-4.1', '86', '88', '87.5'], ['M', 'gpt-4o-mini', '82', '84', '83.5']], xsH = [125, 180, 300, 380, 460];
    const tableAt = (top) => ['0 g 115 ' + top + ' 382 0.8 re f', ...rowsH.map((r, i) => r.map((c, j) => `BT /F1 9 Tf ${xsH[j]} ${top - 12 - i * 12 - (i ? 6 : 0)} Td (${c}) Tj ET`).join('\n')), `0 g 115 ${top - 18} 382 0.5 re f`, `0 g 115 ${top - 88} 382 0.8 re f`,
      para(72, top - 105, ['TABLE I: Accuracy of each policy on the benchmark, by the model used for it.'], 'F1', 9)].join('\n');
    const atTop = mk([{ content: [tableAt(745), para(72, 620, filler(8))].join('\n') }]);
    const te = await convert(atTop), tc = integrity(atTop, te.epub, te.report);
    t.ok(te.report[0].tables === 1 && /<div class="fig tbl"><img [^>]*alt="table"/.test(te.pages[0]) && !/gpt-4o|91\.5|Retry/.test(te.plain(te.pages[0])) && tc.lost === 0 && tc.outOfOrder === 0,
      `a booktabs table at the head of a page: one picture, its cells not in the text, nothing lost or out of order (${JSON.stringify(te.report[0].tables)}; ${te.plain(te.pages[0]).slice(0, 120)})`);
    const head = (k) => [para(115, 772, [`Journal of Tables, Vol. 3, No. ${k}`], 'F1', 9), '0 g 115 764 382 0.5 re f'];
    const underHead = mk([1, 2, 3].map((k) => ({ content: [...head(k), k === 2 ? tableAt(745) : para(72, 740, filler(10)), para(72, 600, filler(8))].join('\n') })));
    const ue = await convert(underHead), uc = integrity(underHead, ue.epub, ue.report), reg = (ue.report[1].regions || []).find((r) => r[0] === 'table');
    t.ok(ue.report[1].tables === 1 && !!reg && reg[2] > 792 - 764 + 4 && reg[2] <= 792 - 745 && uc.lost === 0, `… under a running head and its rule: the table found from its top rule, the head's rule out of it (its region from ${reg?.[2]?.toFixed?.(1)}, its top rule at ${792 - 745 - 0.8}, the head's rule at ${792 - 764 - 0.5})`);
  }
  // a legend's rows under a ruled table, in its columns, one entry reaching past its right end: the table grows over the rows under
  // its last rule, and the entry, its centre inside, is the table's — but the picture stopped at the table's end, and the entry's
  // "GeV" was in neither the text nor the picture (the owner's thesis, p. 181: a plot read as a ruled table, its histograms' steps
  // rules, its legend "√sNN = 27 GeV" 18 pt past the plot's right frame)
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const wd9 = (l) => wdH(l) * 0.9, lastL = 'sNN = 27.0 GeV', lx = 432 + 18 - wd9(lastL);
    const leg = [[[80, 'sNN = 7.7 GeV'], [180, 'sNN = 11.5 GeV'], [270, 'sNN = 19.6 GeV'], [lx, lastL]], [[80, 'sNN = 39 GeV'], [180, 'sNN = 62.4 GeV'], [270, 'sNN = 200 GeV']]];
    const ovf = mk([{ content: [para(72, 760, filler(2)), para(72, 716, ['Table 1. Values compared with the literature.']), '0 g 72 700 360 0.8 re f', ...rowsT.map((r, i) => r.map((c, j) => `BT /F1 10 Tf ${xsT[j]} ${686 - i * 16 - (i ? 6 : 0)} Td (${c}) Tj ET`).join('\n')), '0 g 72 676 360 0.5 re f', '0 g 72 620 360 0.8 re f',
      ...leg.map((row, k) => row.map(([x, tx]) => `BT /F1 9 Tf ${x.toFixed(2)} ${606 - 12 * k} Td (${tx}) Tj ET`).join('\n')), para(72, 560, filler(3).map((l) => l.replace(/w/g, 'v')))].join('\n') }]);
    const oe = await convert(ovf), oc = integrity(ovf, oe.epub, oe.report), reg = (oe.report[0].regions || []).find((g) => g[0] === 'table');
    t.ok(oe.report[0].tables === 1 && oc.lost === 0 && !!reg && reg[3] >= 449.5 && !/27\.0 GeV|Tao et al/.test(oe.plain(oe.pages[0])),
      `a legend's rows under a ruled table, one entry reaching past its end: the picture holds the whole entry, nothing lost, nothing of it in the text (region to ${reg?.[3]?.toFixed?.(1)}; lost ${JSON.stringify(oc.pages[0].lost)})`);
  }
  // equations side by side in two columns with their numbers: each in its own part, each with its own number
  const colT = (x, tag, y, n) => para(x, y, Array.from({ length: n }, (_, i) => `${tag}${i} word${i}a word${i}b word${i}c word${i}d`), 'F1', 10, 13);
  const two = await convert(mk([{ fonts: fffd, content: [colT(72, 'left', 720, 8), colT(320, 'right', 720, 8), para(120, 600, ['ABBA'], 'F3', 11), para(262, 600, ['(1)'], 'F1', 10), para(370, 600, ['BAAB'], 'F3', 11), para(520, 600, ['(2)'], 'F1', 10), colT(72, 'leftafter', 570, 6), colT(320, 'rightafter', 570, 6)].join('\n') }]));
  t.ok(/Page 1, part 1<\/h4>[\s\S]*left7[\s\S]*alt="equation"[\s\S]*<p class="eqno">\(1\)<\/p>[\s\S]*leftafter0[\s\S]*Page 1, part 2<\/h4>[\s\S]*right7[\s\S]*alt="equation"[\s\S]*<p class="eqno">\(2\)<\/p>[\s\S]*rightafter0/.test(two.pages[0]), 'equations side by side in two columns: each column a part, each equation with its own number (the number in the other column is not taken)');
  t.ok(two.drawn.length === 2 && two.drawn.every((d) => d.w < 0.5 * 1236 * 3), `… two pictures, neither across both columns (${two.drawn.map((d) => d.w).join(', ')})`);
  // a footnote's rule: a short rule with a note under it
  const fnr = await convert(mk([{ content: [para(72, 720, filler(8)), '0 g 72 140 110 0.5 re f', para(72, 128, ['1 A footnote that explains a word in the text above.'], 'F1', 8, 10)].join('\n') }]));
  t.ok(/<hr class="fn"\/>\s*<p class="fnote">1 A footnote that explains/.test(fnr.pages[0]) && fnr.drawn.length === 0, 'a footnote\'s rule: a rule in the EPUB, not a picture; the note a note (p.fnote)');
  // the separator drawn twice — a line of rule glyphs without a Unicode map and a rule inside its box (AJUR, 21 Nov 2026):
  // one rule in the EPUB
  const under = (d) => fontWith([['5F', 'FFFD']])(d);
  const fn2 = await convert(mk([{ fonts: under, content: [para(72, 720, filler(8)), para(72, 146, ['__________________'], 'F3', 11), '0 g 72 145 110 0.6 re f', para(72, 128, ['1 A footnote that explains a word in the text above.'], 'F1', 8, 10)].join('\n') }]));
  t.ok((fn2.pages[0].match(/<hr class="fn"\/>/g) || []).length === 1 && /<p class="fnote">1 A footnote that explains/.test(fn2.pages[0]), `a separator drawn as glyphs and as a rule: one rule (${(fn2.pages[0].match(/<hr[^>]*>|<img[^>]*>/g) || []).join(' ')})`);
  // an asterisk of a text font whose map calls it the maths asterisk, U+2217 (TeX Gyre Termes' "asteriskmath"): an author's mark
  // "Zhou∗" and its note's label (arXiv 2611.37616, p. 1) — written "*", which every reader's font has (U+2217 is outside WGL4: a
  // Kindle may show a blank); the mark still linked to its note, and the check finds every pair in its place
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const star = mk([{ fonts: fontWith([['2A', '2217']]), content: [
      'BT /F1 12 Tf 200 720 Td (Jialong Zhou) Tj ET', `BT /F3 8 Tf ${(200 + wdH('Jialong Zhou') * 1.2 + 0.3).toFixed(2)} 725 Td (*) Tj ET`,
      para(72, 690, filler(8)), '0 g 72 140 110 0.5 re f', 'BT /F3 6 Tf 72 131 Td (*) Tj ET',
      para(76, 128, ['The first two authors contributed equally to this work.'], 'F1', 8, 10)].join('\n') }]);
    const se = await convert(star), sp = se.pages[0], sc = integrity(star, se.epub, se.report);
    t.ok(!sp.includes('\u2217') && /Jialong Zhou<sup><a epub:type="noteref" href="#fn-1-1" id="fnref-1-1">\*<\/a><\/sup>/.test(sp) && /<p class="fnote" id="fn-1-1" epub:type="footnote"><sup><a epub:type="backlink" href="#fnref-1-1">\*<\/a><\/sup> ?The first two authors/.test(sp)
      && sc.misplaced === 0 && sc.lost === 0, `a text font's maths asterisk: "*" in the author's mark and the note's label, linked (${(sp.match(/Zhou.{0,120}/) || [''])[0]} | ${(sp.match(/<p class="fnote".{0,160}/) || [''])[0]} | misplaced ${sc.misplaced})`);
  }
  // a raised and a lowered mark stacked at one place — "s⁺_Φ, s⁻_Φ" as arXiv 2611.38328 sets it (p. 5): s in the text's italic, +
  // and Φ in a font of no maths name, the comma the maths italic's, half a point after the lowered Φ (TeX's \scriptspace) — are never
  // split: the Φ went into the formula's picture, s⁺ stayed text (the allowance for E_A of 2612.03851 is for a mark alone)
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const fw = (name, t, z) => { const f = new m.Font(name); return [...t].reduce((a, c) => a + f.advanceGlyph(f.encodeCharacter(c.codePointAt(0)), 0), 0) * z; };
    const fonts = (d) => ({ F4: d.addSimpleFont(new m.Font('Times-Italic')), F6: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'CMMI10', Encoding: 'WinAnsiEncoding' }),
      F5: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Times-Roman', Encoding: 'WinAnsiEncoding', ToUnicode: d.addStream(cmap([['4F', '03A6'], ['2D', '2212']]), {}) }) });
    const at = (f, z, x, y, t) => `BT /${f} ${z} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfStr(t)}) Tj ET`;
    const head = 'Iteration gives the extremal equilibria ', x1 = 72 + wdH(head), xs = x1 + fw('Times-Italic', 's', 10), xo = xs + fw('Times-Roman', 'O', 7) + 0.55;
    const x2 = xo + fw('Times-Roman', ',', 10) + 3, xs2 = x2 + fw('Times-Italic', 's', 10);
    const line = [at('F1', 10, 72, 660, head), at('F4', 10, x1, 660, 's'), at('F5', 7, xs, 663.6, '+'), at('F5', 7, xs, 658, 'O'), at('F6', 10, xo, 660, ','),
      at('F4', 10, x2, 660, 's'), at('F5', 7, xs2, 663.6, '-'), at('F5', 7, xs2, 658, 'O'), at('F1', 10, xs2 + fw('Times-Roman', 'O', 7) + 3, 660, 'and the rest follow at once.')];
    const st = mk([{ fonts, content: [para(72, 720, filler(3)), ...line, para(72, 620, filler(3).map((l) => l.replace(/w/g, 'v')))].join('\n') }]);
    for (const formulas of ['pictures', 'text']) {
      const se = await convert(st, { formulas }), sc = integrity(st, se.epub, se.report), sp = se.pages[0];
      t.ok(sc.misplaced === 0 && sc.lost === 0, `stacked marks "s⁺_Φ" (${formulas}): not split between the text and a picture (${JSON.stringify(sc.pages[0].misplaced)} | ${(sp.match(/equilibria.{0,260}/s) || [''])[0]})`);
    }
  }
  // what the short-box fonts' taller boxes brought within a display's reach (arXiv 2612.02128, set in TeX Gyre Termes X — its lines
  // a text line's height since dd7416b; the same geometry here in Helvetica): (1) a paragraph's last line, mostly maths, at the
  // paragraph's pitch, 10.3 pt over a display whose second row is wider — "and then … gives" was merged with it as a row of one
  // display (p. 31); (2) a proof's □ flush right on the row of a sentence under a display, 9.1 pt under it — taken in as a small piece,
  // the display's box then held the sentence (p. 51); (3) a table's bottom rule over its caption's first line, as wide as it — the
  // caption drawn as one formula (p. 57). Each stays a paragraph, a sentence, a caption of text
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    // (the maths font unembedded, its glyphs 0.6 em wide, with its descriptor's height: MuPDF's stand-in font gave every glyph a box as tall as its own bounding box)
    // (the text in Helvetica whose descriptor gives MuPDF a box half an em tall — TeX Gyre Termes X's, as the paper embeds it)
    const fonts = (d) => ({ F8: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding', FontDescriptor: d.addObject({ Type: 'FontDescriptor', FontName: 'Helvetica', Flags: 32, FontBBox: [-166, -225, 1000, 931], ItalicAngle: 0, Ascent: 450, Descent: 0, CapHeight: 718, StemV: 88 }) }),
      F6: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'CMMI10', Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 126, Widths: Array(95).fill(600), FontDescriptor: d.addObject({ Type: 'FontDescriptor', FontName: 'CMMI10', Flags: 4, FontBBox: [0, -250, 1000, 750], ItalicAngle: 0, Ascent: 750, Descent: -250, CapHeight: 683, StemV: 72 }) }),
      F9: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica-Oblique', Encoding: 'WinAnsiEncoding', FontDescriptor: d.addObject({ Type: 'FontDescriptor', FontName: 'Helvetica-Oblique', Flags: 96, FontBBox: [-170, -225, 1116, 931], ItalicAngle: -12, Ascent: 450, Descent: 0, CapHeight: 718, StemV: 88 }) }),
      F3: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding', FontDescriptor: d.addObject({ Type: 'FontDescriptor', FontName: 'Helvetica', Flags: 32, FontBBox: [-166, -225, 1000, 931], ItalicAngle: 0, Ascent: 450, Descent: 0, CapHeight: 718, StemV: 88 }), ToUnicode: d.addStream(cmap([['51', '25A1']]), {}) }) });
    const Y = (top) => 792 - top, at = (f, z, x, top, t) => `BT /${f} ${z} Tf 0 Tw ${x.toFixed(2)} ${Y(top).toFixed(2)} Td (${pdfStr(t)}) Tj ET`;
    // (the word spacing a justified line sets lasts past its text object: each line below sets its own)
    const line = (x, top, t) => `0 Tw ${para(x, Y(top), [t], 'F8', 12)}`;
    const fill = (top, t, x = 72, w = 468) => `BT /F8 12 Tf ${((w - wdH(t) * 1.2) / (t.match(/ /g) || []).length).toFixed(3)} Tw ${x} ${Y(top).toFixed(2)} Td (${pdfStr(t)}) Tj ET`;
    const words = ['The bound on the conditional density follows from the eigenvalue estimates', 'of the design, and differentiation under the integral is valid on a whole', 'neighbourhood of the true parameter. Differentiating the normalisation first'];
    const caption = 'Table 5. Comparison with a fixed trained learner. Entries are medians over three';
    const page = mk([{ fonts, content: [
      ...words.map((t, i) => fill(100 + 14.4 * i, t)),
      at('F8', 12, 72, 143.2, 'and then'), at('F6', 12, 126, 143.2, 'ABBABAAB=BAABABBA'), at('F8', 12, 254, 143.2, 'gives'),
      at('F6', 12, 268, 165.5, 'ABAB=BABA,'), at('F6', 12, 180, 182, 'ABABABAB=BABABABA+ABAB.'),
      line(84, 230, 'A paragraph between the cases, indented, to keep them apart.'),
      at('F6', 12, 72, 280, 'ABABABABABAB=BABABABABABA+BABABABAABABAB=ABABBABAABAB+BABABABAABAB,'), at('F8', 12, 72, 300.5, 'using this, the bound holds. This proves (E.27).'), at('F3', 12, 528, 300.5, 'Q'),
      line(84, 340, 'The next paragraph starts here, indented, after the proof.'),
      ...['3,000', '6,000', '0.1617', '0.0444'].map((v, i) => at('F8', 12, 120 + 90 * i, 420, v)), `0 g 108 ${Y(437.2 - 10.5)} 396 0.6 re f`,
      fill(437.2, caption, 108, 396), line(108, 451.6, 'independent fits crossed with forty nested simulated data sequences.')].join('\n') }]);
    for (const formulas of ['pictures', 'text']) {
      const ce = await convert(page, { formulas }), cx = ce.pages[0], cc = integrity(page, ce.epub, ce.report), pt = ce.plain(cx);
      t.ok(cc.pages[0].sentenceInPicture.length === 0 && /neighbourhood of the true parameter\. Differentiating the normalisation first and then/.test(pt) && /This proves \(E\.27\)\. □/.test(pt) && /Table 5\. Comparison with a fixed trained learner\. Entries are medians over three/.test(pt),
        `a paragraph's last line over a display, a □ on a sentence's row under one, a table's rule over its caption (${formulas}): text, none drawn (${cc.pages[0].sentenceInPicture.map((x) => x.word).join(' ')} | ${pt.slice(0, 460)})`);
    }
    // (4) a sentence's line cut into pieces by three fractions at script size — "Consequently, ρ ≤ (n−1)/(n−2f+1) if n is odd. If n is
    // even, ρ ≤ n/(n−2f) when M = +1, and ρ ≤ (n−2)/(n−2f+2) when", a lemma's statement in italics (arXiv 2612.02170, p. 6): its
    // middle pieces reach no edge of the column — the third fraction, a formula of the sentence, took "when M = +1, and ρ ≤" beside
    // it into its picture as a short line of its own (an upright one is the sentence's tail)
    {
      const W = (f, z, t) => (f === 'F6' ? 0.6 * z * [...t].length : wdH(t) * z / 10);   // (Helvetica-Oblique's widths are Helvetica's)
      // the line: [font, size, text] on its baseline, or a fraction [numerator, denominator] at 8 pt, 4.3 pt up and 3.8 pt down
      // (the letters in the maths font, "=+1," in the text's own — newtx's way)
      const items = [['F9', 12, 'Consequently,'], ['F6', 12, 'R<'], ['N-1', 'N-2F+1'], ['F9', 12, 'if'], ['F6', 12, 'N'], ['F9', 12, 'is odd. If'], ['F6', 12, 'N'], ['F9', 12, 'is even,'],
        ['F6', 12, 'R<'], ['N', 'N-2F'], ['F9', 12, 'when'], ['F6', 12, 'M'], ['F8', 12, '=+1,'], ['F9', 12, 'and'], ['F6', 12, 'R<'], ['N-2', 'N-2F+2'], ['F9', 12, 'when']];
      const wide = items.map((it) => (it.length === 2 ? Math.max(W('F6', 8, it[0]), W('F6', 8, it[1])) + 2 : W(...it)));
      const gap = (468 - wide.reduce((a, b) => a + b, 0)) / (items.length - 1), top = 186, base = Y(top);
      let x = 72;
      const parts = items.map((it, i) => {
        const w = wide[i], at0 = x; x += w + gap;
        if (it.length === 3) return `BT /${it[0]} ${it[1]} Tf 0 Tw ${at0.toFixed(2)} ${base.toFixed(2)} Td (${pdfStr(it[2])}) Tj ET`;
        const [nu, de] = it, c = at0 + w / 2;
        return `BT /F6 8 Tf 0 Tw ${(c - W('F6', 8, nu) / 2).toFixed(2)} ${(base + 4.3).toFixed(2)} Td (${nu}) Tj ET BT /F6 8 Tf ${(c - W('F6', 8, de) / 2).toFixed(2)} ${(base - 3.8).toFixed(2)} Td (${de}) Tj ET 0 g ${at0.toFixed(2)} ${(base + 2.4).toFixed(2)} ${w.toFixed(2)} 0.4 re f`;
      });
      const pg2 = mk([{ fonts, content: [...words.map((t, i) => fill(100 + 14.4 * i, t)), fill(143.2, 'when the votes are counted for every coordinate of the output, one finds'),
        fill(157.6, 'that the ratio is at most what the number of faulty inputs allows, and so'), fill(172, 'the bound holds in each of the cases that the rule for breaking ties gives.'),
        ...parts, at('F6', 12, 72, 200.4, 'M=-1.'), line(120, 200.4, 'The rest of the sentence goes on here, as a paragraph does.')].join('\n') }]);
      for (const formulas of ['pictures', 'text']) {
        const ce = await convert(pg2, { formulas }), cc = integrity(pg2, ce.epub, ce.report), pt = ce.plain(ce.pages[0]); if (process.env.SHOW) console.error(ce.pages[0].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, ''));
        const tail = pt.slice(pt.indexOf('breaking ties gives.'));
        t.ok(cc.pages[0].sentenceInPicture.length === 0 && /Consequently,.* if .*is odd\. If .*is even,.* when .*and .*when /.test(tail),
          `a sentence's line cut by three fractions at script size (${formulas}): its middle pieces the sentence's, none drawn (${cc.pages[0].sentenceInPicture.map((x) => x.word).join(' ')} | ${tail.slice(0, 300)})`);
      }
      // the check: the line as the code before 73b5595 made it — one display from the first fraction to the third, the words between
      // them in its picture — counts those words: each stands after a maths glyph on its row, and four were too few for the rule of
      // TeX's \text in a display; the sentence goes on beside the picture ("Consequently," and "when")
      {
        const { zipSync } = await import('fflate');
        const ce = await convert(pg2, { formulas: 'text' }), z = unzipSync(ce.epub), f = 'OEBPS/p0001.xhtml', fig = '<div class="fig">';
        const x = strFromU8(z[f]), a = x.indexOf(fig, x.indexOf('Consequently')), b = x.lastIndexOf(fig, x.indexOf('M=-1.'));
        z[f] = new TextEncoder().encode(x.slice(0, a) + x.slice(b));
        const rep = ce.report.map((p) => ({ ...p, regions: [...(p.regions || []), ['eq', 149.8, 174.2, 510.6, 193.3]] }));
        t.eq(integrity(pg2, zipSync(z), rep).pages[0].sentenceInPicture.map((w) => w.word).sort(), ['and', 'even', 'odd', 'when'], 'the check: the words between three fractions drawn into one display are counted, the sentence going on beside it');
      }
    }
    // (5) a display's own punctuation on its row stays in its picture: the "," after "D(z) = (1−3t)/(1−2t)²", set with quads between two
    // halves of a sentence (arXiv 2612.01876, p. 9), and the "." closing the second row of a display of the left column, on the
    // baseline of a line of the right one, 1.6 pt off — the equation's number stands between the rows (2612.01841, p. 2). 0b8ae0b's
    // rule for a piece on a sentence's row (the □ under a display) left both out, written as text. The maths in Latin Modern's
    // boxes (0.694 em up, 0.194 down: the denominator's line does not take the comma in), the text in Helvetica at 10 pt
    {
      const lm = (d, name) => d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: name, Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 126, Widths: Array(95).fill(500), FontDescriptor: d.addObject({ Type: 'FontDescriptor', FontName: name, Flags: 4, FontBBox: [0, -194, 1000, 694], ItalicAngle: 0, Ascent: 694, Descent: -194, CapHeight: 683, StemV: 72 }) });
      const fonts5 = (d) => ({ ...fonts(d), F5: lm(d, 'CMMI10'), F7: lm(d, 'CMR7') });
      // a paragraph in Helvetica 10 pt, justified to the width w (its last line not)
      const para10 = (x, top, w, text, pitch) => {
        const ls = []; let cur = [];
        for (const word of text.split(' ')) { if (cur.length && wdH([...cur, word].join(' ')) > w) { ls.push(cur.join(' ')); cur = []; } cur.push(word); }
        if (cur.length) ls.push(cur.join(' '));
        return { n: ls.length, s: ls.map((x2, i) => `BT /F1 10 Tf ${i < ls.length - 1 ? ((w - wdH(x2)) / (x2.match(/ /g) || []).length).toFixed(3) : 0} Tw ${x} ${Y(top + pitch * i).toFixed(2)} Td (${pdfStr(x2)}) Tj ET`).join('\n') };
      };
      const plain10 = (x, top, t2) => `BT /F1 10 Tf 0 Tw ${x.toFixed(2)} ${Y(top).toFixed(2)} Td (${pdfStr(t2)}) Tj ET`;
      // a fraction: numerator and denominator centred over / under a bar 2.5 pt over the baseline
      const frac = (x, base, nu, de, f, z, up, down) => { const w = Math.max(nu.length, de.length) * 0.5 * z + 2;
        return { w, s: [at(f, z, x + (w - 0.5 * z * nu.length) / 2, base - up, nu), at(f, z, x + (w - 0.5 * z * de.length) / 2, base + down, de), `0 g ${x.toFixed(2)} ${(Y(base - 2.5) - 0.2).toFixed(2)} ${w.toFixed(2)} 0.4 re f`].join('\n') }; };
      let one, two;
      {
        const L = 72, W = 468, pitch = 14.1, p1 = para10(L, 100, W, 'The independent critical law follows from the digon series weighted by its colours and by its sizes, and the theorem of the previous section determines all of these coefficients one by one. Its unique formal solution', pitch), B = 100 + pitch * p1.n;
        const left = 'has the parametrization of the series,', right = 'and the root at zero. One verifies it';
        const xd = L + wdH(left) + 21.5, f = frac(xd + 12, B, '1-3t', '(1-2t)2', 'F7', 7, 4, 3.4);
        const p2 = para10(L, B + pitch, W, 'by Lagrange inversion: the coefficient of each power of the variable is found in closed form, and the dominant singularity of the whole series gives the critical parameter and the derivative at that point, which the next section uses for the law.', pitch);
        one = mk([{ fonts: fonts5, content: [p1.s, plain10(L, B, left), at('F5', 10, xd, B, 'D='), f.s, at('F5', 10, xd + 12 + f.w + 1.7, B, ','), plain10(L + W - wdH(right), B, right), p2.s].join('\n') }]);
      }
      {
        const A = 54, R = 317, W = 245, pitch = 11.45, top0 = 80, c = [];
        const p1 = para10(A, top0, W, 'The measured power spectra satisfy the scaling with the volume mismatch, where the factor is the same for both tracers and cancels exactly in their ratio. Because we work in observed coordinates when modelling the observable, we do not use the mapping between the two, and the remaining part of the remapping is described by a change of the coordinates of every mode, which we write as', pitch);
        c.push(p1.s);
        const B1 = top0 + pitch * (p1.n - 1) + 24, B2 = B1 + 28.2, xe = A + 70;
        const f1 = frac(xe + 18, B1, 'DH', 'DH', 'F5', 10, 6.8, 7.6), f2 = frac(xe + 18, B2, 'm2/a2', '1+(a-1)m2', 'F5', 10, 6.8, 7.6);
        c.push(at('F5', 10, xe, B1, 'a='), f1.s, at('F5', 10, xe + 18 + f1.w + 1.6, B1, ','), at('F5', 10, xe, B2, 'u='), f2.s, at('F5', 10, xe + 18 + f2.w + 1.6, B2, '.'), plain10(A + W - 12.7, (B1 + B2) / 2, '(3)'));
        c.push(para10(A, B2 + 22, W, 'Defining the ratio of the two biases and the growth rate over the second bias, the common spectrum and the volume factor cancel in the linear limit, leaving an estimator for the observable that we use in all of the fits of the following sections of this paper.', pitch).s);
        // (the right column: one of its lines on the second row's baseline + 1.6)
        const k = Math.round((B2 + 1.6 - top0) / pitch);
        c.push(para10(R, B2 + 1.6 - pitch * k, W, 'We account for the corrections through the leading analytic correction to the observable. A spatial derivative expansion of the tracer responses holds terms which generate contributions of the second order in the wave number. Writing the ratio of the two spectra and evaluating it at the true point gives the observable as the sum of these terms and of the higher orders, which we neglect. Since the remapping is absorbed into the free functions, the observable is the sum of the leading terms of each tracer, and the damping of the oscillations by bulk motions is common to both of the tracers and cancels in their ratio. We describe the rest of the tracer-dependent departures from the mean response using effective widths for each of them.', pitch).s);
        two = mk([{ fonts: fonts5, content: c.join('\n') }]);
      }
      for (const [name, d, mark] of [['a display between two halves of a sentence', one, ','], ['a display of the left column beside a line of the right one', two, '.']]) {
        for (const formulas of ['pictures', 'text']) {
          const ce = await convert(d, { formulas }), cc = integrity(d, ce.epub, ce.report);
          t.ok(cc.pages[0].mathsAsText.length === 0 && cc.pages[0].lost.length === 0 && /<img\b[^>]*\balt="[^"]*equation/.test(ce.pages[0]), `${name} (${formulas}): its "${mark}" in its picture (maths as text: ${cc.pages[0].mathsAsText.map((x) => x.glyph).join(' ')}; lost ${cc.pages[0].lost.length})`);
        }
      }
    }
  }
  // a logo in the running footer of every page (beside the footer text): kept once with the footer — nothing left out, and no
  // repeat on every page
  const logo = await convert(mk([1, 2, 3].map((k) => ({ content: [para(72, 720, [`${['one', 'two', 'three'][k - 1]} ${filler(1)[0]}`, ...filler(5)]), '0 g 72 30 60 40 re f', para(140, 46, [`Volume 13 | Issue 1 | January 2016   ${k}`], 'F1', 9)].join('\n') }))));
  t.ok(logo.drawn.length === 1 && /<p class="rh">Volume 13 \| Issue 1 \| January 2016\s+1<\/p>/.test(logo.pages[0]) && !/Volume 13/.test(logo.pages.slice(1).join('')), `a logo in the running footer and the footer: kept once (${logo.drawn.length} pictures; ${(logo.pages[0].match(/<p class="rh">[^<]*<\/p>/) || [''])[0]})`);
  // TeX's accents and slashed signs put together again; code keeps its backticks
  t.eq(E.fixTeX('Gr\u00A8obner'), 'Gr\u00F6bner', 'TeX: "¨" before "o" is ö (Gröbner)');
  t.eq(E.fixTeX('a\u0338 = 0, x \u0338\u2208 A'), 'a \u2260 0, x \u2209 A', 'TeX: a slash over = and ∈ is ≠ and ∉');
  t.eq(E.fixTeX('Curac\u00B8ao'), 'Cura\u00E7ao', 'TeX: a cedilla after its letter (Curaçao)');
  t.eq(E.fixTeX('`code`', true), '`code`', 'monospace text keeps its backticks');

  // bookmarks: the contents (nested; a bookmark of a page left out goes to the next page that is in)
  const marked = mk([1, 2, 3].map((k) => ({ content: para(72, 720, [`Chapter page ${k}`, ...filler(3)]) })), (d) => {
    const it = d.outlineIterator(), uri = (page) => d.formatLinkURI({ type: 'Fit', page });
    it.insert({ title: 'Introduction', uri: uri(0), open: true }); it.insert({ title: 'Part <2> & more', uri: uri(2), open: true }); it.prev(); it.down(); it.insert({ title: 'Section 2.1', uri: uri(2), open: true });
  });
  const eo = await convert(marked);
  t.ok(/<nav epub:type="toc" id="toc"><h1>Contents<\/h1><ol><li><a href="p0001\.xhtml">Introduction<\/a><\/li><li><a href="p0003\.xhtml">Part &lt;2&gt; &amp; more<\/a><ol><li><a href="p0003\.xhtml">Section 2\.1<\/a><\/li><\/ol><\/li><\/ol><\/nav>/.test(eo.nav), 'the PDF\'s bookmarks are the contents, nested and escaped');
  t.ok(/<navPoint id="n2" playOrder="2"><navLabel><text>Part &lt;2&gt; &amp; more<\/text><\/navLabel><content src="p0003\.xhtml"\/><navPoint id="n3" playOrder="2">/.test(eo.ncx), 'the NCX nests them too (two bookmarks of one page share its play order)');
  t.ok(/<nav epub:type="page-list" hidden=""><ol><li><a href="p0001\.xhtml#page1">1<\/a><\/li><li><a href="p0002\.xhtml#page2">2<\/a><\/li><li><a href="p0003\.xhtml#page3">3<\/a><\/li><\/ol><\/nav>/.test(eo.nav), 'a page list of the PDF pages');
  check(eo, 'bookmarks');
  const eo2 = await convert(marked, { pages: [1, 2] });
  t.ok(/<li><a href="p0002\.xhtml">Introduction<\/a><\/li>/.test(eo2.nav), 'pages 2 – 3 only: the bookmark of page 1 goes to page 2');
  const plainList = await convert(mk([1, 2].map((k) => ({ content: para(72, 720, [`Plain page ${k}`]) + '\n' + para(72, 690, filler(3)) }))));
  t.ok(/<li><a href="p0001\.xhtml">Page 1<\/a><\/li><li><a href="p0002\.xhtml">Page 2<\/a><\/li>/.test(plainList.nav), 'no bookmarks: a list of the pages');

  // the language of the PDF
  const lang = (v) => mk([{ content: para(72, 720, filler(3)) }], (d) => d.getTrailer().get('Root').put('Lang', d.newString(v)));
  const ed = await convert(lang('de-DE'));
  t.ok(/<dc:language>de-DE<\/dc:language>/.test(ed.opf) && /lang="de-DE" xml:lang="de-DE"/.test(ed.pages[0]), 'the PDF\'s /Lang is the EPUB\'s language');
  t.ok(/<dc:language>en<\/dc:language>/.test((await convert(lang('not a tag!'))).opf), 'a /Lang that is no language tag: English');
  t.eq(E.pdfLang(open(readFileSync(P('crazyones.pdf')))), 'en', 'no /Lang: English');
  check(ed, 'German');

  // a stamp up the margin of a two-column page (as arXiv's) is no column
  const cols = (x, tag) => para(x, 700, Array.from({ length: 30 }, (_, i) => `${tag}${i} ${filler(1, 4)[0]}`), 'F1', 10, 13);
  const stamped = mk([{ content: [cols(72, 'left'), cols(320, 'right'), 'BT /F1 14 Tf 0 1 -1 0 40 260 Tm (arXiv:2611.01234v1 [cs.CL] 20 Nov 2026) Tj ET'].join('\n') }]);
  const es = await convert(stamped);
  t.ok(es.report[0].columns === 2 && /Page 1, part 1<\/h4>\s*<p>left0[\s\S]*left29[\s\S]*Page 1, part 2<\/h4>\s*<p>right0/.test(es.pages[0]) && /right29[^<]*<\/p>\s*<p class="margin">arXiv:2611\.01234v1 \[cs\.CL\] 20 Nov 2026<\/p>\s*<\/section>/.test(es.pages[0]), 'a stamp up the margin: a note at the end of the page, kept; the two columns are parts 1 and 2');

  // two plots side by side, as arXiv 2612.01491's page 23 and 2611.29888 set them: under each frame its tick numbers, 1.3 em apart
  // — one line of text (a line is cut at 1.5 em) as wide as the plot —, and over each a title centred on it, wider than three fifths
  // of the plot: both the plot's (the tick rows were written as text, one run into the caption, and the titles stood apart from their
  // plots — 12 words out of order)
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const panel = (x0, title, seed) => {
      const W = 140, z = 7.8, nums = Array.from({ length: 7 }, (_, k) => String(100 + 20 * k));
      const out = [`0.6 w ${x0} 450 ${W} 120 re S`, `1 w ${x0} ${470 + seed} m ${Array.from({ length: 10 }, (_, k) => `${(x0 + W / 10 * (k + 1)).toFixed(1)} ${(470 + seed + 40 * Math.sin((k + seed) / 2) + 3 * k).toFixed(1)} l`).join(' ')} S`];
      const w = (s) => wdH(s) / 10 * z;
      let tj = '', x = x0 - w(nums[0]) / 2;
      nums.forEach((n, k) => { const want = x0 + W / 6 * k - w(n) / 2; if (k) tj += ` ${(-(want - x) / z * 1000).toFixed(0)} `; tj += `(${n})`; x = want + w(n); });
      for (let k = 0; k <= 6; k++) out.push(`0.5 w ${(x0 + W / 6 * k).toFixed(1)} 450 m ${(x0 + W / 6 * k).toFixed(1)} 446 l S`);
      out.push(`BT /F1 ${z} Tf ${(x0 - w(nums[0]) / 2).toFixed(2)} 438 Td [${tj}] TJ ET`, `BT /F1 10 Tf ${(x0 + W / 2 - wdH(title) / 2).toFixed(2)} 575 Td (${title}) Tj ET`);
      return out.join('\n');
    };
    const plots = mk([{ content: [
      para(72, 720, ['Training'], 'F2', 13),
      para(72, 694, ['The two runs below were made with the same settings on the two halves of the data, and', 'their losses fall at the same pace until the last few epochs, where the second one levels off.']),
      panel(110, 'Loss on the first half', 10), panel(330, 'Loss on the second half', 20),
      para(72, 410, ['Figure 1: The loss of the two runs against the epoch.'], 'F1', 10),
      para(72, 380, ['The second run stops improving because its learning rate has fallen too far by then, and', 'a schedule that keeps it higher for longer gives the same loss as the first run in the end.']),
    ].join('\n') }]);
    const pe = await convert(plots), pt = pe.plain(pe.pages[0]), figR = (pe.report[0].regions || []).filter((x) => x[0] === 'fig');
    t.ok(!/\b1[02468]0\b|Loss on the/.test(pt) && figR.length === 2 && figR.every((f) => f[2] <= 792 - 575 && f[4] >= 792 - 438),
      `two plots side by side: each one's row of tick numbers and its centred title in its picture (${JSON.stringify(figR.map((f) => f.slice(1, 5).map(Math.round)))} | ${pt.slice(0, 160)})`);
    const pc = integrity(plots, pe.epub, pe.report);
    t.ok(pc.outOfOrder === 0 && pc.lost === 0 && pc.inkLost === 0, `two plots side by side: nothing out of order, nothing lost, no drawing left out (${pc.outOfOrder} out of order)`);
  }

  // two bar charts at the top of a page, as arXiv 2612.03777 sets them on its page 8: up the left of each frame its tick numbers,
  // each a line of its own, right-aligned 6.1 pt from the figure's box there — 7 pt from the frame here, its line and the pixels
  // round it the box's edge — (a label is taken up to 6 pt), the top one in the page's head band;
  // under the second its numbers along the axis, each a line of its own, 7 pt under it; the page numbers at the foot of four pages
  // ("13" … "16"). The numbers are the charts': they were paragraphs between the charts, and the top "80" the page's printed number
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const Y = (top) => 792 - top, z = 7, w = (s) => wdH(s) / 10 * z;
    const chart = (x0, top, nums, bars) => {
      const H = 100, W = 168, bottom = top + H, out = [`0.6 w ${x0} ${Y(bottom)} ${W} ${H} re S`];
      bars.forEach((v, k) => out.push(`0.4 0.5 0.8 rg ${x0 + 12 + 30 * k} ${Y(bottom)} 18 ${(v * H).toFixed(1)} re f 0 g`));
      // the numbers right-aligned, their middles at their heights on the axis, the frame's top the highest
      nums.forEach((n, k) => out.push(`BT /F1 ${z} Tf ${(x0 - 7 - w(n)).toFixed(2)} ${(Y(top + H / (nums.length - 1) * k) - 2.5).toFixed(2)} Td (${n}) Tj ET`));
      return { out, x0, W, bottom };
    };
    const a = chart(130.7, 54, ['80', '60', '40', '20', '0'], [0.4, 0.7, 0.55, 0.9, 0.3]), b = chart(366, 54, ['100', '80', '60', '40', '20', '0'], [0.5, 0.8, 0.35, 0.6, 0.75]);
    const xs = ['0', '1', '2', '3', '4'].map((n, k) => `BT /F1 ${z} Tf ${(b.x0 + 21 + 30 * k - w(n) / 2).toFixed(2)} ${Y(b.bottom + 7 + 7)} Td (${n}) Tj ET`);
    const foot = (n) => `BT /F1 9 Tf 302 ${Y(760)} Td (${n}) Tj ET`;
    const words = (k, y = 600) => para(72, y, filler(3).map((l) => l.replace(/w/g, k)), 'F1', 10, 12);
    const charts = mk([
      { content: [words('a'), foot('13')].join('\n') }, { content: [words('b'), foot('14')].join('\n') },
      { content: [...a.out, ...b.out, ...xs, para(72, Y(190), ['Figure 5. Grasp success across the scenes: (a) score-ranked thirds and (b) the strategies.'], 'F1', 9), words('c', 560), foot('15')].join('\n') },
      { content: [words('d'), foot('16')].join('\n') },
    ]);
    const ce = await convert(charts), cp = ce.pages[2], figR = (ce.report[2].regions || []).filter((x) => x[0] === 'fig');
    t.ok(!/<p>(?:100|80|60|40|20|0|1|2|3|4)<\/p>/.test(cp) && /<p class="pgno">Page 3 \(printed 15\)<\/p>/.test(cp) && figR.length === 2 && figR[0][1] <= 130.7 - 7 - w('80') + 0.5 && figR[1][1] <= 366 - 7 - w('100') + 0.5 && figR[1][4] >= b.bottom + 12,
      `two bar charts: the numbers up their axes and along one in their pictures, the page's number the one at its foot (${JSON.stringify(figR.map((f) => f.slice(1, 5).map(Math.round)))} | ${ce.plain(cp).slice(0, 200)})`);
    const cc = integrity(charts, ce.epub, ce.report);
    t.ok(cc.outOfOrder === 0 && cc.lost === 0 && cc.inkLost === 0, `two bar charts: nothing out of order, nothing lost, no drawing left out (${cc.outOfOrder} out of order, ${cc.lost} lost)`);
  }

  // a word broken at a page's foot whose next page begins with a figure — a legend in small type 8 pt over it, the markers dots —
  // and its caption, the running text under them (arXiv 2611.23582, pp. 12 – 13): the legend is the figure's, and the word goes on
  // with the running text — "flap-" took the legend's "linear" ("flap-linear"; the legend a paragraph of its own, its first word lost)
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const dots = [[250, 735, '0.2 0.4 0.8 rg'], [325, 735, '0.8 0.2 0.2 rg']].map(([x, y, c]) => `${c} ${x} ${y} m ${x + 3} ${y} l ${x + 3} ${y + 3} l ${x} ${y + 3} l f`).join(' ');
    const flap = mk([
      { content: [para(72, 720, filler(30)), para(72, 300, ['the end of the page is near and a word is broken over to the next page at its foot, as in flap-'])].join('\n') },
      { content: [dots, '0 g', 'BT /F1 7 Tf 256 735 Td (linear string, T = Kv) Tj ET', 'BT /F1 7 Tf 331 735 Td (Hooke, T = K(v - 1)) Tj ET',
        '0.6 w 60 600 490 120 re S', `1 w 60 610 m ${Array.from({ length: 24 }, (_, k) => `${60 + 20 * (k + 1)} ${(620 + 40 * Math.abs(Math.sin(k / 2))).toFixed(1)} l`).join(' ')} S`,
        para(72, 570, ['FIG. 7. Return of a six-wave ripple on a sliding trefoil in three trips of the material.'], 'F1', 9),
        para(72, 540, ['pers with two to four lobes exist at stretches from five to a hundred per cent, and with five lobes', 'at thirty per cent, as the table of the appendix shows for each of the knots that we tried.'])].join('\n') },
    ]);
    const fe = await convert(flap), f1 = fe.plain(fe.pages[0]), f2 = fe.plain(fe.pages[1]);
    t.ok(/as in flappers\s*$/.test(f1.trim()) && /^\s*FIG\. 7\.[^]*material\.\s*with two to four lobes/.test(f2) && !/linear string|Hooke, T/.test(f2),
      `a word broken at a page's foot: it goes on with the running text under the next page's figure, its legend in the figure (${f1.slice(-40)} | ${f2.slice(0, 160)})`);
    const fc = integrity(flap, fe.epub, fe.report);
    t.ok(fc.lost === 0 && fc.outOfOrder === 0 && fc.inkLost === 0, `… nothing lost, nothing out of order, no drawing left out — the legend's markers in its picture (lost ${fc.lost}, out of order ${fc.outOfOrder}, drawings ${fc.inkLost})`);
    // (the figure with 80 tick numbers, each a line of its own drawn before the text: the check paired the broken word only with the
    // first 60 lines of the next page — "den-" at the foot of arXiv 2612.00187's p. 14 and "sity" under p. 15's figure were counted
    // lost, which the conversion had joined)
    const ticks = Array.from({ length: 80 }, (_, k) => `BT /F1 7 Tf ${(66 + (k % 20) * 24).toFixed(0)} ${614 + Math.floor(k / 20) * 26} Td (${k % 10}) Tj ET`).join('\n');
    const flap2 = mk([{ content: [para(72, 720, filler(30)), para(72, 300, ['the end of the page is near and a word is broken over to the next page at its foot, as in flap-'])].join('\n') },
      { content: [ticks, '0.6 w 60 600 490 120 re S', `1 w 60 610 m ${Array.from({ length: 24 }, (_, k) => `${60 + 20 * (k + 1)} ${(620 + 40 * Math.abs(Math.sin(k / 2))).toFixed(1)} l`).join(' ')} S`,
        para(72, 570, ['FIG. 7. Return of a six-wave ripple on a sliding trefoil in three trips of the material.'], 'F1', 9),
        para(72, 540, ['pers with two to four lobes exist at stretches from five to a hundred per cent, and with five lobes', 'at thirty per cent, as the table of the appendix shows for each of the knots that we tried.'])].join('\n') }]);
    const fe2 = await convert(flap2), fc2 = integrity(flap2, fe2.epub, fe2.report);
    t.ok(/as in flappers\s*$/.test(fe2.plain(fe2.pages[0]).trim()) && fc2.lost === 0, `… and past a figure of 80 tick numbers: the word joined, nothing lost (lost ${fc2.lost}: ${fc2.pages.flatMap((p) => p.lost.map((w) => w.word)).join(' ')})`);
  }

  // the drawings the figure finder passed over (to-do #42j; the owner, 3 Dec 2026: "don't leave out any material from the pdf.. I want …
  // everything!!!"): it looked for ink darker than 215 in regions of 36 × 36 pt and more, and on the owner's papers and 44 of the arXiv
  // corpus 785 drawings were in no picture — a legend's patches under its plot (arvix1, p. 7), a legend's markers over two panels (the
  // thesis, p. 170; "seven"), a flowchart in pale colours ("seven", p. 6), list bullets drawn as squares (arXiv 2612.04070), an icon
  // between two words (2612.04093)
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const prose = (k, o = 0) => Array.from({ length: k }, (_, i) => ['The ranking of the combined model improves on the seasonal baseline in two of', 'four homes, while the isolation forest reaches a higher recall at the cost of', 'many more false alarms, and the equal review budgets show how many readings', 'each method asks a person to look at before a fault is found in the data.'][(i + o) % 4]);
    const curve = (x, y, w, h) => `0 G 1 w ${x} ${y + 10} m ${Array.from({ length: 20 }, (_, k) => `${(x + (w * (k + 1)) / 20).toFixed(1)} ${(y + 10 + (h - 20) * Math.abs(Math.sin(k / 3))).toFixed(1)} l`).join(' ')} S`;
    const lostOf = (c) => c.pages.flatMap((p) => p.inkLost.map((x) => `p${p.page} [${x.box.join(', ')}]`)).join(', ');
    // (1) a legend 12 pt under its plot: its patches and its labels in 7-pt type, two rows — the plot's picture, not loose text and
    // drawings in no picture
    {
      const doc = mk([{ content: [para(72, 740, prose(3)), '0.6 w 0 G 100 500 400 200 re S', curve(100, 500, 400, 200),
        '0.3 0.5 0.7 rg 150 478 12 6 re f', '0 g BT /F1 7 Tf 166 479 Td (Laboratory bounds) Tj ET',
        '0.5 0.7 0.4 rg 300 478 12 6 re f', '0 g BT /F1 7 Tf 316 479 Td (Astrophysical bounds) Tj ET',
        '0.6 0.6 0.6 rg 150 466 12 6 re f', '0 g BT /F1 7 Tf 166 467 Td (Black hole spins) Tj ET',
        para(72, 430, ['FIG. 2. Projected sensitivity to the coupling as a function of the mass, with the bounds shaded.'], 'F1', 9), para(72, 390, prose(4, 1))].join('\n') }]);
      const e = await convert(doc), x = e.plain(e.pages[0]), c = integrity(doc, e.epub, e.report);
      t.ok(c.inkLost === 0 && c.lost === 0 && !/Laboratory bounds|Black hole spins/.test(x) && /FIG\. 2\. Projected/.test(x),
        `a legend 12 pt under its plot is the plot's: its patches and labels in its picture (${c.inkLost} drawings lost: ${lostOf(c)}; ${x.slice(0, 160)})`);
    }
    // (2) a legend 25 pt over two panels, its lines' samples thick, its labels in 6-pt type (the thesis, p. 170)
    {
      const doc = mk([{ content: [para(72, 740, prose(2)), '0.6 w 0 G 80 450 200 180 re S 330 450 200 180 re S', curve(80, 450, 200, 180), curve(330, 450, 200, 180),
        ...[[120, '0.9 0.3 0.2'], [220, '0.2 0.6 0.3'], [320, '0.2 0.3 0.8'], [420, '0.5 0.2 0.6']].map(([x, c], k) => `${c} rg ${x} 655 12 3.4 re f 0 g BT /F1 6 Tf ${x + 15} 655 Td (N = ${(k + 1) * 50}) Tj ET`),
        para(72, 420, ['FIG. 7.1. Spectra of charged hadrons for four numbers of samples, against the analytical result.'], 'F1', 9), para(72, 380, prose(4, 2))].join('\n') }]);
      const e = await convert(doc), x = e.plain(e.pages[0]), c = integrity(doc, e.epub, e.report);
      t.ok(c.inkLost === 0 && c.lost === 0 && !/N = 150/.test(x), `a legend 25 pt over two panels in small type is theirs (${c.inkLost} drawings lost: ${lostOf(c)}; ${x.slice(0, 160)})`);
    }
    // (3) a flowchart drawn in pale grey — its boxes lighter than the finder's ink — with dark arrows between them: one figure, its
    // labels in its picture ("seven", p. 6: the labels were loose text, the boxes and arrows in no picture)
    {
      const box = (x) => `0.87 G 1 w ${x} 560 80 40 re S`, arrow = (x) => `0 G 0.8 w ${x - 30} 580 m ${x - 4} 580 l S 0 g ${x - 5} 576.5 m ${x} 580 l ${x - 5} 583.5 l f`;
      const doc = mk([{ content: [para(72, 740, prose(4)), box(100), box(220), box(340), arrow(220), arrow(340),
        '0 g BT /F1 9 Tf 114 576 Td (Prepare) Tj ET BT /F1 9 Tf 238 576 Td (Rotate) Tj ET BT /F1 9 Tf 354 576 Td (Measure) Tj ET',
        para(72, 520, ['FIG. 2. One step of the implemented circuit: prepare, rotate the pairs and measure the outcomes.'], 'F1', 9), para(72, 480, prose(4, 1))].join('\n') }]);
      const e = await convert(doc), x = e.plain(e.pages[0]), c = integrity(doc, e.epub, e.report), fig = (e.report[0].regions || []).filter((g) => g[0] === 'fig');
      t.ok(fig.some((g) => g[1] <= 101 && g[3] >= 419 && g[2] <= 193 && g[4] >= 231) && !/Prepare|Measure/.test(x) && c.inkLost === 0,
        `a flowchart in pale colours with dark arrows is one figure, its labels in its picture (${JSON.stringify(fig.map((g) => g.slice(1, 5).map(Math.round)))}; ${x.slice(0, 200)})`);
    }
    // (4) a list's bullets drawn as small squares: each a small picture at the start of its item (arXiv 2612.04070)
    {
      const items = ['The first item says enough to be a whole line of running text here.', 'The second item says enough to be a whole line of running text too.', 'The third item says enough to be a whole line of running text again.'];
      const doc = mk([{ content: [para(72, 740, prose(3)), ...items.map((s, k) => `0 g 80 ${701 - 18 * k - 30} 4 4 re f BT /F1 11 Tf 92 ${700 - 18 * k - 30} Td (${s}) Tj ET`), para(72, 560, prose(4, 3))].join('\n') }]);
      const e = await convert(doc), p = e.pages[0], c = integrity(doc, e.epub, e.report), marks = (e.report[0].regions || []).filter((g) => g[0] === 'mark');
      t.ok(marks.length === 3 && c.inkLost === 0 && /<img [^>]*class="m"[^>]*\/>\s*The first item/.test(p) && /<img [^>]*class="m"[^>]*\/>\s*The third item/.test(p),
        `a list's bullets drawn as squares are small pictures at the start of their items (${marks.length} marks, ${c.inkLost} drawings lost: ${lostOf(c)})`);
    }
    // (5) an icon between two words of a sentence (inside the line's box: no glyph's): a small picture between them (2612.04093, p. 1)
    {
      const doc = mk([{ fonts: (d) => ({ F3: d.addSimpleFont(new m.Font('Courier')) }), content: [para(72, 740, prose(3)),
        'BT /F3 11 Tf 72 680 Td (To test this, we introduce) Tj ET', '0.2 0.3 0.6 rg 246 678 m 252 678 l 252 688 l 246 688 l f', 'BT /F3 11 Tf 255 680 Td (Bench, a set of faulty models.) Tj ET',
        para(72, 640, prose(4, 1))].join('\n') }]);
      const e = await convert(doc), p = e.pages[0], c = integrity(doc, e.epub, e.report);
      t.ok(/introduce\s*<img [^>]*class="m"[^>]*\/>\s*Bench/.test(p) && c.inkLost === 0, `an icon between two words is a small picture between them (${c.inkLost} drawings lost: ${lostOf(c)}; ${(/introduce[^]{0,160}/.exec(p) || [''])[0]})`);
    }
    // (6) never over running text: a figure with a list item 8 pt under it, a bullet drawn before its text — the bullet is the item's
    // (a small picture at its start), the item stays text
    {
      const doc = mk([{ content: [para(72, 740, prose(2)), '0.6 w 0 G 100 520 400 180 re S', curve(100, 520, 400, 180),
        `0 g 80 503 4 4 re f BT /F1 11 Tf 92 502 Td (${'The item under the figure says enough to be a line of running text.'}) Tj ET`, para(72, 470, prose(4, 2))].join('\n') }]);
      const e = await convert(doc), x = e.plain(e.pages[0]), c = integrity(doc, e.epub, e.report);
      t.ok(/The item under the figure says enough/.test(x) && c.inkLost === 0 && (e.report[0].regions || []).some((g) => g[0] === 'mark'),
        `a bullet 8 pt under a figure is its item's, the item stays text (${c.inkLost} drawings lost: ${lostOf(c)})`);
    }
    // (7) a Feynman diagram drawn as the left side of an equation — its wavy line with the dots and boxes on it one piece, its momenta
    // "q" over arrows — touching the "=" after it: a figure of its own, not "the formula's ink" (arXiv 2612.02695, (88): it was in no
    // picture)
    {
      const cm = (d) => ({ F6: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'CMMI10', Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 126, Widths: Array(95).fill(600),
        FontDescriptor: d.addObject({ Type: 'FontDescriptor', FontName: 'CMMI10', Flags: 4, FontBBox: [0, -250, 1000, 750], ItalicAngle: 0, Ascent: 750, Descent: -250, CapHeight: 683, StemV: 72 }) }) });
      const wave = `0 G 0.8 w 150 600 m ${Array.from({ length: 18 }, (_, k) => `${150 + 5 * (k + 1)} ${k % 2 ? 600 : 603} l`).join(' ')} S`;
      const dots = '0 g 148 598 4 4 re f 238 598 4 4 re f 178 599 4 4 re f 208 599 4 4 re f';
      const arrows = [160, 190, 220].map((x) => `0 G 0.6 w ${x} 606 m ${x + 10} 606 l S 0 g ${x + 10} 604.5 m ${x + 13} 606 l ${x + 10} 607.5 l f`).join(' ');
      const doc = mk([{ fonts: cm, content: [para(72, 740, prose(4)), wave, dots, arrows, '0 g BT /F6 10 Tf 163 611 Td (q) Tj 30 0 Td (q) Tj 30 0 Td (q) Tj ET',
        'BT /F6 10 Tf 243 598 Td (= iA = c k q,) Tj ET', 'BT /F1 10 Tf 520 598 Td (\\(88\\)) Tj ET', para(72, 560, prose(4, 1))].join('\n') }]);
      for (const formulas of ['pictures', 'text']) {
        const e = await convert(doc, { formulas }), c = integrity(doc, e.epub, e.report), fig = (e.report[0].regions || []).filter((g) => g[0] === 'fig');
        t.ok(c.inkLost === 0 && c.lost === 0 && fig.some((g) => g[1] <= 149 && g[3] >= 241 && g[3] < 260), `a Feynman diagram as the left side of an equation is a figure of its own (${formulas}: ${JSON.stringify(fig.map((g) => g.slice(1, 5).map(Math.round)))}; ${c.inkLost} drawings lost: ${lostOf(c)})`);
      }
    }
    // (8) a legend over a plot, its markers centred in handles two ems long as matplotlib draws them: each square 10 pt from its 7-pt
    // label ("seven", p. 26: the square was no legend entry, and in no picture)
    {
      const doc = mk([{ content: [para(72, 740, prose(2)), '0.6 w 0 G 100 450 400 180 re S', curve(100, 450, 400, 180),
        ...[[130, 'MPS, N = 10'], [300, 'Pauli, N = 10']].map(([x, l]) => `0.2 0.5 0.4 rg ${x} 653 5.4 5.4 re f 0 g BT /F1 7 Tf ${x + 15.4} 654 Td (${l}) Tj ET`),
        para(72, 420, ['FIG. 4. Excess flux after the ramp for the two methods, against the time of the ramp.'], 'F1', 9), para(72, 380, prose(4, 2))].join('\n') }]);
      const e = await convert(doc), x = e.plain(e.pages[0]), c = integrity(doc, e.epub, e.report);
      t.ok(c.inkLost === 0 && c.lost === 0 && !/Pauli, N = 10/.test(x), `a legend's markers centred in handles two ems long are the plot's (${c.inkLost} drawings lost: ${lostOf(c)}; ${x.slice(0, 160)})`);
    }
    // (9) a drawing just over a ruled region's top rule — a plot read as a table, the top of its axis with the first point on it over
    // the grid ("seven", p. 18) —: the region's; (10) but a short item under a table, its bullet drawn, stays the page's
    {
      const rowsD = [['Phase', 'a', 'c', 'Reference'], ['TcB2', '2.917', '3.325', 'This work'], ['Tc2B', '5.451', '4.585', 'Tao et al.'], ['Tc3B', '2.737', '6.543', 'This work']], xsD = [80, 180, 260, 340];
      const table = ['0 g 72 700 360 0.8 re f', ...rowsD.map((r, i) => r.map((c, j) => `BT /F1 10 Tf ${xsD[j]} ${686 - i * 16 - (i ? 6 : 0)} Td (${c}) Tj ET`).join('\n')), '0 g 72 676 360 0.5 re f', '0 g 72 620 360 0.8 re f'];
      const doc = mk([{ content: [para(72, 760, prose(2)), para(72, 724, ['Table 1. Values compared with the literature.']), ...table,
        '0.6 0.2 0.6 rg 100 703 4 4 re f 0 G 0.8 w 102 707 m 102 711 l S', '0 g 80 606 4 4 re f BT /F1 11 Tf 92 605 Td (Cats) Tj ET', para(72, 570, prose(4, 1))].join('\n') }]);
      const e = await convert(doc), p = e.pages[0], c = integrity(doc, e.epub, e.report), reg = (e.report[0].regions || []).find((g) => g[0] === 'table');
      t.ok(e.report[0].tables === 1 && !!reg && reg[2] <= 792 - 711 + 0.5 && c.inkLost === 0 && c.lost === 0, `a drawing just over a ruled region's top rule is the region's (from ${reg?.[2]?.toFixed?.(1)}; ${c.inkLost} drawings lost: ${lostOf(c)})`);
      t.ok(/<img [^>]*class="m"[^>]*\/>\s*Cats/.test(p) && !!reg && reg[4] < 792 - 606, `… a short item under a table, its bullet drawn, stays the page's (${(/[^>]{0,60}Cats[^<]{0,20}/.exec(p) || [''])[0]}; region to ${reg?.[4]?.toFixed?.(1)})`);
    }
    // (11) a column of short labels 8 pt beside a plot — its values and their differences, one a row, and a heading over them — is the
    // plot's: further off than a label, and not an axis's ticks (arXiv 2612.03368, p. 5 — they were read as text after the chart once a
    // drawing over its top was found and the plot's picture grew: in the committed code they had been taken in by luck)
    {
      const vals = ['1.65', '1.74 +5.1%', '1.52', '1.56 +2.6%', '1.58 +3.8%', '1.75 +15%', '1.43', '1.45 +1.6%'];
      const doc = mk([{ content: [para(72, 740, prose(3)), '0.6 w 0 G 100 500 200 190 re S', curve(100, 500, 200, 190),
        '0 g BT /F1 7 Tf 308.5 694 Td (mean vs. base) Tj ET', ...vals.map((v, k) => `BT /F1 7 Tf 308.5 ${680 - 22 * k} Td (${v}) Tj ET`),
        para(72, 460, ['Figure 3. Mean tokens per word by vocabulary size; the values and their differences beside the bars.'], 'F1', 9), para(72, 420, prose(4, 1))].join('\n') }]);
      const e = await convert(doc), x = e.plain(e.pages[0]), c = integrity(doc, e.epub, e.report), fig = (e.report[0].regions || []).filter((g) => g[0] === 'fig');
      t.ok(!/\+5\.1%|1\.45|mean vs\. base/.test(x) && fig.some((g) => g[3] >= 340) && c.lost === 0 && c.inkLost === 0,
        `a column of short labels 8 pt beside a plot is the plot's, with the heading over it (${JSON.stringify(fig.map((g) => g.slice(1, 5).map(Math.round)))}; ${x.slice(0, 200)})`);
    }
    // (12) panels of one figure side by side, nothing between them but the right one's labels, which bring it to 8 pt of the left one:
    // one picture (arXiv 2612.02128, p. 21 — a heatmap 6.3 pt from a scatter plot with its axis's labels were two pictures, and five
    // with the drawings found that had been lost, their labels text between them; the committed code had joined them by luck, an
    // axis's numbers taken by both)
    {
      const labs = ['Sorghum', 'Rice C', 'Oats', 'Millet E'], w7 = (t) => wdH(t) * 0.7;
      const doc = mk([{ content: [para(72, 740, prose(3)), '0.6 w 0 G 100 500 160 160 re S', curve(100, 500, 160, 160), '300 500 160 160 re S', curve(300, 500, 160, 160),
        // (right-aligned 3 pt from the right plot, the longest 8 pt from the left one; their left edges apart: no column of the left one's)
        ...labs.map((t, k) => `0 g BT /F1 7 Tf ${(297 - w7(t)).toFixed(2)} ${640 - 36 * k} Td (${t}) Tj ET`),
        para(72, 470, ['Figure 1. Left: the yields of four fields. Right: the observations used, the area and the aspect ratio.'], 'F1', 9), para(72, 430, prose(4, 1))].join('\n') }]);
      const e = await convert(doc), fig = (e.report[0].regions || []).filter((g) => g[0] === 'fig'), x = e.plain(e.pages[0]);
      t.ok(fig.length === 1 && fig[0][1] <= 101 && fig[0][3] >= 459 && !/part \d/.test(e.pages[0]) && !/Sorghum|Millet/.test(x), `panels side by side, the right one's labels bringing it to 8 pt of the left, are one picture (${JSON.stringify(fig.map((g) => g.slice(1, 5).map(Math.round)))})`);
    }
    // (13) small drawings of a like size in a row, 15 pt apart, nothing written between them — the spins of a magnetic structure drawn
    // one by one, each too small for a figure and on no line (arXiv 2612.01564, pp. 21 – 28: 64 drawings in no picture) —: one
    // picture; but a row of small drawings with words between them stays in its line
    {
      const spin = (x, y, up) => `0.1 0.5 0.5 rg ${x + 4.7} ${y + 7.6} m ${x + 9.4} ${y + 7.6} ${x + 9.4} ${y + 3} ${x + 4.7} ${y + 3} c ${x} ${y + 3} ${x} ${y + 7.6} ${x + 4.7} ${y + 7.6} c f 0 G 0.8 w ${x + 4.7} ${y + (up ? 0 : 15.3)} m ${x + 4.7} ${y + (up ? 15.3 : 0)} l S`;
      const doc = mk([{ content: [para(72, 740, prose(3)), ...[0, 1, 2, 3].map((k) => spin(110 + 24 * k, 560, k % 2)), ...[0, 1, 2, 3].map((k) => spin(260 + 24 * k, 560, k < 2)),
        para(72, 520, ['Supplementary Fig. 1. Collinear orders compared in supercells, drawn on the metal positions (spins as spin tops).'], 'F1', 9), para(72, 480, prose(4, 1))].join('\n') }]);
      const e = await convert(doc), c = integrity(doc, e.epub, e.report), fig = (e.report[0].regions || []).filter((g) => g[0] === 'fig');
      t.ok(c.inkLost === 0 && fig.some((g) => g[1] <= 111 && g[3] >= 177), `small drawings of a like size in a row are a picture (${JSON.stringify(fig.map((g) => g.slice(1, 5).map(Math.round)))}; ${c.inkLost} drawings lost: ${lostOf(c)})`);
      // (the counter-case: three icons between the words of a sentence, a row of like drawings with words between them)
      const tri = (x, y) => `0.2 0.2 0.6 rg ${x} ${y - 1} m ${x + 6} ${y + 3} l ${x} ${y + 7} l f`, w11 = (t) => wdH(t) * 1.1;
      const parts = ['Press ', ' to start the run, ', ' to pause it and ', ' to go on with it from where it stopped, as on any player.'];
      let xx = 72; const ops = [];
      parts.forEach((t, k) => { ops.push(`0 g BT /F1 11 Tf ${xx.toFixed(2)} 600 Td (${t}) Tj ET`); xx += w11(t); if (k < 3) { ops.push(tri(xx + 1, 600)); xx += 8; } });
      const doc2 = mk([{ content: [para(72, 740, prose(3)), ...ops, para(72, 560, prose(4, 1))].join('\n') }]);
      const e2 = await convert(doc2), c2 = integrity(doc2, e2.epub, e2.report), fig2 = (e2.report[0].regions || []).filter((g) => g[0] === 'fig');
      t.ok(c2.inkLost === 0 && !fig2.length && (e2.pages[0].match(/class="m"/g) || []).length === 3, `… but icons between the words of a sentence stay in it, each a small picture (${fig2.length} figures, ${(e2.pages[0].match(/class="m"/g) || []).length} marks, ${c2.inkLost} lost)`);
      // (and five stars side by side in a sentence, nothing written between them)
      const star = (x, y) => `0.8 0.6 0.1 rg ${x + 4} ${y + 8} m ${x + 5} ${y + 5} l ${x + 8} ${y + 5} l ${x + 5.5} ${y + 3} l ${x + 6.5} ${y} l ${x + 4} ${y + 2} l ${x + 1.5} ${y} l ${x + 2.5} ${y + 3} l ${x} ${y + 5} l ${x + 3} ${y + 5} l f`;
      const lead = 'The reviewers gave the new edition ', tail = ' in the survey of the libraries that use it.';
      const doc3 = mk([{ content: [para(72, 740, prose(3)), `0 g BT /F1 11 Tf 72 600 Td (${lead}) Tj ET`, ...[0, 1, 2, 3, 4].map((k) => star(72 + w11(lead) + 1 + 9.5 * k, 600)),
        `0 g BT /F1 11 Tf ${(72 + w11(lead) + 49).toFixed(2)} 600 Td (${tail}) Tj ET`, para(72, 560, prose(4, 1))].join('\n') }]);
      const e3 = await convert(doc3), c3 = integrity(doc3, e3.epub, e3.report), fig3 = (e3.report[0].regions || []).filter((g) => g[0] === 'fig');
      t.ok(c3.inkLost === 0 && !fig3.length && (e3.pages[0].match(/class="m"/g) || []).length >= 1 && /edition <img[^>]*class="m"/.test(e3.pages[0]), `… and stars side by side in a sentence stay in it (${fig3.length} figures, ${(e3.pages[0].match(/class="m"/g) || []).length} marks, ${c3.inkLost} lost)`);
    }
  }

  // the PDF's links to web addresses are links in the book, round the words they stand on (the owner, 3 Dec 2026: "don't leave out
  // any material from the pdf.. I want, citations , footnotes, everything!!!" — they were dropped): an address LaTeX broke over two
  // lines (a link on each line) is one link, a linked word links, an e-mail address links, a link to a file or a script is none
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    const L1 = 'The data and the code of this paper are kept at https://example.org/', L2 = 'data/2026/run-7/ for anyone who wants them, and the scripts on GitHub too.';
    const L3 = 'Questions go to authors@example.org, and the old notes stay in the file notes.pdf on our disk.';
    const doc = mk([{ content: [para(72, 740, [L1, L2, L3]), para(72, 690, ['A second paragraph follows the first, with no link in it at all, as plain text.']),
      'BT /F1 20 Tf 0 1 -1 0 30 220 Tm (arXiv:2611.00001v1 [hep-ph] 25 Nov 2026) Tj ET'].join('\n') }], (d) => {
      const pg = d.loadPage(0), w = (t) => wdH(t) * 1.1;
      const y = (base) => [792 - base - 9, 792 - base + 3];
      const link = (x0, base, t, uri) => { const [a, b] = y(base); pg.createLink([x0, a, x0 + w(t), b], uri); };
      link(72 + w('The data and the code of this paper are kept at '), 740, 'https://example.org/', 'https://example.org/data/2026/run-7/');
      link(72, 726, 'data/2026/run-7/', 'https://example.org/data/2026/run-7/');
      link(72 + w('data/2026/run-7/ for anyone who wants them, and the scripts on '), 726, 'GitHub', 'https://github.com/example/run-7');
      link(72 + w('Questions go to '), 712, 'authors@example.org', 'mailto:authors@example.org');
      link(72 + w('Questions go to authors@example.org, and the old notes stay in the file '), 712, 'notes.pdf', 'file:///home/me/notes.pdf');
      // (arXiv's stamp up the margin: its link's rectangle beside MuPDF's boxes of the turned glyphs, as arXiv sets it)
      const sl = wdH('arXiv:2611.00001v1 [hep-ph] 25 Nov 2026') * 2;
      pg.createLink([8, 792 - 220 - sl - 3, 22, 792 - 220 + 3], 'https://arxiv.org/abs/2611.00001v1');
    });
    const e = await convert(doc), p = e.pages[0], c = integrity(doc, e.epub, e.report);
    const as = [...p.replace(/<p class="margin">[^\n]*/, '').matchAll(/<a class="url" href="([^"]*)">([^<]*)<\/a>/g)].map((x) => [x[1], x[2]]);
    t.eq(as, [['https://example.org/data/2026/run-7/', 'https://example.org/data/2026/run-7/'], ['https://github.com/example/run-7', 'GitHub'], ['mailto:authors@example.org', 'authors@example.org']],
      'the PDF\'s web links are links round their words: an address broken over two lines one link, a linked word, an e-mail address — not a link to a file');
    t.ok(c.lost === 0 && /in the file notes\.pdf on our disk/.test(e.plain(p)), `… nothing lost, the file's name stays text (lost ${c.lost})`);
    t.ok(/<p class="margin"><a class="url" href="https:\/\/arxiv\.org\/abs\/2611\.00001v1">arXiv:2611\.00001v1 \[hep-ph\] 25 Nov 2026<\/a><\/p>/.test(p), `… and arXiv's stamp up the margin links to the paper's page (${(/<p class="margin">[^\n]*/.exec(p) || [''])[0]})`);
    check(e, 'web links');
  }

  // web links over citations: a link to a DOI over a bracketed citation "[1]", over a whole reference entry with its label, over
  // each raised number of a paper that cites as Nature does — never one link inside another (XHTML forbids it: epubcheck's error)
  {
    const nested = (h) => { const st = []; let bad = 0; for (const x of h.matchAll(/<a\b[^>]*>|<\/a>/g)) { if (x[0] === '</a>') st.pop(); else { if (st.length) bad++; st.push(1); } } return bad; };
    const w = (t, z = 11) => wdH(t) * z / 10;
    // (1) brackets
    {
      const A = 'Results of the old survey [1] agree with the new one [2] in every way that we checked.';
      const doc = mk([{ content: [`BT /F2 13 Tf 72 760 Td (Results) Tj ET`, para(72, 740, [A, 'The rest of this paragraph goes on for a few more lines of plain text, so that', 'the page has a body of text in its own size, as every paper has, and the list', 'of references after it is set smaller than the text, as journals set them.']),
        `BT /F2 13 Tf 72 670 Td (References) Tj ET`,
        para(72, 650, ['[1] A. Author, B. Writer, J. Phys. 11, 100 (2011).', '[2] C. Third, D. Fourth, J. Phys. 12, 200 (2012).'], 'F1', 9, 12)].join('\n') }], (d) => {
        const pg = d.loadPage(0), y = (base, z = 11) => [792 - base - 0.8 * z, 792 - base + 0.25 * z];
        const link = (x0, base, t, uri, z = 11) => { const [a, b] = y(base, z); pg.createLink([x0, a, x0 + w(t, z), b], uri); };
        link(72 + w('Results of the old survey '), 740, '[1]', 'https://doi.org/10.1000/one');
        link(72 + w('Results of the old '), 740, 'survey', 'https://example.org/survey');
        link(72, 650, '[1] A. Author, B. Writer, J. Phys. 11, 100 (2011).', 'https://doi.org/10.1000/one', 9);
      });
      for (const formulas of ['text', 'pictures']) {
        const e = await convert(doc, { formulas }), p = e.pages[0];
        const refs = [...p.matchAll(/<a epub:type="noteref" href="[^"]*#ref-(\d+)"/g)].map((x) => +x[1]);
        t.ok(nested(p) === 0 && refs.join() === '1,2' && /<a class="url" href="https:\/\/example\.org\/survey">survey<\/a>/.test(p), `web links over a bracketed citation and a reference entry: no link inside another, the citations linked to their entries, "survey" a web link (${formulas}; nested ${nested(p)}, refs ${refs})`);
        check(e, `web links over citations (${formulas})`);
      }
    }
  }

  // raised citations where the PDF links none of them — Nature's and the ACS's style without hyperref (arXiv 2612.02191: none of its 32
  // was linked; the owner, 3 Dec 2026: "I want, citations , footnotes, everything!!!"): each raised number linked to its entry of the
  // numbered list, a range's dash set in another font too ("¹⁻³" was a formula's picture), one a word processor wrapped to the next
  // line's start (it was the line above's lowered mark); a power of a unit or a letter (m², R²) is no citation
  {
    const sup = (x, y, t) => `BT /F1 7 Tf ${x} ${y + 4} Td (${t}) Tj ET`;
    const tt = (x, y, t, f = 'F1', z = 11) => `BT /${f} ${z} Tf ${x} ${y} Td (${t}) Tj ET`;
    const w11 = (t) => wdH(t) * 1.1, w7 = (t) => wdH(t) * 0.7;
    const parts = [];
    // a line of text and its raised marks, left to right: [text | [raised] | [raised, font]]
    // (an en dash of Times: WinAnsi's 0x96, as wide as Helvetica's; the paragraph's lines justified to W by their word spaces, as a
    // journal sets them — a line that stops short of the column's edge after a full stop ends a paragraph)
    const line = (y, bits, W = 0) => {
      let nat = 0, sp = 0;
      for (const b of bits) if (typeof b === 'string') { nat += w11(b); sp += (b.match(/ /g) || []).length; } else nat += w7(b[1] ? '–' : b[0]);
      const tw = W ? (W - nat) / sp : 0;
      let x = 72;
      for (const b of bits) {
        if (typeof b === 'string') { parts.push(`BT /F1 11 Tf ${tw.toFixed(3)} Tw ${x.toFixed(2)} ${y} Td (${b}) Tj ET`); x += w11(b) + tw * (b.match(/ /g) || []).length; }
        else { parts.push(b[1] ? `BT /${b[1]} 7 Tf ${x.toFixed(2)} ${y + 4} Td (\\226) Tj ET` : sup(x.toFixed(2), y, b[0])); x += w7(b[1] ? '–' : b[0]); }
      }
    };
    parts.push(tt(72, 740, 'Results', 'F2', 13));
    line(712, ['The first effect was seen long ago in the old rooms.', ['1'], ' It was measured', ['2,3'], ' and the field grew.', ['4'], ['–', 'F3'], ['6']], 452);
    line(698, ['Rooms of 4 m', ['2'], ' and an R', ['2'], ' of 0.9 were reported by both of the groups that tried.', ['7'], ' Again,'], 452);
    line(684, ['the line ends here at the right edge of the column with the measurements.'], 452);
    line(670, [['8'], ['–', 'F3'], ['9'], ' The next sentence goes on without a citation in it, and ends.']);
    parts.push(tt(72, 630, 'References', 'F2', 13));
    for (let k = 1; k <= 9; k++) parts.push(tt(72, 630 - 16 * k, `${k}. A. Author${k}, B. Writer, J. Phys. ${10 + k}, ${100 * k} (20${10 + k}).`, 'F1', 9));
    const doc = mk([{ fonts: (d) => ({ F3: d.addSimpleFont(new m.Font('Times-Roman')) }), content: parts.join('\n') }]);
    for (const formulas of ['text', 'pictures']) {
      const e = await convert(doc, { formulas }), p = e.pages[0];
      const refs = [...p.matchAll(/<a epub:type="noteref" href="[^"]*#ref-(\d+)"[^>]*>(\d+)<\/a>/g)].map((x) => x[1] === x[2] ? +x[1] : -1);
      t.eq(refs, [1, 2, 3, 4, 6, 7, 8, 9], `raised citations without the PDF's links are linked to their entries — a range's dash in another font, one wrapped to the next line (${formulas})`);
      t.ok(/4 m<sup>2<\/sup>/.test(p) && /an R<sup>2<\/sup>/.test(p) && /measurements\. <sup><a [^>]*>8<\/a>–<a [^>]*>9<\/a><\/sup> The next/.test(p), `… the powers m² and R² stay as they are, the wrapped citation raised at its place (${(/Rooms[^]{0,200}/.exec(p) || [''])[0]} | ${(/measurements\.[^]{0,160}/.exec(p) || [''])[0]})`);
    }
  }

  // a plot with its labels turned 90° under it (as matplotlib draws a heatmap's), a colour bar beside it with its numbers, the axes'
  // titles — one turned up its side — and arXiv's stamp up the margin: the plot, its labels, its bar and its titles are one figure,
  // the stamp a note at the end of the page (arXiv 2612.02276, p. 17: the labels, their boxes side by side, were joined into one line
  // across the plot and drawn as a formula under it; the bar was a figure of its own, its numbers a part of the page beside it)
  {
    const { integrity, pdfPageWords } = await import('../lib/epubwords.mjs');
    // (30 columns of 8 pt, as the paper's 41 of 4.4 pt: the labels joined were a line too long and too wide for a figure's label)
    const cells = [];
    for (let i = 0; i < 30; i++) for (let j = 0; j < 4; j++) cells.push(`${(0.2 + 0.07 * ((i + j) % 9)).toFixed(2)} g ${150 + 8 * i} ${520 + 20 * j} 8 20 re f`);
    const labs = Array.from({ length: 30 }, (_, i) => `d${i} (${10 + i})`), low = Math.min(...labs.map((l) => 517 - 0.45 * wdH(l)));
    // (each label ends 3 pt under the plot, its baseline up the page: Tm 0 1 −1 0)
    const turnedLabels = labs.map((l, i) => `BT /F1 4.5 Tf 0 1 -1 0 ${(155.2 + 8 * i).toFixed(1)} ${(517 - 0.45 * wdH(l)).toFixed(2)} Tm (${pdfStr(l)}) Tj ET`);
    // (the bar a picture, as matplotlib draws a colour bar: 6 × 80 pt, 15 pt right of the plot)
    const barImg = (d) => { const px = new m.Pixmap(m.ColorSpace.DeviceRGB, [0, 0, 1, 64], false), b = px.getPixels(); for (let i = 0; i < 64; i++) { b[3 * i] = 40 + 3 * i; b[3 * i + 1] = 200 - 2 * i; b[3 * i + 2] = 90; } return { XObject: { B: d.addImage(new m.Image(px)) } }; };
    const bar = ['q 6 0 0 80 405 520 cm /B Do Q'];
    const ticks = ['0.5', '0.7', '0.9'].map((v, k) => `BT /F1 5 Tf 414 ${519 + 40 * k} Td (${v}) Tj ET`);
    const plotDoc = mk([{ res: barImg, content: [para(72, 740, filler(3)), ...cells, '0 g', ...turnedLabels, ...bar, '0 g', ...ticks,
      'BT /F1 6 Tf 0 1 -1 0 144 545 Tm (Accuracy) Tj ET', `BT /F1 6 Tf 255 ${(low - 7).toFixed(2)} Td (Datasets) Tj ET`,
      para(72, 440, ['Figure 1: Scores of the eight methods on each dataset.']), para(72, 410, filler(3)),
      'BT /F1 14 Tf 0 1 -1 0 40 260 Tm (arXiv:2612.00001v1 [cs.LG] 1 Dec 2026) Tj ET'].join('\n') }]);
    const pl = await convert(plotDoc), rep = pl.report[0], figR = (rep.regions || []).filter((x) => x[0] === 'fig'), text = pl.plain(pl.pages[0]);
    t.ok(rep.figures === 1 && figR.length === 1 && figR[0][1] <= 141 && figR[0][3] >= 420 && figR[0][2] <= 192.5 && figR[0][4] >= 792 - low + 7, `a plot with its labels turned 90°, a colour bar and its numbers, its axes' titles: one figure holding them all (${JSON.stringify(figR.map((x) => x.slice(0, 5).map((v) => (typeof v === 'number' ? +v.toFixed(1) : v))))})`);
    t.ok(!/\bd\d+\b|Datasets|Accuracy|0\.[579]/.test(text) && /Figure 1: Scores of the eight methods on each dataset\./.test(text), `the labels, the bar's numbers and the titles are in its picture, the caption is text (${text.slice(0, 200)})`);
    t.ok(/<p class="margin">arXiv:2612\.00001v1 \[cs\.LG\] 1 Dec 2026<\/p>/.test(pl.pages[0]) && (pl.pages[0].match(/class="margin"/g) || []).length === 1, 'the stamp up the margin stays a note at the end of the page, the only one');
    const c = integrity(plotDoc, pl.epub, pl.report);
    t.ok(c.lost === 0 && c.sentenceInPicture === 0, `and the check finds nothing lost and no word of another line in a formula (${c.lost} lost, ${c.sentenceInPicture} in pictures)`);
    // the check reads a turned line as its words, whole (each letter was "a word", and no rule looked at them): a label taken into
    // a formula's picture is a word of another line in it
    const pw = pdfPageWords(plotDoc.loadPage(0), 2);
    t.ok(labs.every((l) => pw.some((w) => w.turned && w.t === l.split(' ')[0])) && pw.some((w) => w.turned && w.t === 'accuracy'), `the check reads turned words whole (${pw.filter((w) => w.turned).map((w) => w.t).slice(0, 12).join(' ')})`);
    // labels set at 45° under a plot, each glyph drawn on its own (MATLAB's way: MuPDF gives each glyph a line of its own), on a page
    // of plots whose only other text is its 8-pt caption, in a document set in 10 pt (arXiv 2612.02349, p. 15): each label is one
    // line — not a note a letter at the page's end — and, no larger than the document's text, the plot's
    const hv = new m.Font('Helvetica'), adv = (ch, z) => hv.advanceGlyph(hv.encodeCharacter(ch.charCodeAt(0)), 0) * z, c45 = Math.SQRT1_2;
    const plot45 = ['0.5 w 100 500 300 150 re S'];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) plot45.push(`${130 + 45 * i} ${520 + 35 * j} 4 4 re f`);
    const labs45 = ['N4SID', 'DMD', 'pLSCF', 'RFP', 'iLF', 'C-iLF'];
    for (const [i, l] of labs45.entries()) {
      const len = [...l].reduce((a, ch) => a + adv(ch, 9.87), 0);
      let x = 132 + 45 * i - len * c45, y = 492 - len * c45;
      for (const ch of l) { plot45.push(`BT /F1 9.87 Tf ${c45.toFixed(4)} ${c45.toFixed(4)} ${(-c45).toFixed(4)} ${c45.toFixed(4)} ${x.toFixed(2)} ${y.toFixed(2)} Tm (${ch}) Tj ET`); x += adv(ch, 9.87) * c45; y += adv(ch, 9.87) * c45; }
    }
    plot45.push(para(100, 400, ['Figure 1: Natural frequencies identified by six methods.'], 'F1', 8));
    const doc45 = mk([{ content: [para(72, 720, filler(30, 10), 'F1', 10, 13)].join('\n') }, { content: plot45.join('\n') }]);
    const e45 = await convert(doc45), p45 = e45.pages[1], fig45 = (e45.report[1].regions || []).filter((x) => x[0] === 'fig');
    t.ok(!/class="margin"/.test(p45) && fig45.length === 1 && fig45[0][2] <= 792 - 650 + 2 && fig45[0][4] >= 320 && /Figure 1: Natural frequencies identified by six methods\./.test(e45.plain(p45)),
      `labels at 45°, a glyph a line, under a plot on a page whose only text is its caption: the plot's, in its picture (${JSON.stringify(fig45.map((x) => x.slice(1, 5).map((v) => +v.toFixed(1))))} ${(p45.match(/class="margin">[^<]*/g) || []).slice(0, 3)})`);
    const c45c = integrity(doc45, e45.epub, e45.report);
    t.ok(c45c.lost === 0, `… and the check finds every label (${c45c.lost} lost)`);
    // (the page alone — no text of the document's to measure against: the labels larger than its caption are notes, each whole)
    const e45b = await convert(doc45, { pages: [1] }), notes45 = (e45b.pages[0].match(/<p class="margin">([^<]*)<\/p>/g) || []).map((x) => x.replace(/<[^>]+>/g, ''));
    t.eq(notes45, labs45, '… a page of plots converted alone: each label a note, whole (not a letter a note)');
    // two columns: a plot each above them, a caption across the page; under it a ruled table in the left column, and in the right
    // two panels stacked, each with its axis's title turned 90° (arXiv 2612.02260, p. 5; 2612.03491, p. 8; 2612.01107, p. 8)
    {
      const wz = (l, z) => (wdH(l) * z) / 10, txt = (x, y, s, z = 10) => `BT /F1 ${z} Tf ${x} ${y} Td (${pdfStr(s)}) Tj ET`;
      const full = (x, y, s, w, z = 10) => `BT /F1 ${z} Tf ${((w - wz(s, z)) / (s.match(/ /g) || []).length).toFixed(3)} Tw ${x} ${y} Td (${pdfStr(s)}) Tj ET`;
      const up = (x, y, s, len) => `BT /F1 ${(len / wz(s, 1)).toFixed(3)} Tf 0 1 -1 0 ${x} ${y} Tm (${pdfStr(s)}) Tj ET`;   // a title of that length, reading up
      const prose = 'The ranking of the combined model improves on the seasonal baseline in two of four homes, while the isolation forest reaches a higher recall at the cost of many more false alarms per appliance-day; weighting the six portfolios changes which method looks best, and the equal review budgets show how many readings each method asks a person to look at before a fault is found in the meter data of the held-out homes.';
      const wrap = (text, w, z) => { const out = []; let cur = ''; for (const x of text.split(' ')) { const nx = cur ? `${cur} ${x}` : x; if (wz(nx, z) > w && cur) { out.push(cur); cur = x; } else cur = nx; } if (cur) out.push(cur); return out; };
      const column = (x, y, first, last) => { const ls = wrap(`${first} ${prose} ${prose} ${last}`, 251, 10); return ls.map((l, k) => (k < ls.length - 1 ? full(x, y - 12 * k, l, 251) : txt(x, y - 12 * k, l))); };
      const caption = (x, y, ls) => ls.map((l, k) => (k < ls.length - 1 ? full(x, y - 9 * k, l, x < 100 && ls.length === 3 ? 514 : 251, 7.5) : txt(x, y - 9 * k, l, 7.5)));
      const marks = (x, y) => `0.3 g ${x} ${y} 20 30 re f ${x + 50} ${y} 20 45 re f ${x + 100} ${y} 20 20 re f 0 g`;
      const c = [
        // (the left plot reaches its column's edge; the right plot's title stands just right of the gutter, 9 pt from the left plot)
        txt(132, 727, '(a) Ranking across buildings', 9), txt(383, 727, '(b) Equal day-end review budgets', 9),
        '0.6 w 75 577 225 126 re S', marks(90, 600), up(63, 595, 'Pointwise average precision', wdH('Pointwise average precision')),
        '0.6 w 330 577 229 126 re S', marks(350, 600), up(320, 610, 'Pointwise recall', wdH('Pointwise recall')),
        txt(144, 563, 'Building partition (seed)', 9), txt(373, 563, 'Reviewed readings / observed meter-day', 9),
        ...caption(49, 509, ['Fig. 4. Ranking and workload diagnostics. (a) Pointwise AP on each building partition, with the seed of every partition marked on', 'each partition. The horizontal axis reports realized review rates after day-end review of the alarms raised by the models and by the', 'current-hour threshold alarms. B: seasonal baseline; N: neighborhood; W: Haar.']),
        // (the table reaches its column's edge too, 13 pt from the upper panel's title)
        '0 g 72 440 228 0.8 re f 72 420 228 0.5 re f 72 364 228 0.8 re f',
        ...[['Label', 'Normal', 'Anomaly'], ['Normal', '5,021', '98'], ['Anomaly', '64', '311'], ['Total', '5,085', '409']].flatMap((row, k) => row.map((cell, j) => txt(80 + 70 * j, k ? 406 - 16 * (k - 1) : 426, cell, 8))),
        ...caption(49, 344, ['Fig. 5. Standard binary confusion matrices at validation-normal 99th-', 'percentile thresholds. Rows are true labels and columns are predictions;', 'the cells report true-negative, false-positive, false-negative and true-', 'positive counts with row-normalized percentages for each partition.']),
        ...column(49, 270, 'Leftstart', 'Leftend.'),
        txt(400, 455, 'Baseline Combined Isolation Forest', 7), txt(401, 444, '(a) Ranking on unseen homes', 7.5),
        '0.6 w 356 376 203 60 re S', marks(380, 380), txt(334, 430, '0.100', 7), txt(334, 389, '0.025', 7), txt(349, 375.5, '0', 7),
        up(318, 375.1, 'Average precision', 61.4),
        // (the lower panel's subtitle 3 pt under the upper panel's tick, 10 pt over the lower panel; the lower panel's title from 4 pt under
        // the upper panel's corner down beside its own panel, 7 pt off)
        txt(398, 366.5, '(b) Transferred alarm workload', 7.2),
        '0.6 w 356 298 204 56 re S', marks(380, 300), txt(341.3, 311, '0.5', 7), txt(348.3, 299.5, '0', 7), txt(371.4, 288, '1', 7), txt(432.5, 275.5, 'Held-out home', 7),
        up(332.5, 293.8, 'FP / appliance-day', 63.7),
        ...caption(312, 249, ['Fig. 6. Independent replication with fixed settings. (a) Pointwise AP', 'for homes with annotated test anomalies; homes 4 and 5 have none. (b)', 'False-positive readings per scored appliance-day at validation-normal', 'thresholds, with the models sharing their source homes across folds.']),
        ...column(312, 180, 'Rightstart', 'Rightend.').slice(0, 9),
      ];
      const pdoc = mk([{ content: c.join('\n') }]), pe = await convert(pdoc), pr = (pe.report[0].regions || []).filter((x) => x[0] === 'fig' || x[0] === 'table');
      const at = (k, y0, y1) => pr.filter((x) => x[0] === k && x[2] >= y0 && x[2] < y1), plots = at('fig', 0, 300), panels = at('fig', 300, 600), tbls = at('table', 300, 450);
      const show = JSON.stringify(pr.map((x) => [x[0], ...x.slice(1, 5).map((v) => +v.toFixed(1))]));
      t.ok(plots.length === 2 && plots[0][3] <= 304 && plots[1][1] <= 310, `two plots: the right one's title just right of the gutter is its own, not the left plot's, which then reached across the gutter (${show})`);
      t.ok(tbls.length === 1 && tbls[0][3] <= 302, `the table keeps to its column: the turned title 13 pt off it is the panel's (${show})`);
      t.ok(panels.length === 2 && panels[0][4] <= 431 && panels[1][2] >= 428 && panels[0][1] <= 310 && panels[1][1] <= 325, `two panels, each with its title: the lower one's, 4 pt from the upper panel's corner and 7 pt beside its own, is its own; the subtitle between them stays the upper's (${show})`);
      const html = pe.pages[0], imgs = [...html.matchAll(/<img [^>]*alt="(figure|table)"/g)].map((x) => x.index);
      t.ok(imgs.length === 5 && html.indexOf('Fig. 5.') < html.indexOf('Leftend.') && html.indexOf('Leftend.') < imgs[3] && imgs[4] < html.indexOf('Fig. 6.') && html.indexOf('Fig. 6.') < html.indexOf('Rightstart'),
        `the left column — table, caption, text — before the right — panels, caption, text: the table is no wider than its column for the reading order where a figure stands beside it (${pe.plain(html).slice(0, 300)})`);
      const pc = integrity(pdoc, pe.epub, pe.report);
      t.ok(pc.outOfOrder === 0 && pc.lost === 0, `… and the check finds every word in the page's order (${pc.outOfOrder} out of order, ${pc.lost} lost)`);
    }
    // a symbol turned in a line of text — TeX's diagonal step: a "→" turned 45° between "↓," and "steps" — is a piece of that line,
    // drawn (a turned line with no letter, it was neither a figure's label nor a note: it was in no picture — arXiv 2612.02276, p. 5)
    {
      const head = 'To create a path, right, down and ', xa = 72 + wdH(head) + 2;
      const rotDoc = mk([{ fonts: (d) => ({ F3: d.addSimpleFont(new m.Font('Symbol')) }), content: [
        para(72, 720, filler(2)), `BT /F1 10 Tf 72 700 Td (${pdfStr(head)}) Tj ET`,
        `BT /F3 10 Tf 0.7071 -0.7071 0.7071 0.7071 ${xa.toFixed(2)} 704 Tm (\\256) Tj ET`,
        `BT /F1 10 Tf ${(xa + 14).toFixed(2)} 700 Td (steps are allowed, only, in this path.) Tj ET`, para(72, 670, filler(2).map((l) => l.replace(/w/g, 'v')))].join('\n') }]);
      const { integrity: integ } = await import('../lib/epubwords.mjs');
      for (const formulas of ['text', 'pictures']) {
        const er = await convert(rotDoc, { formulas }), x = er.pages[0], cr = integ(rotDoc, er.epub, er.report);
        t.ok(/right, down and\s*(?:<br\/>)?\s*<img [^>]*alt="[^"]*"[^>]*>\s*(?:<br\/>)?\s*steps are allowed/.test(x) && !/[→↘]/.test(er.plain(x)) && !/class="margin"/.test(x),
          `${formulas}: a "→" turned 45° in a sentence is drawn in its line, "steps" after it text (${er.plain(x).slice(0, 160)})`);
        t.ok(cr.lost === 0 && cr.sentenceInPicture === 0 && cr.mathsAsText === 0, `${formulas}: … and the check finds nothing lost, written or drawn wrong (${cr.lost} lost, ${cr.sentenceInPicture} in pictures, ${cr.mathsAsText} maths as text)`);
      }
    }
    const inl = { ...rep, regions: [...rep.regions.filter((x) => x[0] !== 'fig'), ['inline', 140, 792 - 518, 400, 792 - low + 1, 792 - low + 1, 5, 'x']] };
    const c2 = integrity(plotDoc, pl.epub, [inl]);
    t.ok(c2.pages[0].sentenceInPicture.filter((x) => /^d\d+$/.test(x.word)).length === 30, `labels drawn into a formula in a line are counted, each (${JSON.stringify(c2.pages[0].sentenceInPicture.slice(0, 4))})`);
    // the check's words as MuPDF gives them. The "ffi" of "efficient" (arXiv 2612.03368, TeX Gyre Termes): f with the glyph's width,
    // then f and i of no width at the glyph's start — a line of their own, as the pen goes back — and the rest of the word in another
    // line: one word (it was "ef", "fi", "cient", none in the book's "efficient"). A combining mark of a text font goes on with its
    // word — a Thai word's vowel signs, as Devanagari's (it was "สว", "สด")
    const fakePage = (rows) => ({ run: () => {}, toStructuredText: () => ({ walk: (w) => {
      for (const { b, chs } of rows) {
        w.beginLine?.(b, 0, [1, 0]);
        for (const [c, x0, x1] of chs) w.onChar?.(c, [x0, 321.19], { getName: () => 'IRQUGZ+TeXGyreTermes-Regular', isItalic: () => false }, 10.9, [x0, 312.64, x1, 312.64, x0, 323.55, x1, 323.55]);
        w.endLine?.();
      }
    } }) });
    const lig = pdfPageWords(fakePage([
      { b: [148.7, 312.6, 166.1, 323.6], chs: [[' ', 148.71, 152.22], ['e', 152.22, 157.06], ['f', 157.06, 166.09]] },
      { b: [157.1, 312.6, 157.1, 323.6], chs: [['f', 157.06, 157.06], ['i', 157.06, 157.06]] },
      { b: [166.1, 312.6, 187.3, 323.6], chs: [['c', 166.09, 170.93], ['i', 170.93, 173.96], ['e', 173.96, 178.81], ['n', 178.81, 184.26], ['t', 184.26, 187.29]] },
      { b: [187.3, 312.6, 201.7, 323.6], chs: [[' ', 187.29, 190.81], ['o', 190.81, 196.27], ['n', 196.27, 201.7]] },
      { b: [72, 312.6, 110, 323.6], chs: [['ส', 72, 78], ['ว', 78, 84], ['ั', 84, 84], ['ส', 84, 90], ['ด', 90, 96], ['ี', 96, 96]] },
    ]), 1).map((w) => w.t);
    t.eq(lig, ['efficient', 'on', 'สวสด'], 'the check: a word MuPDF breaks at a ligature, and one with combining marks of its text font, are one word each');
    // the check reads a font whose joined letters have no width (arXiv 2612.03484, Amiri) by the PDF's own spaces, as the converter
    // does, and an Arabic word whose letters stand at heights of their own (Amiri raises an ع and lowers an إ) as one word (MuPDF's
    // characters of p. 5's second box as the check gets them — the line whole, in reading order — with and without MuPDF's spaces)
    const CBOX2 = [
      [['\u2026', 302.13, 309.48, 100.77], [' ', 309.48, 312.11, 100.77], ['\u0634', 392.73, 397.83, 100.77], ['\u0627', 390.67, 392.73, 100.77], ['\u062f', 386.62, 390.67, 100.77], ['\u0648', 383.02, 386.62, 100.77], [' ', 380.4, 383.02, 100.77], ['\u064f', 376.15, 376.15, 100.77], ['\u0645', 376.15, 376.15, 100.77], [' ', 373.82, 376.15, 100.77, 1], ['\u0652', 373.82, 373.82, 100.77], ['\u0646', 373.82, 373.82, 100.77], [' ', 369.02, 373.82, 100.77, 1], ['\u064e', 369.02, 369.02, 100.77], ['\u0635', 369.02, 369.02, 100.77], [' ', 366.69, 369.02, 100.31, 1], ['\u0651', 366.69, 366.69, 100.31], ['\u064b', 366.69, 366.69, 100.31], ['\u0628', 366.69, 366.69, 100.31], ['\u0627', 363.96, 366.02, 100.77], [' ', 361.33, 363.96, 100.77], ['\u064e', 356.4, 356.4, 100.77], ['\u0639', 356.4, 356.4, 100.77], [' ', 353.64, 356.4, 100.77, 1], ['\u064e', 353.64, 353.64, 100.77], ['\u0644', 353.64, 353.64, 100.77], ['\u0649', 351.86, 356.07, 100.77], [' ', 349.23, 351.86, 100.77], ['\u0627', 347.28, 349.23, 100.77], [' ', 344.68, 347.28, 100.77, 1], ['\u0652', 344.68, 344.68, 100.77], ['\u0644', 344.68, 344.68, 100.77], ['\u0650', 343.93, 343.93, 102.28], ['\u0625', 343.93, 343.93, 102.28], [' ', 340.76, 343.93, 100.77, 1], ['\u064a', 339.05, 340.76, 100.77], [' ', 335.19, 339.05, 100.77, 1], ['\u064e', 335.19, 335.19, 100.77], ['\u0642', 335.19, 335.19, 100.77], ['\u0627', 333.59, 335.65, 100.77], [' ', 329.55, 333.59, 96.95, 1], ['\u0650', 329.55, 329.55, 96.95], ['\u0639', 329.55, 329.55, 96.95], [' ', 326.11, 328.74, 100.77], ['\u0650', 322.8, 322.8, 100.77], ['\u0628', 322.8, 322.8, 100.77], ['\u062b', 322.08, 324.4, 100.77], ['\u0631', 319.47, 322.08, 100.77], ['\u062b', 317.76, 319.47, 100.77], ['\u0627', 315.7, 317.76, 100.77], ['\u0631', 312.11, 315.7, 100.77]],
    ];
    const amiri = { getName: () => 'BAAAAA+Amiri-Regular', isItalic: () => false, isBold: () => false };
    const cbox = pdfPageWords({ run: () => {}, toStructuredText: (opts = '') => ({ walk: (w) => {
      for (const row of CBOX2) {
        const chs = row.filter((c) => !(c[4] && /inhibit-spaces/.test(opts)));
        w.beginLine?.([302.13, 86.84, 397.83, 107.98], 0, [1, 0]);
        for (const [c, x0, x1, oy] of chs) w.onChar?.(c, [x0, oy], amiri, 8.99, [x0, oy - 10.11, x1, oy - 10.11, x0, oy + 5.7, x1, oy + 5.7]);
        w.endLine?.();
      }
    } }) }, 2).map((w) => w.t);
    t.eq(cbox, ['\u0634\u0627\u062f\u0648', '\u0645\u0646\u0635\u0628\u0627', '\u0639\u0644\u0649', '\u0627\u0644\u0627\u064a\u0642\u0627\u0639', '\u0628\u062b\u0631\u062b\u0627\u0631'],
      `the check: an Arabic line of a font whose letters have no width, by the PDF's own spaces, a word at heights of its own one word (${cbox.join(' ')})`);
    // and small capitals a word processor writes as the small letters a size smaller: "Mark" of "A. MARK SURVIVAL LEDGER" (arXiv
    // 2612.03484, p. 15 — "ark" in 6 pt after a 9-pt M) is one word
    const sc = pdfPageWords(mk([{ content: [para(72, 720, filler(2)), 'BT /F1 9 Tf 72 690 Td (A. M) Tj /F1 6 Tf (ark survival ledger) Tj ET'].join('\n') }]).loadPage(0), 2).map((w) => w.t);
    t.ok(sc.includes('mark') && !sc.includes('ark'), `the check: small capitals as small letters a size smaller are one word with their capital (${sc.slice(-4).join(' ')})`);
    // a name set like a logo — "TRENTo" of the owner's thesis: "TRENT" in small capitals just under 0.8 of the text (9.56 of 11.96
    // pt), its R 0.23 em lower, the "o" at the text's size (in a heading, in the bold face) — is one word, written whole: the R was
    // a subscript (T<sub>R</sub>ENTo), and the check read "ent" and "o" ("ent" lost on eight pages). In its contents, "TRENT" stood
    // 1.07 em after its number "4.3": a smaller span is a raised or lowered mark only within 0.8 em, so it was cut from its number
    // into a line of its own, and the numbers 4.3 and 4.4, one above the other, were read before their entries ("4.34.4TRENTo")
    {
      const { integrity } = await import('../lib/epubwords.mjs');
      const helvB = new m.Font('Helvetica-Bold'), wdB = (l) => [...l].reduce((a, c) => a + helvB.advanceGlyph(helvB.encodeCharacter(c.codePointAt(0)), 0), 0) * 10;
      const runs = (x, base, parts) => { let at = x; return parts.map(([t2, f, z, dy = 0]) => { const r = `BT /${f} ${z} Tf 0 Tw ${at.toFixed(2)} ${(base - dy).toFixed(2)} Td (${t2}) Tj ET`; at += (f === 'F2' ? wdB(t2) : wdH(t2)) * z / 10; return r; }).join('\n'); };
      const trento = (x, base, rest, f = 'F1') => runs(x, base, [['T', 'F1', 9.56], ['R', 'F1', 9.56, 2.2], ['ENT', 'F1', 9.56], [`o${rest}`, f, 11.96]]);
      const tw = pdfPageWords(mk([{ content: [para(72, 720, filler(2)), runs(72, 690, [['The ', 'F1', 11.96]]) + '\n' + trento(72 + wdH('The ') * 1.196, 690, ' model is used for the thickness of every nucleus.'), trento(90, 660, '', 'F2')].join('\n') }]).loadPage(0), 2).map((w) => w.t);
      t.ok(tw.filter((w) => w === 'trento').length === 2 && !tw.includes('ent') && !tw.includes('ento'), `the check: a name set like a logo, "TRENTo", one word in a line and in a heading's bold face (${tw.filter((w) => /ent/.test(w)).join(' ')})`);
      // (a contents page as LaTeX sets it: the numbers at 74.6, the titles at 102.4, the leaders' dots to a page number flush right)
      const entry = (base, num, parts, pg) => {
        const end = parts.reduce((a, [t2, , z]) => a + wdH(t2) * z / 10, 102.4), pgx = 510.2 - wdH(pg) * 1.196, dot = wdH(' .') * 1.196;
        return [runs(74.6, base, [[num, 'F1', 11.96]]), runs(102.4, base, [...parts, [' .'.repeat(Math.floor((pgx - 6 - end) / dot)), 'F1', 11.96]]), runs(pgx, base, [[pg, 'F1', 11.96]])].join('\n');
      };
      const contents = mk([{ content: [para(72, 720, filler(3)), entry(660, '4.1', [['Nuclear Lorentz contraction', 'F1', 11.96]], '88'), entry(641.7, '4.2', [['Glauber model', 'F1', 11.96]], '91'),
        entry(623.4, '4.3', [['T', 'F1', 9.56], ['R', 'F1', 9.56, 2.2], ['ENT', 'F1', 9.56], ['o thickness functions', 'F1', 11.96]], '93'), entry(605.1, '4.4', [['ICCING', 'F1', 9.56], [' output', 'F1', 11.96]], '94'),
        entry(586.8, '4.5', [['Free-streaming output', 'F1', 11.96]], '96'),
        para(72, 540, filler(6)), runs(72, 440, [['The ', 'F1', 11.96]]), trento(72 + wdH('The ') * 1.196, 440, ' model is used for the thickness of every nucleus.')].join('\n') }]);
      const cl = E.readPage(contents.loadPage(0), 612, 792).lines.map((l) => l.text).filter((x) => /^4\.|TRENT|ICCING/.test(x));
      t.ok(cl.some((x) => /^4\.3 TRENTo thickness functions[ .]+93$/.test(x)) && cl.some((x) => /^4\.4 ICCING output[ .]+94$/.test(x)) && !cl.includes('4.3') && !cl.includes('4.4'),
        `… a contents entry whose title begins in small capitals one line with its number: "4.3 TRENTo thickness functions … 93" (${cl.map((x) => x.replace(/( \.)+/, ' …')).join(' | ')})`);
      const ce = await convert(contents), cp = ce.pages[0], cc = integrity(contents, ce.epub, ce.report);
      t.ok(/4\.3 TRENTo thickness functions[ .]+93 4\.4 ICCING output[ .]+94 4\.5 Free/.test(ce.plain(cp)) && !/<sub>R<\/sub>/.test(cp) && /The TRENTo model is used/.test(ce.plain(cp)) && cc.lost === 0,
        `… and in a contents entry after its number, the small capitals on the line's baseline: "4.3 TRENTo thickness functions", no subscript, nothing lost (${ce.plain(cp).slice(0, 160)}; lost ${cc.lost})`);
    }
    // an accent the PDF set after a space, before its letter of a maths font: "the Hamiltonian operator ˆH" of the owner's thesis, p. 39
    // — " ˆ" a size smaller than the words (11.96 against 12.07 pt), the calligraphic H of CMSY10 drawn back under the hat. The space,
    // a part of its own once the accent was cut off its span, was dropped, and the text setting wrote "operatorĤ" (the check: "operator"
    // lost); the space is the word's room before the accent
    {
      const { integrity } = await import('../lib/epubwords.mjs');
      const cmsy = (d) => ({ F3: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'CMSY10', Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 126, Widths: Array(95).fill(830), FontDescriptor: d.addObject({ Type: 'FontDescriptor', FontName: 'CMSY10', Flags: 4, FontBBox: [0, -194, 1000, 694], ItalicAngle: 0, Ascent: 694, Descent: -194, CapHeight: 683, StemV: 72 }) }) });
      const w0 = 'the energy is promoted to the Hamiltonian operator', xe = 72 + wdH(w0) * 1.207, y = 600;
      const ham = mk([{ fonts: cmsy, content: [para(72, 700, filler(3)), `BT /F1 12.07 Tf 72 ${y} Td (${w0}) Tj ET`, `BT /F1 11.96 Tf ${xe.toFixed(2)} ${y} Td ( ) Tj 8.3 2.8 Td (\\210) Tj ET`,
        `BT /F3 11.96 Tf ${(xe + 3.8).toFixed(2)} ${y} Td (H) Tj ET`, `BT /F1 12.07 Tf ${(xe + 14).toFixed(2)} ${y} Td (, and the charge is promoted too.) Tj ET`, para(72, 560, filler(3).map((l) => l.replace(/w/g, 'v')))].join('\n') }]);
      for (const formulas of ['text', 'pictures']) {
        const he = await convert(ham, { formulas }), hc = integrity(ham, he.epub, he.report), hx = he.pages[0].replace(/<img [^>]*alt="([^"]*)"[^>]*>/g, '[$1]').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
        t.ok(/Hamiltonian operator (Ĥ|\[Ĥ,?\]),? and the charge/.test(hx) && hc.lost === 0, `[${formulas}] an accent set after a space before its letter of a maths font: "operator Ĥ", the word's room kept, nothing lost (${(hx.match(/Hamiltonian.{0,40}/) || [''])[0]}; lost ${JSON.stringify(hc.pages[0].lost)})`);
      }
      // (and in a raised mark — "e^{−i Ĥt}" of the thesis, p. 51: mathptmx sets the maths letters in the text's italic, and the
      // PDF's space before the hat stays between the mark's two pieces — it was "−iĤt", the check's "ht" lost)
      const e0 = 'the time evolution operator', xe2 = 72 + wdH(e0) * 1.207, y2 = 600;
      const evo = mk([{ fonts: cmsy, content: [para(72, 700, filler(3)), `BT /F1 12.07 Tf 72 ${y2} Td (${e0} ) Tj ET`, `BT /F1 11.96 Tf ${(xe2 + 3.3).toFixed(2)} ${y2} Td (e) Tj ET`,
        `BT /F1 8.97 Tf ${(xe2 + 8.6).toFixed(2)} ${y2 + 4.4} Td (-i) Tj ET`, `BT /F1 8.97 Tf ${(xe2 + 18.1).toFixed(2)} ${y2 + 4.4} Td ( ) Tj 3.5 2 Td (\\210) Tj ET`,
        `BT /F3 8.97 Tf ${(xe2 + 18.1).toFixed(2)} ${y2 + 4.4} Td (H) Tj ET`, `BT /F1 8.97 Tf ${(xe2 + 25.8).toFixed(2)} ${y2 + 4.4} Td (t) Tj ET`, `BT /F1 12.07 Tf ${(xe2 + 32.5).toFixed(2)} ${y2} Td (and the Boltzmann factor.) Tj ET`,
        para(72, 560, filler(3).map((l) => l.replace(/w/g, 'v')))].join('\n') }]);
      const ve = await convert(evo), vc = integrity(evo, ve.epub, ve.report), vx = ve.pages[0], sup = ((/<sup>([\s\S]*?)<\/sup>/.exec(vx) || [])[1] || '').replace(/<[^>]+>/g, '');
      t.ok(/i Ĥt$/.test(sup) && vc.lost === 0, `… in a raised mark: "e^{−i Ĥt}", the PDF's space kept inside the mark, nothing lost (<sup>${sup}</sup>; lost ${JSON.stringify(vc.pages[0].lost)})`);
    }
    // a word's room where MuPDF wrote no space: "for almost every x ∈ Ω and all" of arXiv 2612.03529, p. 8 — the Ω (U+2126, CMR10) and
    // "and" 0.33 em apart in one span, no space between them: "Ωand" was one word, the Ω not the formula's, "and" lost to the reader
    const fontOf = (name, italic = false) => ({ getName: () => name, isBold: () => false, isItalic: () => italic });
    const R = fontOf('UQJHRL+CMR10'), I = fontOf('NFKRSZ+CMMI10', true), Y = fontOf('UZNLIU+CMSY10');
    const omegaRows = [
      { b: [166.7, 145.2, 248.3, 154.9], f: R, chs: [...' for almost every'].map((c, k) => [c, 166.7 + 4.8 * k, 166.7 + 4.8 * (k + 1)]) },
      { b: [248.3, 145.2, 258.2, 154.9], f: I, chs: [[' ', 248.32, 251.95], ['x', 251.95, 258.19]] },
      { b: [258.2, 144.6, 268.5, 154.9], f: Y, chs: [[' ', 258.19, 261.22], ['∈', 261.22, 268.5]] },
      { b: [271.5, 145.2, 315.8, 154.9], f: R, chs: [['Ω', 271.53, 279.41], ['a', 283.04, 288.49], ['n', 288.49, 294.56], ['d', 294.56, 300.63], [' ', 300.63, 304.26], ['a', 304.26, 309.71], ['l', 309.71, 312.75], ['l', 312.75, 315.78]] },
      { b: [315.8, 145.2, 325.6, 154.9], f: I, chs: [[' ', 315.78, 319.42], ['t', 319.42, 323.4]] },
    ];
    const omegaPage = { toStructuredText: () => ({ walk: (w) => {
      for (const { b, f, chs } of omegaRows) {
        w.beginLine?.(b, 0, [1, 0]);
        for (const [c, x0, x1] of chs) w.onChar?.(c, [x0, 152.75], f, 10.9, [x0, 145.18, x1, 145.18, x0, 154.87, x1, 154.87]);
        w.endLine?.();
      }
    } }) };
    const om = E.readPage(omegaPage, 612, 792, [], undefined, undefined, true).lines.find((l) => /almost/.test(l.text));
    const omPic = om?.pruns?.find((q) => 'pic' in q);
    t.ok(!!om && / Ω and all t$/.test(om.text) && !!omPic && /∈\s*Ω/.test(omPic.alt || ''), `a word's room without a space: "Ω and all", the Ω the formula's (${om?.text} | picture "${omPic?.alt}")`);
    // a word of the text's face set against a bracket of the maths font: "BCH(63, 36)" of arXiv 2612.01012, p. 7 — the code's name in
    // Times, its numbers in Computer Modern (MuPDF's characters as it gives them) — "BCH" was drawn in the formula's picture
    const T = fontOf('JTRFMX+NimbusRomNo9L-Regu'), C = fontOf('TRNDHY+CMR10'), M = fontOf('GWHDFR+CMMI10', true);
    const lead = 'Figure 2: BER performance of the six codes at three rates: (a) ', at = (k, n) => 358.36 - 4.8 * (n - k);
    const bchRows = [
      { b: [at(0, lead.length), 332.4, 379.26, 341.3], f: T, chs: [...[...lead].map((c, k) => [c, at(k, lead.length), at(k + 1, lead.length)]), ['B', 358.36, 365.14], ['C', 365.14, 371.92], ['H', 371.92, 379.26]] },
      { b: [379.26, 332.3, 393.1, 341.1], f: C, chs: [['(', 379.26, 383.14], ['6', 383.14, 388.12], ['3', 388.12, 393.1]] },
      { b: [393.1, 332.3, 395.87, 341.1], f: M, chs: [[',', 393.1, 395.87]] },
      { b: [395.87, 332.3, 411.37, 341.1], f: C, chs: [[' ', 395.87, 397.53], ['3', 397.53, 402.51], ['6', 402.51, 407.49], [')', 407.49, 411.37]] },
      { b: [411.36, 332.4, 500, 341.3], f: T, chs: [[',', 411.36, 413.9], ...[...' and the rest of the caption'].map((c, k) => [c, 413.9 + 3 * k, 413.9 + 3 * (k + 1)])] },
    ];
    const bchPage = { toStructuredText: () => ({ walk: (w) => {
      for (const { b, f, chs } of bchRows) {
        w.beginLine?.(b, 0, [1, 0]);
        for (const [c, x0, x1] of chs) w.onChar?.(c, [x0, 339.18], f, 10, [x0, 332.4, x1, 332.4, x0, 341.3, x1, 341.3]);
        w.endLine?.();
      }
    } }) };
    const bch = E.readPage(bchPage, 612, 792, [], undefined, undefined, true).lines.find((l) => /BER/.test(l.text));
    const bchText = (bch?.pruns || []).map((q) => ('pic' in q ? `[${q.alt}]` : q.t)).join('');
    t.ok(/\(a\) BCH\[\(63, ?36\),?\]/.test(bchText), `a word of the text's face against a bracket of the maths font: "BCH" written, "(63, 36)" drawn (${bchText})`);
    // ... but not a maths letter in the text's own italic, nor its lowered mark: "E_A(Θ̂, Θ)" of arXiv 2612.03851, p. 6 — E and its
    // lowered A in Times italic, the bracket Computer Modern's, Θ the Symbol font's (MuPDF's boxes as it gives them) — was cut in two
    // by that rule ("E_A" written, "(Θ, Θ)" drawn on a line of its own). TeX sets its \scriptspace, half a point, between the A and the
    // bracket: 0.04998 em in this 10-pt line; the same line set at 9 pt (the half point kept) is 0.0555 em — a formula, one picture
    const TI = fontOf('ZHNEMQ+NimbusRomNo9L-ReguItal', true), SY = fontOf('FWBMQY+StandardSymL');
    const eaLead = 'allocation mismatch operator', eaTail = ' so that the rest', eaAt = (k) => 312 + 4.1 * k;
    // [font, size, baseline, char, x0, x1, top, bottom] of the paper, then a gap of TeX's half point kept at any size
    const eaChars = [
      ...[...eaLead].map((c, k) => [T, 9.963, 608.405, c, eaAt(k), eaAt(k + 1), 599.2, 611.2]),
      [TI, 9.963, 608.405, ' ', 427.791, 431.199, 599.2, 611.095], [TI, 9.963, 608.405, 'E', 431.199, 437.286, 599.2, 611.095],
      [TI, 7.372, 609.932, 'A', 437.286, 441.79, 603.12, 611.923],
      [C, 9.963, 608.405, '(', 442.288, 446.163, 600.933, 610.896], [SY, 9.963, 608.405, 'Θ', 446.154, 453.536, 598.343, 611.324],
      [M, 9.963, 608.405, ',', 453.536, 456.306, 600.933, 610.896], [SY, 9.963, 608.405, 'Θ', 457.402, 464.784, 598.343, 611.324],
      [C, 9.963, 608.405, ')', 464.784, 468.66, 600.933, 610.896],
      ...[...eaTail].map((c, k) => [T, 9.963, 608.405, c, 468.66 + 4 * k, 468.66 + 4 * (k + 1), 599.2, 611.2]),
    ];
    const eaPage = (s) => ({ toStructuredText: () => ({ walk: (w) => {
      // the line set at s times its size about its left end and baseline, the half point after the A kept as it is
      const X = (x) => 312 + (x - 312) * s - (x >= 442.288 ? 0.498 * (s - 1) : 0), Y = (y) => 608.405 + (y - 608.405) * s;
      let last;
      for (const [f, z, base, c, x0, x1, top, bottom] of eaChars) {
        if (f !== last?.[0] || z !== last?.[1]) { if (last) w.endLine?.(); w.beginLine?.([X(x0), Y(top), X(x1), Y(bottom)], 0, [1, 0]); last = [f, z]; }
        w.onChar?.(c, [X(x0), Y(base)], f, z * s, [X(x0), Y(top), X(x1), Y(top), X(x0), Y(bottom), X(x1), Y(bottom)]);
      }
      w.endLine?.();
    } }) });
    for (const s of [1, 0.9]) {
      const ea = E.readPage(eaPage(s), 612, 792, [], undefined, undefined, true).lines.find((l) => /mismatch/.test(l.text));
      const eaText = (ea?.pruns || []).map((q) => ('pic' in q ? `[${q.alt}]` : q.t)).join('');
      t.ok(/operator \[E_A\(Θ, ?Θ\)\] so that/.test(eaText), `a maths letter of the text's italic and its lowered mark before a bracket of another face, at ${s === 1 ? 'the paper\'s 10 pt' : '9 pt'}: one formula (${eaText})`);
    }
    // a right-to-left script (arXiv 2612.03484, set in Amiri; MuPDF's characters as it gives them, with and without its own spaces —
    // a 1 marks one it made up): MuPDF gives a line in pieces in their order on the page, left to right, each piece in reading order;
    // the PDF gives its joined letters no width, and MuPDF puts a space in the room each takes ("مُ نْ صَ بًّا") and gives a vowel
    // before its letter. The line reads right to left, its vowels after their letters (a shadda and a tanwin too), the PDF's own
    // spaces only — a space that is a piece of its own among them (p. 5, Figure 4's second box)
    const AM = fontOf('BAAAAA+Amiri-Regular');
    const rtlPage = (rows, f, size, up, down) => ({ toStructuredText: (opts = '') => ({ walk: (w) => {
      for (const row of rows) {
        const chs = row.filter((c) => !(c[4] && /inhibit-spaces/.test(opts)));
        if (!chs.length) continue;
        w.beginLine?.([Math.min(...chs.map((c) => c[1])), Math.min(...chs.map((c) => c[3])) - up, Math.max(...chs.map((c) => c[2])), Math.max(...chs.map((c) => c[3])) + down], 0, [1, 0]);
        for (const [c, x0, x1, oy] of chs) w.onChar?.(c, [x0, oy], f, size, [x0, oy - up, x1, oy - up, x0, oy + down, x1, oy + down]);
        w.endLine?.();
      }
    } }) });
    const BOX2 = [
      [['\u2026', 302.13, 309.48, 100.77], [' ', 309.48, 312.11, 100.77]],
      [['\u062b', 322.08, 324.4, 100.77], ['\u0631', 319.47, 322.08, 100.77], ['\u062b', 317.76, 319.47, 100.77], ['\u0627', 315.7, 317.76, 100.77], ['\u0631', 312.11, 315.7, 100.77]],
      [['\u0628', 322.8, 322.8, 100.77], ['\u0650', 322.8, 322.8, 100.77]],
      [[' ', 326.11, 328.74, 100.77]],
      [['\u0650', 329.55, 329.55, 96.95], ['\u0639', 329.55, 329.55, 96.95]],
      [['\u0627', 333.59, 335.65, 100.77], [' ', 329.55, 333.59, 96.95, 1]],
      [['\u064e', 335.19, 335.19, 100.77], ['\u0642', 335.19, 335.19, 100.77]],
      [['\u064a', 339.05, 340.76, 100.77], [' ', 335.19, 339.05, 100.77, 1]],
      [['\u0650', 343.93, 343.93, 102.28], ['\u0625', 343.93, 343.93, 102.28], [' ', 340.76, 343.93, 100.77, 1]],
      [['\u0644', 344.68, 344.68, 100.77], ['\u0652', 344.68, 344.68, 100.77]],
      [['\u0649', 351.86, 356.07, 100.77], [' ', 349.23, 351.86, 100.77], ['\u0627', 347.28, 349.23, 100.77], [' ', 344.68, 347.28, 100.77, 1]],
      [['\u0644', 353.64, 353.64, 100.77], ['\u064e', 353.64, 353.64, 100.77]],
      [['\u064e', 356.4, 356.4, 100.77], ['\u0639', 356.4, 356.4, 100.77], [' ', 353.64, 356.4, 100.77, 1]],
      [['\u0627', 363.96, 366.02, 100.77], [' ', 361.33, 363.96, 100.77]],
      [['\u0651', 366.69, 366.69, 100.31], ['\u064b', 366.69, 366.69, 100.31], ['\u0628', 366.69, 366.69, 100.31]],
      [['\u064e', 369.02, 369.02, 100.77], ['\u0635', 369.02, 369.02, 100.77], [' ', 366.69, 369.02, 100.31, 1]],
      [['\u0652', 373.82, 373.82, 100.77], ['\u0646', 373.82, 373.82, 100.77], [' ', 369.02, 373.82, 100.77, 1]],
      [['\u064f', 376.15, 376.15, 100.77], ['\u0645', 376.15, 376.15, 100.77], [' ', 373.82, 376.15, 100.77, 1]],
      [['\u0634', 392.73, 397.83, 100.77], ['\u0627', 390.67, 392.73, 100.77], ['\u062f', 386.62, 390.67, 100.77], ['\u0648', 383.02, 386.62, 100.77], [' ', 380.4, 383.02, 100.77]],
    ];
    const nfc = (x) => (x || '').trim().normalize('NFC');
    const box2Line = E.readPage(rtlPage(BOX2, AM, 8.99, 10.11, 5.7), 612, 792).lines.find((l) => l.text.includes('\u0634'));
    t.eq(nfc(box2Line?.text), nfc('\u0634\u0627\u062f\u0648 \u0645\u064f\u0646\u0652\u0635\u064e\u0628\u0651\u064b\u0627 \u0639\u064e\u0644\u064e\u0649 \u0627\u0644\u0652\u0625\u0650\u064a\u0642\u064e\u0627\u0639\u0650 \u0628\u0650\u062b\u0631\u062b\u0627\u0631 \u2026'),
      'right to left: the pieces in reading order, the vowels after their letters, the PDF\'s spaces only ("شادو مُنْصَبًّا عَلَى الْإِيقَاعِ بِثرثار …")');
    // … and a line of running text whose word "الخيرية" MuPDF cut into three pieces (p. 18): read whole. Its font gives one letter no
    // width (a lam), so MuPDF's space there is not the PDF's; the same line in a font with widths throughout reads the same
    const L18 = [
      [['\u0644', 422.07, 423.45, 122.72], [' ', 420.78, 422.07, 122.72, 1], ['\u0644', 420.78, 420.78, 122.72], ['\u0643', 417.55, 420.78, 122.72], ['\u0629', 415.21, 417.55, 122.72], [' ', 411.74, 413.78, 122.72], ['\u0628', 410.41, 411.74, 122.72], ['\u0644', 409.04, 410.41, 122.72], ['\u063a', 406.48, 409.04, 122.72], ['\u062a', 400.32, 406.49, 122.72], [' ', 396.85, 398.89, 122.72], ['\u0623', 395.22, 396.85, 122.72], ['\u0643', 390.62, 395.22, 122.72], ['\u062b', 388.82, 390.62, 122.72], ['\u0631', 386.79, 388.82, 122.72], [' ', 383.32, 385.36, 122.72], ['\u0645', 380.6, 383.32, 122.72]],
      [['\u064a', 449.44, 451.24, 122.72], ['\u0631', 447.41, 449.44, 122.72], ['\u064a', 445.23, 446.56, 122.72], ['\u0629', 442.59, 445.23, 122.72], [' ', 439.12, 441.16, 122.72], ['\u0641', 437.46, 439.12, 122.72], ['\u064a', 434.14, 437.47, 122.72], [' ', 430.67, 432.71, 122.72], ['\u0627', 429.16, 430.68, 122.72], ['\u0644', 427.71, 429.16, 122.72], ['\u0645', 426.68, 427.71, 122.72], ['\u0645', 423.45, 426.68, 122.72]],
      [['\u062e', 451.24, 451.89, 122.72]],
      [['\u0623', 501.95, 503.59, 122.72], ['\u0647', 498.8, 501.95, 122.72], ['\u062f', 495.51, 498.8, 122.72], ['\u0627', 493.99, 495.51, 122.72], ['\u0641', 487.13, 494, 122.72], [' ', 483.67, 485.7, 122.72], ['\u0627', 482.15, 483.67, 122.72], ['\u0644', 480.7, 482.15, 122.72], ['\u0645', 479.67, 480.7, 122.72], ['\u0624', 477.26, 479.67, 122.72], ['\u0633', 473.3, 477.27, 122.72], ['\u0633', 469.33, 473.3, 122.72], ['\u0627', 467.74, 469.34, 122.72], ['\u062a', 461.27, 467.74, 122.72], [' ', 457.8, 459.84, 122.72], ['\u0627', 456.29, 457.81, 122.72], ['\u0644', 452.39, 456.29, 122.72]],
    ];
    const l18Text = nfc('\u0623\u0647\u062f\u0627\u0641 \u0627\u0644\u0645\u0624\u0633\u0633\u0627\u062a \u0627\u0644\u062e\u064a\u0631\u064a\u0629 \u0641\u064a \u0627\u0644\u0645\u0645\u0644\u0644\u0643\u0629 \u0628\u0644\u063a\u062a \u0623\u0643\u062b\u0631 \u0645');
    const l18Line = E.readPage(rtlPage(L18, AM, 6.98, 7.85, 4.43), 612, 792).lines.find((l) => l.text.includes('\u0623'));
    t.eq(nfc(l18Line?.text), l18Text, 'right to left: a word MuPDF cut into three pieces is read whole, the line in reading order');
    const L18w = L18.map((row) => row.filter((c) => !c[4]).map((c) => (c[1] === 420.78 && c[2] === 420.78 ? [c[0], 420.78, 422.07, c[3]] : c)));
    const l18wLine = E.readPage(rtlPage(L18w, fontOf('HMQRSA+Scheherazade-Regular'), 6.98, 7.85, 4.43), 612, 792).lines.find((l) => l.text.includes('\u0623'));
    t.eq(nfc(l18wLine?.text), l18Text, '… and in a font that gives every letter its width, by the room between the pieces');
  }

  // a page whose text runs sideways (/Rotate 90 over upright text): the page as a picture
  const sideways = mk([{ rotate: 90, content: para(72, 700, filler(20)) }]);
  const ew = await convert(sideways);
  t.ok(ew.report[0].how === 'image' && ew.report[0].note === 'text turned sideways' && ew.drawn[0].w === 1236, `text turned sideways: the page as a picture, as wide as the screen (${JSON.stringify(ew.report[0])})`);

  // a page with a MediaBox that does not start at 0, 0: the figure is cut from the right place
  const offset = mk([{ box: [100, 100, 712, 892], content: [para(172, 820, filler(4)), '0 g 200 300 300 200 re f', para(172, 250, filler(4))].join('\n') }]);
  const ex = await convert(offset);
  t.ok(ex.report[0].figures === 1 && ex.drawn.length === 1 && ex.drawn[0].dark > 0.6 * ex.drawn[0].w * ex.drawn[0].h, `a page whose MediaBox starts at 100, 100: the drawn box is the figure (${JSON.stringify(ex.drawn)})`);

  // pictures stay pictures (owner, 21 Nov 2026: "If in the original PDF it's an image, preserve it as an image"): a photo
  // filling the page with a caption on it is kept (it was left out as if it were a scan); a picture behind a whole page of
  // visible text (a slide's background) is no figure; a scan under invisible OCR text (3 Tr) is the page's picture
  const picture = (light) => (d) => { const px = new m.Pixmap(m.ColorSpace.DeviceRGB, [0, 0, 120, 160], false); const b = px.getPixels(); for (let i = 0; i < b.length; i += 3) { const k = i / 3, x = k % 120, y = Math.floor(k / 120); b[i] = light ? 236 + (x % 16) : (x * 2) & 255; b[i + 1] = light ? 236 + (y % 16) : (y * 3) & 255; b[i + 2] = light ? 240 : 90; } return { XObject: { Im0: d.addImage(new m.Image(px)) } }; };
  const photo = picture(false);
  // (the owner's strict rule, 21 Nov 2026: "Don't drop any images from the original page at all … preserve all original
  // images exactly" — a picture of the PDF is its own bytes: a JPEG byte for byte, another image its own pixels as PNG)
  const imgs = (e) => Object.entries(e.z).filter(([k]) => /^OEBPS\/images\//.test(k)).map(([k, v]) => ({ k, v, png: k.endsWith('.png'), w: k.endsWith('.png') ? Buffer.from(v).readUInt32BE(16) : 0, h: k.endsWith('.png') ? Buffer.from(v).readUInt32BE(20) : 0 }));
  const capt = await convert(mk([{ res: photo, content: ['q 612 0 0 792 0 0 cm /Im0 Do Q', para(72, 40, ['Harbour at dawn, 1921.'])].join('\n') }]));
  const ci = imgs(capt);
  t.ok(ci.length === 1 && ci[0].png && ci[0].w === 120 && ci[0].h === 160 && capt.drawn.length === 0, `a photo filling the page: the photo itself, its own 120 × 160 pixels (${JSON.stringify(ci.map((x) => [x.k, x.w, x.h]))})`);
  t.ok(/<p>Harbour at dawn, 1921\.<\/p>/.test(capt.pages[0]) && capt.pages[0].indexOf('<img') < capt.pages[0].indexOf('Harbour'), 'and its caption after it as text');
  const sentences = Array.from({ length: 8 }, (_, i) => `Line ${i + 1} of the slide says what the speaker will talk about next.`);
  const slide = await convert(mk([{ res: picture(true), content: ['q 612 0 0 792 0 0 cm /Im0 Do Q', para(72, 700, sentences)].join('\n') }]));
  const si = imgs(slide);
  t.ok(si.length === 1 && si[0].w === 120 && /Line 1 of the slide says/.test(slide.pages[0]) && slide.pages[0].indexOf('<img') < slide.pages[0].indexOf('Line 1 of'), `a picture under a page of visible text (a slide's background): the picture first, exactly, then the text as text (${JSON.stringify(slide.report[0])})`);
  // a JPEG figure on a page of text: copied byte for byte (also with greyscale chosen); with a label drawn over it, the
  // region as the page shows it — in colour, at the picture's own resolution
  const jpg = (d) => ({ XObject: { J: d.addImage(new m.Image(JPEG)) } });
  const jw = new m.Image(JPEG).getWidth();
  const fig = await convert(mk([{ res: jpg, content: [para(72, 740, filler(3)), 'q 300 0 0 200 150 450 cm /J Do Q', para(72, 400, filler(3))].join('\n') }]), { grey: true });
  const fi = imgs(fig);
  t.ok(fi.length === 1 && !fi[0].png && Buffer.compare(Buffer.from(fi[0].v), Buffer.from(fig.z[fi[0].k])) === 0 && Buffer.from(fi[0].v).equals(Buffer.from(JPEG)), `a JPEG figure is the JPEG of the PDF, byte for byte (${fi.map((x) => x.k)}, ${fi[0] && fi[0].v.length} of ${JPEG.length} bytes)`);
  t.ok(fig.report[0].figures === 1 && /alt="figure" style="width:\d/.test(fig.pages[0]), 'it is a figure, as wide on the screen as in its column');
  const lab = await convert(mk([{ res: jpg, content: [para(72, 740, filler(3)), 'q 300 0 0 200 150 450 cm /J Do Q', 'BT /F1 14 Tf 200 540 Td (Label) Tj ET', para(72, 400, filler(3))].join('\n') }]), { grey: true });
  t.ok(lab.drawn.length === 1 && !lab.drawn[0].grey && lab.drawn[0].w >= jw, `a picture with a label over it: drawn as the page shows it, in colour, at least its own width (${JSON.stringify(lab.drawn)}, the picture ${jw} px)`);
  // a tiny picture and a logo repeated in every footer are kept
  const footLogo = (d) => ({ XObject: { L: d.addImage(new m.Image(JPEG)) } });
  const lp = await convert(mk([1, 2, 3].map((k) => ({ res: footLogo, content: [para(72, 700, filler(4)), `q 20 0 0 14 290 24 cm /L Do Q`, `q 8 0 0 8 500 600 cm /L Do Q`, para(72, 500, [`page ${k} text goes on here`])].join('\n') }))));
  t.ok(lp.report.every((r) => r.figures >= 2) && lp.pages.every((p) => (p.match(/<img /g) || []).length >= 2), `a logo in the footer of every page and a picture of 8 × 8 pt: kept on every page (${JSON.stringify(lp.report.map((r) => r.figures))})`);
  const ocr = await convert(mk([{ res: photo, content: ['q 612 0 0 792 0 0 cm /Im0 Do Q', 'BT 3 Tr /F1 11 Tf 72 700 Td (Hidden words of an OCR layer read here) Tj 0 -14 Td (and more of them on the next line) Tj ET'].join('\n') }]));
  t.ok(ocr.report[0].how === 'image' && ocr.report[0].note === 'scanned page — kept as its picture' && !/Hidden|OCR/.test(ocr.plain(ocr.pages[0])), `a scan under invisible text: the page's picture, the OCR text not used (${JSON.stringify(ocr.report[0])})`);
  const shownText = await convert(mk([{ content: ['BT 3 Tr /F1 11 Tf 72 700 Td (A word set invisible) Tj ET', para(72, 650, filler(4))].join('\n') }]));
  t.ok(shownText.report[0].how !== 'image', 'invisible text on a page without a picture is no scan');

  // an image-only page: a picture as wide as the screen; a page 200 inches high stays within 32 megapixels
  const scan = mk([{ content: '0.5 g 0 0 612 792 re f' }]);
  const ei = await convert(scan, { width: 1860 });
  t.ok(ei.report[0].how === 'image' && ei.drawn[0].w === 1860, `no text: the page as a picture (${ei.drawn[0].w} px)`);
  const tall = mk([{ box: [0, 0, 612, 14400], content: '0.5 g 0 0 612 14400 re f' }]);
  const et = await convert(tall, { width: 1860 });
  t.ok(et.drawn[0].w * et.drawn[0].h <= 32e6 && et.drawn[0].h <= 16384, `a page 200 inches high: ${et.drawn[0].w} × ${et.drawn[0].h} px`);

  // pictures are never wider than the screen; greyscale as chosen
  const sc = await convert(open(readFileSync(P('two-column-paper.pdf'))), { width: 1860, mode: 'columns', grey: false });
  t.ok(sc.drawn.length >= 3 && sc.drawn.every((d) => d.w <= 1860 && !d.grey) && sc.drawn.some((d) => d.w > 1500), `columns as pictures at 1860 px: ${sc.drawn.map((d) => d.w).join(', ')}`);

  // what cannot be made, and stopping
  let msg = '';
  try { await E.pdfToEpub(open(readFileSync(P('crazyones.pdf'))), { ...base, pages: [7] }, undefined, engines); } catch (e) { msg = e.message; }
  t.eq(msg, 'None of the chosen pages is in this PDF.', 'pages outside the PDF: said');
  let calls = 0, stopped = null;
  try { await E.pdfToEpub(open(readFileSync(P('vicksburg-ocr.pdf'))), { ...base, alive: () => ++calls < 4 }, undefined, engines); } catch (e) { stopped = e; }
  t.ok(stopped instanceof E.Stopped && calls === 4, `alive() false: the conversion ends with Stopped (${stopped?.name}, asked ${calls} times)`);
  const prog = [];
  await E.pdfToEpub(open(readFileSync(P('vicksburg-ocr.pdf'))), base, (d, of, phase) => prog.push(`${phase} ${d}/${of}`), engines);
  t.ok(prog[0] === 'read 0/6' && prog.includes('pages 0/6') && prog.at(-1) === 'pages 6/6', `progress: reading, then the pages (${prog.join(', ')})`);

  // a page number on its own (removed with the running headers) — and words that only look like Roman numerals
  for (const s of ['12', 'Page 12', '12 of 30', '– 12 –', 'xiv', 'XIV', 'iv', 'Page ix', ' 7 ']) t.ok(E.pageNumberLike.test(s), `"${s}" is a page number`);
  for (const s of ['ill', 'civil', 'Chapter 3', 'vivid', 'mill', '', 'iiii']) t.ok(!E.pageNumberLike.test(s), `"${s}" is no page number`);
  // a bare number at a page's head or foot is the page's number only where it keeps in step with the pages, as the numbers of three
  // pages and more do: a plot's tick label "60" at the top of a page was taken for its number — the label left its figure, and the
  // number the page prints, at its foot, counted lost (arXiv 2611.37616); a document whose numbers keep no such step is read as before
  {
    const ln = (text, y) => ({ text, y0: y, y1: y + 10, x0: 300, x1: 312 });
    const pages = Array.from({ length: 12 }, (_, i) => ({ H: 792, i, lines: [ln('A paragraph of the page', 400), ln(String(i + 33), 760)] }));
    pages[3].lines.push(ln('60', 40));
    const isHeader = E.headerKeys(pages);
    t.ok(pages.every((p) => isHeader(p.lines[1], p.H, p.i)), 'page numbers that go up with the pages (33, 34, …): each a page number');
    t.ok(!isHeader(pages[3].lines[2], 792, 3), 'a tick label "60" at the top of the fourth page: not its number');
    t.ok(!isHeader(pages[3].lines[0], 792, 3), 'a line of the page is no running head');
    const loose = Array.from({ length: 4 }, (_, i) => ({ H: 792, i, lines: [ln(['7', '2', '19', '5'][i], 760)] })), looseH = E.headerKeys(loose);
    t.ok(loose.every((p) => looseH(p.lines[0], p.H, p.i)), 'numbers that keep no step with the pages: each still a page number, as before');
  }

  // every citation and back link of a book leads to an element that is there
  const targets = (ep) => {
    const ids = new Map(Object.entries(ep.z).filter(([k]) => k.endsWith('.xhtml')).map(([k, v]) => [k.replace('OEBPS/', ''), new Set([...strFromU8(v).matchAll(/ id="([^"]+)"/g)].map((x) => x[1]))]));
    const links = ep.pages.flatMap((pg) => [...pg.matchAll(/<a epub:type="(noteref|backlink)" href="([^"#]+)#([^"]+)"/g)].map((x) => [x[1], x[2], x[3]]));
    return { links: links.length, broken: links.filter(([, f, id]) => !ids.get(f)?.has(id)) };
  };

  // a formula drawn as a picture is described as TeX writes it: raised and lowered runs after ^ and _, a spacing accent TeX
  // set before its letter on it, a combining mark set before its glyph in a font of its own after it (∇⃗ came as "⃗∇")
  t.eq(E.texish([[0, '\u20D7'], [0, '∇·A\u20D7']]), '∇\u20D7·A\u20D7', 'description: the arrow MuPDF gives before ∇ stands on ∇');
  t.eq(E.texish([[0, '˜F'], [1, 'µν']]), 'F\u0303^{µν}', 'description: a tilde set before F is on F; a raised run after ^ in braces');
  t.eq(E.texish([[0, 'θ'], [-1, 'A→B→A']]), 'θ_{A→B→A}', 'description: a lowered run after _');
  t.eq(E.texish([[0, 'e'], [1, '∗'], [-1, 'h']]), 'e^∗_h', 'description: a single raised or lowered glyph without braces');
  t.ok(['≃', '⟶', '∼', 'ϵ', '\u20D7', 'ℏ'].every((c) => !E.safeChar(c)) && ['é', 'ê', 'µ', 'ν', 'θ', '√', '−', '≤', '→', '∞', '’', '…'].every(E.safeChar), 'WGL4: what every e-reader\'s fonts carry — ≃ ⟶ ∼ ϵ ℏ and combining arrows not, Greek, √ − ≤ → ∞ and Latin-1 yes');

  // ---------------------------------------------------------------- the owner's integrity rule (29 Nov 2026, to-do #42)
  // "the content integrity of the entire PDF should be maintained … it should be reflowable text": every word of the PDF in
  // the EPUB's text or inside a picture the conversion reports; no word of a sentence inside a formula's picture; every two
  // touching glyphs of a formula side by side in the text and on their level, a letter never split from its raised or
  // lowered mark by a picture; every glyph inside a formula's picture one its description names (a "(" drawn in the
  // picture of x⃗ ⟶ −x⃗ and written before it was shown twice) (tests/lib/epubwords.mjs). The owner's arXiv paper (not committed) when ARVIX names it.
  {
    const { integrity } = await import('../lib/epubwords.mjs');
    // the owner's WGC paper set its captions in Latin Modern with each font's FontBBox as its Ascent and Descent (some TeX
    // installations write them so): MuPDF gives those letters boxes 10 pt tall, reaching up over the wide tildes of the line
    // above. A copy of the maths paper whose Latin Modern paragraph (p. 2, small type) has those numbers, nothing else changed
    // (the old reading made two of its lines a display's picture — "subscripts" of the next line in it, the WGC paper p. 8)
    const tall = (bytes, re) => {
      const d = open(bytes), seen = new Set();
      for (let i = 0; i < d.countPages(); i++) d.loadPage(i).getObject().getInheritable('Resources').get('Font').forEach((v) => {
        const f = v.resolve(), n = String(f.get('BaseFont'));
        if (!re.test(n) || seen.has(n)) return;
        seen.add(n);
        const fd = f.get('FontDescriptor'), bb = fd.get('FontBBox');
        fd.put('Ascent', bb.get(3)); fd.put('Descent', bb.get(1)); fd.put('CapHeight', bb.get(3));
      });
      t.ok(seen.size >= 1, `fonts given their FontBBox as Ascent and Descent (${[...seen].join(', ')})`);
      return new Uint8Array(d.saveToBuffer('').asUint8Array());
    };
    const tallBoxes = tall(readFileSync(P('maths-paper.pdf')), /LMRoman\d+-Regular/);
    const files = ['maths-paper.pdf', 'maths-times.pdf', 'maths-tx.pdf', 'maths-sans.pdf', 'maths-lm.pdf', 'notes-paper.pdf', 'two-column-paper.pdf', 'federal-register-3p.pdf', 'side-by-side-subfig.pdf', 'jpeg.pdf'].map((n) => ({ name: n, bytes: readFileSync(P(n)) }));
    files.push({ name: 'maths-paper.pdf with tall Latin Modern boxes', bytes: tallBoxes });
    // (and the Times paper with its fonts' boxes as the thesis's are — NimbusRomNo9L, CMR10, CMSY10 and CMMI10 give their FontBBox as
    // Ascent and Descent there: CMSY10's descent −960, a glyph's box nearly an em under its line)
    files.push({ name: 'maths-times.pdf with the thesis\'s tall boxes', bytes: tall(readFileSync(P('maths-times.pdf')), /NimbusRomNo9L-Regu|CMR10|CMSY10|CMMI10/) });
    if (process.env.ARVIX) files.push({ name: process.env.ARVIX.split(/[\\/]/).pop(), bytes: readFileSync(process.env.ARVIX) });
    for (const { name: file, bytes } of files) for (const formulas of ['text', 'pictures']) {
      // (both settings: formulas as text where exact, and every formula in a sentence a picture of its own — the default)
      const name = `${file} (${formulas === 'text' ? 'formulas as text' : 'formulas as pictures'})`;
      const doc = open(bytes), r = await E.pdfToEpub(doc, { ...base, formulas }, undefined, engines), c = integrity(doc, r.epub, r.report);
      const where = (k) => c.pages.flatMap((p) => p[k].slice(0, 6).map((x) => `p${p.page} ${x.word || x.pair}`)).join(', ');
      t.eq(c.lost, 0, `${name}: every word of the PDF is in the EPUB — ${c.words} words, ${c.text} as text, the rest in pictures it reports${c.lost ? ` (lost: ${where('lost')})` : ''}`);
      t.eq(c.sentenceInPicture, 0, `${name}: no word of a sentence inside a formula's picture${c.sentenceInPicture ? ` (${where('sentenceInPicture')})` : ''}`);
      t.eq(c.misplaced, 0, `${name}: every two touching glyphs of a formula (${c.pairs}) side by side in the text, on their level${c.misplaced ? ` (${where('misplaced')})` : ''}`);
      t.eq(c.notDescribed, 0, `${name}: every glyph drawn in a formula's picture is one its description names — none written as text too${c.notDescribed ? ` (${c.pages.flatMap((p) => p.notDescribed.slice(0, 6).map((x) => `p${p.page} ${x.glyph} in ${x.alt}`)).join(', ')})` : ''}`);
      if (formulas === 'pictures') t.eq(c.mathsAsText, 0, `${name}: every glyph of a maths font is in a formula's picture — none written as text${c.mathsAsText ? ` (${c.pages.flatMap((p) => p.mathsAsText.slice(0, 6).map((x) => `p${p.page} ${x.glyph}`)).join(', ')})` : ''}`);
      t.eq(c.inkLost, 0, `${name}: every drawing of the PDF is in a picture of the EPUB (rules and frames apart)${c.inkLost ? ` (${c.pages.flatMap((p) => p.inkLost.slice(0, 4).map((x) => `p${p.page} [${x.box.join(', ')}] ${x.area} pt²`)).join(', ')})` : ''}`);
    }
    // the maths paper (scripts/maths-paper.tex — `bash scripts/make-maths-pdf.sh`) read as it is set
    const e = await convert(open(readFileSync(P('maths-paper.pdf'))));
    const html = e.pages.join(''), flat = html.replace(/<p class="pgno">[^<]*<\/p>|<h4 class="part">[^<]*<\/h4>/g, '').replace(/<\/?(?:i|b)>/g, '');
    const has = (s, what) => t.ok(flat.includes(s), `maths paper: ${what} — ${s}`);
    has('x⃗ ⟶ −x⃗', "TeX's long arrow, a minus and an arrow drawn into each other, is one arrow; the vector's arrow on its letter");
    // a maths glyph a reader's font may lack (WGL4 is what every e-reader's fonts carry) is a picture in the line, described;
    // what the line writes as text is not drawn in it too: the "(" before x⃗ was in its picture and in the text (to-do #42)
    const plainText = html.replace(/<head>[\s\S]*?<\/head>/g, '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ');
    t.eq([...new Set([...plainText].filter((c) => !E.safeChar(c)))].join(' '), '', 'maths paper: every character of the text is one every e-reader\'s font carries — the rest are pictures');
    t.ok(/transformations \(<img [^>]*class="m" alt="x⃗ ⟶ −x⃗" style="height:0\.\d+em;width:4\.[0-2]\d?em/.test(flat), 'maths paper: x⃗ ⟶ −x⃗ one picture in the line, the "(" before it text only (the picture 4.2 em wide, not 4.5 with the bracket)');
    t.ok(/F and <img src="images\/i\d+\.jpg" class="m" alt="F̃ ⟶ −F̃"/.test(flat), 'maths paper: an accent TeX set at the end of the words before its letter (in another font) is drawn with its letter (F + U+0303 may not be placed by a reader\'s font)');
    t.ok(/alt="≃" style="height:0\.\d+em;width:[\d.]+em;vertical-align:0\.0[1-9]em"/.test(flat), 'maths paper: ≃ a picture raised as it stands (its ink above the baseline)');
    t.ok(/B<sub>0<\/sub> · <img src="images\/i\d+\.jpg" class="m" alt="k̂"/.test(flat), 'maths paper: k̂ (a hat a reader\'s font may not place on k) a picture');
    // a word of the text keeps its raised mark as a picture beside it at its height ("Feri∗" of the owner's paper was drawn as
    // "i∗" and written "Feri": the i twice)
    t.ok(/A\. Reader<img src="images\/i\d+\.jpg" class="m" alt="\^∗" style="height:[\d.]+em;width:[\d.]+em;vertical-align:0\.[1-9]\d?em"\/> and B\. Writer/.test(flat), `maths paper: "Reader" stays a word, its raised asterisk a picture raised beside it (${(flat.match(/A\. Reader.{0,140}/) || [''])[0]})`);
    has('F<sub>µν</sub>', 'a lowered mark');
    has('min(η<sub>1</sub>, η<sub>2</sub>) ≠ 0.', 'a slash TeX drew over "=" (CMSY\'s, a glyph of no width before it) is ≠ in the text — it was "= 0"');
    has('(ê<sub>1</sub>', 'an accent TeX set apart from its letter is on it');
    has('/√2,', 'a radical in a line: "/√2" — its sign on its own line, not between "cir-" and "cular" of the line above');
    has('rad/√Hz', 'a unit under a radical');
    has('√(P<sub>rx</sub>)', 'a radicand of more than one symbol in brackets, the bracket after the lowered mark');
    has('√(N)η', 'a letter after the bar: √N·η, never √Nη');
    has('P<sup>−1/2</sup><sub>rx</sub>. Under', 'a lowered mark stacked under a raised one stays with its letter and the line, the raised mark one element');
    has('C<sup>2</sup><sub>n</sub>', 'raised and lowered marks of one letter');
    has('η = <img', 'a fraction in a line is a picture in the line, a word of its own');
    // a formula in a line keeps its own line's ink only (the radical before it hangs into the line above: "to" of that line was
    // drawn into ½), its description in characters as TeX writes it
    t.ok(/η = <img [^>]*class="m" alt="1\/2" style="height:1\.[0-5]\d?em/.test(flat), 'maths paper: ½ in a line is a line high and described "1/2" (it was 2.34 em with the line above\'s "to" in it)');
    has('alt="√(λL/π)"', 'a radical in a line described with its radicand');
    has('a factor <img', 'a fraction in display style inside a sentence');
    has('relaxes as</p>', '… stands on its own between the sentence\'s two halves');
    has('<p>towards its mean, and the fit gives the time directly.</p>', '… and the sentence goes on after it');
    t.eq((html.match(/<p class="eqno">\(\d\)<\/p>/g) || []).length, 5, 'maths paper: the five numbered displays each a picture with its number — (3) two fractions a \\qquad apart, (4) with no fraction');
    t.ok(!/\(\d\)<\/p>\s*<p>[^<]*\(\d\)/.test(html) && !/quadrature, <i>S/.test(html), 'maths paper: no display ran into a paragraph');
    check(e, 'maths paper');
    // a caption in the paper's text face on a page of plots whose labels are set in another face, more of them than of the
    // page's text: the document's text face is text on every page (the owner's lattice paper: its captions came out as display
    // pictures); in small type, with wide tildes of the extension font at 10 pt over its 6-pt subscripts — each formula a
    // picture in the line, the caption's words text
    has('<p>Figure 1: The states |<img', 'a caption on a page of plots is text, though most of the page is in another face');
    t.ok(/The states \|<img [^>]*class="m" alt="J_Q⟩" style="height:1\.[0-3]\d*em[^>]*\/> and \|<img [^>]*class="m" alt="J_Q, W_\{Q′\}⟩"[^>]*\/> in the unpolarized distributions of the negative-x region/.test(flat), `maths paper, p. 3: the caption's formulas pictures in its line, no taller than a line (${(flat.match(/Figure 1:.{0,330}/) || [''])[0]})`);
    // the same in Latin Modern, the paper's p. 2 — and in the copy whose Latin Modern letters have boxes 10 pt tall: the tildes
    // (no meaning, boxes below their own baseline, larger than the caption's letters) vote neither for the line's size nor for
    // its baseline, and a formula's picture keeps none of the next line's ink
    const latin = /associated with the \|<img [^>]*class="m" alt="J_Q, W_\{Q′\}⟩" style="height:1\.[0-3]\d*em[^>]*\/> and \|<img [^>]*class="m" alt="J_Q⟩" style="height:1\.[0-3]\d*em[^>]*\/> vectors used to derive Eq\. \(6\), where the subscripts denote the magnetic fluxes of the walls\.<\/p>/;
    t.ok(latin.test(flat), `maths paper, p. 2: a caption in small type set in Latin Modern, its formulas pictures in its line (${(flat.match(/Figure 6\..{0,420}/) || [''])[0]})`);
    {
      const tw = await convert(open(tallBoxes)), tflat = tw.pages.join('').replace(/<\/?(?:i|b)>/g, '');
      t.ok(latin.test(tflat), `… and so with letters whose boxes reach over the tildes of the line above (${(tflat.match(/Figure 6\..{0,420}/) || [''])[0]})`);
    }
    // its appendix, a page of its own, as the owner's paper set it: a display that fills the column has its number (A1) on the
    // line under it — the display's number, right-aligned, none of its brackets' ink in the formula's picture (they rise above
    // the box MuPDF gives them); and "gauge, ∇⃗·A⃗": TeX gives the arrow first, a glyph of no width right after the comma
    {
      const a2 = await convert(open(readFileSync(P('maths-paper.pdf'))), { pages: [1] }), p2 = a2.pages[0];
      t.ok(/density<\/p>\s*<div class="fig"><img [^>]*alt="equation"[^>]*\/><\/div>\s*<p class="eqno">\(A1\)<\/p>/.test(p2), 'maths paper, appendix: the number TeX set under a display that fills the column is the display\'s number');
      const eq = a2.drawn.find((d) => d.img && d.w > 6 * d.h);
      let corner = 0;
      if (eq) for (let y = Math.floor(0.92 * eq.h); y < eq.h; y++) for (let x = Math.floor(0.88 * eq.w); x < eq.w; x++) { const i = 4 * (y * eq.w + x); if (eq.img.data[i] + eq.img.data[i + 1] + eq.img.data[i + 2] < 450) corner++; }
      t.ok(eq && corner === 0 && eq.dark > 2000, `… and the display's picture holds none of the number's ink (dark pixels at its foot under the number: ${corner}; ${eq ? `${eq.w} × ${eq.h}` : 'no picture'})`);
      t.ok(/the Coulomb gauge, <img src="images\/i\d+\.jpg" class="m" alt="∇⃗ · A⃗"/.test(p2), `maths paper, appendix: "gauge, ∇⃗·A⃗" keeps its space, the arrow described on ∇ (${(p2.match(/Coulomb gauge.{0,90}/) || [''])[0]})`);
    }

    // every formula in a sentence a picture of its own, exactly as printed (the owner, 3 Dec 2026: "Just make each inline
    // expression an image and put it on the next line in it's exact form") — the default. Its edges, where TeX takes digits,
    // = ( ) and the names of functions from the text font: the edge paragraph of the appendix (scripts/maths-paper.tex)
    {
      const pe = await convert(open(readFileSync(P('maths-paper.pdf'))), { formulas: 'pictures' }), ph = pe.pages.join('').replace(/<img src="[^"]*" /g, '<img ');
      const seq = [...ph.matchAll(/<img class="m own" alt="([^"]*)"/g)].map((x) => unesc(x[1]));
      const want = ['0 < ω < m.', 'm = g =', '1', 'ψ = e^{−iωt}R(x)(cos θ, sin θ)', 'j^1 = 0,', '2 ≤ κ ≤ 5,', '10^{−6}.', 'κ', 'κ = 1', 'N = 10', '2κ', 'κ', '∆E ≈ 3', 'Γ(N, 1)', 'x ∈ [0, 1].'];
      const at = seq.indexOf(want[0]);
      t.eq(at >= 0 ? seq.slice(at, at + want.length) : seq, want, 'formulas as pictures: each formula of the edge paragraph whole — the number before a relation (0 <) and after one (= 1), a formula TeX broke over two lines in two pictures, a function\'s name with its brackets (cos θ), the sentence\'s punctuation right after it');
      for (const [s2, what] of [
        ['On the positive branch, <img class="m own" alt="0 &lt; ω &lt; m."', 'the sentence before the formula is text'],
        ['/> where convenient. For <img', '"1" of "m = g = 1", TeX\'s next line, in a picture of its own, the sentence after it text'],
        ['/> the current has <img', 'the words between two formulas text'],
        ['/>-dependence of the rate is weak (where <img', 'the hyphen of the κ-dependence and the sentence\'s bracket are text'],
        ['alt="κ = 1" style="width:[\\d.]+em;max-width:100%;height:auto"/>\\), a lattice with', 'the closing bracket of the sentence stays text'],
        ['/> sites shows the <img', 'a unit word of the sentence (sites) after "N = 10" is text'],
        ['/> term, and in 2024, <img', 'a year with the sentence\'s comma before a formula is text'],
        ['/> eV and <img', 'a unit after a word\'s room (eV) is the sentence\'s'],
      ]) t.ok(s2.includes('\\[') || s2.includes('[\\d') ? new RegExp(s2).test(ph) : ph.includes(s2), `formulas as pictures: ${what} — ${s2}`);
      // (a word's own mark — the asterisk after "Reader", a footnote's — is no formula: it stays beside its word)
      const inLine = [...ph.matchAll(/<img class="m" alt="([^"]*)"/g)].map((x) => unesc(x[1]));
      t.ok(inLine.every((a) => /^[\^_]?[∗†‡⋆]$/u.test(a)), `formulas as pictures: no formula left in a line — every one on a line of its own, only a word's mark beside its word (${inLine.join(' | ')})`);
      for (const [a, what] of [
        ['7 × 10^{−9} rad/√Hz', 'a unit TeX set in the formula (\\mathrm{rad} against /√Hz) stays in its picture'],
        ['P_{rx} ≃ 2.7 mW', 'a unit after a thin space (\\,mW) stays in its picture'],
        ['g_{aγ} ≤ 10^{−12} GeV^{−1},', 'GeV, set against its ⁻¹, stays in its picture'],
        ['(ê_1±iê_2)/√2,', 'a hat TeX set apart over its letter goes with it'],
        ['3/2', 'a fraction in a formula\'s picture described num/den'],
        ['min(η_1, η_2) ≠ 0.', 'a slash TeX drew over = described as ≠'],
        ['D_T ≃', 'the room round a relation, stretched to 0.68 em in a justified line, keeps it in its expression\'s one picture'],
        ['3.03√(λL/π)', 'a big radical of the extension font (no Unicode meaning) described with its radicand'],
      ]) t.ok(seq.includes(a), `formulas as pictures: ${what} — ${a} (${seq.filter((x) => x.includes(a.slice(0, 4))).join(' | ')})`);
      t.ok(seq.some((x) => x.includes('√(λL/π)')), `formulas as pictures: a radicand in brackets in the description (${seq.filter((x) => x.includes('√')).join(' | ')})`);
      check(pe, 'maths paper, formulas as pictures');
    }

    // the cases of the owner's papers of 3 Dec 2026 (the regression set), as the two test papers set them — each one checked to
    // fail with its fix taken out. The maths paper's last page: two fractions side by side in one display wider than its
    // column, its number under it flush at the column's edge (the Thirring paper's (A11): the first denominator's line took in
    // the second numerator — MuPDF gives "] = (" one span on three baselines); a page of plots set as a table of numbers in a
    // smaller face, its 10-pt lines text, not headings; "d+1dimensional" (the Z2 paper's title), the word the sentence's; a
    // table note's label before its first word (the Thirring paper's "ᵃNext"); the comma of a subscript p_{T,J} over the
    // formula of the next line (the lattice paper), never in that formula's picture (the integrity check above holds it)
    {
      const pe = await convert(open(readFileSync(P('maths-paper.pdf'))), { formulas: 'pictures' }), p3 = pe.pages[2].replace(/<img src="[^"]*" /g, '<img ');
      t.ok(/decays\.<\/p>\s*<div class="fig"><img alt="equation"[^>]*\/><\/div>\s*<p class="eqno">\(A2\)<\/p>/.test(p3), `maths paper, p. 3: two fractions side by side, one display's picture, its number under it (${(p3.match(/decays.{0,220}/s) || [''])[0]})`);
      t.ok(!/<h[23]>/.test(p3) && p3.includes('<p>Posing <img'), 'maths paper, p. 3: on a page of plots whose numbers outnumber its words, the text is no heading');
      t.ok(p3.includes('alt="d+1" style="width:') && /alt="d\+1"[^>]*\/>dimensional space\.<\/p>/.test(p3), `maths paper, p. 3: "d+1" a picture, "dimensional" the sentence's (${(p3.match(/closes on itself.{0,160}/) || [''])[0]})`);
      t.ok(p3.includes('<p><sup><i>a</i></sup>Next point, <img'), `maths paper, p. 3: a table note's label stays beside its first word (${(p3.match(/.{0,40}Next point.{0,40}/) || [''])[0]})`);
      t.ok(/The cuts are <img class="m own" alt="p_\{T,J\} &gt; 15"[^>]*\/> GeV and<br\/>the rapidity <img class="m own" alt="0\.01 &lt; y &lt; 0\.20"/.test(p3), `maths paper, p. 3: the subscript's comma in its own formula, the formula under it without it (${(p3.match(/The cuts are.{0,260}/) || [''])[0]})`);
      const e3 = (await convert(open(readFileSync(P('maths-paper.pdf'))))).pages[2];
      t.ok(/<p class="eqno">\(A2\)<\/p>/.test(e3) && !/<h[23]>/.test(e3) && e3.includes('<sup><i>a</i></sup>Next point'), 'maths paper, p. 3, formulas as text: the same number, no heading, the note\'s label');
    }
    // a line of a sentence is never drawn into a display's picture (the owner's NLS paper, Thirring paper and thesis, 3 Dec 2026 —
    // 46 such lines), as the maths paper's pages 4 and 5 set the cases, each checked to fail with its fix taken out: a fraction
    // and a matrix TeX set taller than a line inside a sentence ("it blows up at t = ±π/(4|α²−β²|) if α ≠ β", NLS p. 18; "where
    // H_D = (m ∂ₓ; −∂ₓ −m) and I is …", Thirring p. 4) — the formula whole in its picture, its part in the sentence's line with it,
    // the sentence's halves text round it; words TeX set inside a display ("+ (sextic term).") the display's; the rows of a list
    // whose second lines are the sentence's (NLS p. 29); "One has" right over a display that rises towards it (NLS p. 33); a
    // paragraph's line that is mostly maths under a display (a thesis, p. 151)
    for (const formulas of ['pictures', 'text']) {
      const pe = await convert(open(readFileSync(P('maths-paper.pdf'))), { formulas }), [p4, p5] = [pe.pages[3], pe.pages[4]].map((x) => x.replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, ''));
      const w = `maths paper, pp. 4 – 5 (${formulas === 'text' ? 'formulas as text' : 'formulas as pictures'})`, fig = '\\s*<div class="fig"><img alt="equation"\\/><\\/div>\\s*';
      const words = (x) => unesc(x.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
      t.ok(new RegExp(`it blows up at</p>${fig}<p>if `).test(p4), `${w}: "t = ±" and its fraction one display between the sentence's halves (${(p4.match(/where.{0,200}/s) || [''])[0]})`);
      t.ok(p4.includes(formulas === 'text' ? '<p>if <i>α</i> ≠ <i>β</i> and stays bounded otherwise' : '<p>if <img class="m own" alt="α ≠ β"/> and stays bounded otherwise'), `${w}: "if α ≠ β" the sentence's, after the display — ≠ with its slash (${(p4.match(/<p>if .{0,90}/) || [''])[0]})`);
      t.ok(new RegExp(`<p>where</p>${fig}<p>and `).test(p4), `${w}: "H_D =" and its matrix one display between "where" and "and I is …" (${(p4.match(/operator reads.{0,260}/s) || [''])[0]})`);
      t.ok(new RegExp(`<p>A last display keeps its words:</p>${fig}`).test(p4) && !/sextic/.test(words(p4)), `${w}: words TeX set in a display are the display's — "sextic term" not in the text`);
      const list = p5.split('Finally')[0];
      t.ok(!list.includes('<div class="fig">') && (words(list).match(/and all the other parameters are zero\./g) || []).length === 5, `${w}: every row of the list text — no display among them, each row's "and all the other parameters are zero." its own`);
      t.ok(new RegExp(`<p>One has</p>${fig}<p>and the other three are alike\\. The pressure relaxes as</p>${fig}<p>where `).test(p5) && words(p5).includes('The non-equilibrium part decays.'), `${w}: "One has" text over its display; the line under the second display that is mostly maths a paragraph's (${(p5.match(/One has.{0,320}/s) || [''])[0]})`);      // page 6: a fraction set in a sentence (TeX's text style, its pieces at script size) right under a display — one display
      // between the sentence's halves, after "we obtain" (it was read before it: the halves' tops 0.5 pt apart), apart from the
      // display above (it joined that display, whose picture took "Hence, for sufficiently small": arXiv 2612.03523, p. 8); and a
      // paragraph's last line that is a formula and a citation, "Re = 1 [2].", the paragraph's (it was drawn as a display with its
      // citation: arXiv 2611.41624, p. 9)
      const p6 = pe.pages[5].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
      t.ok(new RegExp(`<p>Recall the definition of the value function</p>${fig}<p>we obtain</p>${fig}<p>\\. Hence, for sufficiently small `).test(p6), `${w}, p. 6: the display, then "we obtain", the fraction's own display, ". Hence, for sufficiently small …" (${(p6.match(/Recall.{0,300}/s) || [''])[0]})`);
      t.ok(p6.includes(`for rods below<br/>${formulas === 'text' ? '<i>Re</i> = 1' : '<img class="m own" alt="Re = 1"/>'} [<a epub:type="noteref" href="p0001.xhtml#ref-2" id="cite-2-3">2</a>].</p>`), `${w}, p. 6: "Re = 1 [2]." the paragraph's last line, its citation linked (${(p6.match(/rods below.{0,200}/s) || [''])[0]})`);
      // page 7, of one column, what the downloaded arXiv papers showed (each seen to fail before its fix): a fraction with a radical
      // set in the sentence's line under a display that leaves no room under it — "Then End(A) is the ring O = Z[(1+√5)/2], and …";
      // its radical's box reached up into the display, and the display's picture took the fraction and the sentence (arXiv
      // 2612.02246, p. 3), or, set tighter, the next line's fractions through it (the display's box touched the fraction's
      // diagonally, then the two were taken for one row); the two parts of "n/(n−2f)" one picture, the sentence's line touching only
      // the denominator (arXiv 2612.02170, p. 1); "O7⁻" one formula (its raised minus stood at the next word's room); a line of a
      // paragraph with "=ᵈ" set over its relation (\stackrel) and the line under it one paragraph (arXiv 2612.01941, p. 4); a list's
      // item set in by its label's room a paragraph's (p. 4 of the same paper); and a table of numbers set in small type with ± and
      // ×10⁻⁶, a table's picture, not paragraphs (arXiv 2612.02035, p. 26)
      const p7 = pe.pages[6].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
      // (the ring's fraction its own display, or — its radical and denominator stacked parts of the sentence's line, since 4 Dec 2026 —
      // a picture in its sentence: "O = Z[" drawn with it, or written and the fraction drawn)
      t.ok(new RegExp(`the genus 2 curve</p>${fig}<p>Then (?:<img class="m own" alt="End\\(A\\)"/>|End\\(<i>A</i>\\)) is the ring(?:</p>${fig}<p>\\], and| <img class="m own" alt="O = Z\\[ ?\\(1\\+√5\\)/2"/>\\], and| <i>O</i> = Z\\[<img class="m" alt="\\(1\\+√5\\)/2"/>\\], and| <img class="m own" alt="O = Z\\[ ?\\(1\\+√5\\)/2 ?\\],"/> and) Condition 1\\.2 is satisfied`).test(p7), `${w}, p. 7: the curve's display, then "Then End(A) is the ring", the ring's fraction its own display or a picture in its sentence — its closing bracket with it or after it —, "and Condition 1.2 …" (${(p7.match(/the genus 2.{0,400}/s) || [''])[0]})`);
      t.ok(new RegExp(`the coefficient of the vote is</p>${fig}<p>for odd (?:<img class="m own" alt="n"/>|<i>n</i>) and</p>${fig}<p>for even `).test(p7), `${w}, p. 7: "κ(MV) = (n−1)/(n−2f+1)" and "n/(n−2f)" each one display between the sentence's pieces (${(p7.match(/vote is.{0,300}/s) || [''])[0]})`);
      t.ok(p7.includes(formulas === 'text' ? 'an O7<sup><i>−</i></sup>-plane' : 'an <img class="m own" alt="O7^−"/>-plane'), `${w}, p. 7: "O7⁻" one formula (${(p7.match(/supports an.{0,80}/) || [''])[0]})`);
      const incr = (p7.match(/<p>For all [\s\S]*?<\/p>/) || [''])[0];
      t.ok(incr.includes('the additive increment') && incr.includes('where the indicator is that of an event') && !incr.includes('<div'), `${w}, p. 7: the line with "=ᵈ" and the line under it one paragraph (${incr.slice(0, 300)})`);
      t.ok(/<p><i>ii\) For all<\/i>[\s\S]*?and the factors are independent\.<\/i><\/p>/.test(p7), `${w}, p. 7: the item "ii)" a paragraph, its next line with it (${(p7.match(/ii\).{0,200}/) || [''])[0]})`);
      t.ok(/<div class="fig tbl"><img alt="table"\/><\/div>/.test(p7) && !/0\.060|±/.test(words(p7)), `${w}, p. 7: the table of numbers one picture, none of its cells a paragraph`);
      // one letter of a maths font alone on its line ("i", as the header "J" over a table's columns of arXiv 2612.02128, p. 19):
      // kept — the lone-letter rule made it maths, and the rule that drops a lone speck from the displays dropped it from the page
      t.ok(p7.includes(`<p>${formulas === 'text' ? '<i>i</i>' : '<img class="m own" alt="i"/>'}</p>\n<p>The distances shrink`), `${w}, p. 7: the lone "i" kept, on its line (${(p7.match(/.{0,80}The distances shrink/s) || [''])[0]})`);
      // page 8, of one column, what arXiv 2612.02647 showed (each seen to fail before its fix): two displays whose fractions' bars
      // have one extent — (A3) and (A5), as its (E.15) and (E.17) — with sentences between them: the bars were taken for a table's
      // rules and the "table" took "Inserting this expansion …" and "The behaviour is …", their centres left of the bars (p. 40);
      // and a footnote with a sum and a fraction in display style in its sentence: the sentence's start, in the note's small type,
      // was drawn into the formula's picture — then, its sentence kept, the formula stood between two notes, the second without
      // its label, and here (the ∑ a line of its own beside the words) it was drawn twice, the second time empty (p. 36)
      const p8 = pe.pages[7].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
      t.ok(!p8.includes('fig tbl') && new RegExp(`<p>Inserting this expansion into the combination above, the terms with half-integer powers of (?:<img class="m own" alt="N"/>|<i>N</i>) again cancel, leaving</p>${fig}<p class="eqno">\\(A4\\)</p>`).test(p8), `${w}, p. 8: no table; the sentence between (A3) and (A4) a paragraph (${(p8.match(/\(A3\).{0,300}/s) || [''])[0]})`);
      t.ok(/The behaviour is qualitatively different in this region\.<sup><a epub:type="noteref" href="#fn-8-1" id="fnref-8-1">1<\/a><\/sup> Using the inner expansions in the sum, we find<\/p>\s*<div class="fig"><img alt="equation"\/><\/div>\s*<p class="eqno">\(A5\)<\/p>/.test(p8), `${w}, p. 8: "The behaviour is …" a paragraph with its note's mark, then (A5) (${(p8.match(/\(A4\).{0,400}/s) || [''])[0]})`);
      t.ok(/<hr class="fn"\/>\s*<p class="fnote" id="fn-8-1" epub:type="footnote"><sup><a epub:type="backlink" href="#fnref-8-1">1<\/a><\/sup>We have used the identity <img class="m own" alt="equation"\/> and the definition of the Catalan numbers\.<\/p>\s*$/.test(p8.replace(/<\/section>[\s\S]*$/, '')), `${w}, p. 8: the note one paragraph, linked, its formula a picture on a line of its own inside it (${(p8.match(/<hr class="fn"\/>.{0,400}/s) || [''])[0]})`);
    }
    // footnotes linked both ways (to-do #42h — the owner, 3 Dec 2026: "I want, citations, footnotes, everything!!!"): the notes
    // paper (scripts/notes-paper.tex) — the authors' ∗ and †, a mark after a word, after a lone letter, after "(GPI)" (the
    // Federal Register's "(MCAS)⁸" was drawn as a formula), after a citation, in a formula's picture (σ_gg⁴), an exponent between
    // a mark and its note (10⁴, no mark), a note LaTeX broke into the next column, a word broken at the column's foot under its
    // notes ("com-" / "pletes") — each seen to fail before its fix, here or on the owner's papers
    for (const formulas of ['pictures', 'text']) {
      const w = `notes paper (${formulas === 'text' ? 'formulas as text' : 'formulas as pictures'})`;
      const pe = await convert(open(readFileSync(P('notes-paper.pdf'))), { formulas }), p1 = pe.pages[0].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
      const notes = [...p1.matchAll(/<p class="fnote"([^>]*)>([\s\S]*?)<\/p>/g)];
      t.ok(notes.length === 9 && notes.every((n, k) => n[1] === ` id="fn-1-${k + 1}" epub:type="footnote"` && n[2].startsWith(`<sup><a epub:type="backlink" href="#fnref-1-${k + 1}">`)),
        `${w}: nine notes, each with its id and its label a link back to its mark (${notes.map((n) => n[1] + ' ' + n[2].slice(0, 70)).join(' | ')})`);
      const ref = (k) => `<a epub:type="noteref" href="#fn-1-${k}" id="fnref-1-${k}">`;
      for (const [k, s2, what] of [[1, `Lindqvist<sup>${ref(1)}*</a></sup>`, "the first author's ∗ (Latin Modern Roman's asterisk, mapped to U+2217: written *)"], [2, `Okafor<sup>${ref(2)}†</a></sup>`, "the second author's †"],
        [3, `(GPI)<sup>${ref(3)}1</a></sup>`, 'after a bracket of words, as text'], [4, `[<a epub:type="noteref" href="p0001.xhtml#ref-1" id="cite-1-1">1</a>]<sup>${ref(4)}2</a></sup>`, 'after a citation (itself linked to the list’s one entry, under its heading "References")'],
        [5, `balloon B<sup>${ref(5)}3</a></sup>`, 'after a lone letter of the text'], [7, `segments<sup>${ref(7)}5</a></sup>`, 'after a word'],
        [8, `pointing<sup>${ref(8)}6</a></sup> completes`, 'after a word; "com-" at the column\'s foot over its notes joined to "pletes"'], [9, `flight<sup>${ref(9)}7</a></sup>`, 'in the second column']])
        t.ok(p1.includes(s2), `${w}: note ${k}'s mark ${what} — ${s2}`);
      t.ok(formulas === 'text' ? p1.includes(`<i>σ</i><sub><i>gg</i></sub><sup>${ref(6)}4</a></sup>`) && p1.includes('about 10<sup>4</sup> in') : p1.includes(`${ref(6)}<img class="m own" alt="σ_{gg}^4"/></a>`) && p1.includes('about <img class="m own" alt="10^4"/> in'),
        `${w}: note 4's mark after σ_gg (${formulas === 'text' ? 'text' : 'in its picture: the picture links'}); 10⁴ after it, before the note, no mark (${(p1.match(/cross section.{0,200}/) || [''])[0]})`);
      t.ok(notes[7] && notes[7][2].includes('The pointing system uses') && notes[7][2].includes('has not happened since the field of view was widened.') && !/<p class="fnote">/.test(p1),
        `${w}: note 6, broken by LaTeX into the second column, is one note — its rest joined to it`);
    }
    // an author's raised marks apart by commas, an affiliation and a note — "Yunes^{1,¶}" (arXiv 2612.02660, p. 1): the note is
    // linked to its label among them (the ¶ written beside "1," was linked to nothing); a raised mark of the text, after the authors'
    // lines, still wins over a label among an author's marks
    {
      const one = E.linkNotes('<p>and Nicolás Yunes<sup>1,<i>¶</i></sup></p><hr class="fn"/><p class="fnote"><sup><i>¶</i></sup> nyunes@illinois.edu</p>', 1);
      t.ok(one.includes('Yunes<sup>1,<a epub:type="noteref" href="#fn-1-1" id="fnref-1-1"><i>¶</i></a></sup>') && one.includes('<p class="fnote" id="fn-1-1" epub:type="footnote"><sup><a epub:type="backlink" href="#fnref-1-1"><i>¶</i></a></sup>'),
        `a note's label among an author's raised marks is linked, that label alone (${one})`);
      const two = E.linkNotes('<p>Ann Smith<sup>1,2</sup> and Bo Li<sup>2</sup></p><p>The method<sup>1</sup> works.</p><hr class="fn"/><p class="fnote"><sup>1</sup> A note on the method.</p>', 1);
      t.ok(two.includes('method<sup><a epub:type="noteref" href="#fn-1-1" id="fnref-1-1">1</a></sup>') && two.includes('Smith<sup>1,2</sup>'), `a raised mark of the text wins over an author's marks that hold its label (${two})`);
    }
    // an author line set in STIX, whose STIXGeneral is a maths font by its name and the text's face — "Francesca Zucchelli^{a,∗}, …"
    // (arXiv 2611.41624, p. 1): the name stays text, its marks raised after it (the name was drawn into a formula's picture with its
    // marks); the fonts here are named as the paper's and set with Helvetica's widths
    {
      const { integrity } = await import('../lib/epubwords.mjs');
      const hv = new m.Font('Helvetica'), adv = (c) => hv.advanceGlyph(hv.encodeCharacter(c.codePointAt(0)), 0);
      const widths = Array.from({ length: 95 }, (_, i) => Math.round(adv(String.fromCharCode(32 + i)) * 1000));
      const stix = (d, name, uni) => d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: name, Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 126, Widths: widths, ...(uni ? { ToUnicode: d.addStream(cmap(uni), {}) } : {}) });
      const fonts = (d) => ({ F7: stix(d, 'STIXGeneral-Regular'), F8: stix(d, 'STIXGeneral-Italic'), F9: stix(d, 'STIXMath-Regular', [['2A', '2217']]) });
      let x = 72;
      const put = (f, z, s, dy = 0) => { const op = `BT /${f} ${z} Tf ${x.toFixed(2)} ${(700 + dy).toFixed(2)} Td (${pdfStr(s)}) Tj ET`; x += [...s].reduce((a, c) => a + adv(c), 0) * z; return op; };
      const line = [put('F7', 12, 'Francesca Zucchelli'), put('F8', 8, 'a', 4.2), put('F7', 8, ',', 4.2), put('F9', 8, '*', 4.2), put('F7', 12, ', Bastien Chopard'), put('F8', 8, 'a', 4.2), put('F7', 12, ' and Jonas Latt'), put('F8', 8, 'a', 4.2)];
      const doc = mk([{ fonts, content: [...line, para(72, 660, filler(4).map((l) => l.replace(/w/g, 'u')), 'F7', 11)].join('\n') }]);
      for (const formulas of ['pictures', 'text']) {
        const se = await convert(doc, { formulas }), sc = integrity(doc, se.epub, se.report), sp = se.pages[0].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
        t.ok(/Francesca Zucchelli<sup>/.test(sp) && !/alt="[^"]*Zucchelli/.test(sp) && sc.sentenceInPicture === 0 && sc.lost === 0,
          `an author's marks after a name set in STIX (${formulas}): the name text, its marks raised after it (${(sp.match(/Francesca.{0,200}/s) || [''])[0]} | ${JSON.stringify(sc.pages[0].sentenceInPicture)})`);
      }
    }
    // the check: a running head's words are matched last — they have a way of their own to be found (kept on an earlier page, or in
    // the page's marker); the running head "Drag, lift and torque closures …", kept on page 1, took page 6's "and" from a line written
    // as text inside a display's region, which then counted as a sentence's word in a formula's picture (arXiv 2611.41624, p. 6).
    // Made here: the same head on two pages, page 2's line with its one "and" written as text and reported inside a display's region
    {
      const { integrity } = await import('../lib/epubwords.mjs');
      const doc = mk([1, 2].map((n) => ({ content: [para(72, 760, ['Drag, lift and torque closures for particle-laden flows'], 'F1', 9), para(72, 700, filler(6)),
        para(72, 600, ['The particles settle slowly in the channel, and the wall shear rate stays below its']), para(300, 40, [String(n)], 'F1', 9)].join('\n') })));
      const se = await convert(doc), y = 792 - 600;
      se.report[1].regions = [...(se.report[1].regions || []), ['eq', 60, y - 12, 560, y + 4]];
      const sc = integrity(doc, se.epub, se.report);
      t.ok(sc.pages[1].sentenceInPicture.length === 0 && sc.lost === 0, `the check: a running head's "and", kept on page 1, does not take the "and" of a line written as text inside a display's region on page 2 (${JSON.stringify(sc.pages[1].sentenceInPicture)}, lost ${sc.lost})`);
    }
    // author–year citations linked to their entries (to-do #42i — the owner, 3 Dec 2026: "I want, citations, footnotes,
    // everything!!!"): the citations paper (scripts/cites-paper.tex — natbib's authoryear in two columns, the list with a hanging
    // indent; "Cody et al., 2014", "Liu et al. (2015)", "Hunt & Reffert (2021, 2023)", "Smith (2014a,b)", "van der Walt et al.",
    // "Ortiz-León et al.", the "Gaia Collaboration et al.") with hyperref's links and without, and the numbered paper
    // (scripts/cites-numbered.tex — "1." labels, "References" in the text's size and weight, an appendix after the list)
    {
      const AY = [4, 3, 5, 10, 7, 11, 11, 1, 1, 2, 2, 8, 8, 9, 14, 14, 15, 16, 16, 13, 13, 6, 6, 7, 7, 4, 4, 3, 3, 5, 5, 10, 4, 15, 15, 13, 13];
      for (const [file, formulas] of [['cites-paper.pdf', 'pictures'], ['cites-paper-nolinks.pdf', 'pictures'], ['cites-paper.pdf', 'text']]) {
        const w = `citations paper (${file}, formulas as ${formulas})`;
        const e = await convert(open(readFileSync(P(file))), { formulas }), all = e.pages.join('\n');
        const cites = [...all.matchAll(/<a epub:type="noteref" href="p\d{4}\.xhtml#ref-(\d+)" id="cite-\d+-\d+">([^<]*)<\/a>/g)];
        t.eq(cites.map((c) => +c[1]), AY, `${w}: every citation linked to its entry, in order (${cites.map((c) => c[2] + '→' + c[1]).join(', ')})`);
        const entries = [...all.matchAll(/<p class="ref" id="ref-(\d+)" epub:type="endnote">(<a epub:type="backlink" href="p\d{4}\.xhtml#(cite-\d+-1)">([^<]*)<\/a>)?/g)];
        t.ok(entries.length === 16 && entries.every((x, k) => +x[1] === k + 1) && entries.filter((x) => x[2]).length === 15,
          `${w}: sixteen entries, each a paragraph with its id; the fifteen cited link back with their authors and year (${entries.map((x) => x[1] + ':' + (x[4] || '—')).join(' | ')})`);
        t.ok(entries.filter((x) => x[3]).every((x) => all.includes(`id="${x[3]}"`)), `${w}: every link back leads to a citation`);
        t.ok(/<p>In 2022, the observing programme/.test(all) && /Lorden’s procedure \(1971\)/.test(all),
          `${w}: a year that cites nothing stays text; "Lorden’s procedure (1971)" — the name and its year apart — is not guessed`);
        check(e, w);
      }
      // citations inside a table drawn as a picture: listed under it, each linked to its entry ("Cited in the table above: …") — in
      // the picture alone they were no links, and their entries cited by nothing (arXiv 2612.02782, a table of methods and their
      // sources: 8 citations; 2612.02170's alphabetic labels)
      for (const L of [['1', '2', '3'], ['AS23', 'BN83', 'CW19']]) {
        const tx = (x, y, s) => `BT /F1 10 Tf ${x} ${y} Td (${pdfStr(s)}) Tj ET`;
        const e = await convert(mk([{ content: [
          para(72, 720, ['Results'], 'F2', 13),
          para(72, 694, [`We compare the two methods of the survey [${L[0]}] in the table below, which sums up what`, 'each of them reports on the data sets of the year, as their authors give it.']),
          '0 g 150 646 310 0.6 re f 150 628 310 0.4 re f 150 586 310 0.6 re f',
          tx(160, 633, 'Method'), tx(300, 633, 'Source'), tx(400, 633, 'Error (%)'),
          tx(160, 614, 'Alpha'), tx(300, 614, `[${L[1]}]`), tx(400, 614, '4.1'), tx(160, 596, 'Beta'), tx(300, 596, `[${L[2]}]`), tx(400, 596, '2.7'),
          para(72, 560, ['Both methods were run on the same machine with the same settings, and the second is', 'the better of the two by a clear margin on every set of data that we tried.']),
          para(72, 500, ['References'], 'F2', 13),
          para(72, 476, [`[${L[0]}] A. Author and S. Author, A survey of methods, J. Comput. Phys. 412 (2023) 1-20.`, `[${L[1]}] B. Author and N. Author, The alpha method, Phys. Rev. E 101 (1983) 1-9.`,
            `[${L[2]}] C. Author and W. Author, The beta method, Comput. Math. Appl. 77 (2019) 33-45.`], 'F1', 10, 13),
        ].join('\n') }])), p1 = e.pages[0].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
        const w = `citations in a table drawn as a picture (${L.join(', ')})`;
        t.ok(new RegExp(`<div class="fig tbl"><img alt="table"/></div>\\s*<p class="cites">Cited in the table above: \\[<a epub:type="noteref" href="p0001\\.xhtml#ref-2" id="cite-2-1">${L[1]}</a>\\]; \\[<a epub:type="noteref" href="p0001\\.xhtml#ref-3" id="cite-3-1">${L[2]}</a>\\]</p>`).test(p1),
          `${w}: listed under it, each linked to its entry (${(p1.match(/<div class="fig tbl">.{0,400}/s) || [''])[0]})`);
        t.ok([1, 2, 3].every((k) => new RegExp(`<p class="ref" id="ref-${k}" epub:type="endnote"><a epub:type="backlink" href="p0001\\.xhtml#cite-${k}-1">\\[${L[k - 1]}\\]</a>`).test(p1)), `${w}: every entry linked back to its citation`);
        check(e, w);
      }
      // fonts that declare their glyphs 0.45 em tall, standing on the baseline (TeXGyreTermesX, LinLibertineT: MuPDF's box of every
      // letter from the baseline up 0.45 em — ascenders and descenders stood out of every line, were taken for drawings, and five
      // "figures" cut a bibliography in pieces, four of its citations lost: arXiv 2612.02170): the citations paper, its text fonts
      // so declared, reads as it is
      {
        const d = open(readFileSync(P('cites-paper.pdf'))), done = new Set();
        for (let i = 0; i < d.countPages(); i++) d.loadPage(i).getObject().getInheritable('Resources').get('Font').forEach((v) => {
          const f = v.resolve(), bf = String(f.get('BaseFont'));
          if (!/LMRoman/.test(bf) || done.has(bf)) return;
          done.add(bf); f.get('FontDescriptor').put('Ascent', 450); f.get('FontDescriptor').put('Descent', 0);
        });
        const short = new Uint8Array(d.saveToBuffer('').asUint8Array()), e = await convert(open(short), { formulas: 'pictures' }), all = e.pages.join('\n');
        const cites = [...all.matchAll(/<a epub:type="noteref" href="p\d{4}\.xhtml#ref-(\d+)" id="cite-\d+-\d+">/g)];
        t.ok(done.size >= 3 && !/<div class="fig/.test(all), `fonts declaring boxes 0.45 em tall on the baseline (${[...done].join(' ')}): no letter taken for a drawing (${(all.match(/<div class="fig/g) || []).length} pictures)`);
        t.eq(cites.map((c) => +c[1]), AY, 'fonts declaring short boxes: every citation linked to its entry, as in the paper as it is');
        const { integrity: integShort } = await import('../lib/epubwords.mjs'), sc = integShort(open(short), e.epub, e.report);
        t.ok(sc.lost === 0 && sc.outOfOrder === 0 && sc.inkLost === 0, `fonts declaring short boxes: nothing lost, nothing out of order, no drawing left out (lost ${sc.lost}, out of order ${sc.outOfOrder}, drawings ${sc.inkLost})`);
        check(e, 'citations paper, fonts declaring short boxes');
      }
      const e = await convert(open(readFileSync(P('cites-numbered.pdf'))), { formulas: 'pictures' }), p1 = e.pages[0];
      t.eq([...p1.matchAll(/<a epub:type="noteref" href="p0001\.xhtml#ref-(\d+)"/g)].map((c) => +c[1]), [1, 2, 3, 4, 6, 2, 5, 3, 6],
        'numbered paper: "[1, 2]", "[3]", "[4–6]", "[2]", "[5]", "[3, 6]" linked to the entries labelled "1." … "6."');
      const ents = [...p1.matchAll(/<p class="ref" id="ref-(\d+)" epub:type="endnote"><a epub:type="backlink" href="[^"]+">(\d+)\.<\/a> /g)];
      t.ok(ents.length === 6 && ents.every((x, k) => +x[1] === k + 1 && +x[2] === k + 1), `numbered paper: six entries labelled "1." … "6.", each linked back (${ents.map((x) => x[1]).join(',')})`);
      t.ok(/<h3>References<\/h3>/.test(p1) && /<h3>Appendix: the measurements<\/h3>\s*<p>The measurements/.test(p1),
        'numbered paper: "References" in the text\'s size a heading; the appendix after the list a heading and a paragraph of its own');
      check(e, 'numbered paper');
      // Springer's LNCS sets its "n." labels right-aligned in a box: "9." starts half an em right of "10." — they were outside the
      // list's left, and the list was read as author–year entries (arXiv 2612.01861: no citation linked)
      const rows = [], au = ['Al-Hourani, A., Kandeepan, S.', 'Bi, S., Zhang, Y.J.A.', 'Bloch, M., Barros, J.', 'Chen, X., Li, Q.', 'Ding, Z., Fan, P.',
        'Fang, F., Xu, Y.', 'Gu, Y., Zhang, Q.', 'Guo, H., Liang, Y.C.', 'Han, R., Bai, L.', 'Islam, S.M.R., Dobre, O.A.', 'Jeong, S., Simeone, O.'];
      au.forEach((a, k) => {
        const y = 600 - 26 * k, lab = `${k + 1}.`;
        rows.push(para(72 + (2 - String(k + 1).length) * 5.56, y, [lab], 'F1', 10), para(90, y, [`${a}: A study of offloading number ${k + 1}. IEEE Trans. Wirel.`], 'F1', 10),
          para(90, y - 12, [`Commun. ${10 + k}(${k + 1}), ${100 + k}-${110 + k} (20${10 + k}).`], 'F1', 10));
      });
      const lncs = await convert(mk([{ content: [para(72, 740, ['Introduction'], 'F2', 14),
        para(72, 712, ['Edge servers run the tasks of nearby devices [1, 2], and relays extend their reach [10].', 'The rest of this note compares the two designs and their costs in some detail.'], 'F1', 10),
        para(72, 640, ['References'], 'F2', 12), ...rows].join('\n') }]), { formulas: 'pictures' });
      const lx = lncs.pages[0];
      t.eq([...lx.matchAll(/<a epub:type="noteref" href="p0001\.xhtml#ref-(\d+)"/g)].map((c) => +c[1]), [1, 2, 10],
        `labels "1." … "11." set right-aligned (LNCS): the citations linked to their entries (${lx.slice(lx.indexOf('Edge'), lx.indexOf('Edge') + 300)})`);
      t.eq((lx.match(/<p class="ref" id="ref-\d+" epub:type="endnote">/g) || []).length, 11, 'labels set right-aligned: eleven entries');
    }
    // the Federal Register's pages: no footnote rule over "SUMMARY:" (its text stays the page's), nine and six notes linked,
    // "(MCAS)⁸" text, note 12 broken into the next column one note
    {
      const fr = await convert(open(readFileSync(P('federal-register-3p.pdf'))), { formulas: 'pictures' }), [f1, f2, f3] = fr.pages;
      t.ok(!f1.includes('class="fnote"') && f1.includes('<p><b>SUMMARY:</b> The FAA proposes'), 'Federal Register p. 1: the rule over "SUMMARY:" is no footnote rule — its paragraphs stay the page\'s');
      const ids = (x, p) => [...x.matchAll(new RegExp(`<p class="fnote" id="fn-${p}-(\\d+)" epub:type="footnote">`, 'g'))].length, refs = (x) => (x.match(/epub:type="noteref" href="#fn-/g) || []).length;
      t.ok(ids(f2, 2) === 9 && refs(f2) === 9 && ids(f3, 3) === 6 && refs(f3) === 6, `Federal Register pp. 2 – 3: nine and six notes, each linked to its mark (${ids(f2, 2)}/${refs(f2)}, ${ids(f3, 3)}/${refs(f3)})`);
      t.ok(f2.includes('(MCAS)<sup><a epub:type="noteref" href="#fn-2-8" id="fnref-2-8">8</a></sup>'), 'Federal Register p. 2: "(MCAS)⁸" — the mark is text, linked, not a formula on a line of its own');
      t.ok(/<p class="fnote" id="fn-3-3"[^>]*>[\s\S]*?The magnitude of the command[\s\S]*?altitude and airspeed[\s\S]*?<\/p>/.test(f3) && !/<p class="fnote">/.test(f3), 'Federal Register p. 3: note 12, broken into the next column, is one note');
    }
    // the Times paper's note with the thesis's tall boxes: its rule is no underline of the line over it (that line's box reached
    // down to it), nor of the note's line (the raised number's box reached up to it)
    {
      const d = open(tall(readFileSync(P('maths-times.pdf')), /NimbusRomNo9L-Regu|CMR10|CMSY10|CMMI10/)), x = (await convert(d, { formulas: 'pictures' })).pages[0];
      t.ok(x.includes('<p class="fnote" id="fn-1-1" epub:type="footnote">') && x.includes('epub:type="noteref" href="#fn-1-1"'), 'the Times paper with the thesis\'s tall boxes: its footnote found under its rule and linked');
    }
    // the check sees a negation lost: "≠" written "=" (the text setting wrote "min(η₁, η₂) = 0" until 3 Dec 2026 — a slash TeX
    // draws over "=" is a combining mark, which a word's skeleton and the maths pairs leave out)
    {
      const { integrity } = await import('../lib/epubwords.mjs'), { zipSync } = await import('fflate');
      const doc = open(readFileSync(P('maths-paper.pdf'))), r = await E.pdfToEpub(doc, base, undefined, engines), z = unzipSync(r.epub), f = 'OEBPS/p0001.xhtml';
      const before = integrity(doc, r.epub, r.report);
      t.ok(strFromU8(z[f]).includes(') ≠ 0.') && before.misplaced === 0, `the text writes ≠ and the check finds it (misplaced ${before.misplaced})`);
      z[f] = new TextEncoder().encode(strFromU8(z[f]).replace(') ≠ 0.', ') = 0.'));
      const after = integrity(doc, zipSync(z), r.report);
      t.ok(after.pages[0].misplaced.some((x) => /negation lost/.test(x.pair)), `the same book with "≠" written "=": the check names the negation lost (${after.pages[0].misplaced.map((x) => x.pair).join(', ')})`);
    }
    // the check flags a sentence's words inside a display's picture when the book does not write them as text — not when it does:
    // a line written as text is whitened in a display's picture ("deleting zero increments" over a display whose brackets reach
    // up into it, arXiv 2612.01876, p. 27)
    {
      const { integrity, pdfPageWords } = await import('../lib/epubwords.mjs'), { zipSync } = await import('fflate');
      const doc = open(readFileSync(P('maths-paper.pdf'))), r = await E.pdfToEpub(doc, base, undefined, engines), z = unzipSync(r.epub), f = 'OEBPS/p0001.xhtml';
      const regs = r.report[0].regions || [], free = (w) => !regs.some((g) => w.box[0] < g[3] && w.box[2] > g[1] && w.box[1] < g[4] && w.box[3] > g[2]);
      const byLine = new Map();
      for (const w of pdfPageWords(doc.loadPage(0))) if (!w.maths && free(w)) byLine.set(w.line, [...(byLine.get(w.line) || []), w]);
      let three = null;
      for (const ws of byLine.values()) for (let i = 0; i + 3 <= ws.length && !three; i++) { const c = ws.slice(i, i + 3); if (c.every((w) => /^\p{L}{5,}$/u.test(w.t)) && strFromU8(z[f]).includes(c.map((w) => w.t).join(' '))) three = c; }
      t.ok(!!three, `the check's self-test: three words of a sentence of the maths paper's page 1 (${three?.map((w) => w.t).join(' ')})`);
      if (three) {
        const box = ['eq', Math.min(...three.map((w) => w.box[0])) - 1, Math.min(...three.map((w) => w.box[1])) - 1, Math.max(...three.map((w) => w.box[2])) + 1, Math.max(...three.map((w) => w.box[3])) + 1];
        const rep = r.report.map((p, i) => ({ ...p, regions: i ? p.regions : [...regs, box] }));
        const kept = integrity(doc, r.epub, rep).pages[0].sentenceInPicture.filter((x) => three.some((w) => w.t === x.word));
        t.eq(kept.length, 0, `a display's region over a sentence the book writes as text: none of its words counted in the picture (${kept.map((x) => x.word).join(', ')})`);
        z[f] = new TextEncoder().encode(strFromU8(z[f]).replace(three.map((w) => w.t).join(' '), ''));
        const gone = integrity(doc, zipSync(z), rep).pages[0].sentenceInPicture.filter((x) => three.some((w) => w.t === x.word));
        t.eq(gone.length, 3, `the same words left out of the text: all three counted in the display's picture (${gone.map((x) => x.word).join(', ')})`);
      }
    }
    // the check's text size: the body's words by size within 3 % one size — an ACM paper's 9-pt body given 8.9, 9 and 9.1 by
    // MuPDF lost to its 7-pt references, and the 6.6-pt superscripts of RR^{vio}_{S,i} were counted as a sentence's words in
    // the formula's picture (arXiv 2612.00094, p. 10)
    {
      const { bodySize } = await import('../lib/epubwords.mjs');
      t.eq(bodySize(new Map([[7, 5679], [9, 3689], [8.9, 2897], [9.1, 1630], [6.9, 810], [8, 441]])), 9, 'the check\'s text size: 9 pt (8,216 words at 8.9 – 9.1), not 7 (6,489 at 6.9 – 7)');
      t.eq(bodySize(new Map([[10, 300], [10.1, 290], [8, 400]])), 10, 'the check\'s text size: 10 pt (590 words at 10 – 10.1) over 8 (400); a tie of neighbourhoods goes to the size with more words of its own');
      t.eq(bodySize(new Map([[10, 500], [9.5, 450], [9.6, 40]])), 10, 'the check\'s text size: sizes 5 % apart counted apart (10: 500; 9.5: 490)');
      t.eq(bodySize(new Map()), 10, 'the check\'s text size: 10 pt when the document has no words');
    }
    // the check's function names: a name set against an opening bracket of maths is a formula's — up to 0.1 em off (TeX's
    // \operatorname{prod} stands 0.05 em before its bracket: "at most prod(F_k)", arXiv 2611.41829, p. 34), never at a word's room
    {
      const { pdfPageWords } = await import('../lib/epubwords.mjs');
      // (Helvetica: "at most prod" 55.58 pt at 10 pt, "(" 3.33; Symbol's F is Φ)
      const fnLine = (y, gap) => `BT /F1 10 Tf 72 ${y} Td (at most prod) Tj ET BT /F1 10 Tf ${(127.58 + gap).toFixed(2)} ${y} Td (\\() Tj ET BT /F4 10 Tf ${(130.91 + gap).toFixed(2)} ${y} Td (F) Tj ET BT /F1 10 Tf ${(138.54 + gap).toFixed(2)} ${y} Td (\\)) Tj ET`;
      const fnDoc = mk([{ fonts: (d) => ({ F4: d.addSimpleFont(new m.Font('Symbol')) }), content: [fnLine(700, 0.6), fnLine(680, 2.5)].join('\n') }]);
      const prods = pdfPageWords(fnDoc.loadPage(0), 2).filter((w) => w.t === 'prod');
      t.ok(prods.length === 2 && prods[0].glued && !prods[1].glued, `the check: "prod" 0.06 em before "(Φ)" a function's name, 0.25 em before it a word (${prods.map((w) => w.glued).join(', ')})`);
    }
    // the Times paper (scripts/maths-times.tex), set as the owner's thesis is — mathptmx: the maths letters in the text's own
    // italic, Greek from Symbol, relations from CMSY. "∆⁻ = ddd": the letters after the relation the formula's (they are the
    // text's italic); a paragraph whose second line is mostly maths stays a paragraph (thesis p. 244); displays numbered (3.10),
    // (3.64) and an appendix's (C.2) (p. 253: a label with a letter and a dot), the numerator of a fraction of sums holding CMSY's
    // 𝒪 paired with its denominator (pp. 71, 86); a footnote's words between formulas, its spaces shrunk, the sentence's (p. 30)
    {
      const te = await convert(open(readFileSync(P('maths-times.pdf'))), { formulas: 'pictures' }), th = te.pages.join('').replace(/<img src="[^"]*" /g, '<img ');
      const seq = [...th.matchAll(/<img class="m own" alt="([^"]*)"/g)].map((x) => unesc(x[1]));
      t.ok(seq.includes('∆^{++} = uuu') && seq.includes('∆^−= ddd') && th.includes('alt="∆^−= ddd" style="width:') && /ddd"[^>]*\/> baryons\./.test(th), `Times paper: the letters after a relation, in the text's italic, in the formula's picture (${seq.slice(0, 2).join(' | ')})`);
      t.eq((th.match(/<div class="fig"><img alt="equation"[^>]*\/><\/div>\s*<p class="eqno">\((?:3\.10|3\.64|C\.2)\)<\/p>/g) || []).length, 3, 'Times paper: the three displays each one picture with its number — (3.10), (3.64), (C.2)');
      t.ok(/one term proportional to <img class="m own" alt="∆\^\{µν\}_\{αβ\}π\^α_λ ω\^\{βλ\}"[^>]*\/> and another to <img class="m own" alt="∆\^\{µν\}_\{αβ\}π\^\{λα\}σ\^β_λ"/.test(th), `Times paper: a paragraph whose second line is mostly maths stays a paragraph, each formula a picture (${(th.match(/one term proportional.{0,300}/) || [''])[0]})`);
      t.ok(/GeV\), bottom \(<img class="m own" alt="≈ 4\.18"[^>]*\/> GeV\) and top \(<img class="m own" alt="≈ 173"/.test(th), `Times paper: "and top" in a footnote of formulas is the sentence's (${(th.match(/bottom.{0,200}/) || [''])[0]})`);
      // (after a lowered mark TeX adds its script space: the room before "sinh" of "m_T sinh y" is wider than before a function's
      // name elsewhere — "sinh y)" was left out of the picture; the description spaced as TeX writes it)
      t.ok(seq.includes('∆x_x ≤ 0.2') && seq.includes('∆x_η ≤ 0.3') && seq.includes('p^µ = (m_T cosh y, p_T cos ϕ_p, p_T sin ϕ_p, m_T sinh y)') && /sinh y\)"[^>]*\/> in these coordinates/.test(th), `Times paper: formulas of CMSY's relations and of functions' names in Times each one picture (${seq.filter((x) => /≤|cosh/.test(x)).join(' | ')})`);
      // (an accent over a letter of the text's italic, moved right by the letter's slant past the narrow f, drawn with its letter
      // — f + U+0303 may not be placed by a reader's font; a lone accented letter is a formula of its own; a hat over a bar
      // described π̄̂; a cedilla set before or after its letter on that letter: thesis pp. 97, 151, 164, 222)
      t.ok(th.includes('<img class="m own" alt="f̃"') && seq.includes('f̄_{0,i} = 1 ∓ f_{0,i}') && seq.includes('π̄̂ ≡ π̂/(ε̂ +P̂),'), `Times paper: f̃, f̄ and π̄̂ formulas of their own, each described with its accents (${seq.filter((x) => /[\u0302-\u0304]/u.test(x)).join(' | ')})`);
      t.eq((th.match(/Ambruş/g) || []).length, 2, 'Times paper: "Ambruş" with its cedilla on the s — set before its letter (TeX\'s \\accent) or after it (\\c)');
      // (a formula of a sentence set right against a fraction in it, and the formula going on after it: one picture, described whole
      // — the picture before the fraction's bar was taken for a radical's sign, "√(^{duj}_{dx0})", its letters undescribed: thesis
      // pp. 246 – 247)
      t.ok(seq.includes('∆^{µν}_{αβ}π^{αλ}σ^β_λ = M^{µν∆σ}_j (duj)/(dx0) +F^{µν∆σ}') && !seq.some((x) => x.includes('√(^')), `Times paper: a formula set against a fraction in its sentence one picture, described whole (${seq.filter((x) => /duj|√/.test(x)).join(' | ')})`);
      // (the same with raised marks in the fraction, du^j/dx^0, the formula broken after its "=" as the thesis's p. 246 sets it: the 0
      // raised over the denominator's dx took the denominator into the formula without its numerator — "du" was written as a raised
      // mark of the sentence and drawn in the picture too)
      t.ok(seq.includes('M^{µν∆ω}_j (duj)/(dx0) +F^{µν∆ω},') && !/<sup>d<i>u<\/i><\/sup>/.test(th), `Times paper: a fraction with raised marks in a sentence one picture with the formula round it (${seq.filter((x) => /dx0|M\^/.test(x)).join(' | ')})`);
      check(te, 'Times paper');
      const tt = (await convert(open(readFileSync(P('maths-times.pdf'))))).pages.join('');
      t.eq((tt.match(/<p class="eqno">\((?:3\.10|3\.64|C\.2)\)<\/p>/g) || []).length, 3, 'Times paper, formulas as text: the three numbers too');
      const ttext = tt.replace(/<head>[\s\S]*?<\/head>/g, '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ');
      t.ok(/<img [^>]*class="m" alt="f̃"/.test(tt) && (tt.match(/Ambruş/g) || []).length === 2 && [...ttext].every((c) => E.safeChar(c)), `Times paper, formulas as text: f̃ a picture in its line, "Ambruş" twice, every character of the text one a reader's font carries (${[...new Set([...ttext].filter((c) => !E.safeChar(c)))].join(' ')})`);
    }
    // the txfonts paper (scripts/maths-tx.tex, its extension font described as newtx's txexs is by scripts/txexs-like.mjs: every glyph
    // a box 4.4 em tall, the integrals, sums and radicals named — arXiv 2612.02936): an integral in a sentence set on its own line
    // (by its ink — MuPDF's box took the line above into its picture); the sentence between two displays text, each display one
    // picture with its number (the wide hat's 48-pt box joined them all into one picture); an inline radical whole, its radicand in
    // its picture
    {
      const xe = await convert(open(readFileSync(P('maths-tx.pdf'))), { formulas: 'pictures' }), xh = xe.pages[0].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
      t.ok(/\(so that <img class="m own" alt="∫_\{S2\}"\/>/.test(xh), `txfonts paper: the integral of "(so that ∫_{𝕊²} dx̂ = 4π)" a picture in its sentence (${(xh.match(/surface measure.{0,200}/s) || [''])[0]})`);
      t.eq((xh.match(/<div class="fig"><img alt="equation"\/><\/div>\s*<p class="eqno">\([123]\)<\/p>/g) || []).length, 3, 'txfonts paper: the three displays each one picture with its number');
      t.ok(/<p>Moreover, if <i>v<\/i><sub><i>n<\/i><\/sub> is a normalised eigenvector of <img/.test(xh), `txfonts paper: the sentence between the displays text (${(xh.match(/\(1\).{0,200}/s) || [''])[0]})`);
      t.ok(xh.includes('grows as <img class="m own" alt="√(2 log N)"/> when the number'), `txfonts paper: the radical whole in its picture, "N" under its bar too (${(xh.match(/grows as.{0,100}/) || [''])[0]})`);
      // (rows of fractions whose numerators hold a sum with a summand set as a fraction at script size, as arXiv 2610.22896's
      // (D15) – (D17): the summand, read as one line, looked like running text by its subscripts "life" and "now", the denominator
      // "N_life" set at TeX's smallest size held "life" on its baseline — no fraction was found, each denominator was taken for a
      // paragraph's line under the sum's lower limit, and the display was read as loose lines of text)
      const rowsRe = /gives the probability<\/p>\s*<div class="fig"><img alt="equation"\/><\/div>\s*<div class="fig"><img alt="equation"\/><\/div>\s*<p class="eqno">\(6\)<\/p>\s*<p>The sum is not one/;
      t.ok(rowsRe.test(xh), `txfonts paper: the rows of fractions (4) – (6) drawn as the display's pictures, nothing of them written as text (${(xh.match(/gives the probability.{0,400}/s) || [''])[0]})`);
      check(xe, 'txfonts paper');
      const xte = await convert(open(readFileSync(P('maths-tx.pdf')))), xt = xte.pages[0];
      t.ok(/\(so that ∫<sub>/.test(xt) && (xt.match(/<p class="eqno">\([123]\)<\/p>/g) || []).length === 3, `txfonts paper, formulas as text: the integral in its sentence, the three numbers (${(xt.match(/so that.{0,80}/) || [''])[0]})`);
      t.ok(rowsRe.test(xt.replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '')), 'txfonts paper, formulas as text: the rows of fractions (4) – (6) the display\'s pictures');
      // (an index of a letter and a digit on a formula's left side, before the relation's room — "∆BIC_{K0} = BIC_{K0A∗H∗} − BIC₁ > 0"
      // of arXiv 2612.02820, p. 6: "∆BIC_{K0}" was left out of the formula's picture, and one subscript written as two marks, K and 0)
      t.ok(xh.includes('kept only when <img class="m own" alt="∆BIC_{K0}'), `txfonts paper: "∆BIC_{K0} = …" one picture, its left side too (${(xh.match(/kept only when.{0,120}/) || [''])[0]})`);
      t.ok(xt.includes('∆<i>BIC</i><sub><i>K</i>0</sub>') && !/<\/sub><sub>|<\/sup><sup>/.test(xt), `txfonts paper, formulas as text: the subscript K0 one mark (${(xt.match(/kept only when.{0,120}/) || [''])[0]})`);
      // (an aligned display whose rows end with conditions set by \text 9 em to their right, page 2 — arXiv 2611.41829's (1), p. 5,
      // set again in txfonts, whose maths letters are the text's italic: the two columns were two pictures, and the third row,
      // "w_i(g) ≤ 1" — one glyph of a maths font —, was read as a line of the paragraph after the display)
      for (const [x2, how] of [[xe.pages[1], 'pictures'], [xte.pages[1], 'text']]) {
        const y2 = x2.replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
        t.ok(/satisfy<\/p>\s*<div class="fig"><img alt="equation"\/><\/div>\s*<p>Flipping the path/.test(y2), `txfonts paper, p. 2 (formulas as ${how}): the aligned display with its conditions one picture, the paragraph after it its own (${(y2.match(/satisfy.{0,300}/s) || [''])[0]})`);
      }
      // (two formulas with lowered marks one under the other, page 2 — arXiv 2612.00094, p. 10: in a copy whose rtxmi declares the
      // depth Linux Libertine's maths italic does, almost none, MuPDF's box of the upper formula's comma stops at its baseline, and the
      // comma's tail was drawn in the picture of the formula under it — whose top then reached up to it)
      const dl = open(readFileSync(P('maths-tx.pdf')));
      dl.loadPage(1).getObject().getInheritable('Resources').get('Font').forEach((v) => { const f = v.resolve(); if (/rtxmi/.test(String(f.get('BaseFont')))) { const fd = f.get('FontDescriptor'); fd.put('Ascent', 420); fd.put('Descent', -15); } });
      const lowB = new Uint8Array(dl.saveToBuffer('').asUint8Array()), lr = await E.pdfToEpub(open(lowB), { ...base, formulas: 'pictures', pages: [1] }, undefined, engines);
      // (the lowered S of "_{S,i}" in the picture with its ",i": TeX's \scriptspace after it — the S was written apart, "<sub>S</sub>",
      // and ",i" drawn, one subscript cut in two; and each formula whole — a raised and a lowered mark stacked at one place go
      // together, and the RR they stand on with them: RR^{solitary} was written and "_{S,i}" drawn, arXiv 2611.38328's "s⁺_Φ")
      const ins = (lr.report[0].regions || []).filter((g) => g[0] === 'inline' && /^RR\^\{(?:pre.hearing|solitary)\}_\{S,i\}$/.test(g[7] || '')).sort((a, b) => a[2] - b[2]);
      t.ok(ins.length === 2 && ins[1][2] > ins[0][4], `txfonts paper, a font declaring no depth: the lower formula's picture starts under the upper one's, each formula whole, its subscript "S,i" with it (${(lr.report[0].regions || []).filter((g) => g[0] === 'inline' && /,i\}$/.test(g[7] || '')).map((g) => `${g[7]} ${g.slice(1, 5).map((v) => v.toFixed(1)).join(' ')}`).join(' | ')})`);
      const { integrity: integLow } = await import('../lib/epubwords.mjs'), lowC = integLow(open(lowB), lr.epub, lr.report);
      t.eq(lowC.pages[0].sentenceInPicture.length, 0, `txfonts paper, a font declaring no depth: nothing of the upper line in the lower formula's picture (${lowC.pages[0].sentenceInPicture.map((x) => x.word).join(', ')})`);
    }
    // the sans paper (scripts/maths-sans.tex): the text in Computer Modern Sans, as arXiv 2612.01941 is set — every digit and bracket
    // of a formula a maths font's, so a sentence full of symbols holds more of a maths font than of its own. Each sentence's words
    // stay text and in their order (the integrity check above counts none in a picture): the tail of a sentence after an integral
    // with its limits, "dx. For a > 0 and b > 0 we say", a line of its own once the limits stood apart (2612.01941, p. 3); a list's item
    // "i) for all t ∈ (0, b), …, where …" and the lines "For all n₁ = 0, 1, …, and n₂ = …:", "For any n₁ = …, the r.v. …", mostly
    // maths, over displays (pp. 4, 7); and "and Q_j(r) = C_{N,s}ω_N 1/(4(1−s)²r²) for r > 1. Moreover, j*(r) = …" between two displays —
    // the line after the fraction, running text, was taken into the fraction's picture, and once it was text the half before the
    // fraction, "and", was read after it: its box rose with its raised marks (arXiv 2612.03529, p. 14)
    {
      for (const formulas of ['pictures', 'text']) {
        const se = await convert(open(readFileSync(P('maths-sans.pdf'))), { formulas }), sh = se.pages[0].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
        const order = (what, ...re) => { let at = 0; const ok = re.every((r) => { const m = r.exec(sh.slice(at)); if (m) at += m.index + m[0].length; return !!m; }); t.ok(ok, `sans paper (formulas as ${formulas}): ${what} (${(sh.match(new RegExp(re[0].source + '.{0,240}', 's')) || [''])[0]})`); };
        const EQ = /<div class="fig"><img alt="equation"\/><\/div>/;
        order('the integral at the end of a line between the sentence\'s halves, the tail text', /means the\s+gamma function<\/p>/, EQ, /<p>For (?:<img[^>]*alt="a &gt; 0"\/>|<i>a &gt;<\/i> 0) and/);
        order('the list\'s item text, its formula between its halves, then the display under it', /i\) for all/, EQ, /<p>where /, EQ, /<p>ii\) the increments/);
        order('"For all …:" and "For any …," text, each over its display', /<p>For all /, EQ, /<p>For any /, EQ, /<p>The two cases/);
        order('"and" before the fraction set in the sentence, the rest of the sentence after it', /<p>and<\/p>/, EQ, /<p>for (?:<img[^>]*alt="r &gt; 1\."\/>|<i>r &gt;<\/i> 1\.) Moreover, /);
        check(se, `sans paper (formulas as ${formulas})`);
      }
    }
    // affiliations under a title, each line begun by its raised mark ("¹School of Physics …", "²Institut für …"), set as the owner's
    // lattice paper sets them (p. 1: 9-pt lines 9.7 pt apart, the marks 6 pt, raised 3 pt): the mark of the second line, 6.7 pt under
    // the first line's baseline, inside its extent, is no limit under a word of it — in the text setting the line was drawn as a
    // formula with "School" over the "²" (48 of the paper's words in pictures)
    {
      const { integrity } = await import(process.env.CHECK ? `../lib/epubwords.${process.env.CHECK}.mjs` : '../lib/epubwords.mjs');
      const raw = (x, y, s, z) => `BT /F1 ${z} Tf ${x} ${y} Td (${s}) Tj ET`;
      const doc = mk([{ content: [para(110, 720, ['Exclusive decays on the lattice at physical masses'], 'F2', 14),
        para(200, 690, ['A. Author, B. Author and C. Author'], 'F1', 10),
        raw(116, 646.8, '1', 6), raw(120, 643.8, 'School of Physics and Astronomy, Shanghai Jiao Tong University, Shanghai 200240, China', 9),
        raw(136, 637.1, '2', 6), raw(140, 634.1, 'Institut fur Theoretische Physik, Universitat Regensburg, D-93040 Regensburg, Germany', 9),
        para(72, 600, ['The decays are computed on ensembles with physical pion masses, and the form factors are fitted with', 'the usual expansion in the momentum transfer; the systematic errors are estimated at each step.'], 'F1', 10)].join('\n') }]);
      for (const formulas of ['text', 'pictures']) {
        const r = await convert(doc, { formulas }), x = r.pages[0], c = integrity(doc, r.epub, r.report);
        t.ok(!/alt="[^"]*(?:School|Institut)/.test(x) && /School of Physics and Astronomy/.test(x) && c.sentenceInPicture === 0,
          `affiliations with their raised marks (${formulas}): the lines text, no limit under "School" (${x.slice(x.indexOf('Author'), x.indexOf('Author') + 600)} | ${JSON.stringify(c.pages[0].sentenceInPicture)})`);
      }
    }
    // ink that begins half an em and more under all of a formula's glyphs, between the lines below it, is not the formula's: a font
    // whose glyph boxes reach far under the baseline made the picture's room deep, and the bar of a V̄ two lines down, 12 pt under
    // "B^{dx}_ρ := {x ∈ R^{dx}", was drawn in its picture (arXiv 2612.03851, p. 3, once ":=" joined the formula and the room grew
    // wide enough to hold the bar). Made here: a formula in a maths font that declares a descent of 1.5 em, a rule 12 pt under it
    {
      const deep = (d) => ({ F9: d.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'CMMI10', Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 126, Widths: Array(95).fill(500),
        FontDescriptor: d.addObject({ Type: 'FontDescriptor', FontName: 'CMMI10', Flags: 4, FontBBox: [0, -1500, 1000, 900], ItalicAngle: 0, Ascent: 900, Descent: -1500, CapHeight: 683, StemV: 72 }) }) });
      const doc = mk([{ fonts: deep, content: ['BT /F1 10 Tf 72 700 Td (We write ) Tj /F9 10 Tf (B:={x}) Tj /F1 10 Tf ( for the set of the points of the plane, and the line goes on) Tj ET',
        '0 g 118 687.6 22 0.4 re f',
        para(72, 676, ['to the end of the paragraph, which is long enough to be a paragraph of the text.'], 'F1', 10)].join('\n') }]);
      // (in picture mode: the text setting writes this formula as text)
      const r = await convert(doc, { formulas: 'pictures' }), reg = (r.report[0].regions || []).find((g) => g[0] === 'inline' && /B/.test(g[7] || ''));
      t.ok(!!reg && reg[4] <= 92 + 5, `a stray rule 12 pt under a formula of deep glyph boxes is not in its picture (${JSON.stringify(reg?.map((v) => (typeof v === 'number' ? +v.toFixed(1) : v)))})`);
    }
    // the Latin Modern paper (scripts/maths-lm.tex), set as arXiv 2612.01876, 2610.22823, 2611.37896, 2612.02165 and 2612.03529 are (the
    // integrity check above counts no sentence word in a formula's picture and every glyph of a picture described): a sum with two
    // rows of limits and two fractions in a sentence, "(iii) For every real X ≥ 3, ∑_{q∈P2, q≥X} 1/q ≤ log(√p+1)/(X log X)." — one
    // line, the formula whole and in its place (its second row of limits and its radical's tall box cut the line in seven, one piece
    // read before the sentence: 2612.02165, p. 17); "Let ℓ = 1/√2(…)" in a line TeX stretched — the fraction a display between the
    // sentence's halves, its 1 with it, not read at the line's end (the radical's tall box in its denominator took the rest of the
    // sentence into the denominator's line: 2610.22823, p. 33); "P" drawn and "[some grid interior contains two marks]" written;
    // \operatorname{dist} in its formula's picture; the matrix of "let W be the unitary matrix (1/√2)(…), and let" a display between
    // the sentence's halves; "G(r) = C_{N,s}ω²_N / (N(N−2s)²)", its denominator starting left of its numerator, a display between the
    // sentence's halves with both (2612.03529, p. 17); "X_p := argmin_{X∈K_B(Θ)} ½‖X − X⁰‖²_Θ" one picture in its sentence, its limits
    // under argmin and its ":=" with it (it was cut at the colon — X_p drawn, ":" written, "= argmin …" drawn —, and the check took
    // the limits for another line's words: 2612.03851, p. 5); "∑‖F_k‖_{L^∞_t(C^{θ^k_weak}_d)} ≪ c₀ < 1" one picture, its ")" with it
    // (cut at the bracket — the d of C, given after "weak", stood 15 pt left of it —, and the check took the marks an em under the
    // line for another line's words: 2612.02005, p. 9); in the text setting, the marks drawn (written "C^{θk} weak d", and the check
    // missed "weak"), the big radical with its radicand and argmin with its limits (its letters were drawn in the limits' picture
    // and written as well)
    {
      for (const formulas of ['pictures', 'text']) {
        const le = await convert(open(readFileSync(P('maths-lm.pdf'))), { formulas }), lh = le.pages[0].replace(/<img src="[^"]*" /g, '<img ').replace(/ style="[^"]*"/g, '');
        const name = `Latin Modern paper (formulas as ${formulas})`;
        const iii = (lh.match(/<p><i>\(iii\) For every real[\s\S]*?<\/p>/) || [''])[0];
        t.ok(/alt="[^"]*1\/q/.test(iii) && /log\(√p\+1\)/.test(iii) && /X ?log ?X/.test(iii) && /<i>\.<\/i><\/p>$/.test(iii) && !/log\(√p|≤\^\{log/.test(lh.slice(0, lh.indexOf('(iii)'))),
          `${name}: the sum with its limits and both fractions in their sentence, whole and in their place (${iii || (lh.match(/[\s\S]{0,200}\(iii\)[\s\S]{0,300}/) || [''])[0]})`);
        t.ok(/<p>Let (?:<img class="m own" alt="ℓ ="\/>|<i>ℓ<\/i> =)<\/p>\s*<div class="fig"><img alt="equation"\/><\/div>\s*<p>, and /.test(lh) && /Choose (?:<img class="m own" alt="θ ∈ R"\/>|<i>θ<\/i> <img class="m" alt="∈"\/> R)<\/p>/.test(lh),
          `${name}: "ℓ = 1/√2" a display between the sentence's halves, its 1 with it, not read at the line's end (${(lh.match(/Let[\s\S]{0,160}|Choose[\s\S]{0,80}/g) || []).join(' … ')})`);
        t.ok(/<img class="m(?: own)?" alt="P"\/>\[some grid interior contains two marks\]|gives P\[some grid interior contains two marks\]/.test(lh), `${name}: "P[" drawn or written, its words written (${(lh.match(/gives[\s\S]{0,120}/) || [''])[0]})`);
        if (formulas === 'pictures') t.ok(/alt="dist θ_β"/.test(lh), `${name}: \\operatorname{dist} drawn with its formula (${(lh.match(/distance[\s\S]{0,80}/) || [''])[0]})`);
        t.ok(/unitary matrix<\/p>\s*<div class="fig"><img alt="equation"\/><\/div>\s*<p>, and let/.test(lh), `${name}: the matrix and its 1/√2 a display between the sentence's halves (${(lh.match(/unitary matrix[\s\S]{0,160}/) || [''])[0]})`);
        t.ok(/constant for (?:<img class="m own" alt="0 &lt; r &lt; J"\/>|0 <i>&lt; r &lt; J<\/i>) and<\/p>\s*<div class="fig"><img alt="equation"\/><\/div>\s*<p>for (?:<img class="m own" alt="r ≥ J,"\/>|<i>r ≥ J<\/i>,) and defining Φ/.test(lh),
          `${name}: "G(r) = C_{N,s}ω²_N / (N(N−2s)²)" a display between the sentence's halves (${(lh.match(/constant for[\s\S]{0,240}/) || [''])[0]})`);
        if (formulas === 'pictures') t.ok(/The tangent vector <img class="m own" alt="X_p := argmin_\{X∈K ?_?\{?B\}?\(Θ\)\} 1\/2 [^"]*"\/> where /.test(lh),
          `${name}: "X_p := argmin …" one picture, its colon and its limits with it (${(lh.match(/The tangent vector[\s\S]{0,200}/) || [''])[0]})`);
        // (pictures: the ")" that closes the subscript's bracket is the formula's, though the lowered d before it in MuPDF's order stands
        // 15 pt left of it — 2612.02005, p. 9; text: the subscript's three levels of marks drawn, not written flat as "C^{θk} weak d", and
        // TeX's big radical drawn with what stands under its bar — the text wrote "√" nowhere and g_Θ(X, X) after the picture)
        if (formulas === 'pictures') t.ok(/provided that <img class="m own" alt="[^"]*\)\} ≪ c_0 &lt; 1"\/> for some/.test(lh) && !/<sub>\)<\/sub>/.test(lh),
          `${name}: "∑‖F_k‖_{L^∞_t(C^{θ^k_weak}_d)} ≪ c₀ < 1" one picture with its ")" (${(lh.match(/provided that[\s\S]{0,200}/) || [''])[0]})`);
        else t.ok(/<img class="m" alt="∥_\{L∞t \(Cθkweakd\)\} ≪"\/>/.test(lh) && !/weak<i>d<\/i>/.test(lh) && /where <img class="m" alt="∥X∥_Θ := √\(g_Θ\(X, X\)\)"\/>, is/.test(lh)
          && /:= <img class="m" alt="argmin_\{X∈KB\(Θ\)\}[^"]*"\/>/.test(lh),
          `${name}: the subscript's three levels of marks drawn, the big radical with its radicand, argmin with its limits (${(lh.match(/provided that[\s\S]{0,160}|, where[\s\S]{0,120}|The tangent vector[\s\S]{0,120}/g) || []).join(' … ')})`);
        // (a word after a formula is measured from the formula's last glyph: the box of θ̂'s wide hat reaches past θ, and "has" was
        // drawn in the picture — 2612.02805, p. 28; "that" after α's long stacked marks stays the sentence's — 2611.37616, p. 19)
        t.ok(new RegExp(`after <img class="m${formulas === 'pictures' ? ' own' : ''}" alt="θ"/> has been obtained`).test(lh)
          && (formulas === 'pictures' ? /step size <img class="m own" alt="α\^\{exhaust\}_\{opt\}"\/> that the search/ : /step size <i>α<\/i><sup>exhaust<\/sup><sub>opt<\/sub> that the search/).test(lh),
          `${name}: "has" after θ̂ and "that" after α^{exhaust}_{opt} the sentence's (${(lh.match(/after <img[\s\S]{0,80}|step size[\s\S]{0,100}/g) || []).join(' … ')})`);
        check(le, name);
      }
    }

    // references (the owner, 29 Nov 2026: "the references in square brackets for the EPUB, try and make them clickable
    // footnotes"): with the PDF's own links (LaTeX's hyperref) every cited number is a link to its entry (EPUB 3's noteref),
    // each entry one paragraph whose label links back to where it was first cited (Kindle's pop-up notes want both ways); a
    // bracket of numbers the PDF does not link stays text — even with a number the same paragraph cites
    has('[<a epub:type="noteref" href="p0001.xhtml#ref-2" id="cite-2-1">2</a>, <a epub:type="noteref" href="p0001.xhtml#ref-3" id="cite-3-1">3</a>]', 'a citation of two references: each number a link to its entry');
    has('cavities [<a epub:type="noteref" href="p0001.xhtml#ref-2" id="cite-2-2">2</a>]', 'a reference cited again: a link of its own');
    has('the interval [1, 2] mrad', 'an interval the PDF does not link stays text (the paragraph cites [2] before it)');
    for (let k = 1; k <= 7; k++) has(`<p class="ref" id="ref-${k}" epub:type="endnote"><a epub:type="backlink" href="p0001.xhtml#cite-${k}-1">[${k}]</a> `, `entry ${k}: its label links back to its first citation`);
    has('[3]</a> C. Third, Balanced detection of small angles, J. Test. Phys. 3, 20 (2026).</p>', 'an entry LaTeX broke after "J." (the next line indented under the label) is one paragraph');
    has('Data of the flights, <a class="url" href="https://example.org/balloons/rotation-of-light/2026/data-release/">https://example.org/balloons/rotation-of-light/2026/data-release/</a> (2026).</p>', 'a web address LaTeX broke over three lines reads whole — one link, as hyperref links it');
    const te = targets(e);
    t.ok(te.links === 9 + 7 && !te.broken.length, `maths paper: every citation and back link leads to an element that is there (${te.links}; broken: ${JSON.stringify(te.broken)})`);
    if (process.env.ARVIX) {
      const ax = await convert(open(readFileSync(process.env.ARVIX))), ta = targets(ax), all = ax.pages.join('');
      const left = ax.pages.map((pg) => pg.replace(/<p class="ref"[^>]*>[\s\S]*?<\/p>/g, '')).join('').match(/\[\s*\d{1,4}(?:\s*[–,]\s*\d{1,4})*\s*\]/g) || [];
      const axText = all.replace(/<head>[\s\S]*?<\/head>/g, '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ');
      t.eq([...new Set([...axText].filter((c) => !E.safeChar(c)))].join(' '), '', "the owner's arXiv paper: every character of the text is one every e-reader's font carries");
      t.ok((all.match(/epub:type="noteref"/g) || []).length >= 90 && !ta.broken.length && !left.length, `the owner's arXiv paper: ${(all.match(/epub:type="noteref"/g) || []).length} cited numbers linked, ${(all.match(/<p class="ref" id=/g) || []).length} entries, no bracket left unlinked (${left.slice(0, 6)}), no link broken`);
    }
  }

  // references in a PDF without links (Word without cross-references, a scan's text layer): a bracket of numbers that are all
  // entries' is a citation of the next bibliography after it — a chapter's own list —, not an interval after a relation, not
  // a line that starts with a citation inside a paragraph
  {
    const entry = (y, k, first, rest) => [para(72, y, [`[${k}] ${first}`]), ...(rest ? [para(92, y - 13, [rest])] : [])];
    const lists = mk([
      { content: [para(72, 740, ['Introduction'], 'F2', 14),
        para(72, 712, ['A beam of light that travels through a slowly varying field picks up a small', 'rotation, as the first measurements showed [1]. The rotation was first seen by the', '[2] team and then confirmed with cavities [2, 3]. The noise was studied in [4-5].', 'For the range r = [1, 2] the angle stays small and the method still works well.']),
        para(72, 620, ['References'], 'F2', 14),
        ...entry(596, 1, 'A. First, Rotations of light in slowly varying fields, J.', 'Test. Phys. 1, 1 (2026).'),
        ...entry(566, 2, 'B. Second, Cavity searches at the shot-noise limit, J.', 'Test. Phys. 2, 10 (2026).'),
        ...entry(536, 3, 'C. Third, Balanced detection of small angles, J. Test. Phys. 3, 20 (2026).'),
        ...entry(520, 4, 'D. Fourth, Turbulence at float altitude, J.', 'Test. Phys. 4, 30 (2026).'),
        ...entry(490, 5, 'E. Fifth, Limits from the stars, J. Test. Phys. 5, 40 (2026).')].join('\n') },
      { content: [para(72, 740, ['Chapter Two'], 'F2', 14),
        para(72, 712, ['The second chapter cites its own sources: the survey [1] and the review [2].', 'Its third source [3] is a set of data that anyone can download and use.']),
        para(72, 660, ['References'], 'F2', 14),
        ...entry(636, 1, 'G. Seventh, A survey of balloons, J. Test. Phys. 7, 70 (2026).'),
        ...entry(620, 2, 'H. Eighth, A review of the field, J. Test. Phys. 8, 80 (2026).'),
        ...entry(604, 3, 'I. Ninth, The data of the flights, J. Test. Phys. 9, 90 (2026).')].join('\n') },
    ]);
    const L = await convert(lists), [p1, p2] = L.pages;
    const cite = (f, list, k, c) => `<a epub:type="noteref" href="${f}#ref-${list}-${k}" id="cite-${list}-${k}-${c}">${k}</a>`;
    t.ok(p1.includes(`showed [${cite('p0001.xhtml', 1, 1, 1)}]`) && p1.includes(`[${cite('p0001.xhtml', 1, 2, 1)}] team`) && p1.includes(`cavities [${cite('p0001.xhtml', 1, 2, 2)}, ${cite('p0001.xhtml', 1, 3, 1)}]`) && p1.includes(`[${cite('p0001.xhtml', 1, 4, 1)}-${cite('p0001.xhtml', 1, 5, 1)}]`),
      'without links: chapter 1\'s citations — one, two, a range, one at a line\'s start — link to chapter 1\'s list');
    t.ok(p1.includes('range r = [1, 2] the'), 'without links: an interval after a relation stays text');
    t.ok(p2.includes(`survey [${cite('p0002.xhtml', 2, 1, 1)}]`) && p2.includes(`source [${cite('p0002.xhtml', 2, 3, 1)}]`), 'without links: chapter 2\'s citations link to its own list');
    t.eq((p1.match(/<p class="ref" id="ref-1-\d" epub:type="endnote">/g) || []).length, 5, 'chapter 1: five entries, ids by their list (the two lists share numbers)');
    t.ok(p1.includes('<p class="ref" id="ref-1-1" epub:type="endnote"><a epub:type="backlink" href="p0001.xhtml#cite-1-1-1">[1]</a> A. First, Rotations of light in slowly varying fields, J. Test. Phys. 1, 1 (2026).</p>'), 'an entry broken after "J." with its next line indented is one paragraph, its label a link back');
    t.ok(!/<p class="ref"[^>]*>[^<]*team/.test(p1) && /<p>A beam of light[\s\S]*works well\.<\/p>/.test(p1), 'a paragraph with a line that starts with a citation is no list of references');
    t.eq((p2.match(/<p class="ref" id="ref-2-\d" epub:type="endnote">/g) || []).length, 3, 'chapter 2: its three entries');
    const tl = targets(L);
    t.ok(tl.links === 9 + 8 && !tl.broken.length, `without links: every citation and back link leads to an element that is there (${tl.links}; broken: ${JSON.stringify(tl.broken)})`);
    check(L, 'references without links');
  }
  // ACM's labels: "[1]" in a column of its own beside its entry, drawn after the entries' text and in three pieces — each entry
  // with its label, the citations linked (they were read as all the entries, then all the labels, nothing linked: arXiv
  // 2612.04070, p. 20)
  {
    const lab = (y, k) => `BT /F1 11 Tf 72 ${y} Td ([) Tj ET BT /F1 11 Tf 75.5 ${y} Td (${k}) Tj ET BT /F1 11 Tf ${75.5 + 6.2 * String(k).length} ${y} Td (]) Tj ET`;
    const doc = mk([{ content: [para(72, 740, ['Introduction'], 'F2', 14),
      para(72, 712, ['The rotation was first measured with a long baseline [1] and later with cavities [2].', 'Both methods are compared in the last section of this short note.']),
      para(72, 660, ['References'], 'F2', 14),
      para(96, 636, ['A. First, Rotations of light in slowly varying fields, J. Test.', 'Phys. 1, 1 (2026).']),
      para(96, 604, ['B. Second, Cavity searches at the shot-noise limit, J. Test.', 'Phys. 2, 10 (2026).']),
      para(96, 572, ['C. Third, Balanced detection of small angles, J. Test. Phys.', '3, 20 (2026).']),
      lab(636, 1), lab(604, 2), lab(572, 3)].join('\n') }]);
    const x = (await convert(doc)).pages[0];
    t.ok(x.includes('<p class="ref" id="ref-1" epub:type="endnote"><a epub:type="backlink" href="p0001.xhtml#cite-1-1">[1]</a> A. First, Rotations') && x.includes('baseline [<a epub:type="noteref" href="p0001.xhtml#ref-1" id="cite-1-1">1</a>]')
      && x.includes('cavities [<a epub:type="noteref" href="p0001.xhtml#ref-2" id="cite-2-1">2</a>]') && (x.match(/<p class="ref" id="ref-\d"/g) || []).length === 3,
    `ACM's labels drawn apart from their entries and after them: each entry with its label, the citations linked (${x.slice(x.indexOf('References'), x.indexOf('References') + 400)})`);
  }
  // the "2." that ends a line of a left-hand column ("x²/2." of arvix1 p. 8 — a span of its own) is no reference's label: taken to
  // the right-hand column's line beside it, it joined the two columns, and the page was read across them, a line of each in turn
  {
    const words = (pre, k) => Array.from({ length: 6 }, (_, j) => `${pre}${k}x${j}`).join(' ');
    // (each column drawn whole, the left one first, as TeX draws a page)
    const rows = [];
    for (let k = 0; k < 14; k++) rows.push(k === 6 ? `BT /F1 10 Tf 54 ${700 - 13 * k} Td (${words('lw', k)} is x/) Tj /F2 10 Tf (2.) Tj ET` : para(54, 700 - 13 * k, [words('lw', k)], 'F1', 10));
    for (let k = 0; k < 14; k++) rows.push(para(268, 700 - 13 * k, [words('rw', k)], 'F1', 10));
    const txt = (await convert(mk([{ content: rows.join('\n') }]))).pages[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const two = txt.indexOf('x/ 2.') >= 0 ? txt.indexOf('x/ 2.') : txt.indexOf('x/2.');
    t.ok(txt.indexOf('lw13x5') > 0 && txt.indexOf('lw13x5') < txt.indexOf('rw0x0') && two > txt.indexOf('lw6x5') && two < txt.indexOf('lw7x0'),
      `a "2." ending a line of the left-hand column stays there: the left column read whole before the right one (${txt.slice(txt.indexOf('lw5x0'), txt.indexOf('lw5x0') + 160)})`);
  }
  // two columns under a caption set across the page, an overfull line of the left column running into the gutter to 1.5 pt from
  // the right column: the caption hid the gutter from the converter (it joined every running line into one column), the overfull
  // line bridged the gap, and the two columns were read across, a line of each in turn (arXiv 2612.03851, p. 6). The gutter is
  // found from the column lines alone, and the overfull line read in its own column
  {
    const hv = new m.Font('Helvetica'), wid = (str) => [...str].reduce((k, c) => k + hv.advanceGlyph(hv.encodeCharacter(c.codePointAt(0)), 0), 0) * 10;
    // (lines of a column's length — 8 words, 47 characters: a running line)
    const words = (pre, k, n = 8) => Array.from({ length: n }, (_, j) => `${pre}${String.fromCharCode(97 + k)}x${j}`).join(' ');
    const over = `${words('lw', 6)} ${'lw' + String.fromCharCode(103) + 'x8'}`, gx = 54 + wid(over) + 1.5;
    const rows = [para(54, 740, ['Figure 2. A caption set across both columns of the page, long enough to reach from the left'], 'F1', 10, 12), para(54, 728, ['column over the gutter into the right one, as a figure across the page has in a two-column paper.'], 'F1', 10, 12)];
    for (let k = 0; k < 14; k++) rows.push(para(54, 712 - 12 * k, [k === 6 ? over : words('lw', k)], 'F1', 10));
    for (let k = 0; k < 14; k++) rows.push(para(gx, 712 - 12 * k, [words('rw', k)], 'F1', 10));
    const txt = (await convert(mk([{ content: rows.join('\n') }]))).pages[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    t.ok(wid(words('lw', 0)) + 54 < gx - 20 && txt.indexOf('lwnx7') > 0 && txt.indexOf('lwnx7') < txt.indexOf('rwax0') && txt.indexOf('lwgx8') < txt.indexOf('lwhx0'),
      `an overfull line under a caption across the page: the left column read whole before the right one (${txt.slice(txt.indexOf('lwax0'), txt.indexOf('lwax0') + 120)} … ${txt.slice(txt.indexOf('rwax0') - 40, txt.indexOf('rwax0') + 40)})`);
  }
  // alphabetic labels (amsalpha's "[AS23]" — 10 of 145 arXiv papers): each entry a paragraph of its own, its label a link back;
  // "[AS23, Theorem 1.1]" and "[BN83; CW19]" linked label by label; "[0, 1]" is no citation
  {
    const entry = (y, first, rest) => [para(72, y, [first]), para(100, y - 14, [rest])];
    const doc = mk([{ content: [para(72, 740, ['Introduction'], 'F2', 14),
      para(72, 712, ['The problem was solved in [AS23, Theorem 1.1] for small orders, and the critical case', 'goes back to [BN83; CW19]. On the interval [0, 1] nothing more is cited here at all.']),
      para(72, 660, ['References'], 'F2', 14),
      ...entry(636, '[AS23] F. Angeles and A. Saldana. Small order limit of fractional Dirichlet', 'problems. Fract. Calc. Appl. Anal. 26 (2023), 1594-1631.'),
      ...entry(604, '[BN83] H. Brezis and L. Nirenberg. Positive solutions of nonlinear elliptic', 'equations. Comm. Pure Appl. Math. 36 (1983), 437-477.'),
      ...entry(572, '[CW19] H. Chen and T. Weth. The Dirichlet problem for the logarithmic', 'Laplacian. Comm. Partial Differential Equations 44 (2019), 1100-1139.')].join('\n') }]);
    const x = (await convert(doc)).pages[0];
    const cite = (k, lab) => `<a epub:type="noteref" href="p0001.xhtml#ref-${k}" id="cite-${k}-1">${lab}</a>`;
    t.ok(x.includes(`[${cite(1, 'AS23')}, Theorem 1.1]`) && x.includes(`[${cite(2, 'BN83')}; ${cite(3, 'CW19')}]`) && x.includes('interval [0, 1] nothing'),
      `alphabetic labels: "[AS23, Theorem 1.1]" and "[BN83; CW19]" linked label by label, "[0, 1]" text (${x.slice(x.indexOf('solved'), x.indexOf('solved') + 400)})`);
    const ents = [...x.matchAll(/<p class="ref" id="ref-(\d)" epub:type="endnote"><a epub:type="backlink" href="p0001\.xhtml#cite-\d-1">\[([A-Z]+\d+)\]<\/a> /g)].map((m) => m[2]);
    t.eq(ents, ['AS23', 'BN83', 'CW19'], 'alphabetic labels: three entries, each with its label a link back to its citation');
  }
  // biblatex's alphabetic style (arXiv 2612.02005, 2612.03523, 2612.00857 — none of their 118, 40 and 31 citations linked): the
  // labels in a column of their own, 1.7 – 2.8 em before their entries, "[Cha+23]" with biblatex's "+" for more authors and
  // "[Hör67]" with a letter outside ASCII. Each label is read with its entry (they were lines of their own: the list was read as a
  // column of labels, then a column of entries, which label is which entry's lost), each entry linked from its citations, "[KP22;
  // Hör67]" label by label
  {
    const raw = (x, y, s, f = 'F1', z = 11) => `BT /${f} ${z} Tf ${x} ${y} Td (${s}) Tj ET`;
    const entry = (y, lab, first, rest) => [raw(72, y, lab), raw(136, y, first), raw(136, y - 14, rest)];
    const doc = mk([{ content: [para(72, 740, ['Introduction'], 'F2', 14),
      raw(72, 712, 'Such equations were studied in [Bah25] and in [Cha+23, Lemma 2]; the hypoelliptic case'),
      raw(72, 698, 'goes back to [KP22; H\\366r67]. On the interval [0, 1] nothing more is cited here at all.'),
      para(72, 660, ['References'], 'F2', 14),
      ...entry(636, '[Bah25]', 'A. Bahrii. On well-posedness of stable-driven McKean-Vlasov stochastic', 'differential equations. 2025. arXiv: 2510.16452.'),
      ...entry(604, '[Cha+23]', 'P.-E. Chaudru de Raynal et al. Heat kernel and gradient estimates for', 'kinetic SDEs. Bull. Sci. Math. 183 (2023), 103229.'),
      ...entry(572, '[H\\366r67]', 'L. H\\366rmander. Hypoelliptic second order differential equations. Acta', 'Math. 119 (1967), 147-171.'),
      ...entry(540, '[KP22]', 'H. Kremp and N. Perkowski. Multidimensional SDE with distributional drift', 'and Levy noise. Bernoulli 28 (2022).')].join('\n') }]);
    const x = (await convert(doc)).pages[0];
    const cite = (k, lab) => `<a epub:type="noteref" href="p0001.xhtml#ref-${k}" id="cite-${k}-1">${lab}</a>`;
    t.ok(x.includes(`in [${cite(1, 'Bah25')}] and`) && x.includes(`[${cite(2, 'Cha+23')}, Lemma 2]`) && x.includes(`[${cite(4, 'KP22')}; ${cite(3, 'Hör67')}]`) && x.includes('interval [0, 1] nothing'),
      `alphabetic labels in a column of their own: "[Bah25]", "[Cha+23, Lemma 2]" and "[KP22; Hör67]" linked label by label (${x.slice(x.indexOf('studied'), x.indexOf('studied') + 600)})`);
    const ents = [...x.matchAll(/<p class="ref" id="ref-(\d)" epub:type="endnote"><a epub:type="backlink" href="p0001\.xhtml#cite-\d-1">\[([^\]<]+)\]<\/a> (\S+ \S+)/g)].map((q) => `${q[2]} ${q[3]}`);
    t.eq(ents, ['Bah25 A. Bahrii.', 'Cha+23 P.-E. Chaudru', 'Hör67 L. Hörmander.', 'KP22 H. Kremp'], `alphabetic labels in a column of their own: each read with its entry, its label a link back (${x.slice(x.indexOf('References'), x.indexOf('References') + 900)})`);
  }
  // raised citations — Nature's, Science's, the cite package's "super" (arXiv 2612.01564: none of its 56 citations linked): where
  // the PDF links each raised number to its entry, "antiferromagnets¹⁻⁵", "halides⁶,⁷" are linked number by number (a range's two
  // ends, as the PDF links them); an exponent "10⁴" and a raised mark the PDF does not link stay as they are (a raised number is a
  // footnote's mark or an exponent as often) — also where a link of the same paragraph leads to that entry: REVTeX sets an author's
  // footnote ("∗ corresponding author") at the head of the bibliography, so the link on the "∗" of "Third¹,∗" leads right above
  // entry 1, and the affiliation's "¹" took it (arXiv 2612.01491, p. 1): a raised number takes a link only where the link stands on it
  {
    const hv = new m.Font('Helvetica'), w = (s, z) => [...s].reduce((a, c) => a + hv.advanceGlyph(hv.encodeCharacter(c.codePointAt(0)), 0), 0) * z;
    // a line: [text, raised?] pieces from x 72 at the baseline y (PDF space); the raised pieces 7 pt, 4 pt up; where each raised digit
    // stands, for the links
    const marks = [];
    const line = (y, pieces) => {
      let x = 72;
      const ops = pieces.map(([s, up, link]) => {
        const z = up ? 7 : 11, op = `BT /F1 ${z} Tf ${x.toFixed(2)} ${y + (up ? 4 : 0)} Td (${s}) Tj ET`;
        if (link) for (const [k, ch, n] of [...s].map((c, i) => [i, c, link[i]]).filter((q) => q[2])) marks.push({ x0: x + w(s.slice(0, k), z), x1: x + w(s.slice(0, k + 1), z), y, n });
        x += w(s.replace(/\\\d{3}/g, '-'), z);
        return op;
      });
      return ops.join('\n');
    };
    const entryY = (n) => 616 - 16 * (n - 1);
    const doc = mk([{ content: [line(764, [['N. Author,'], ['1', true], [' H. Brown,'], ['1', true], [' and S. Third'], ['1,*', true, [0, 0, '*']]]),
      para(72, 740, ['Introduction'], 'F2', 14),
      line(712, [['Altermagnets form a third class of collinear magnets besides antiferromagnets'], ['1\\2265', true, [1, 0, 5]], ['. Like']]),
      line(698, [['ferromagnets they have spin-split bands, as the hybrid halides show'], ['6,7', true, [6, 0, 7]], ['. The splitting is about 10'], ['4', true]]),
      line(684, [['times larger than in the lead halides, a remark of ours'], ['8', true], [' that the PDF does not link.']]),
      para(72, 650, ['References'], 'F2', 14),
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => para(72, entryY(n), [`${n}. ${'ABCDEFGH'[n - 1]}. Author${n}, Rotations of light ${n}, J. Test. Phys. ${n}, ${10 * n} (2026).`]))].join('\n') }],
    (d) => { const pg = d.loadPage(0); for (const k of marks) pg.createLink([k.x0, 792 - k.y - 9, k.x1, 792 - k.y + 1], d.formatLinkURI({ type: 'XYZ', page: 0, x: 72, y: k.n === '*' ? 792 - entryY(1) - 25 : 792 - entryY(k.n) - 11, zoom: 0 })); });
    const x = (await convert(doc)).pages[0];
    const c = (k) => `<a epub:type="noteref" href="p0001.xhtml#ref-${k}" id="cite-${k}-1">${k}</a>`;
    t.ok(x.includes(`antiferromagnets<sup>${c(1)}–${c(5)}</sup>. Like`) && x.includes(`halides show<sup>${c(6)},${c(7)}</sup>.`),
      `raised citations the PDF links: linked number by number (${x.slice(x.indexOf('antiferromagnets'), x.indexOf('antiferromagnets') + 700)})`);
    t.ok(x.includes('about 10<sup>4</sup> times') && x.includes('ours<sup>8</sup> that'), `an exponent and a raised mark the PDF does not link stay as they are (${x.slice(x.indexOf('splitting is'), x.indexOf('splitting is') + 200)})`);
    t.ok(/N\. Author,<sup>1<\/sup> H\. Brown,<sup>1<\/sup>/.test(x), `an author's affiliation mark is no citation, though a link of its paragraph (on the "∗") leads to entry 1 (${x.slice(x.indexOf('N. Author'), x.indexOf('N. Author') + 200)})`);
    t.ok([1, 5, 6, 7].every((k) => x.includes(`<p class="ref" id="ref-${k}" epub:type="endnote"><a epub:type="backlink" href="p0001.xhtml#cite-${k}-1">${k}.</a> `)),
      `raised citations: each entry's label links back (${x.slice(x.indexOf('References'), x.indexOf('References') + 500)})`);
  }

  // a page with a shading: mupdf.js 1.28.6 hands a device's fillShade a wrapper that took no reference of its own (its paths,
  // texts and pictures take one), yet the wrapper's finalizer drops one when the collector takes it — the shading was freed while
  // the document still held it, and the owner's 262-page thesis faulted from page 70 on ("Unexpected mesh type 9808383", "table
  // index is out of bounds"; 3 Dec 2026). readRules makes no such wrapper, and the page draws the same after many runs and
  // collections.
  {
    const band = mk([{ content: `${para(72, 700, ['A band shaded from red to blue under this line.'])}\nq 72 600 468 60 re W n /Sh0 sh Q`,
      res: (d) => ({ Shading: { Sh0: d.addObject({ ShadingType: 2, ColorSpace: d.newName('DeviceRGB'), Coords: [72, 0, 540, 0], Extend: [true, true],
        Function: { FunctionType: 2, Domain: [0, 1], C0: [1, 0, 0], C1: [0, 0, 1], N: 1 } }) } }) }]);
    const FR = FinalizationRegistry.prototype, register = FR.register;
    let shades = 0;
    FR.register = function (target, held, token) { if (target instanceof m.Shade) shades++; return register.call(this, target, held, token); };
    try { for (let i = 0; i < 5; i++) E.readRules(m, band.loadPage(0), band).release(); } finally { FR.register = register; }
    t.eq(shades, 0, 'reading a page with a shading makes no Shade wrapper (mupdf.js would drop a reference it never took)');
    const v8 = await import('node:v8'), vm = await import('node:vm');
    v8.setFlagsFromString('--expose-gc');
    const gc = vm.runInNewContext('gc'), settle = () => new Promise((r) => setTimeout(r, 0));
    const pixels = () => { const pm = band.loadPage(0).toPixmap(m.Matrix.scale(0.25, 0.25), m.ColorSpace.DeviceRGB, false), px = pm.getPixels().slice(); pm.destroy(); return px; };
    const before = pixels();
    for (let i = 0; i < 30; i++) { E.readRules(m, band.loadPage(0), band).release(); gc(); await settle(); }
    gc(); await settle(); await settle();
    const after = pixels();
    let red = 0, blue = 0;
    for (let i = 0; i < before.length; i += 3) { if (before[i] > 200 && before[i + 2] < 60) red++; if (before[i + 2] > 200 && before[i] < 60) blue++; }
    t.ok(red > 20 && blue > 20 && before.length === after.length && before.every((v, i) => v === after[i]),
      `the shading draws the same after 30 readings and as many collections (${red} red and ${blue} blue pixels at its ends)`);
    const e = await convert(band);
    t.ok(e.plain(e.pages[0]).includes('A band shaded from red to blue under this line.'), 'the page with the shading converts');
  }

  // MuPDF 1.28.6 cuts a ToUnicode target beyond U+FFFF to 16 bits (𝐾 U+1D43E → 퐾 U+D43E) in simple and CID fonts, from a range, an
  // array or a single code: the converter puts it back from the font's own map (src/lib/pdfunicode.ts) and so does the check
  // (tests/lib/epubwords.mjs, a reader of its own) — both held to the code points the maps give and to poppler. Mathematical
  // italic and bold letters are then plain letters in <i> / <b>; a blackboard letter (𝔼) is drawn (the owner's Z2 paper, 3 Dec)
  {
    const { unicodeRepair, readToUnicode } = await load('/src/lib/pdfunicode.ts');
    const { cutRepair } = await import('../lib/epubwords.mjs');
    const cmap = (body) => `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /T def /CMapType 2 def\n${body}\nendcmap CMapName currentdict /CMap defineresource pop end end`;
    const simple = (d, base, body) => d.addObject({ Type: d.newName('Font'), Subtype: d.newName('Type1'), BaseFont: d.newName(base), Encoding: d.newName('WinAnsiEncoding'), ToUnicode: d.addStream(cmap(`1 begincodespacerange <00> <FF> endcodespacerange\n${body}`), {}) });
    const MIXED = '2 beginbfrange\n<41> <43> <D835DC34>\n<44> <45> [<D835DC3E> <D83DDE00>]\nendbfrange\n3 beginbfchar\n<46> <D835DC3F>\n<47> <0041>\n<48> <D835DD38>\nendbfchar';
    const ITALIC = '3 beginbfrange\n<41> <5A> <D835DC34>\n<61> <67> <D835DC4E>\n<69> <7A> <D835DC56>\nendbfrange\n1 beginbfchar\n<68> <210E>\nendbfchar';
    const BOLD = '1 beginbfrange\n<41> <5A> <D835DC00>\nendbfrange\n1 beginbfchar\n<45> <D835DD3C>\nendbfchar';
    const CLASH = '2 beginbfchar\n<41> <D835DC35>\n<42> <D435>\nendbfchar';
    const fonts = (d) => {
      const F4 = d.addFont(new m.Font('Courier'));
      F4.put('ToUnicode', d.addStream(cmap('1 begincodespacerange <0000> <FFFF> endcodespacerange\n1 beginbfrange\n<0024> <0026> <D835DC34>\nendbfrange\n1 beginbfchar\n<0027> <D835DC3F>\nendbfchar'), {}));
      return { F3: simple(d, 'Times-Roman', MIXED), F4, F5: simple(d, 'Times-Italic', ITALIC), F6: simple(d, 'Symbol', BOLD), F7: simple(d, 'ZapfDingbats', CLASH) };
    };
    const cut = mk([
      { content: 'BT /F3 14 Tf 72 700 Td (ABCDEFGH) Tj ET\nBT /F4 14 Tf 72 670 Td <0024002500260027> Tj ET\nBT /F7 14 Tf 72 640 Td (AB) Tj ET', fonts },
      { content: `BT /F1 11 Tf 72 700 Td (The coupling ratio ) Tj /F5 11 Tf (K) Tj /F1 11 Tf ( of the link ) Tj /F5 11 Tf (g) Tj /F1 11 Tf ( to the plaquette ) Tj /F5 11 Tf (h) Tj /F1 11 Tf ( is one, with the field ) Tj /F6 11 Tf (B) Tj /F1 11 Tf ( and the mean ) Tj /F6 11 Tf (E) Tj /F1 11 Tf (.) Tj ET`, fonts },
    ]);
    const cps = (fix, pg) => { const out = []; cut.loadPage(pg).toStructuredText('preserve-spans').walk({ onChar(c, _o, f) { out.push(fix(c, f.getName()).codePointAt(0)); } }); return out; };
    const want = [0x1d434, 0x1d435, 0x1d436, 0x1d43e, 0x1f600, 0x1d43f, 0x41, 0x1d538, 0x1d434, 0x1d435, 0x1d436, 0x1d43f];
    const raw = cps((c) => c, 0), ours = unicodeRepair(cut), theirs = cutRepair(cut);
    const hex = (a) => a.map((v) => v.toString(16).toUpperCase()).join(' ');
    t.eq(hex(raw.slice(0, 12)), hex(want.map((v) => v & 0xffff)), 'MuPDF cuts every target beyond U+FFFF to 16 bits (a range, an array, a single code; simple and CID fonts) — the fault this mends');
    t.eq(hex(cps(ours.fix, 0).slice(0, 12)), hex(want), 'the converter puts back what MuPDF cut, font by font');
    t.eq(hex(cps(theirs, 0).slice(0, 12)), hex(want), 'the check (its own reader of the maps) puts back the same');
    t.eq(hex(cps(ours.fix, 0).slice(12)), hex([0xd435, 0xd435]), 'a cut value that the same font also maps a code to is left as it is (it cannot be told apart)');
    t.eq(hex(cps(theirs, 0).slice(12)), hex([0xd435, 0xd435]), 'the check leaves it too');
    const pdftotext = (() => { try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); return true; } catch { return false; } })();
    if (pdftotext) {
      const f = join(tmp, 'cut.pdf'); writeFileSync(f, cut.saveToBuffer('').asUint8Array());
      const pt = [...execFileSync('pdftotext', ['-f', '1', '-l', '1', '-raw', f, '-'], { encoding: 'utf8' }).replace(/\s/g, '')].map((c) => c.codePointAt(0));
      t.eq(hex(pt.slice(0, 12)), hex(want), 'poppler reads the same code points as the repair gives');
    } else t.ok(true, 'pdftotext is not installed: the comparison with poppler is skipped (apt install poppler-utils)');
    const r1 = readToUnicode(cmap(ITALIC));
    t.ok(r1.cut.get(0xd43e) === 0x1d43e && r1.cut.get(0xd467) === 0x1d467 && !r1.cut.has(0xd455) && r1.bmp.some(([v]) => v === 0x210e), 'readToUnicode: the italic alphabet and Planck\'s h');
    t.eq([E.mathStyle('\u{1D43E}'), E.mathStyle('\u{1D401}'), E.mathStyle('\u{1D70E}'), E.mathStyle('\u{1D7CE}'), E.mathStyle('ℎ'), E.mathStyle('\u{1D53C}'), E.mathStyle('\u{1D5A0}'), E.mathStyle('\u{1D6C1}'), E.mathStyle('K')],
      [{ c: 'K', b: false, i: true }, { c: 'B', b: true, i: false }, { c: 'σ', b: false, i: true }, { c: '0', b: true, i: false }, { c: 'h', b: false, i: true }, null, null, null, null],
      'mathStyle: italic, bold, italic Greek, bold digits and ℎ as letters in a style; blackboard, sans-serif and a bold ∇ (outside WGL4) not');
    const ec = await convert(cut, { pages: [1] }), x = ec.pages[0];
    t.ok(/coupling ratio <i>K<\/i> of the link <i>g<\/i> to the plaquette <i>h<\/i> is one, with the field <b>B<\/b> and the mean <img/.test(x), `the maths letters are text in their style, the blackboard 𝔼 a picture (${(x.match(/coupling ratio[\s\S]{0,260}/) || [''])[0].replace(/\s+/g, ' ')})`);
    t.ok(/alt="𝔼"/u.test(x) && ![...ec.plain(x)].some((c) => c.codePointAt(0) >= 0xd400 && c.codePointAt(0) < 0xd800), 'its description says 𝔼; no Hangul syllable is left in the text');
    const { integrity: integ } = await import('../lib/epubwords.mjs'), whole = await E.pdfToEpub(cut, base, undefined, engines), ci = integ(cut, whole.epub, whole.report);
    t.ok(ci.lost === 0 && ci.misplaced === 0 && ci.notDescribed === 0, `the check finds every word and maths pair in place (lost ${ci.lost}, misplaced ${ci.misplaced}, not described ${ci.notDescribed})`);
  }
  {
    // ---- PC readers (to-do #42o; the owner, 4 Dec 2026, with a screenshot of arvix1 in Okular: "Why is the 1.22 and the 90 degrees
    // and the 45 degrees and the last math expression so huge? … Can't you make them smaller?" — Okular, Qt's rich text, takes no
    // notice of a style's em nor of display: block, and showed each picture at its own size, drawn at about 170 px to the em; it takes
    // HTML's width and height). With `pcReaders` every picture sized in em also says its size in pixels, PX_EM to the em; without it
    // the EPUB is as it was.
    t.eq(E.PX_EM, 14, 'PX_EM: 14 px to the em (Okular\'s text: a 10-point font on a 96-dpi screen, 13.3 px)');
    t.eq(E.sizeAttrs('class="m" alt="x" style="height:1.10em;width:2.30em;vertical-align:-0.25em"', 391, 187),
      'class="m" alt="x" style="height:1.10em;width:2.30em;vertical-align:-0.25em" width="32" height="15"', 'sizeAttrs: a formula in a line — both sizes from its em');
    t.eq(E.sizeAttrs('class="m own" alt="1.22" style="width:1.65em;max-width:100%;height:auto"', 280, 120),
      'class="m own" alt="1.22" style="width:1.65em;max-width:100%;height:auto" width="23" height="10"', 'a formula on a line of its own: the width from its em, the height from the picture\'s shape');
    t.eq(E.sizeAttrs('alt="equation" style="width:22.40em;max-width:100%;height:auto"', 1236, 104), 'alt="equation" style="width:22.40em;max-width:100%;height:auto" width="314" height="26"', 'an equation sized in em: the same');
    t.eq(E.sizeAttrs('alt="table" style="width:45.00em;max-width:100%;height:auto"', 2000, 200), 'alt="table" style="width:45.00em;max-width:100%;height:auto" width="560" height="56"', 'a picture wider than Okular\'s page holds (600 px, 20 round the text) is made 560 px wide, in its shape — off the page it was cut');
    t.eq(E.sizeAttrs('alt="equation" style="width:10.00em;max-width:100%;height:auto"', 100, 1000), 'alt="equation" style="width:10.00em;max-width:100%;height:auto" width="76" height="760"', 'and no taller than 760 px');
    t.eq(E.sizeAttrs('alt="figure" style="width:48.0%"', 1000, 800), 'alt="figure" style="width:48.0%"', 'a figure sized in % of its column is left as it is');
    t.eq(E.sizeAttrs('alt="" width="10" style="width:2em"', 20, 10), 'alt="" width="10" style="width:2em"', 'a picture that says its width already is left as it is');
    t.eq(E.sizeAttrs('alt="" style="width:2em"', 0, 0), 'alt="" style="width:2em"', 'a picture whose size cannot be read is left as it is');
    const px = new m.Pixmap(m.ColorSpace.DeviceRGB, [0, 0, 37, 21], false);
    px.clear(255);
    const cof = new m.Image(new Uint8Array(JPEG));
    t.eq([E.imageSize(px.asPNG()), E.imageSize(px.asJPEG(80, false)), E.imageSize(new Uint8Array(JPEG)), E.imageSize(new Uint8Array([1, 2, 3]))],
      [{ width: 37, height: 21 }, { width: 37, height: 21 }, { width: cof.getWidth(), height: cof.getHeight() }, { width: 0, height: 0 }], 'imageSize reads a PNG\'s and a JPEG\'s header (MuPDF\'s reading of the photo agrees); anything else is 0 × 0');
    px.destroy?.();
    // the maths paper's first three pages in picture mode, without and with the setting
    const mp = open(readFileSync(P('maths-paper.pdf')));
    const off = await convert(mp, { formulas: 'pictures', pages: [0, 1, 2] }), on = await convert(mp, { formulas: 'pictures', pages: [0, 1, 2], pcReaders: true });
    const imgs = (e) => e.pages.flatMap((x) => [...x.matchAll(/<img [^>]*\/>/g)].map((r) => r[0]));
    t.ok(imgs(off).length > 20 && imgs(off).every((x) => !/ (width|height)="/.test(x)), `without the setting no picture says a size in pixels (${imgs(off).length} pictures — the EPUB as before)`);
    const em = imgs(on).filter((x) => /style="[^"]*\b(?:width|height):[\d.]+em/.test(x));
    t.ok(em.length === imgs(on).filter((x) => / width="\d+" height="\d+"/.test(x)).length && em.length > 20, `with it every picture sized in em says its size in pixels, and no other picture does (${em.length})`);
    const wrong = [], shape = [];
    for (const x of em) {
      const w = +/ width="(\d+)"/.exec(x)[1], hh = +/ height="(\d+)"/.exec(x)[1], ew = /[;"]\s*width:([\d.]+)em/.exec(x), eh = /[;"]\s*height:([\d.]+)em/.exec(x);
      const ewPx = ew ? +ew[1] * E.PX_EM : 0, ehPx = eh ? +eh[1] * E.PX_EM : 0, cap = Math.min(1, ewPx ? E.PC_PAGE.w / ewPx : 1, ehPx ? E.PC_PAGE.h / ehPx : 1);
      if (ew && w !== Math.max(1, Math.round(ewPx * cap))) wrong.push(x);
      if (eh && hh !== Math.max(1, Math.round(ehPx * cap))) wrong.push(x);
      // (and the shape of the picture drawn: image n is the n-th JPEG of ours, every picture of the paper being one)
      const k = +/src="images\/i(\d+)\.jpg"/.exec(x)?.[1], d = on.drawn[k - 1];
      if (d && Math.abs(hh - (w * d.h) / d.w) > 1.01 + (eh ? 0.5 : 0)) shape.push(`${x} (drawn ${d.w} × ${d.h})`);
    }
    t.eq(wrong, [], 'the sizes are the style\'s em at 14 px to the em (made smaller only where Okular\'s page could not hold them)');
    t.ok(on.drawn.length === imgs(on).filter((x) => /\.jpg"/.test(x)).length, 'every picture of the paper is a JPEG of ours (the shapes can be compared)');
    t.eq(shape, [], 'each size in pixels has the shape of its picture (within the rounding)');
    t.eq(on.pages.map((x) => x.replace(/ width="\d+" height="\d+"/g, '')), off.pages, 'the setting changes nothing else');
    check(on, 'the EPUB for PC readers');
    // Qt's rich text, Okular's engine (QT_PYTHON: a Python with PySide6): without the setting it gives the formula pictures no size —
    // their own pixels, ten times the text: the owner's screenshot —; with it, the sizes in pixels
    const qt = process.env.QT_PYTHON;
    if (qt && existsSync(qt)) {
      const lay = (e, pg) => JSON.parse(execFileSync(qt, ['-I', fileURLToPath(new URL('../lib/qtlayout.py', import.meta.url)), e.f, pg], { encoding: 'utf8', env: { ...process.env, QT_QPA_PLATFORM: 'offscreen' } }));
      for (const pg of [...on.opf.matchAll(/<itemref idref="pg(\d+)"\/>/g)].slice(0, 2).map((x) => `p${x[1].padStart(4, '0')}.xhtml`)) {
        const a = lay(off, pg), b = lay(on, pg), attrs = imgs(on).filter((x) => on.text(`OEBPS/${pg}`).includes(x)).map((x) => [+/ width="(\d+)"/.exec(x)?.[1] || 0, +/ height="(\d+)"/.exec(x)?.[1] || 0]);
        const formulas = a.pictures.filter((q) => q.natural[1] < 400);
        t.ok(a.pictures.length > 5 && a.pictures.every((q) => q.width === 0 && q.height === 0), `${pg} in Qt without the setting: no picture is given a size (Qt reads no em) — ${a.pictures.length} pictures`);
        t.ok(formulas.filter((q) => q.natural[1] > 4 * a.fontPx).length >= formulas.length / 2, `${pg}: so they stand at their own pixels, most of the formulas over four times the text's ${a.fontPx} px (the owner's screenshot)`);
        t.eq(b.pictures.map((q) => [q.width, q.height]), attrs, `${pg} in Qt with the setting: each picture takes the size the EPUB says`);
        const tall = b.pictures.filter((q, i) => /class="m/.test(imgs(on).filter((x) => on.text(`OEBPS/${pg}`).includes(x))[i] || '') && q.height > 2.4 * b.fontPx);
        t.eq(tall.map((q) => q.name), [], `${pg}: no formula in a sentence stands more than 2.4 times the text's height in Qt`);
      }
    } else t.ok(true, 'QT_PYTHON is not set: the check in Qt\'s rich text (Okular\'s engine) is skipped (a venv with pip install PySide6-Essentials)');
  }
};
