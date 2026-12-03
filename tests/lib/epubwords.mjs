// What a PDF → EPUB conversion kept of the PDF's words — the owner's integrity rule (29 Nov 2026, to-do #42): "not just the
// inline math, but the content integrity of the entire PDF should be maintained". Every word of the PDF (MuPDF's characters,
// letters and digits, two and more) is looked for in the EPUB's text of its page; a word that is not there must stand inside
// something the conversion reports it drew as a picture or left out on purpose (a figure, a table, a display equation, a
// formula in a line, a running header — `report[].regions`), else it is lost. And no sentence may be drawn into a picture: words
// of the page's text font inside a display equation's or a formula's picture are counted (a display may hold "for", "and").
import { unzipSync, strFromU8 } from 'fflate';

// a word's skeleton: compatibility forms (ﬁ, µ), no marks (an accent TeX set apart, a combining mark), lower case
const ACCENTS = /[\u0300-\u036F\u20D0-\u20FF\u00A8\u00B4`\u02C6\u02DC\u00AF\u02D8\u02D9\u02DA\u02C7\u02DD\u00B8\u02DB]/g, ACCENT = new RegExp(`^${ACCENTS.source}$`);
const skel = (s) => s.normalize('NFKD').replace(ACCENTS, '').replace(/\p{M}/gu, '').normalize('NFKC').toLowerCase();
// the names of functions and operators LaTeX sets in the text font (\\sin, \\exp, \\min …): a formula's, not a sentence's
const OPERATOR = /^(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|coth|arcsin|arccos|arctan|exp|log|ln|lg|min|max|sup|inf|lim|liminf|limsup|det|dim|deg|arg|ker|hom|gcd|lcm|pr|mod|tr|diag|sgn|re|im)$/;
const isWordChar = (c) => /^[\p{L}\p{N}]$/u.test(c);

/** What MuPDF 1.28.6 cut to 16 bits, put back — the check's own reading of the fonts' maps (the converter has another, in
 *  src/lib/pdfunicode.ts; the unit suite holds both to poppler): MuPDF gives a ToUnicode target beyond U+FFFF as its low 16 bits
 *  (𝐾 U+1D43E as 퐾 U+D43E). Each font's ToUnicode is read token by token; a supplementary target's cut value maps back to it,
 *  unless the font also maps a code to that value itself. Returns (c, fontName) → c. */
export function cutRepair(doc) {
  const fonts = new Map(), seen = new Set();
  const hex = (t) => { const h = t.replace(/\s/g, ''); const u = []; for (let i = 0; i + 3 < h.length; i += 4) u.push(parseInt(h.slice(i, i + 4), 16)); return u; };
  const supp = (u) => (u.length === 2 && u[0] >= 0xd800 && u[0] <= 0xdbff && u[1] >= 0xdc00 && u[1] <= 0xdfff ? (u[0] - 0xd800) * 0x400 + (u[1] - 0xdc00) + 0x10000 : 0);
  const readMap = (text) => {
    const back = new Map(), own = [];
    const toks = text.replace(/%.*$/gm, '').match(/<[0-9A-Fa-f\s]*>|\[|\]|[A-Za-z]+/g) || [];
    let mode = '', i = 0;
    const dest = (u, k) => { const cp = supp([u[0], u[1] + k]); if (cp) back.set(cp & 0xffff, cp); else if (u.length === 1) own.push(u[0] + k); };
    while (i < toks.length) {
      const t = toks[i];
      if (t === 'beginbfchar' || t === 'beginbfrange') { mode = t; i++; continue; }
      if (t === 'endbfchar' || t === 'endbfrange') { mode = ''; i++; continue; }
      if (mode === 'beginbfchar' && t[0] === '<' && toks[i + 1]?.[0] === '<') { dest(hex(toks[i + 1].slice(1, -1)), 0); i += 2; continue; }
      if (mode === 'beginbfrange' && t[0] === '<' && toks[i + 1]?.[0] === '<') {
        const lo = parseInt(t.slice(1, -1).replace(/\s/g, '') || '0', 16), hi = parseInt(toks[i + 1].slice(1, -1).replace(/\s/g, '') || '0', 16), d = toks[i + 2];
        if (d === '[') { let j = i + 3; for (; j < toks.length && toks[j] !== ']'; j++) if (toks[j][0] === '<') dest(hex(toks[j].slice(1, -1)), 0); i = j + 1; continue; }
        if (d?.[0] === '<') { const u = hex(d.slice(1, -1)); for (let k = 0; k <= hi - lo && k < 65536; k++) { if (u.length === 1) own.push(u[0] + k); else dest(u, k); } }
        i += 3; continue;
      }
      i++;
    }
    for (const v of own) back.delete(v);
    return back;
  };
  const addFont = (name, back) => {
    if (!name || !back.size) return;
    for (const n of [name, name.replace(/^[A-Z]{6}\+/, '')]) fonts.set(n, new Map([...(fonts.get(n) || []), ...back]));
  };
  const walk = (res, depth) => {
    if (!res || !res.isDictionary?.() || depth > 8) return;
    for (const key of ['Font', 'XObject', 'Pattern']) {
      let d; try { d = res.get(key); } catch { continue; }
      if (!d?.isDictionary?.()) continue;
      d.forEach((v) => {
        try {
          if (v.isIndirect()) { if (seen.has(key + v.asIndirect())) return; seen.add(key + v.asIndirect()); }
          const o = v.resolve();
          if (key !== 'Font') { walk(o.get('Resources'), depth + 1); return; }
          let back = new Map();
          const tu = o.get('ToUnicode');
          if (tu?.isStream?.()) back = readMap(tu.readStream().asString());
          else {
            const diff = o.get('Encoding')?.isDictionary?.() ? o.get('Encoding').get('Differences') : null;
            if (diff?.isArray?.()) for (let k = 0; k < diff.length; k++) { const g = diff.get(k); const m = g.isName() && /^u([0-9A-F]{5,6})$/i.exec(g.asName()); if (m) { const cp = parseInt(m[1], 16); if (cp > 0xffff) back.set(cp & 0xffff, cp); } }
          }
          const names = [o.get('BaseFont')];
          const df = o.get('DescendantFonts'); if (df?.isArray?.()) names.push(df.get(0).resolve().get('BaseFont'));
          for (const nm of names) if (nm?.isName?.()) addFont(nm.asName(), back);
          if (o.get('Subtype')?.asName?.() === 'Type3') walk(o.get('Resources'), depth + 1);
        } catch { /* a font MuPDF cannot read */ }
      });
    }
  };
  for (let i = 0; i < doc.countPages(); i++) { try { walk(doc.loadPage(i).getObject().getInheritable('Resources'), 0); } catch { /* a page MuPDF cannot load */ } }
  return (c, name) => { const cp = fonts.get(name)?.get(c.charCodeAt(0)) ?? fonts.get(name.replace(/^[A-Z]{6}\+/, ''))?.get(c.charCodeAt(0)); return c.length === 1 && cp ? String.fromCodePoint(cp) : c; };
}
// fonts that set formulas, not sentences (TeX's maths italic, symbols and extension fonts and their kin, OpenType maths fonts)
export const MATH_FONT = /^(?:CMMI|CMMIB|CMSY|CMBSY|CMEX|MSAM|MSBM|EUFM|EUFB|EURM|EUSM|EUEX|RSFS|STMARY|WASY|LINE|LCIRCLE|BBM|DSROM|LMMath|LatinModernMath|STIXMath|STIXTwoMath|XITSMath|CambriaMath|.*-?Math\b)/i;
const quadBox = (q) => [Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]), Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7])];

/** The words of a PDF page in MuPDF's order, each with its box, baseline and fonts; a word broken by a hyphen at a line's end
 *  carries its whole form (`joined`) with the first word of the next line. A word ends at a space, a sign, or where the size or
 *  the baseline jumps (F and its subscript µν are two). Words of one character too with `min` 1. */
export function pdfPageWords(page, min = 2, fix = (c) => c) {
  const lines = [];
  let line = null, cur = null, last = null;
  const flush = () => { if (cur && cur.t) line.words.push(cur); cur = null; };
  page.toStructuredText('preserve-whitespace').walk({
    beginLine: () => { line = { words: [], hy: false }; lines.push(line); last = null; },
    onChar: (c, origin, font, size, quad) => {
      c = fix(c, String(font?.getName?.() || ''));
      const ch = c.normalize('NFKC'), name = String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, '');
      if (ACCENT.test(c)) return;                                    // an accent TeX set apart belongs to its letter
      if ([...ch].every(isWordChar)) {
        const b = quadBox(quad);
        // (and where the PDF leaves room without a space: "that" and the a of a⃗ after it — TeX's arrow, a glyph of no width,
        // stands between them, and MuPDF gives no space there)
        if (cur && last && (Math.abs(size - last.size) > 0.15 * Math.max(size, last.size) || Math.abs(origin[1] - last.y) > 0.15 * size || b[0] - last.x1 > 0.15 * size)) flush();
        if (!cur) cur = { t: '', box: b, fonts: new Set(), size, base: origin[1], first: ch };
        cur.t += ch; cur.box = [Math.min(cur.box[0], b[0]), Math.min(cur.box[1], b[1]), Math.max(cur.box[2], b[2]), Math.max(cur.box[3], b[3])];
        cur.fonts.add(name);
        line.hy = false;
      } else {
        const w = cur; flush();
        if (/^[-­‐]$/.test(c) && w) line.hy = true; else if (c.trim()) line.hy = false;
      }
      last = { size, y: origin[1], x1: quadBox(quad)[2] };
    },
    endLine: () => flush(),
  });
  const out = [], made = lines.map((l, li) => l.words.map((w) => ({ t: skel(w.t), first: w.first, box: w.box, base: w.base, fonts: [...w.fonts], size: w.size, maths: [...w.fonts].every((f) => MATH_FONT.test(f)), line: li })));
  for (let i = 0; i < lines.length; i++) {
    const ws = made[i];
    for (const [k, word] of ws.entries()) {
      // "ax-" + "ion": the whole word, with the next line's first word as its second part (a capital there is a hyphen of the
      // word's own: "TMD-" + "PDFs" — as printed, not as the lower-cased skeleton says)
      const next = made[i + 1]?.[0];
      if (k === ws.length - 1 && lines[i].hy && next && /^\p{Ll}/u.test(next.first || next.t)) { word.joined = skel(word.t + next.t); word.partner = next; }
      out.push(word);
    }
  }
  return out.filter((w) => w.t.length >= min || w.joined);
}

/** The words of an EPUB page's XHTML: its text (the page's number and the parts' markers are ours, not the PDF's), a raised or
 *  lowered mark a word of its own; and the pictures' descriptions. */
export function epubPageWords(xhtml) {
  const body = xhtml.replace(/<head>[\s\S]*?<\/head>/, ' ').replace(/<p class="pgno">[^<]*<\/p>|<h4 class="part">[^<]*<\/h4>/g, ' ');
  const alts = [...body.matchAll(/<img\b[^>]*\balt="([^"]*)"/g)].map((m) => m[1]);
  const text = body.replace(/<\/?(?:sub|sup)>|<br\s*\/?>|<img\b[^>]*>|<\/(?:p|div|h\d|li|td|th|dt|dd)>/g, ' ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const words = (s) => (skel(s).match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length >= 2);
  return { text: words(text), alt: alts.flatMap(words) };
}

// an accent TeX set apart, as the combining mark a description writes it with its letter; a piece of a long arrow (⟶ is − and →)
const SPACING = { '\u02DC': '\u0303', '\u02C6': '\u0302', '\u00A8': '\u0308', '\u00B4': '\u0301', '`': '\u0300', '\u00AF': '\u0304', '\u02D8': '\u0306', '\u02D9': '\u0307', '\u02DA': '\u030A', '\u02C7': '\u030C', '\u02DD': '\u030B', '\u00B8': '\u0327', '\u02DB': '\u0328' };
const PIECES = { '\u2212': '\u27F6\u27F5\u27F7', '-': '\u27F6\u27F5\u27F7', '\u2192': '\u27F6\u27F7', '\u2190': '\u27F5\u27F7', '=': '\u27F9\u27F8\u27FA', '\u21D2': '\u27F9\u27FA', '\u21D0': '\u27F8\u27FA' };
const within = (b, r, pad = 1) => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; return cx >= r[1] - pad && cx <= r[3] + pad && cy >= r[2] - pad && cy <= r[4] + pad; };

/** The check of one conversion: `doc` the PDF (MuPDF), `epub` its bytes, `report` the conversion's page reports. Per page:
 *  words found as text, in pictures and left out by kind, lost (with their boxes), and words of the text font drawn into a
 *  display equation or a formula in a line. */
export function integrity(doc, epub, report) {
  const z = unzipSync(epub), pages = [], fix = cutRepair(doc);
  // the document's text size (the size most words of its most used font have): a word of a text face (no maths font) at that
  // size or a little smaller — a caption's, a footnote's, not a subscript's — is a sentence's word on every page, whatever the
  // page's own text font: on a page of plots whose labels are set in another font a caption drawn as a picture was not seen (the
  // owner's lattice paper), nor one in small type (TeX's \small, CMR9 beside CMR10), nor one set in another face
  const words = new Map(), docFonts = new Map();
  for (const rep of report) {
    const all = pdfPageWords(doc.loadPage(rep.page - 1), 2, fix);
    words.set(rep.page, all);
    for (const w of all) if (!w.maths) for (const f of w.fonts) docFonts.set(f, (docFonts.get(f) || 0) + 1);
  }
  const docFont = [...docFonts].sort((a, b) => b[1] - a[1])[0]?.[0], docSizes = new Map();
  for (const all of words.values()) for (const w of all) if (w.fonts.includes(docFont)) docSizes.set(+w.size.toFixed(1), (docSizes.get(+w.size.toFixed(1)) || 0) + 1);
  const docSize = [...docSizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 10;
  const textSized = (w) => !w.maths && w.size >= 0.8 * docSize;
  // nothing of the PDF left out (the owner, 3 Dec 2026: "don't leave out any material from the pdf"): a word the conversion
  // leaves out of a page as a running head must be in the book — the head kept on an earlier page — or, a page number, in the
  // page's marker ("Page 3 (printed 1235)")
  const docWords = new Set();
  for (const rep of report) {
    const f = z[`OEBPS/p${String(rep.page).padStart(4, '0')}.xhtml`];
    if (f) for (const w of epubPageWords(strFromU8(f)).text) docWords.add(w);
  }
  for (const rep of report) {
    const file = `OEBPS/p${String(rep.page).padStart(4, '0')}.xhtml`;
    if (!z[file]) continue;
    const page = doc.loadPage(rep.page - 1), all = words.get(rep.page), pw = all.filter((w) => !w.maths), xhtml = strFromU8(z[file]), ew = epubPageWords(xhtml);
    const bag = new Map(), alts = new Map();
    for (const w of ew.text) bag.set(w, (bag.get(w) || 0) + 1);
    for (const w of ew.alt) alts.set(w, (alts.get(w) || 0) + 1);
    const take = (m, w) => { const n = m.get(w) || 0; if (!n) return false; m.set(w, n - 1); return true; };
    // the page's text font: the font most of its words are set in
    const byFont = new Map(); for (const w of pw) for (const f of w.fonts) byFont.set(f, (byFont.get(f) || 0) + 1);
    const textFont = [...byFont].sort((a, b) => b[1] - a[1])[0]?.[0];
    const regions = rep.regions || [];
    const res = { page: rep.page, words: pw.length, text: 0, pictured: {}, lost: [], sentenceInPicture: [], ...symbolCheck(page, xhtml, regions, fix) };
    // the words outside every region first: they must be text (a figure's label "balloon" must not use up its caption's)
    // (a word inside a picture the conversion made is in that picture, whatever other region it lies in)
    const regionOf = (w) => regions.find((r) => r[0] !== 'header' && r[0] !== 'margin' && within(w.box, r)) || regions.find((r) => within(w.box, r));
    const outside = pw.filter((w) => !regionOf(w)), insideR = pw.filter((w) => regionOf(w));
    // a sentence's words must never be in a formula's picture: none in a formula in a line; in a display, a word of the text
    // font may belong to the formula ("Gamma(N, 1)", "for x > 0") — two and more of one line are a sentence's
    const textWord = (w) => (w.fonts.includes(textFont) || textSized(w)) && w.t.length >= 3 && /\p{L}{3}/u.test(w.t) && !OPERATOR.test(w.t);
    const perLine = new Map();
    for (const w of insideR) { const r = regionOf(w); if (r[0] === 'eq' && textWord(w)) perLine.set(w.line, (perLine.get(w.line) || 0) + 1); }
    for (const w of insideR) {
      const r = regionOf(w);
      if ((r[0] === 'inline' || (r[0] === 'eq' && perLine.get(w.line) >= 2)) && textWord(w)) res.sentenceInPicture.push({ word: w.t, kind: r[0], box: w.box.map((v) => +v.toFixed(1)) });
    }
    // a formula in a line is drawn from its own line: a word of another line inside its picture — of any length, in any font —
    // was taken from that line ("to" of the line above over a fraction ½); the report gives the formula's baseline and size
    for (const w of pdfPageWords(page, 1, fix)) {
      const r = regions.find((x) => x[0] === 'inline' && x.length > 6 && within(w.box, x));
      if (r && Math.abs(w.base - r[5]) > 0.9 * r[6] && /[\p{L}\p{N}]/u.test(w.t) && !res.sentenceInPicture.some((x) => x.box.join() === w.box.map((v) => +v.toFixed(1)).join()))
        res.sentenceInPicture.push({ word: w.t, kind: 'inline, from another line', box: w.box.map((v) => +v.toFixed(1)) });
    }
    // every glyph drawn in a formula's picture is one the picture stands for: one of its description's (a "(" the line also
    // wrote as text was drawn in the picture of x⃗ ⟶ −x⃗ — shown twice, and no word noticed)
    res.notDescribed = [];
    const inl = regions.filter((x) => x[0] === 'inline' && typeof x[7] === 'string');
    if (inl.length) page.toStructuredText('preserve-whitespace').walk({
      onChar: (c, _o, font, _s, quad) => {
        c = fix(c, String(font?.getName?.() || ''));
        if (!c.trim() || /[\uFFFD\uE000-\uF8FF]/u.test(c)) return;
        const b = quadBox(quad), r = inl.find((x) => within(b, x, 0));
        if (!r) return;
        const alt = r[7].normalize('NFD'), ch = c.normalize('NFD');
        // (a mathematical italic or bold letter is described as its letter: 𝐾 as K — the text writes it so, in its style)
        const ok = [...ch].every((k) => alt.includes(k)) || alt.includes(c) || [...c.normalize('NFKC')].every((k) => r[7].normalize('NFKC').includes(k)) || (SPACING[c] && alt.includes(SPACING[c])) || [...(PIECES[c] || '')].some((k) => alt.includes(k));
        if (!ok) res.notDescribed.push({ glyph: c, alt: r[7], box: b.map((v) => +v.toFixed(1)) });
      },
    });
    // (a word broken by a hyphen at a line's end last: written whole or with its hyphen kept, it must not take the place of a
    // word that is written whole elsewhere — "Space-" + "time" took "spacetime" of "spacetime wormholes")
    const heads = new Set(outside.filter((w) => w.joined)), partners = new Set([...heads].map((w) => w.partner));
    outside.sort((a, b) => (heads.has(a) || partners.has(a) ? 1 : 0) - (heads.has(b) || partners.has(b) ? 1 : 0));
    for (const w of outside) {
      if (w.done) { res.text++; continue; }
      if (w.joined && take(bag, w.joined)) { res.text++; w.partner.done = true; continue; }
      // the hyphen kept ("e-reader"): two words of the text, the one-letter half cannot be told apart in the bag
      if (w.joined && w.t.length < 2 && (bag.get(w.partner.t) || 0) > 0) { res.text++; continue; }
      if (w.t.length >= 2 && take(bag, w.t)) { res.text++; continue; }
      if (take(alts, w.t)) { res.pictured.alt = (res.pictured.alt || 0) + 1; continue; }
      res.lost.push({ word: w.t, box: w.box.map((v) => +v.toFixed(1)), fonts: w.fonts });
    }
    const marker = new Set(epubPageWords(`<p>${(/<p class="pgno">([^<]*)<\/p>/.exec(xhtml) || ['', ''])[1]}</p>`).text);
    for (const w of insideR) {
      if (w.done || (w.joined && take(bag, w.joined)) || take(bag, w.t)) { res.text++; if (w.joined && w.partner) w.partner.done = true; continue; }
      const k = regionOf(w)[0];
      if ((k === 'header' || k === 'margin') && !docWords.has(w.t) && !(w.joined && docWords.has(w.joined)) && !marker.has(w.t)) { res.lost.push({ word: w.t, box: w.box.map((v) => +v.toFixed(1)), fonts: w.fonts, kind: k }); continue; }
      res.pictured[k] = (res.pictured[k] || 0) + 1;
    }
    {
      const a = ew.text, b = pw.filter((w) => w.t.length >= 2).map((w) => w.t);
      let prev = new Uint16Array(b.length + 1), cur = new Uint16Array(b.length + 1);
      for (let i = 1; i <= a.length; i++) { for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); [prev, cur] = [cur, prev]; }
      res.order = b.length ? prev[b.length] / b.length : 1;
    }
    pages.push(res);
  }
  const sum = (k) => pages.reduce((a, p) => a + (typeof p[k] === 'number' ? p[k] : p[k].length), 0);
  return { pages, words: sum('words'), text: sum('text'), lost: sum('lost'), sentenceInPicture: sum('sentenceInPicture'), pairs: sum('pairs'), misplaced: sum('misplaced'), notDescribed: sum('notDescribed') };
}

/** The symbols of a formula set in a line (to-do #42: "the content integrity of the entire PDF"; a √ that left its place
 *  changed /√2 into /2 and no word noticed): every two glyphs of a formula that touch — one ending where the next begins,
 *  in a maths font or a symbol — must stand side by side in the EPUB's text (white space aside), as many times as the page
 *  has them. Glyphs inside a region drawn as a picture or left out are not looked at. Raised and lowered marks stacked at
 *  one place give a glyph two neighbours: one of them is enough (F^ρσ_µν is written F µν ρσ). */
export function symbolCheck(page, xhtml, regions = [], fix = (c) => c) {
  const chs = [];
  let prev = null;
  page.toStructuredText('preserve-whitespace').walk({
    onChar: (c, origin, font, size, quad) => {
      c = fix(c, String(font?.getName?.() || ''));
      // (a glyph without a Unicode meaning — U+FFFD, private use — is never text: it is drawn, and so are the glyphs that
      // touch it; MuPDF's box of an extension font's accent reaches into the next line, where it "touched" the h of "the")
      if (/[\uFFFD\uE000-\uF8FF]/u.test(c)) { prev = null; return; }
      if (!c.trim() || ACCENT.test(c) || /\p{M}/u.test(c)) { if (!c.trim()) prev = null; return; }
      const k = skel(c); if (!k) return;
      const b = quadBox(quad), name = String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, '');
      const ch = { c, k, x0: b[0], y0: b[1], x1: b[2], y1: b[3], size, font: name, base: origin[1], maths: MATH_FONT.test(name) || /\p{S}/u.test(c) || /\p{Script=Greek}/u.test(c) };
      // letters of one word of the text ("Feri" of "Feri∗"): a word is never drawn into a picture, so its mark may be one
      if (prev && /^\p{L}$/u.test(c) && /^\p{L}$/u.test(prev.c) && prev.font === name && !ch.maths && Math.abs(prev.base - ch.base) < 0.1 * size && ch.x0 - prev.x1 < 0.3 * size) prev.word = ch.word = true;
      chs.push(ch); prev = ch;
    },
  });
  const inRegion = (q) => regions.some((r) => within([q.x0, q.y0, q.x1, q.y1], r));
  // how the second glyph stands to the first: up into a raised mark (or back up from a lowered one), down, or level
  const rel = (c, d) => {
    const r = d.size / c.size, cc = (c.y0 + c.y1) / 2, dc = (d.y0 + d.y1) / 2;
    if (r < 0.85) return dc < cc - 0.12 * c.size ? 'u' : dc > cc + 0.12 * c.size ? 'd' : '=';
    if (r > 1.18) return cc < dc - 0.12 * d.size ? 'd' : cc > dc + 0.12 * d.size ? 'u' : '=';
    return '=';
  };
  const byX = [...chs].sort((a, b) => a.x0 - b.x0);
  const firstAt = (x) => { let lo = 0, hi = byX.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (byX[mid].x0 < x) lo = mid + 1; else hi = mid; } return lo; };
  const right = new Map(), left = new Map(), misplaced = [];
  for (const c of chs) {
    // (a raised mark after an italic letter starts a little further on: TeX's italic correction — C²ₙ, σ²_θ)
    for (let i = firstAt(c.x1 - 0.35); i < byX.length && byX[i].x0 <= c.x1 + 0.2 * c.size; i++) {
      const d = byX[i];
      if (d.x0 > c.x1 + 0.35 && d.size > 0.85 * c.size) continue;
      if (d === c || Math.min(c.y1, d.y1) - Math.max(c.y0, d.y0) <= 0 || !(c.maths || d.maths)) continue;
      const rc = inRegion(c), rd = inRegion(d), r = rel(c, d);
      // a glyph and its own raised or lowered mark are never split between a picture and the text (P drawn, "rx" written) —
      // but the last letter of a word of the text keeps its word, its mark drawn beside it at its height ("Feri" and ∗)
      if (rc !== rd) { if (r !== '=' && !(c.word && !rc)) misplaced.push({ pair: c.c + (r === 'u' ? '^' : '_') + d.c + ' (split by a picture)', box: [c.x0, c.y0, c.x1, c.y1].map((v) => +v.toFixed(1)) }); continue; }
      if (rc) continue;
      (right.get(c) || right.set(c, []).get(c)).push({ d, r }); (left.get(d) || left.set(d, []).get(d)).push(c);
    }
  }
  // the EPUB's text of the page, white space out, a picture a stop, each character with its level (raised and lowered marks)
  const body = xhtml.replace(/<head>[\s\S]*?<\/head>/, ' ').replace(/<p class="pgno">[^<]*<\/p>|<h4 class="part">[^<]*<\/h4>/g, ' ');
  const cps = [];
  let lv = '';
  for (const m of body.matchAll(/<(\/?)(sup|sub|img)\b[^>]*>|<[^>]+>|([^<]+)/g)) {
    if (m[2] === 'img') { cps.push({ ch: '￼', lv }); continue; }
    if (m[2]) { lv = m[1] ? lv.slice(0, -1) : lv + (m[2] === 'sup' ? 'u' : 'd'); continue; }
    if (!m[3]) continue;
    const text = m[3].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    for (const ch of text) { if (/\s/u.test(ch)) continue; for (const k of skel(ch)) cps.push({ ch: k, lv }); }
  }
  // a radical's bar is written as brackets round its radicand: √(Nη) stands for √ and the glyphs under the bar
  for (let i = 0; i + 1 < cps.length; i++) {
    if (!/[√∛∜]/u.test(cps[i].ch) || cps[i + 1].ch !== '(') continue;
    let depth = 0, j = i + 1;
    for (; j < cps.length; j++) { if (cps[j].ch === '(') depth++; else if (cps[j].ch === ')' && --depth === 0) break; }
    // (its closing bracket on the level of the opening one: "√(P_{rx)}" is no radical's bracket)
    if (j < cps.length && cps[j].lv === cps[i + 1].lv) { cps.splice(j, 1); cps.splice(i + 1, 1); }
  }
  const step = (a, b) => (a === b ? '=' : b.startsWith(a) && b.length === a.length + 1 ? b.slice(-1) : a.startsWith(b) && a.length === b.length + 1 ? (a.slice(-1) === 'u' ? 'd' : 'u') : 'x');
  const bag = new Map();
  for (let i = 0; i + 1 < cps.length; i++) { const k = cps[i].ch + step(cps[i].lv, cps[i + 1].lv) + cps[i + 1].ch; bag.set(k, (bag.get(k) || 0) + 1); }
  const take = (k) => { const n = bag.get(k) || 0; if (!n) return false; bag.set(k, n - 1); return true; };
  const ok = new Set();
  let pairs = 0;
  // a glyph with one neighbour first, then the ones with raised and lowered marks stacked after them (w²₀ is written "w20" or
  // "w02": either pair will do, and it must not use up a pair another glyph needs); a glyph whose skeleton is longer (¾) meets
  // its neighbour with its last character
  const key = (c, x) => [...c.k].pop() + x.r + [...x.d.k][0];
  for (const pass of [1, 2]) for (const c of chs) {
    const ds = right.get(c);
    if (!ds || (pass === 1) !== (ds.length === 1)) continue;
    pairs++;
    const x = ds.find((y) => take(key(c, y)));
    if (x) { ok.add(c); ok.add(x.d); }
  }
  for (const c of chs) {
    const ds = right.get(c);
    if (!ds || ok.has(c)) continue;
    // a glyph after raised and lowered marks stacked at one place follows one of them in the text
    if (ds.every(({ d }) => (left.get(d) || []).some((o) => o !== c && ok.has(o)))) continue;
    misplaced.push({ pair: c.c + ds.map(({ d, r }) => (r === 'u' ? '^' : r === 'd' ? '_' : '') + d.c).join('|'), box: [c.x0, c.y0, c.x1, c.y1].map((v) => +v.toFixed(1)) });
  }
  return { pairs, misplaced };
}
