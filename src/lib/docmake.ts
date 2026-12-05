// The PDF / EPUB Creator's files (no DOM: the unit suite runs this in Node) — the editor's blocks (src/lib/richtext.ts) made a PDF or an EPUB.
//
// PDF: the text laid out by MuPDF's HTML engine (as the GST Invoice's: an in-memory EPUB, HarfBuzz shaping) in Literata or Noto Sans, embedded
// and subset; a page break starts a new page; an embedded PDF's pages go in exactly as they are (grafted: their text stays text, their links
// work, their comments and filled form fields drawn in) or as pictures in the text; the headings are the PDF's bookmarks (an embedded PDF's
// own bookmarks under its name); links kept; page numbers stamped on the text's pages; title, author and language in its information.
// EPUB: EPUB 3 with an NCX for older readers — a chapter at each heading 1 and each page break, headings 1 – 2 in its contents, the pictures
// as files, an embedded PDF's pages as pictures drawn by MuPDF.
import { zipSync, strToU8 } from 'fflate';
import { mupdf, savePdf, stampPage, textWidth, pdfString, openPdf } from './pdf';
import { plainOf, escAttr, escText, type Block } from './richtext';
import { withoutLigatures } from './fontfix';

export type PicMime = 'image/jpeg' | 'image/png' | 'image/gif';
/** a picture of the document (JPEG, PNG or GIF: the tab turns other kinds into one of them) */
export interface Pic { id: string; bytes: Uint8Array; mime: PicMime; w: number; h: number }
/** an embedded PDF: its file, the pages chosen (0-based, in order), and how it goes into a PDF */
export interface Embed { id: string; name: string; bytes: Uint8Array; password?: string; pages: number[]; count: number; mode: 'pages' | 'pictures' }
export interface DocOptions {
  title?: string; author?: string; lang?: string;
  size?: 'a4' | 'letter'; margin?: 'narrow' | 'normal' | 'wide'; font?: 'serif' | 'sans'; fontSize?: number;
  /** page numbers on the text's pages: none, "3", or "Page 3 of 12" (an embedded PDF's pages are counted, not numbered) */
  numbers?: 'none' | 'plain' | 'of';
  /** the EPUB's cover (a picture), if any */
  cover?: { bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' };
}
/** the fonts: a TTF of public/vendor/fonts by its file name (the tab fetches them, the unit suite reads them) */
export type FontLoader = (file: string) => Promise<Uint8Array>;
export type Progress = (words: string, done: number, of: number) => void;

export const PAGE: Record<'a4' | 'letter', [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };
export const MARGIN: Record<'narrow' | 'normal' | 'wide', number> = { narrow: 36, normal: 72, wide: 108 };
const FACES: Record<'serif' | 'sans', Record<'r' | 'b' | 'i' | 'bi', string>> = {
  serif: { r: 'Literata_400Regular.ttf', b: 'Literata_700Bold.ttf', i: 'Literata_400Regular_Italic.ttf', bi: 'Literata_700Bold_Italic.ttf' },
  sans: { r: 'NotoSans_400Regular.ttf', b: 'NotoSans_700Bold.ttf', i: 'NotoSans_400Regular_Italic.ttf', bi: 'NotoSans_700Bold_Italic.ttf' },
};
const EXT: Record<PicMime, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif' };
const opts = (o: DocOptions) => ({ size: o.size || 'a4', margin: o.margin || 'normal', font: o.font || 'serif', fontSize: Math.max(8, Math.min(20, o.fontSize || 11)), numbers: o.numbers || 'plain', lang: o.lang || 'en' });
const hasText = (blocks: Block[]) => blocks.some((b) => b.kind === 'html' && b.html !== '<p><br/></p>' && b.html !== '<hr/>');

/** a picture's width for a class: w25 … w100 of the text's width; none: its own size (96 pixels an inch) up to the text's width */
const share = (cls: string) => { const m = /\bw(25|33|50|75|100)\b/.exec(cls); return m ? +m[1] / 100 : 0; };
export function picSize(p: { w: number; h: number }, cls: string, tw: number, th: number, cap = 1): [number, number] {
  const f = share(cls);
  let w = Math.min(f ? f * tw : (p.w * 72) / 96, tw * cap), h = (w * p.h) / p.w;
  if (h > th * 0.92) { h = th * 0.92; w = (h * p.w) / p.h; }
  return [+w.toFixed(2), +h.toFixed(2)];
}

/** the text, for the PDF: its look in MuPDF's HTML engine — no page margin of MuPDF's own (2 em round the text of an EPUB: the margins are
 *  ours, and a picture could not be the text's width); every level of a list a • (Literata has no ○ for MuPDF's second level, Noto Sans no ■
 *  for its third — and MuPDF takes "li ul li" where it does not take "ul ul") */
function pdfCss(o: ReturnType<typeof opts>, italic: boolean, boldItalic: boolean) {
  return `@font-face { font-family: Doc; src: url(fonts/r.ttf); }
@font-face { font-family: Doc; font-weight: bold; src: url(fonts/b.ttf); }
${italic ? '@font-face { font-family: Doc; font-style: italic; src: url(fonts/i.ttf); }' : ''}
${boldItalic ? '@font-face { font-family: Doc; font-weight: bold; font-style: italic; src: url(fonts/bi.ttf); }' : ''}
@page { margin: 0 }
html, body { margin: 0; padding: 0 }
body { font-family: Doc; font-size: ${o.fontSize}pt; line-height: 1.4 }
p { margin: 0 0 0.6em }
h1 { font-size: 1.9em; line-height: 1.2; margin: 0.5em 0 0.4em } h2 { font-size: 1.5em; line-height: 1.25; margin: 0.9em 0 0.4em }
h3 { font-size: 1.25em; margin: 0.9em 0 0.3em } h4 { font-size: 1.08em; margin: 0.9em 0 0.3em }
blockquote { margin: 0.5em 0 0.8em 1.2em; padding-left: 0.8em; border-left: 2.5pt solid #9aa3ad; color: #333 }
blockquote p { margin: 0 0 0.4em }
pre { font-family: monospace; font-size: 0.86em; line-height: 1.35; background-color: #f2f3f5; padding: 6pt 8pt; margin: 0 0 0.8em; white-space: pre-wrap }
code { font-family: monospace; font-size: 0.92em }
ul, ol { margin: 0 0 0.6em; padding-left: 1.6em } li { margin: 0 0 0.15em } li ul, li ol { margin: 0.15em 0 0 }
li ul li { list-style-type: disc }
table { border-collapse: collapse; margin: 0.2em 0 0.8em } td, th { border: 0.6pt solid #8a8f96; padding: 3pt 5pt; vertical-align: top }
th { background-color: #eceef1; font-weight: bold }
hr { border: 0; border-top: 0.75pt solid #8a8f96; margin: 0.8em 0 }
a { color: #1a4fd6; text-decoration: underline }
p.pdfpage { text-align: center; margin: 0.6em 0 }
`;
}

/** the blocks cut where a new page starts: at a page break and round an embedded PDF put in as its pages */
type Part = { kind: 'flow'; html: string[]; heads: Array<{ level: number; text: string; id: string }> } | { kind: 'pages'; embed: Embed };

/** an embedded PDF's page drawn as a JPEG (`px` wide, at most 3,000 × 4,000) */
async function pagePicture(e: Embed, page: number, px: number, docs: Map<string, any>): Promise<{ bytes: Uint8Array; w: number; h: number }> {
  const m = await mupdf();
  let d = docs.get(e.id);
  if (!d) { d = await openPdf(e.bytes, e.password); docs.set(e.id, d); }
  const p = d.loadPage(page), [x0, y0, x1, y1] = p.getBounds();
  const s = Math.min(px / (x1 - x0), 3000 / (x1 - x0), 4000 / (y1 - y0));
  const pix = p.toPixmap(m.Matrix.scale(s, s), m.ColorSpace.DeviceRGB, false, true);
  return { bytes: pix.asJPEG(85, false), w: pix.getWidth(), h: pix.getHeight() };
}

/** the PDF of the document */
export async function makePdf(blocks: Block[], pics: Map<string, Pic>, embeds: Map<string, Embed>, oIn: DocOptions, font: FontLoader, progress?: Progress)
  : Promise<{ bytes: Uint8Array; pages: number; ownPages: number; embeddedPages: number; bookmarks: number; links: number }> {
  const o = opts(oIn), m = await mupdf();
  const [W, H] = PAGE[o.size], mg = MARGIN[o.margin], tw = W - 2 * mg, th = H - 2 * mg;
  if (!hasText(blocks) && !blocks.some((b) => b.kind === 'pdf' && embeds.has(b.id))) throw new Error('The document is empty — type, paste or insert something first.');
  // the parts, the pictures they use, the headings
  const parts: Part[] = [];
  const files: Record<string, Uint8Array> = {};
  const docs = new Map<string, any>();
  let flow: Extract<Part, { kind: 'flow' }> | null = null, nh = 0;
  const cur = () => (flow ||= (parts.push({ kind: 'flow', html: [], heads: [] }), parts[parts.length - 1] as Extract<Part, { kind: 'flow' }>));
  const begun = () => !!flow?.html.length;
  const picsIn = (html: string, cap: number) => html.replace(/<img src="⟦pic:([^"⟧]+)⟧" alt="([^"]*)"(?: class="([^"]*)")?\/>/g, (_, id: string, alt: string, cls = '') => {
    const p = pics.get(id);
    if (!p) return '';
    const name = `${id}.${EXT[p.mime]}`;
    files[name] = p.bytes;
    const [w, h] = picSize(p, cls, tw, th, cap);
    return `<img src="img/${escAttr(name)}" alt="${alt}" style="width: ${w}pt; height: ${h}pt"/>`;
  });
  let pictured = 0;
  const totalPictured = blocks.reduce((n, b) => n + (b.kind === 'pdf' && embeds.get(b.id)?.mode === 'pictures' ? embeds.get(b.id)!.pages.length : 0), 0);
  for (const b of blocks) {
    if (b.kind === 'break') { flow = null; continue; }
    if (b.kind === 'pdf') {
      const e = embeds.get(b.id);
      if (!e || !e.pages.length) continue;
      if (e.mode === 'pages') { parts.push({ kind: 'pages', embed: e }); flow = null; continue; }
      for (const pg of e.pages) {
        pictured++;
        progress?.(`Drawing page ${pg + 1} of ${e.name}…`, pictured, totalPictured);
        const pic = await pagePicture(e, pg, Math.round((tw / 72) * 200), docs);
        const name = `pdf-${e.id}-${pg + 1}.jpg`;
        files[name] = pic.bytes;
        const [w, h] = picSize(pic, 'w100', tw, th);
        cur().html.push(`<p class="pdfpage"><img src="img/${escAttr(name)}" alt="${escAttr(`Page ${pg + 1} of ${e.name}`)}" style="width: ${w}pt; height: ${h}pt"/></p>`);
      }
      continue;
    }
    if (b.html === '<p><br/></p>' && !begun()) continue; // a blank line at the top of a page
    let html = b.html;
    if (/^h[1-4]$/.test(b.tag)) {
      const id = `h${++nh}`, text = plainOf(b.text || b.html);
      html = html.replace(/^<h([1-4])/, `<h$1 id="${id}"`);
      if (text) cur().heads.push({ level: +b.tag[1], text, id });
    }
    const cols = b.tag === 'table' ? Math.max(1, (/<tr>([\s\S]*?)<\/tr>/.exec(html)?.[1].match(/<t[hd][ >]/g) || []).length) : 1;
    cur().html.push(picsIn(html, b.tag === 'table' ? 0.9 / cols : 1));
  }
  const flows = parts.filter((p): p is Extract<Part, { kind: 'flow' }> => p.kind === 'flow' && p.html.some((x) => x !== '<p><br/></p>'));
  // ---------------------------------------------------------------- the text's pages (one EPUB in memory, a chapter a part)
  progress?.('Laying out the text…', 0, 1);
  let A: any = null, chapterStart: number[] = [], linksMade = 0, nA = 0;
  const headPos = new Map<string, { page: number; y: number }>();
  if (flows.length) {
    const body = flows.map((f) => f.html.join('')).join('');
    // the faces the text needs (a bold italic only where italic stands inside bold, a heading or a header cell, or bold inside italic)
    const inside = (outer: string, inner: string) => new RegExp(`<${outer}[ >](?:(?!</${outer}>)[^])*<${inner}>`).test(body);
    const italic = /<em>/.test(body), boldItalic = italic && (inside('strong', 'em') || inside('em', 'strong') || inside('h[1-4]', 'em') || inside('th', 'em'));
    const face = FACES[o.font];
    const get = async (f: string) => withoutLigatures(await font(f));
    const fontFiles: Record<string, Uint8Array> = { 'OEBPS/fonts/r.ttf': await get(face.r), 'OEBPS/fonts/b.ttf': await get(face.b) };
    if (italic) fontFiles['OEBPS/fonts/i.ttf'] = await get(face.i);
    if (boldItalic) fontFiles['OEBPS/fonts/bi.ttf'] = await get(face.bi);
    const xhtml = (b: string) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${escText(oIn.title || 'Document')}</title><link rel="stylesheet" href="s.css"/></head><body>${b}</body></html>`;
    const zip: Record<string, any> = {
      mimetype: [strToU8('application/epub+zip'), { level: 0 }],
      'META-INF/container.xml': strToU8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
      'OEBPS/c.opf': strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">doc</dc:identifier><dc:title>doc</dc:title><dc:language>${escText(o.lang)}</dc:language></metadata><manifest>${flows.map((_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${flows.map((_, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`),
      'OEBPS/s.css': strToU8(pdfCss(o, italic, boldItalic)), ...fontFiles,
    };
    flows.forEach((f, i) => (zip[`OEBPS/c${i}.xhtml`] = strToU8(xhtml(f.html.join('')))));
    for (const [k, v] of Object.entries(files)) zip[`OEBPS/img/${k}`] = [v, { level: 0 }];
    const doc = m.Document.openDocument(zipSync(zip), 'application/epub+zip');
    doc.layout(tw, th, o.fontSize);
    const n = doc.countPages();
    chapterStart = flows.map((_, i) => doc.resolveLink(`OEBPS/c${i}.xhtml`));
    flows.forEach((f, i) => f.heads.forEach((hd) => {
      const page = doc.resolveLink(`OEBPS/c${i}.xhtml#${hd.id}`), d = doc.resolveLinkDestination(`OEBPS/c${i}.xhtml#${hd.id}`);
      if (page >= 0) headPos.set(hd.id, { page, y: mg + (Number.isFinite(d.y) ? d.y : 0) });
    }));
    const buf = new m.Buffer(), w = new m.DocumentWriter(buf, 'pdf', 'compress');
    const links: Array<Array<[[number, number, number, number], string]>> = [];
    for (let i = 0; i < n; i++) {
      progress?.(`Writing page ${i + 1} of ${n}…`, i, n);
      const page = doc.loadPage(i), dev = w.beginPage([0, 0, W, H]);
      page.run(dev, m.Matrix.translate(mg, mg)); w.endPage();
      // MuPDF gives mailto: and tel: back as paths beside the chapter ("OEBPS/mailto:…")
      links.push(page.getLinks().map((l: any) => { const [x0, y0, x1, y1] = l.getBounds(); return [[x0 + mg, y0 + mg, x1 + mg, y1 + mg], String(l.getURI()).replace(/^OEBPS\/(?=(mailto|tel):)/i, '')] as [[number, number, number, number], string]; })
        .filter(([, u]) => /^(https?:|mailto:|tel:)/i.test(u)));
    }
    w.close();
    A = m.Document.openDocument(buf.asUint8Array().slice(), 'application/pdf').asPDF();
    links.forEach((ls, i) => { if (ls.length) { const p = A.loadPage(i); for (const [r, u] of ls) { p.createLink(r, u); linksMade++; } } });
    try { A.subsetFonts(); } catch { /* the full fonts stay */ }
    A = m.Document.openDocument(savePdf(A), 'application/pdf').asPDF();
    nA = A.countPages();
  } else A = new m.PDFDocument();
  // ---------------------------------------------------------------- the pages in order: the text's, and the embedded PDFs' put in between
  const out = A, own: boolean[] = Array(out.countPages()).fill(true);
  type OItem = { title: string; uri: string; level: number; kids: OItem[] };
  const items: OItem[] = [];
  let pos = 0, fi = 0, embeddedPages = 0;
  for (const p of parts) {
    if (p.kind === 'flow') {
      if (!flows.includes(p)) continue;
      const start = chapterStart[fi], end = fi + 1 < flows.length ? chapterStart[fi + 1] : nA;
      const shift = pos - start;
      for (const hd of p.heads) {
        const at = headPos.get(hd.id);
        if (at) items.push({ title: hd.text, level: hd.level, kids: [], uri: out.formatLinkURI({ type: 'XYZ', chapter: 0, page: at.page + shift, x: 0, y: Math.max(0, at.y - 6), width: 0, height: 0, zoom: NaN }) });
      }
      pos += end - start; fi++;
      continue;
    }
    const e = p.embed;
    progress?.(`Putting in the pages of ${e.name}…`, 0, 1);
    const src = await openPdf(e.bytes, e.password);
    try { (src as any).bake(true, true); } catch { /* a PDF MuPDF cannot bake keeps its page content */ }
    const map = out.newGraftMap(), at = pos, where = new Map<number, number>();
    e.pages.forEach((pg, j) => { map.graftPage(at + j, src, pg); own.splice(at + j, 0, false); if (!where.has(pg)) where.set(pg, at + j); });
    // their links: to the web as they were, to their own pages where those pages came along
    e.pages.forEach((pg, j) => {
      const np = out.loadPage(at + j);
      for (const l of src.loadPage(pg).getLinks()) {
        if (l.isExternal()) { const u = l.getURI(); if (/^(https?:|mailto:|tel:)/i.test(u)) np.createLink(l.getBounds(), u); continue; }
        const d = src.resolveLinkDestination(l);
        if (where.has(d.page)) np.createLink(l.getBounds(), out.formatLinkURI({ ...d, chapter: 0, page: where.get(d.page)! }));
      }
    });
    // a bookmark with its name, its own bookmarks under it
    const remap = (xs: any[] | null | undefined, depth = 0): OItem[] => (xs || []).flatMap((x) => {
      const pg = x.uri && x.uri.startsWith('#') ? src.resolveLink(x.uri) : -1;
      const kids = depth < 8 ? remap(x.down, depth + 1) : [];
      if (!where.has(pg)) return kids; // a page left out: its bookmark's children come up
      return [{ title: x.title || '', level: 0, kids, uri: out.formatLinkURI({ ...src.resolveLinkDestination(x.uri), chapter: 0, page: where.get(pg)! }) }];
    });
    const label = e.pages.length === e.count ? e.name : `${e.name} (${e.pages.length === 1 ? `page ${e.pages[0] + 1}` : `${e.pages.length} pages`})`;
    let theirs: OItem[] = [];
    try { theirs = remap(src.loadOutline()); } catch { /* no outline */ }
    items.push({ title: label, level: 9, kids: theirs, uri: out.formatLinkURI({ type: 'Fit', chapter: 0, page: at, x: 0, y: 0, width: 0, height: 0, zoom: 0 }) });
    pos += e.pages.length; embeddedPages += e.pages.length;
  }
  const total = out.countPages();
  // ---------------------------------------------------------------- bookmarks: the headings nested by level, an embedded PDF under the heading before it
  const tree: OItem[] = [], stack: OItem[] = [];
  for (const it of items) {
    while (stack.length && stack[stack.length - 1].level >= it.level) stack.pop();
    (stack.length ? stack[stack.length - 1].kids : tree).push(it);
    stack.push(it);
  }
  let bookmarks = 0;
  if (tree.length) {
    const it = out.outlineIterator();
    while (it.item()) if (it.next() !== 0) break;
    const put = (xs: OItem[], depth: number) => {
      for (const x of xs) {
        it.insert({ title: x.title.slice(0, 300), uri: x.uri, open: depth < 1 }); bookmarks++;
        if (x.kids.length && depth < 12) { it.prev(); if (it.down() >= 0) put(x.kids, depth + 1); it.up(); it.next(); }
      }
    };
    put(tree, 0);
    out.getTrailer().get('Root').put('PageMode', out.newName('UseOutlines'));
  }
  // ---------------------------------------------------------------- page numbers on the text's pages (counted among all)
  if (o.numbers !== 'none' && total > 1) {
    const std = o.font === 'serif' ? 'Times-Roman' : 'Helvetica';
    for (let i = 0; i < total; i++) {
      if (!own[i]) continue;
      const t = o.numbers === 'of' ? `Page ${i + 1} of ${total}` : String(i + 1), wd = await textWidth(t, 9, std);
      await stampPage(out, i, (PW) => `BT /STF 9 Tf 0.4 g ${((PW - wd) / 2).toFixed(2)} ${Math.max(10, mg / 2 - 3).toFixed(2)} Td ${pdfString(t)} Tj ET`, { font: std });
    }
  }
  // ---------------------------------------------------------------- its information
  const set = (k: string, v: string) => { try { out.setMetaData(k, v); } catch { /* optional */ } };
  if (oIn.title?.trim()) { set('info:Title', oIn.title.trim()); try { const vp = out.newDictionary(); vp.put('DisplayDocTitle', true); out.getTrailer().get('Root').put('ViewerPreferences', vp); } catch { /* optional */ } }
  if (oIn.author?.trim()) set('info:Author', oIn.author.trim());
  set('info:Creator', 'SuperUtils PDF / EPUB Creator');
  try { out.setLanguage(o.lang); } catch { /* optional */ }
  const bytes = savePdf(out);
  return { bytes, pages: total, ownPages: own.filter(Boolean).length, embeddedPages, bookmarks, links: linksMade };
}

// ======================================================================== the EPUB
const EPUB_CSS = (font: 'serif' | 'sans') => `body { font-family: ${font === 'serif' ? 'serif' : 'sans-serif'}; line-height: 1.45; margin: 0 2% }
p { margin: 0 0 0.7em }
h1 { font-size: 1.7em; line-height: 1.2; margin: 0.4em 0 0.4em } h2 { font-size: 1.35em; margin: 1.1em 0 0.4em } h3 { font-size: 1.15em; margin: 1em 0 0.3em } h4 { font-size: 1em; margin: 1em 0 0.3em }
blockquote { margin: 0.8em 0 0.8em 1.2em; padding-left: 0.8em; border-left: 3px solid #999 }
pre { white-space: pre-wrap; word-wrap: break-word; font-family: monospace; font-size: 0.85em; margin: 0 0 0.8em; padding: 0.4em; background-color: #f2f2f2 }
code { font-family: monospace; font-size: 0.92em }
ul, ol { margin: 0 0 0.7em; padding-left: 1.5em } li { margin: 0 0 0.2em }
table { border-collapse: collapse; margin: 0.4em 0 0.9em } td, th { border: 1px solid #999; padding: 0.2em 0.4em; vertical-align: top } th { font-weight: bold }
hr { border: 0; border-top: 1px solid #999; margin: 1em 0 }
img { max-width: 100%; height: auto }
img.w25 { width: 25% } img.w33 { width: 33% } img.w50 { width: 50% } img.w75 { width: 75% } img.w100 { width: 100% }
div.pdfpage { text-align: center; margin: 0.8em 0; page-break-inside: avoid }
div.pdfpage img { width: 100%; border: 1px solid #999 }
div.pages { page-break-before: always; page-break-after: always }
`;
const epubDoc = (lang: string, title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}"><head><meta charset="utf-8"/><title>${escText(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>\n<body>${body}</body></html>\n`;

/** the EPUB of the document */
export async function makeEpub(blocks: Block[], pics: Map<string, Pic>, embeds: Map<string, Embed>, oIn: DocOptions & { id?: string; modified?: string }, progress?: Progress)
  : Promise<{ bytes: Uint8Array; chapters: number; pictures: number; pdfPages: number }> {
  const o = opts(oIn);
  if (!hasText(blocks) && !blocks.some((b) => b.kind === 'pdf' && embeds.has(b.id))) throw new Error('The document is empty — type, paste or insert something first.');
  const lang = escAttr(o.lang);
  type Ch = { file: string; body: string[]; heads: Array<{ level: number; text: string; id: string }> };
  const chapters: Ch[] = [], files: Record<string, Uint8Array> = {}, manifest: string[] = [];
  let ch: Ch | null = null, nh = 0, pictures = 0, pdfPages = 0;
  const docs = new Map<string, any>(), used = new Set<string>();
  const next = () => { ch = null; };
  const cur = () => { if (!ch) { ch = { file: `c${String(chapters.length + 1).padStart(3, '0')}.xhtml`, body: [], heads: [] }; chapters.push(ch); } return ch; };
  const total = blocks.reduce((n, b) => n + (b.kind === 'pdf' ? embeds.get(b.id)?.pages.length || 0 : 0), 0);
  for (const b of blocks) {
    if (b.kind === 'break') { if (ch && (ch as Ch).body.length) next(); continue; }
    if (b.kind === 'pdf') {
      const e = embeds.get(b.id);
      if (!e || !e.pages.length) continue;
      let s = '';
      for (const pg of e.pages) {
        pdfPages++; // (counted outside the call: an optional call's arguments are not worked out when there is no callback)
        progress?.(`Drawing page ${pg + 1} of ${e.name}…`, pdfPages, total);
        const pic = await pagePicture(e, pg, 1400, docs), name = `images/pdf-${e.id}-${pg + 1}.jpg`;
        if (!files[`OEBPS/${name}`]) { files[`OEBPS/${name}`] = pic.bytes; manifest.push(`<item id="pdf-${escAttr(e.id)}-${pg + 1}" href="${name}" media-type="image/jpeg"/>`); }
        s += `<div class="pdfpage"><img src="${name}" alt="${escAttr(`Page ${pg + 1} of ${e.name}`)}"/></div>`;
      }
      cur().body.push(e.mode === 'pages' ? `<div class="pages">${s}</div>` : s);
      continue;
    }
    if (b.tag === 'h1' && ch && (ch as Ch).body.some((x) => x !== '<p><br/></p>')) next();
    if (b.html === '<p><br/></p>' && !cur().body.length) continue;
    let html = b.html;
    if (/^h[1-4]$/.test(b.tag)) {
      const id = `h${++nh}`, text = plainOf(b.text || b.html);
      html = html.replace(/^<h([1-4])/, `<h$1 id="${id}"`);
      if (text) cur().heads.push({ level: +b.tag[1], text, id });
    }
    html = html.replace(/<img src="⟦pic:([^"⟧]+)⟧" alt="([^"]*)"((?: class="[^"]*")?)\/>/g, (_, id: string, alt: string, cls: string) => {
      const p = pics.get(id);
      if (!p) return '';
      const name = `images/${id}.${EXT[p.mime]}`;
      if (!used.has(id)) { used.add(id); files[`OEBPS/${name}`] = p.bytes; manifest.push(`<item id="pic-${escAttr(id)}" href="${name}" media-type="${p.mime}"/>`); pictures++; }
      return `<img src="${name}" alt="${alt}"${cls}/>`;
    });
    cur().body.push(html);
  }
  const live = chapters.filter((c) => c.body.some((x) => x !== '<p><br/></p>'));
  const title = oIn.title?.trim() || live.flatMap((c) => c.heads)[0]?.text || 'Document';
  live.forEach((c, i) => {
    while (c.body.length && c.body[c.body.length - 1] === '<p><br/></p>') c.body.pop();
    files[`OEBPS/${c.file}`] = strToU8(epubDoc(o.lang, c.heads[0]?.text || title, `<section epub:type="chapter" id="s${i + 1}">${c.body.join('\n')}</section>`));
    manifest.push(`<item id="ch${i + 1}" href="${c.file}" media-type="application/xhtml+xml"/>`);
  });
  // the contents: headings 1 with their headings 2 (headings 2 alone where there is no heading 1; else a part a chapter)
  type Toc = { file: string; label: string; kids: Toc[] };
  const heads = live.flatMap((c) => c.heads.map((h) => ({ ...h, file: `${c.file}#${h.id}` })));
  const top = heads.some((h) => h.level === 1) ? 1 : heads.some((h) => h.level === 2) ? 2 : 0;
  let toc: Toc[] = [];
  if (top) {
    for (const h of heads) {
      if (h.level === top) toc.push({ file: h.file, label: h.text, kids: [] });
      else if (h.level === top + 1 && toc.length) toc[toc.length - 1].kids.push({ file: h.file, label: h.text, kids: [] });
    }
    // text before the first heading: its own entry
    if (live.length && !new RegExp(`^<h${top}[ >]`).test(live[0].body[0] || '')) toc.unshift({ file: live[0].file, label: title, kids: [] });
  } else toc = live.map((c, i) => ({ file: c.file, label: live.length > 1 ? `${title} — part ${i + 1}` : title, kids: [] }));
  const id = oIn.id || `urn:uuid:${crypto.randomUUID()}`, modified = oIn.modified || new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const ol = (xs: Toc[]): string => `<ol>${xs.map((t) => `<li><a href="${escAttr(t.file)}">${escText(t.label)}</a>${t.kids.length ? ol(t.kids) : ''}</li>`).join('')}</ol>`;
  files['OEBPS/nav.xhtml'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}"><head><meta charset="utf-8"/><title>${escText(title)}</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1>${ol(toc)}</nav></body></html>\n`);
  let n = 0;
  const order = new Map<string, number>(), play = (f: string) => { if (!order.has(f)) order.set(f, order.size + 1); return order.get(f)!; };
  const points = (xs: Toc[]): string => xs.map((t) => `<navPoint id="n${++n}" playOrder="${play(t.file)}"><navLabel><text>${escText(t.label)}</text></navLabel><content src="${escAttr(t.file)}"/>${t.kids.length ? points(t.kids) : ''}</navPoint>`).join('');
  files['OEBPS/toc.ncx'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${escAttr(id)}"/></head><docTitle><text>${escText(title)}</text></docTitle><navMap>${points(toc)}</navMap></ncx>\n`);
  files['OEBPS/style.css'] = strToU8(EPUB_CSS(o.font));
  if (oIn.cover) {
    const href = `images/cover.${oIn.cover.mime === 'image/png' ? 'png' : 'jpg'}`;
    files[`OEBPS/${href}`] = oIn.cover.bytes;
    manifest.push(`<item id="cover-image" href="${href}" media-type="${oIn.cover.mime}" properties="cover-image"/>`);
  }
  const dcs = [`<dc:identifier id="bookid">${escText(id)}</dc:identifier>`, `<dc:title>${escText(title)}</dc:title>`, oIn.author?.trim() ? `<dc:creator>${escText(oIn.author.trim())}</dc:creator>` : '',
    `<dc:language>${escText(o.lang)}</dc:language>`, `<meta property="dcterms:modified">${modified}</meta>`, oIn.cover ? '<meta name="cover" content="cover-image"/>' : ''].filter(Boolean).join('');
  files['OEBPS/content.opf'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">${dcs}</metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>${manifest.join('')}</manifest>
<spine toc="ncx">${live.map((_, i) => `<itemref idref="ch${i + 1}"/>`).join('')}</spine></package>\n`);
  const bytes = zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8('<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n'),
    ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [v, { level: /\.(jpg|png|gif)$/.test(k) ? 0 : 6 }]])),
  } as any);
  return { bytes, chapters: live.length, pictures, pdfPages };
}
