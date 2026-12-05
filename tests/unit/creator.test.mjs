// PDF / EPUB Creator (src/lib/richtext.ts, src/lib/docmake.ts):
//   · pasted HTML cleaned — tests/fixtures/creator/: word.html, gdocs.html, web.html (written by hand in the shape Word 365, Google Docs and
//     Chrome put on the clipboard) and libreoffice.html (python3 scripts/make-creator-fixtures.py: a python-docx document saved as HTML by
//     LibreOffice), each read by parse5 as the browser's parser reads it — every kept element exactly;
//   · the editor's own content as blocks (its pictures, page breaks and embedded PDFs);
//   · the PDF read back by MuPDF, poppler (pdftotext, pdffonts) and pypdf (its bookmarks, its information): the text and its order, an embedded
//     PDF's pages exactly the source's (their text, their size), the bookmarks and the pages they open, the links, the fonts (subset; bold
//     italic where used), page numbers on the text's pages only, a picture's size, the information; a password-protected PDF put in;
//   · the EPUB: its structure, every file XML, a chapter at each heading 1 and page break, its contents; MuPDF reads it; the W3C's epubcheck
//     where it is installed (EPUBCHECK=/path/epubcheck.jar, or under /opt/epubcheck*).
import { readFileSync, writeFileSync, mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync, strFromU8 } from 'fflate';
import { execFileSync } from '../lib/child.mjs';

const jar = process.env.EPUBCHECK || ['/opt/epubcheck', '/opt/epubcheck-dl'].flatMap((d) => (existsSync(d) ? readdirSync(d).map((x) => `${d}/${x}/epubcheck.jar`).concat(`${d}/epubcheck.jar`) : [])).find((x) => existsSync(x));
const have = (c, a = ['-v']) => { try { execFileSync(c, a, { stdio: 'ignore' }); return true; } catch { return false; } };
const java = have('java', ['-version']);
const pypdf = have('python3', ['-c', 'import pypdf']);
// poppler's pdffonts and pdftotext (apt install poppler-utils) — GitHub's runner has neither: their readings are skipped there with a note
const poppler = have('pdffonts', ['-v']) && have('pdftotext', ['-v']);

/** Is it well-formed XML (balanced tags, quoted attributes, no stray & or <)? */
function wellFormed(x) {
  const stack = [], re = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|(<)|(&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);))/g;
  let m;
  while ((m = re.exec(x))) {
    if (m[5]) return `a stray < at ${m.index}: ${x.slice(m.index, m.index + 40)}`;
    if (m[6]) return `a stray & at ${m.index}: ${x.slice(m.index, m.index + 40)}`;
    if (!m[2]) continue;
    if (m[1]) { const top = stack.pop(); if (top !== m[2]) return `</${m[2]}> closes <${top}> at ${m.index}`; }
    else if (!m[4]) stack.push(m[2]);
  }
  return stack.length ? `unclosed: ${stack.join(' ')}` : '';
}

export default async (t, { load, root }) => {
  const R = await load('/src/lib/richtext.ts');
  const D = await load('/src/lib/docmake.ts');
  const { parse } = await import('parse5');
  const m = await import('mupdf');
  // the browser's DOM as the walker sees it (parse5 parses as the HTML standard says, as DOMParser does)
  const tree = (n) => ({ tag: n.nodeName.toLowerCase(), attrs: Object.fromEntries((n.attrs || []).map((a) => [a.name.toLowerCase(), a.value])), kids: (n.childNodes || []).flatMap((k) => (k.nodeName === '#text' ? [k.value] : k.nodeName.startsWith('#') ? [] : [tree(k)])) });
  const body = (html) => tree(parse(html).childNodes.find((x) => x.nodeName === 'html').childNodes.find((x) => x.nodeName === 'body'));
  const FIX = join(root, 'tests/fixtures/creator');
  const paste = (name) => R.cleanPaste(body(readFileSync(join(FIX, name), 'utf8')));
  const split = (html) => html.replace(/></g, '>\n<').split('\n');

  // ---------------------------------------------------------------------------------------------- pastes
  const word = paste('word.html');
  t.eq(split(word.html), split('<h1>Quarterly report</h1><h1>1. Introduction</h1>'
    + '<p>This quarter the <strong>garden</strong> grew <em>quickly</em>; the <strong><em>roses</em></strong> did best, <u>as expected</u>. See <a href="https://example.org/garden">the garden site</a> or write to <a href="mailto:head@example.org">the head gardener</a>.</p>'
    + '<p><br/></p><ul><li>Roses<ul><li>Red ones</li></ul></li><li>Tulips</li></ul><p>Steps:</p><ol><li>Water</li><li>Prune</li></ol><p>Then, after a note:</p><ol start="3"><li>Feed</li></ol>'
    + '<blockquote><p>Gardening is the purest of human pleasures.</p></blockquote><p style="text-align: center">Centred line</p>'
    + '<table><tbody><tr><td><strong>Plant</strong></td><td><strong>Count</strong></td></tr><tr><td colspan="2">All of them: 42</td></tr></tbody></table>'
    + '<p>H<sub>2</sub>O and E = mc<sup>2</sup>, <s>old price</s> red.</p>'),
  'Word 365: the title and a numbered heading (its number kept), the marks, the links, a blank line, list paragraphs made lists (two levels, a numbered one, one going on at 3), a quote, the alignment, a table with a merged cell; its markers, VML, conditional comments and <o:p> gone');
  t.ok(word.local === 1 && word.web === 0 && !word.pasted.length, `Word's picture on the computer (file:///) cannot be read by a page: counted (${word.local}), and its paragraph left out`);

  const gd = paste('gdocs.html');
  t.eq(split(gd.html), split('<h1>Garden notes</h1><p>Plain, <strong>bold</strong>, <em>italic</em> and <strong><em>both</em></strong>, <u>underlined</u>, <s>struck</s>, x<sup>2</sup>.</p>'
    + '<ul><li>Roses<ul><li>Red ones</li></ul></li><li>Tulips</li></ul><p style="text-align: center"><a href="https://example.org/garden">The garden site</a></p>'
    + '<table><tbody><tr><td>Plant</td><td>Count</td></tr><tr><td>Rose</td><td>12</td></tr></tbody></table>'),
  'Google Docs: its <b style="font-weight:normal"> wrapper no bold; bold, italic, underline, strike-through and superscript from the spans\' styles; a list inside a list put into the item before it; the link (not underlined twice); the table');
  t.ok(gd.web === 1 && gd.local === 0, `Google Docs' picture is on its server: counted (${gd.web}), not fetched`);

  const lo = paste('libreoffice.html');
  t.eq(split(lo.html), split('<p>Garden report</p><h1>Introduction</h1><p>This quarter the <strong>garden</strong> grew <em>quickly</em>; the <em><strong>roses</strong></em> did best, <u>as expected</u>.</p>'
    + '<h2>Plants</h2><ul><li>Roses</li></ul><ul><li>Red ones</li></ul><ul><li>Tulips</li></ul><ol><li>Water</li><li>Prune</li></ol>'
    + '<table><tbody><tr><td>Plant</td><td>Count</td></tr><tr><td>Rose</td><td>12</td></tr><tr><td colspan="2">All of them: 42</td></tr></tbody></table>'
    + '<p><img src="⟦paste:0⟧" alt=""/></p><p style="text-align: center">Centred line</p>'),
  'LibreOffice Writer (its own HTML): headings, marks, lists, the table with its merged cell, <font> tags unwrapped, the picture it carries inside, the alignment');
  t.ok(lo.pasted.length === 1 && /^data:image\/png;base64,iVBOR/.test(lo.pasted[0]) && lo.web === 0, 'its picture handed over as the data: URL it came in');

  const web = paste('web.html');
  t.eq(split(web.html), split('<p>Home | About</p><h2>How to grow roses</h2><p>By <a href="https://example.org/people/asha">Asha</a> · 5 min read</p>'
    + '<p>Roses need <strong>sun</strong> and <em>water</em>. Read more. Click.</p><p>A red rose in June</p><p><img src="⟦paste:0⟧" alt="dot"/> A tiny dot.</p>'
    + '<pre>water(rose, 2 /* litres */);\n  prune(rose);</pre><p><strong>Soil</strong></p><p>Loam, well drained.</p><h4>Small print</h4>'
    + '<blockquote><p>Quote one.</p><p>Quote two.</p></blockquote><ol start="5"><li>Five</li><li>Six</li></ol><p>Line one<br/>Line two</p>'
    + '<p><strong>Prices</strong></p><table><tbody><tr><th>Item</th><th>₹</th></tr><tr><td>Rose</td><td style="text-align: right">40</td></tr></tbody></table><hr/>'
    + '<p><strong>Bold by style</strong> and not bold.</p><p><strong>A bold block</strong></p><p><strong><em>and an italic one in it</em></strong></p>'),
  'a web page: scripts, styles, the player and the form gone; a link to the page itself or javascript: only its text; a code block as typed; a heading 5 a heading 4; a list of terms as paragraphs; a caption; bold from a style, not from <b style="font-weight:400">; a bold element round blocks makes them bold');
  t.ok(web.web === 1 && web.pasted.length === 1, 'its picture on the web counted, the one inside it handed over');

  // the HTML standard's own surprises: what any page could paste
  t.eq(R.cleanPaste(body('<ul><li>one<ol><li>a</li></ol></li><li><p>two</p><p>more</p></li></ul>')).html, '<ul><li>one<ol><li>a</li></ol></li><li>two<br/>more</li></ul>', 'a list in its item stays there; two paragraphs in an item, one item with a line break');
  t.eq(R.cleanPaste(body('<p>a <a href="https://x.org"><b>b</b></a> <a href="ftp://x">c</a> <a href="#top">d</a></p>')).html, '<p>a <a href="https://x.org"><strong>b</strong></a> c d</p>', 'links: http(s), mailto and tel only');
  t.eq(R.cleanPaste(body('<p>&lt;script&gt; &amp; "q"</p>')).html, '<p>&lt;script&gt; &amp; "q"</p>', 'text escaped for XHTML');
  t.eq(R.cleanPaste(body('<div class="cr-break">Page break</div><div class="cr-pdf" data-pdf="e1">x</div><p>ok</p>')).html, '<p>ok</p>', 'a page break or an embedded PDF copied from another page is no paste of ours');
  const deep = '<span>'.repeat(400) + 'deep' + '</span>'.repeat(400);
  t.eq(R.cleanPaste(body(`<p>${deep}</p>`)).html, '<p>deep</p>', 'elements 400 deep: the text kept, no stack overflow');

  // ---------------------------------------------------------------------------------------------- the editor's own content
  const ed = body(`<h1>The garden report</h1><p>Plain, <b>bold</b>, <i>italic</i>, <b><i>both</i></b>, <u>under</u> (the office's fluffy affix), <strike>struck</strike>, x<sup>2</sup>, <code>code()</code>; see <a href="https://example.org/garden">the garden site</a> or <a href="mailto:head@example.org">write</a>.</p>
<p style="text-align: center;"><img data-pic="p1" src="blob:x" class="w50 sel" alt="A blue square"><img data-pic="gone" src="blob:y"></p>
<h2>Roses</h2><ul><li>Red</li><ul><li>Dark red</li></ul><li>White</li></ul>
<table><tbody><tr><th>Plant</th><th>Count</th></tr><tr><td colspan="2">All: 42</td></tr></tbody></table><p><br></p>
<div class="cr-break" contenteditable="false">Page break</div>
<h1>Appendix</h1><p>The register's pages follow.</p>
<div class="cr-pdf" contenteditable="false" data-pdf="e1"><span>federal-register-3p.pdf</span></div>
<p>After the register.</p>
<div class="cr-pdf" contenteditable="false" data-pdf="e2"><span>two-different-pages.pdf</span></div>
<h2>Notes</h2><p>The end.</p><div class="cr-pdf" contenteditable="false" data-pdf="e3"></div><div class="cr-pdf" data-pdf="nope"></div><p><br></p><p><br></p>`);
  const blocks = R.docBlocks(ed, { pics: new Set(['p1']), pdfs: new Set(['e1', 'e2', 'e3']) });
  t.eq(blocks.map((b) => (b.kind === 'html' ? b.tag : b.kind === 'pdf' ? `pdf:${b.id}` : 'break')), ['h1', 'p', 'p', 'h2', 'ul', 'table', 'break', 'h1', 'p', 'pdf:e1', 'p', 'pdf:e2', 'h2', 'p', 'pdf:e3'],
    'the editor\'s blocks in order: a blank line before the page break and at the end left out, an embedded PDF the store does not have left out');
  t.eq(blocks[2].html, '<p style="text-align: center"><img src="⟦pic:p1⟧" alt="A blue square" class="w50"/></p>', 'a picture: its id, its description and its size class (not the editor\'s own classes); one the store does not have left out');
  t.eq(blocks[1].html, '<p>Plain, <strong>bold</strong>, <em>italic</em>, <strong><em>both</em></strong>, <u>under</u> (the office\'s fluffy affix), <s>struck</s>, x<sup>2</sup>, <code>code()</code>; see <a href="https://example.org/garden">the garden site</a> or <a href="mailto:head@example.org">write</a>.</p>', 'the editor\'s <b>, <i>, <strike> written as <strong>, <em>, <s>');
  // the tab's paragraphs are <div>s (Chrome nests a list made of a paragraph inside it: <div><ul> is HTML, <p><ul> is not), and a browser keeps a
  // space after a bold word or at a line's end as a no-break space
  const divs = R.docBlocks(body('<div>Roses grew <b>very well</b>\u00a0this year.\u00a0</div><div><br></div><div><ul><li>one</li><li>two\u00a0\u00a0spaces</li></ul></div><div><br></div>bare text<div style="text-align: right;">right</div><div><br></div>'));
  t.eq(divs.map((b) => b.kind === 'html' && b.html), ['<p>Roses grew <strong>very well</strong> this year.</p>', '<p><br/></p>', '<ul><li>one</li><li>two\u00a0\u00a0spaces</li></ul>', '<p><br/></p>', '<p>bare text</p>', '<p style="text-align: right">right</p>'],
    'the editor\'s <div> paragraphs (a list inside one, text outside any) as paragraphs; a lone no-break space a space again, two typed spaces kept');
  t.eq(R.cleanPaste(body('<p>Mr.\u00a0Smith</p>')).html, '<p>Mr.\u00a0Smith</p>', 'a paste keeps its no-break spaces (Mr. Smith on one line)');
  t.eq(R.textToHtml('a <b>\nline two\r\n\r\n\n  \nsecond'), '<p>a &lt;b&gt;<br/>line two</p><p>second</p>', 'plain text: paragraphs a blank line apart, its line breaks kept, escaped');
  t.eq([R.wordCount('Don’t stop — e-mail 42 times.'), R.wordCount('')], [5, 0], 'the word count');
  t.eq([D.picSize({ w: 800, h: 600 }, 'w50', 451.28, 698), D.picSize({ w: 400, h: 300 }, '', 451.28, 698), D.picSize({ w: 4000, h: 3000 }, '', 451.28, 698), D.picSize({ w: 100, h: 1000 }, 'w100', 451.28, 698)],
    [[225.64, 169.23], [300, 225], [451.28, 338.46], [64.22, 642.16]], 'a picture\'s size: a share of the text\'s width; its own size at 96 pixels an inch up to the width; never taller than the page');

  // ---------------------------------------------------------------------------------------------- the PDF
  const fontDir = (f) => { const mm = /^(Literata|NotoSans)_(.+)\.ttf$/.exec(f); return join(root, 'node_modules/@expo-google-fonts', mm[1] === 'Literata' ? 'literata' : 'noto-sans', mm[2], f); };
  const fonts = async (f) => new Uint8Array(readFileSync(fontDir(f)));
  const PDFS = join(root, 'tests/fixtures/pdf');
  const bytesOf = (f) => new Uint8Array(readFileSync(f));
  const blue = bytesOf(join(root, 'tests/fixtures/gif/blue.jpg')), im = new m.Image(blue);
  const pics = new Map([['p1', { id: 'p1', bytes: blue, mime: 'image/jpeg', w: im.getWidth(), h: im.getHeight() }]]);
  const fr = bytesOf(join(PDFS, 'federal-register-3p.pdf')), two = bytesOf(join(PDFS, 'two-different-pages.pdf')), aes = bytesOf(join(PDFS, 'aes256-asdfzxcv.pdf'));
  const embeds = new Map([
    ['e1', { id: 'e1', name: 'federal-register-3p.pdf', bytes: fr, pages: [2, 0], count: 3, mode: 'pages' }],
    ['e2', { id: 'e2', name: 'two-different-pages.pdf', bytes: two, pages: [1], count: 2, mode: 'pictures' }],
    ['e3', { id: 'e3', name: 'aes256-asdfzxcv.pdf', bytes: aes, password: 'asdfzxcv', pages: [0], count: 1, mode: 'pages' }],
  ]);
  const said = [];
  const made = await D.makePdf(blocks, pics, embeds, { title: 'The garden report', author: 'Asha Rao', size: 'a4', margin: 'normal', font: 'serif', fontSize: 11, numbers: 'plain' }, fonts, (w) => said.push(w));
  const out = m.Document.openDocument(made.bytes, 'application/pdf').asPDF();
  const textOf = (d, i) => d.loadPage(i).toStructuredText().asText();
  const texts = Array.from({ length: out.countPages() }, (_, i) => textOf(out, i));
  const src = (b, pw) => { const d = m.Document.openDocument(b, 'application/pdf').asPDF(); if (pw) d.authenticatePassword(pw); return d; };
  const frd = src(fr), aesd = src(aes, 'asdfzxcv');
  t.ok(!texts.slice(0, 2).some((x) => x.includes('\ufffd')) && texts[0].includes("The garden report") && texts[0].includes("(the office's fluffy affix)"), 'MuPDF reads every word of the text back (Literata\'s ligatures off: "The", "office", "fluffy", "affix" were "�e", "o�ce", "flu�y", "a�x")');
  const at = (s) => texts.findIndex((x) => x.includes(s));
  if (process.env.CREATOR_DEBUG) { texts.forEach((x, i) => console.log(`--- page ${i}\n${x.slice(0, 300)}`)); writeFileSync(join(process.env.CREATOR_DEBUG, 'report.pdf'), made.bytes); }
  const appendix = at('Appendix');
  t.ok(out.countPages() === made.pages && made.embeddedPages === 3 && made.ownPages === made.pages - 3 && at('The garden report') === 0 && appendix === 1, `${made.pages} pages: the report, then the appendix on a page of its own (a page break); ${made.embeddedPages} pages of other PDFs`);
  t.ok(texts[appendix + 1] === textOf(frd, 2) && texts[appendix + 2] === textOf(frd, 0), 'the register\'s pages 3 and 1, in the order chosen, right after the appendix\'s page — exactly their text');
  const after = at('After the register.'), notes = at('Notes');
  t.ok(after === appendix + 3 && notes >= after && !texts.some((x) => x === textOf(frd, 1)), 'the text after them starts a new page; the register\'s page 2 left out');
  const last = out.countPages() - 1;
  t.ok(texts[last] === textOf(aesd, 0) && !out.needsPassword(), 'a password-protected PDF\'s page put in (its password asked for when it was embedded); the new PDF has none');
  const box = (d, i) => d.loadPage(i).getBounds().map((x) => +x.toFixed(2));
  t.eq([box(out, appendix + 1), box(out, appendix + 2), box(out, 0)], [box(frd, 2), box(frd, 0), [0, 0, 595.28, 841.89]], 'the embedded pages keep their own size; the text\'s pages A4');
  // page numbers on the text's pages only
  const numbered = texts.map((x, i) => x.trimEnd().endsWith(`\n${i + 1}`));
  t.eq(numbered, texts.map((_, i) => !(i === appendix + 1 || i === appendix + 2 || i === last)), 'page numbers on the text\'s pages, counted among all the pages; none added to an embedded PDF\'s pages');
  // the picture: half the text's width, centred
  const imgs = (i) => JSON.parse(out.loadPage(i).toStructuredText('preserve-images').asJSON()).blocks.filter((b) => b.type === 'image').map((b) => b.bbox);
  const [pb] = imgs(0);
  t.ok(pb && Math.abs(pb.w - 225.64) < 1.5 && Math.abs(pb.x + pb.w / 2 - 595.28 / 2) < 1.5 && Math.abs(pb.h - 225.64 * im.getHeight() / im.getWidth()) < 1.5, `the picture: half the text's width (${pb && pb.w} pt of 451.3; MuPDF gives whole points), its own shape, centred (x ${pb && pb.x})`);
  const pi = [after, after + 1].find((i) => imgs(i).length), [pp] = pi === undefined ? [] : imgs(pi);
  const twoText = textOf(src(two), 1).trim();
  t.ok(pp && Math.abs(pp.w - 451.28) < 1.5 && Math.abs(pp.x - 72) < 1.5 && twoText && !texts[pi].includes(twoText), `a PDF's page as a picture in the text: the text's whole width (${pp && pp.w} pt from x ${pp && pp.x}: no margin of MuPDF's own), not its text ("${twoText}")`);
  // links
  const links = [...new Set(out.loadPage(0).getLinks().map((l) => l.getURI()))].sort(); // (a link over two lines is a rectangle on each)
  t.eq(links, ['https://example.org/garden', 'mailto:head@example.org'], 'the links on the first page');
  // bookmarks
  const ol = (xs) => (xs || []).map((x) => [x.title, x.page, ...(x.down ? [ol(x.down)] : [])]);
  t.eq(ol(out.loadOutline()), [['The garden report', 0, [['Roses', 0]]], ['Appendix', 1, [['federal-register-3p.pdf (2 pages)', 2], ['Notes', notes, [['aes256-asdfzxcv.pdf', last]]]]]],
    'the bookmarks: the headings nested by level, an embedded PDF under the heading before it, each opening its page');
  // the faces: Literata, subset, bold italic where used
  if (poppler) {
    const ff = execFileSync('pdffonts', [writeTo('report.pdf', made.bytes)]).toString();
    t.ok(['Regular', 'Bold', 'Italic', 'Bold Italic'].every((f) => new RegExp(`[A-Z]{6}\\+Literata ${f}\\s+CID TrueType\\s+Identity-H\\s+yes\\s+yes\\s+yes`).test(ff)), `the four faces of Literata, embedded and subset, with their Unicode (pdffonts)\n${ff}`);
  } else t.ok(true, 'poppler-utils is not installed — pdffonts and pdftotext skipped (apt install poppler-utils)');
  const spans = JSON.parse(out.loadPage(0).toStructuredText('preserve-spans').asJSON()).blocks.flatMap((b) => b.lines || []);
  const fontAt = (s) => spans.find((l) => l.text.includes(s))?.font;
  t.ok(fontAt('both')?.weight === 'bold' && fontAt('both')?.style === 'italic' && fontAt('italic')?.weight === 'normal' && fontAt('bold')?.weight === 'bold', 'bold italic text in the bold italic face');
  // poppler reads the text in its order; pypdf the bookmarks and the information
  const pt = poppler ? execFileSync('pdftotext', ['-f', '1', '-l', '1', '-layout', writeTo('report.pdf', made.bytes), '-']).toString().replace(/\s+/g, ' ') : '';
  if (poppler) t.ok(/The garden report Plain, bold, italic, both, under \(the office's fluffy affix\), struck, x\s?2, code\(\); see the garden site or write\. .*Roses .*Red .*Dark red .*White .*Plant .*Count .*All: 42/.test(pt), `poppler reads the first page in its order, every word as typed: ${pt.slice(0, 200)}`);
  if (pypdf) {
    const py = execFileSync('python3', ['-c', `import sys, json, pypdf
r = pypdf.PdfReader(sys.argv[1])
def walk(xs):
    out = []
    for x in xs:
        if isinstance(x, list): out[-1].append(walk(x))
        else: out.append([x.title, r.get_destination_page_number(x)])
    return out
print(json.dumps({'outline': walk(r.outline), 'title': r.metadata.title, 'author': r.metadata.author, 'creator': r.metadata.creator, 'mode': str(r.trailer['/Root'].get('/PageMode')), 'lang': str(r.trailer['/Root'].get('/Lang'))}))`, writeTo('report.pdf', made.bytes)]).toString();
    const p = JSON.parse(py);
    t.eq(p.outline, ol(out.loadOutline()), 'pypdf reads the same bookmarks and pages');
    t.eq([p.title, p.author, p.creator, p.mode, p.lang], ['The garden report', 'Asha Rao', 'SuperUtils PDF / EPUB Creator', '/UseOutlines', 'en'], 'its information: title, author, the program; the bookmarks shown on opening; its language');
  } else t.ok(true, 'pypdf not installed: its reading skipped (pip install pypdf)');
  t.ok(said.some((s) => /Writing page 1 of/.test(s)) && said.some((s) => /Drawing page 2 of two-different-pages\.pdf/.test(s)) && said.some((s) => /Putting in the pages of federal-register-3p\.pdf/.test(s)), 'the progress is said');

  // a sans document, "Page n of N", Letter, no title; only an embedded PDF; an empty one
  const sansBlocks = R.docBlocks(body('<h2>Sans</h2><p><em>a <strong>b</strong></em> c</p><div class="cr-break"></div><p>Second page</p>'));
  const sans = await D.makePdf(sansBlocks, new Map(), new Map(), { font: 'sans', size: 'letter', numbers: 'of', margin: 'narrow' }, fonts);
  const sd = m.Document.openDocument(sans.bytes, 'application/pdf');
  t.ok(sd.countPages() === 2 && textOf(sd, 1).includes('Page 2 of 2') && box(sd, 0)[2] === 612, 'US Letter, "Page 2 of 2"');
  if (poppler) {
    const sff = execFileSync('pdffonts', [writeTo('sans.pdf', sans.bytes)]).toString();
    t.ok(/\+Noto Sans Bold Italic\s/.test(sff) && /\+Noto Sans Italic\s/.test(sff), `Noto Sans with its bold italic (pdffonts)\n${sff}`);
  }
  const only = await D.makePdf(R.docBlocks(body('<div class="cr-pdf" data-pdf="e1"></div>')), new Map(), embeds, {}, fonts);
  const od = m.Document.openDocument(only.bytes, 'application/pdf');
  t.ok(od.countPages() === 2 && textOf(od, 0) === textOf(frd, 2) && only.ownPages === 0, 'a document of an embedded PDF alone: its pages, nothing added');
  let empty = '';
  try { await D.makePdf(R.docBlocks(body('<p><br></p>')), new Map(), new Map(), {}, fonts); } catch (e) { empty = e.message; }
  t.ok(/empty/.test(empty), `an empty document is refused in words ("${empty}")`);

  // ---------------------------------------------------------------------------------------------- the EPUB
  const epub = await D.makeEpub(blocks, pics, embeds, { title: 'The garden report', author: 'Asha Rao', id: 'urn:uuid:00000000-0000-4000-8000-000000000000', modified: '2026-12-05T00:00:00Z' });
  const z = unzipSync(epub.bytes), names = Object.keys(z), text = (k) => strFromU8(z[k]);
  t.ok(names[0] === 'mimetype' && strFromU8(z.mimetype) === 'application/epub+zip' && epub.bytes[8] === 0 && epub.bytes[9] === 0, 'the EPUB: the mimetype first, stored');
  const opf = text('OEBPS/content.opf');
  t.eq([...opf.matchAll(/<itemref idref="([^"]+)"\/>/g)].map((x) => x[1]), ['ch1', 'ch2'], 'two chapters: the page break (and the second heading 1) start the second');
  const listed = [...opf.matchAll(/href="([^"]+)"/g)].map((x) => `OEBPS/${x[1]}`);
  t.eq([...listed].sort(), names.filter((n) => n.startsWith('OEBPS/') && n !== 'OEBPS/content.opf').sort(), 'every file of the book is in the manifest, and nothing else');
  const c1 = text('OEBPS/c001.xhtml'), c2 = text('OEBPS/c002.xhtml');
  t.ok(/<h1 id="h1">The garden report<\/h1>/.test(c1) && /<img src="images\/p1\.jpg" alt="A blue square" class="w50"\/>/.test(c1) && /<h2 id="h2">Roses<\/h2>/.test(c1) && /<table>/.test(c1), 'chapter 1: the headings with their ids, the picture with its size class, the table');
  t.ok(/<h1 id="h3">Appendix<\/h1>/.test(c2) && /<div class="pages"><div class="pdfpage"><img src="images\/pdf-e1-3\.jpg" alt="Page 3 of federal-register-3p\.pdf"\/><\/div><div class="pdfpage"><img src="images\/pdf-e1-1\.jpg"/.test(c2)
    && /<div class="pdfpage"><img src="images\/pdf-e2-2\.jpg"/.test(c2) && !/<div class="pages"><div class="pdfpage"><img src="images\/pdf-e2/.test(c2), 'chapter 2: an embedded PDF\'s pages as pictures — on pages of their own where it went in as its pages, in the text where as pictures');
  const nav = text('OEBPS/nav.xhtml');
  t.ok(/<ol><li><a href="c001\.xhtml#h1">The garden report<\/a><ol><li><a href="c001\.xhtml#h2">Roses<\/a><\/li><\/ol><\/li><li><a href="c002\.xhtml#h3">Appendix<\/a><ol><li><a href="c002\.xhtml#h4">Notes<\/a><\/li><\/ol><\/li><\/ol>/.test(nav), 'the contents: headings 1 with their headings 2');
  t.ok(/<dc:title>The garden report<\/dc:title>/.test(opf) && /<dc:creator>Asha Rao<\/dc:creator>/.test(opf) && /<dc:language>en<\/dc:language>/.test(opf), 'the title, author and language in the package');
  const pdfPics = names.filter((n) => /images\/pdf-/.test(n));
  t.ok(epub.pictures === 1 && epub.pdfPages === 4 && pdfPics.length === 4 && pdfPics.every((n) => z[n][0] === 0xff && z[n][1] === 0xd8), `the picture once (${epub.pictures}); four PDF pages drawn as JPEGs (${epub.pdfPages}: ${pdfPics.join(', ')})`);
  const bad = Object.entries(z).filter(([k]) => /\.(xhtml|opf|ncx|xml)$/.test(k)).map(([k, v]) => [k, wellFormed(strFromU8(v).replace(/^<\?xml[^>]*\?>/, ''))]).filter(([, w]) => w);
  t.eq(bad, [], 'every XHTML, the package and the NCX are well-formed');
  const ed2 = m.Document.openDocument(epub.bytes, 'application/epub+zip');
  ed2.layout(400, 600, 12);
  const all = Array.from({ length: ed2.countPages() }, (_, i) => textOf(ed2, i)).join('\n');
  t.ok(['The garden report', 'Plain, bold, italic, both', 'Dark red', 'All: 42', 'Appendix', 'After the register.', 'Notes', 'The end.'].every((s, i, a) => all.includes(s) && (i === 0 || all.indexOf(s) > all.indexOf(a[i - 1]))), 'MuPDF reads the EPUB: its text in order');
  if (jar && java) {
    const tmp = mkdtempSync(join(tmpdir(), 'creator-'));
    for (const [what, b] of [['the report', epub.bytes], ['plain text', (await D.makeEpub(R.docBlocks(body('<p>Just a line.</p>')), new Map(), new Map(), {})).bytes]]) {
      const f = join(tmp, `${what.replace(/\W+/g, '-')}.epub`), rep = `${f}.json`;
      writeFileSync(f, b);
      try { execFileSync('java', ['-jar', jar, f, '--json', rep], { stdio: 'ignore', timeout: 180_000 }); } catch { /* exit 1 when it found something */ }
      const msgs = (JSON.parse(readFileSync(rep, 'utf8')).messages || []).filter((x) => x.severity !== 'USAGE' && x.severity !== 'INFO');
      t.eq(msgs.map((x) => `${x.severity} ${x.ID} ${x.message} ${x.locations?.[0]?.path || ''}`), [], `epubcheck: ${what} — no error and no warning`);
    }
  } else t.ok(true, 'epubcheck is not installed here: skipped (EPUBCHECK=/path/epubcheck.jar)');
  const one = await D.makeEpub(R.docBlocks(body('<p>Just a line.</p>')), new Map(), new Map(), {});
  const oz = unzipSync(one.bytes);
  t.ok(one.chapters === 1 && /<a href="c001\.xhtml">Document<\/a>/.test(strFromU8(oz['OEBPS/nav.xhtml'])), 'a document without headings: one entry in the contents, titled');
};

const TMP = mkdtempSync(join(tmpdir(), 'creator-pdf-'));
function writeTo(name, bytes) { const f = join(TMP, name); writeFileSync(f, bytes); return f; }
