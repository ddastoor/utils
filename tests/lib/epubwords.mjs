// What a PDF → EPUB conversion kept of the PDF's words — the owner's integrity rule (29 Nov 2026, to-do #42): "not just the
// inline math, but the content integrity of the entire PDF should be maintained". Every word of the PDF (MuPDF's characters,
// letters and digits, two and more) is looked for in the EPUB's text of its page; a word that is not there must stand inside
// something the conversion reports it drew as a picture or left out on purpose (a figure, a table, a display equation, a
// formula in a line, a running header — `report[].regions`), else it is lost. And no sentence may be drawn into a picture: words
// of the page's text font inside a display equation's or a formula's picture are counted (a display may hold "for", "and").
import { unzipSync, strFromU8 } from 'fflate';
import * as mupdf from 'mupdf';

// a word's skeleton: compatibility forms (ﬁ, µ), no marks (an accent TeX set apart, a combining mark), lower case
const ACCENTS = /[\u0300-\u036F\u20D0-\u20FF\u00A8\u00B4`\u02C6\u02DC\u00AF\u02D8\u02D9\u02DA\u02C7\u02DD\u00B8\u02DB]/g, ACCENT = new RegExp(`^${ACCENTS.source}$`);
const skel = (s) => s.normalize('NFKD').replace(ACCENTS, '').replace(/\p{M}/gu, '').normalize('NFKC').toLowerCase();
// the names of functions and operators LaTeX sets in the text font (\\sin, \\exp, \\min …): a formula's, not a sentence's
const OPERATOR = /^(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|coth|sech|csch|arcsin|arccos|arctan|arsinh|arcosh|artanh|arcsinh|arccosh|arctanh|exp|log|ln|lg|min|max|sup|inf|lim|liminf|limsup|det|dim|deg|arg|ker|hom|gcd|lcm|pr|mod|tr|diag|sgn|re|im|rank|erf|erfc|dist|diam)$/;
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
// fonts that set formulas, not sentences (TeX's maths italic, symbols and extension fonts and their kin, OpenType maths fonts;
// newtx's, STIX's and MathType's) — the converter's list (src/lib/pdf2epub.ts), with TeX's line and circle fonts and bbm
export const MATH_FONT = /^(?:CM(?:MI|SY|EX|BSY|MIB)\d*|MSAM|MSBM|EU[FSRB][MB]?\d*|EUEX|RSFS|LM(?:Math|MathItalic|MathSymbols|MathExtension)|LatinModernMath|STIX|XITS|Cambria ?Math|Asana|StandardSymL|TeXGyre\w*Math|NewCM\w*Math|Fira ?Math|Libertinus ?Math|Symbol|MT ?(?:SY|MI|EX|Extra)|Euclid|r?t[xp](?:sy|ex|mi)|ntx(?:sy|mi|ex)|NewTX(?:B?MI|SY|EX)|zxlr|esint|wasy|stmary|bbold|BBM|dsrom|LINE|LCIRCLE|MathJax|LibertineMath|Fourier-Math|TeX-math[abx]|Mathematica|\w*Math\b)/i;
const famOf = (name) => name.replace(/^[A-Z]{6}\+/, '').replace(/#20/g, ' ').replace(/[-,+].*$/, '').replace(/\d+$/, '');
/** The document's text face: the family most of its letters are set in (at most 40 pages looked at). A face of the list above
 *  that sets the text — STIX General, XITS — is the text's, as in the converter. */
export function bodyFamily(doc) {
  const n = doc.countPages(), step = Math.max(1, Math.ceil(n / 40)), count = new Map();
  for (let i = 0; i < n; i += step) {
    try {
      doc.loadPage(i).toStructuredText('preserve-whitespace').walk({ onChar: (c, _o, font) => { if (/\p{L}/u.test(c)) { const f = famOf(String(font?.getName?.() || '')); count.set(f, (count.get(f) || 0) + 1); } } });
    } catch { /* a page MuPDF cannot read */ }
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}
const mathTest = (body = '') => (name) => MATH_FONT.test(name) && famOf(name) !== body;
// a unit of a quantity a formula holds (100 GeV, 5 µrad, 3 kHz — TeX's \mathrm, the text font's letters): no sentence's word
const UNIT = /^[\d.,]*(?:[kmgtpnμuf]?(?:ev|hz|rad|pa)|mol|ppm|ppb)$/u;
// (and, right after a number, the units of astronomy and of time — "16.5 mag", "P > 10 day", "3 kpc", "2 Gyr", "5 mas": TeX's
// \mathrm after a number, the text font's letters inside the formula)
const UNIT_AFTER_NUM = /^(?:[kmgµμ]?pc|[kmg]?yrs?|days?|mag|[mµμ]?as|arc(?:sec|min)|deg|erg|[mµμ]?jy|dex|au)$/u;
const quadBox = (q) => [Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]), Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7])];

/** The page's thin horizontal rules (filled or stroked paths at most 1.5 pt tall and 3 pt wide and more), as [x0, y0, x1, y1] —
 *  the check's own reading of the page's drawing (no clip followed). */
function ruleBars(page) {
  const out = [];
  const keep = (b) => { if (b && b[3] - b[1] <= 1.5 && b[2] - b[0] >= 3) out.push(b); };
  // (no fillShade: mupdf.js wraps a shading without a reference of its own and frees it when the wrapper is collected)
  const dev = new mupdf.Device({
    fillPath(path, _eo, ctm) { try { keep(path.getBounds(null, ctm)); } catch { /* a path MuPDF cannot measure */ } },
    strokePath(path, stroke, ctm) { try { keep(path.getBounds(stroke, ctm)); } catch { /* as above */ } },
  });
  try { page.run(dev, mupdf.Matrix.identity); dev.close(); } catch { /* what was read stays */ } finally { dev.destroy?.(); }
  return out;
}

/** The spaces of a right-to-left font whose glyphs the PDF gives no width (Arabic's joined forms, each drawn where a shaper put
 *  it, the room it takes where the next glyph begins): MuPDF takes that room for a gap and puts a space in it — "مُ نْ صَ بًّا" for
 *  مُنْصَبًّا (arXiv 2612.03484, a figure and a page set in Amiri). Those are no spaces of the PDF's: in such a font only the spaces
 *  the page has read without MuPDF's are (where the font has any), as the converter reads them. Says whether a space is one. */
const RTL_LETTER = /^[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]$/u;
function ownSpaces(page) {
  const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u, own = new Set(), name = (f) => String(f?.getName?.() || '');
  page.toStructuredText('preserve-whitespace').walk({ onChar: (c, _o, font, _s, q) => { const b = quadBox(q); if (RTL.test(c) && !/\p{M}/u.test(c) && b[2] - b[0] < 0.01) own.add(name(font)); } });
  if (!own.size) return () => true;
  const real = new Set(), has = new Set(), key = (f, x, y) => `${f} ${x.toFixed(1)} ${y.toFixed(1)}`;
  page.toStructuredText('preserve-whitespace,inhibit-spaces').walk({ onChar: (c, o, font, _s, q) => { const n = name(font); if (!c.trim() && own.has(n)) { real.add(key(n, quadBox(q)[0], o[1])); has.add(n); } } });
  return (c, o, font, q) => !!c.trim() || !has.has(name(font)) || real.has(key(name(font), quadBox(q)[0], o[1]));
}

/** A page's words with each right-to-left line in reading order: MuPDF gives such a line in pieces left to right, each piece's
 *  words in reading order; the conversion reads the pieces right to left (arXiv 2612.03484, pp. 5, 18 — its Arabic and Hebrew
 *  words, found once the conversion read them right, were counted out of order). A line: words on one baseline one after
 *  another; right to left: more letters of a right-to-left script than of any other. */
export function rtlOrder(pw) {
  const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/gu, out = [];
  for (let i = 0; i < pw.length;) {
    let j = i + 1;
    while (j < pw.length && Math.abs(pw[j].base - pw[i].base) <= 0.3 * Math.max(pw[i].size, pw[j].size)) j++;
    const row = pw.slice(i, j), text = row.map((w) => w.t).join(''), r = (text.match(RTL) || []).length;
    if (r > 0 && 2 * r > (text.match(/\p{L}/gu) || []).length) {
      const pieces = [];
      // (a piece: words of a right-to-left script going on leftwards, or of others — Latin, digits — going on rightwards: an English
      // phrase on the line keeps its order, "reads on page reward" of a figure of the same paper, p. 5)
      const rtlWord = (w) => /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u.test(w.t);
      for (const w of row) {
        const p = pieces[pieces.length - 1], q = p?.[p.length - 1];
        const goesOn = !!q && rtlWord(w) === rtlWord(q) && (rtlWord(w) ? w.box[2] <= q.box[0] + 1 : w.box[0] >= q.box[2] - 1);
        if (goesOn) p.push(w); else pieces.push([w]);
      }
      pieces.sort((a, b2) => Math.max(...b2.map((w) => w.box[2])) - Math.max(...a.map((w) => w.box[2])));
      out.push(...pieces.flat());
    } else out.push(...row);
    i = j;
  }
  return out;
}

/** The words of a PDF page in MuPDF's order, each with its box, baseline and fonts; a word broken by a hyphen at a line's end
 *  carries its whole form (`joined`) with the first word of the next line. A word ends at a space, a sign, or where the size or
 *  the baseline jumps (F and its subscript µν are two). Words of one character too with `min` 1. */
export function pdfPageWords(page, min = 2, fix = (c) => c, isMath = mathTest()) {
  const lines = [];
  let line = null, cur = null, last = null, before = null, fnName = null, grps = [], shut = null, prevLB = null, prevSz = 10, tail = null;
  // (words right after an operator or a relation of a formula — "+ (sextic term).", "= (sextic term).", "+Diffusion terms." of
  // displays in the NLS paper and a thesis, "⊂ NBP" of arXiv 2612.01012, p. 19 — are its operand: TeX's \text or \mathrm set in
  // the formula, up to three words, until another sign; not a sentence's)
  let op = null, opWords = 0;
  // (a line MuPDF reads turned — up or down the page, or at an angle: a plot's axis labels, arXiv's stamp — is read as its words,
  // whole: its baseline runs along it, and every letter was "a word" of its own, which no rule counted)
  let turned = false, ended = false;
  // (the radicals' signs of the page, for their radicands)
  const rads = [];
  page.toStructuredText('preserve-whitespace').walk({ onChar: (c, _o, _f, _s, quad) => { if (/^[√∛∜]$/u.test(c)) rads.push(quadBox(quad)); } });
  const bars = ruleBars(page), pdfSpace = ownSpaces(page);
  // (words in brackets set against the formula on both sides are the formula's — TeX's \text inside a formula: ε⁴(quartic terms)(u₀))
  // (the bracket groups open, innermost last, and the one just closed — judged at the glyph after it)
  const flush = () => { if (cur && cur.t) { line.words.push(cur); for (const g of grps) g.words.push(cur); if (shut) shut.words.push(cur); } cur = null; };
  page.toStructuredText('preserve-whitespace').walk({
    beginLine: (lb, _w, dir) => {
      const t2 = !!dir && !(dir[0] > 0.9 && Math.abs(dir[1]) < 0.1);
      // (MuPDF starts a line where the pen goes back — the parts of a ligature after its glyph, each a line of its own, and the rest
      // of the word after them: "ef", "fi", "cient" of arXiv 2612.03368 were three words, none in the book's "efficient". The word
      // goes on when the line starts inside the last glyph or right after it, on its baseline)
      if (ended && cur && last && !turned && !t2 && lb && lb[0] >= last.x0 - 0.1 * last.size && lb[0] <= last.x1 + 0.15 * last.size && lb[1] < last.y && lb[3] > last.y) { ended = false; return; }
      // (a word at the line's end set against the glyph that starts the next one — a big bracket of TeX's extension font, which MuPDF
      // reads as a line of its own, hung from its raised origin: "Law" of \operatorname{Law}\big( is the formula's, arXiv 2612.01876,
      // p. 37 — judged at that glyph)
      tail = ended && cur && !turned && !t2 ? cur : null;
      if (ended) flush();
      ended = false;
      // (the bracket groups go on across a line MuPDF starts inside one printed line — at a radical sign, which it reads as a line of
      // its own: "(y_N/", "√", "N → y in the interior)." of arXiv 2612.01876, p. 13)
      const onward = !!lb && !!prevLB && !t2 && !turned && Math.min(lb[3], prevLB[3]) > Math.max(lb[1], prevLB[1]) && lb[0] >= prevLB[2] - 0.3 * prevSz && lb[0] - prevLB[2] <= 1.5 * prevSz;
      if (!onward) { grps = []; shut = null; }
      prevLB = lb;
      line = { words: [], hy: false }; lines.push(line); last = null; before = null; fnName = null; op = null; opWords = 0;
      turned = t2;
    },
    onChar: (c, origin, font, size, quad) => {
      if (!pdfSpace(c, origin, font, quad)) return;                    // a space MuPDF made up (ownSpaces)
      if (c.trim()) prevSz = size;
      c = fix(c, String(font?.getName?.() || ''));
      const ch = c.normalize('NFKC'), name = String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, '');
      if (tail && c.trim()) {
        const qb = quadBox(quad);
        if (isMath(name) && Math.abs(qb[0] - tail.box[2]) < 0.05 * size && Math.min(qb[3], tail.box[3]) > Math.max(qb[1], tail.box[1])) tail.glued = true;
        tail = null;
      }
      if (ACCENT.test(c)) return;                                    // an accent TeX set apart belongs to its letter
      // (a combining mark of a text font goes on with its word — Devanagari's vowel signs and virama: "नमस्ते" was read "नमस" and "ते",
      // and neither was in the book, which has the word, arXiv 2612.03368; not a maths font's — TeX's arrow of a⃗, of no width, stands
      // between "that" and its a)
      const inWord = [...ch].every(isWordChar) || (!!cur && !isMath(name) && /^\p{M}+$/u.test(ch));
      if (turned) {
        if (!inWord) { flush(); return; }
        const b = quadBox(quad);
        if (!cur) cur = { t: '', box: b, fonts: new Set(), size, base: origin[1], first: ch, tl: 0, turned: true };
        cur.t += ch;
        if (!isMath(name)) cur.tl += [...ch].filter((x) => /\p{L}/u.test(x)).length;
        cur.box = [Math.min(cur.box[0], b[0]), Math.min(cur.box[1], b[1]), Math.max(cur.box[2], b[2]), Math.max(cur.box[3], b[3])];
        cur.fonts.add(name);
        return;
      }
      // (its contents a maths font's — or the text's italic letter, where the maths letters are the text's italic: txfonts'
      // "gain(Q)")
      // (or a Greek letter or a maths sign, of any face: TeX takes them from the text font — "Law(∆) = L" with the ∆ (U+2206) of the
      // text font, arXiv 2612.01876, p. 81)
      if (fnName && c.trim() && !/^[([]$/.test(c)) { if (isMath(name) || (!!font?.isItalic?.() && /\p{L}/u.test(c)) || /^[\p{Script=Greek}\p{Sm}]$/u.test(c)) { fnName.glued = true; if (fnName.on) fnName.on.glued = true; } fnName = null; }
      // (or a bracket group anywhere whose closing bracket has a maths font's glyph set against it: the bracket was typed inside the
      // formula — "(y_N/√N → y in the interior)." with the full stop in the maths italic, TeX's \text in a formula that ends the
      // sentence, arXiv 2612.01876, p. 13)
      if (shut && c.trim()) {
        if ((shut.loose ? isMath(name) && !/^[([]$/.test(c) : /^[([]$/.test(c) || isMath(name)) && quadBox(quad)[0] - shut.closed < 0.05 * size) for (const w of shut.words) w.glued = true;
        shut = null;
      }
      if (c.trim() && /^[([]$/.test(c)) grps.push({ words: [], loose: !(last && quadBox(quad)[0] - last.x1 < 0.05 * size && (last.math || last.size < 0.85 * size || /\d/.test(last.c))) });
      else if (grps.length && /^[)\]]$/.test(c)) { shut = grps.pop(); shut.closed = quadBox(quad)[2]; }
      if (inWord) {
        const b = quadBox(quad);
        // (and where the PDF leaves room without a space: "that" and the a of a⃗ after it — TeX's arrow, a glyph of no width,
        // stands between them, and MuPDF gives no space there)
        // (a word set against a smaller mark below its baseline is a formula's name — \\mathrm{AdS}_2, σ_stat: not a word of the
        // sentence; a raised mark after a word may be a footnote's)
        if (cur && last && size < 0.85 * last.size && origin[1] - last.y > 0.1 * last.size && b[0] - last.x1 < 0.05 * last.size) cur.glued = true;
        // (a word with a raised mark set against it, and a bracket against the mark: an operator's name with its index — TeX's
        // \mathrm{Clust}^{avg}(v)(x), arXiv 2611.38519, p. 26 — the formula's, as Gamma(N, 1) is: remembered, judged at the bracket)
        const raisedOn = cur && last && size < 0.85 * last.size && last.y - origin[1] > 0.1 * last.size && b[0] - last.x1 < 0.05 * last.size ? cur : null;
        // (a word in which a maths face meets the text's — ε and the italic NSC of "εNSC" — or a function's name meets another
        // face — "cos" + φ, "sinh" + y of a thesis set with mathptmx, its maths letters in the text's italic — is a formula's; where
        // its face changes is kept, for a word half in a picture: "1" of "2 + 1" and "dimensional" of the text, the Z2 paper)
        if (cur && last && cur.t && !cur.fonts.has(name)) {
          if (isMath(name) !== last.math || OPERATOR.test(cur.t)) cur.glued = true;
          (cur.cuts ||= []).push({ left: skel(cur.t), x: b[0] });
        } else if (cur && last && /\p{N}$/u.test(cur.t) && /^\p{L}/u.test(ch)) (cur.cuts ||= []).push({ left: skel(cur.t), x: b[0] });
        // (and where a number meets a word in one face: TeX sets the digits of "$d+1$dimensional" in the text's own face)
        // (not where small capitals begin: IEEE's "PRELIMINARIES" is a P and the rest a size smaller, on one baseline, in one font;
        // a word processor's small capitals are the small letters themselves a size smaller — "A. MARK SURVIVAL LEDGER" is "Mark"
        // with "ark" in 6 pt after a 9-pt M, arXiv 2612.03484, p. 15)
        // (or where they end inside a word: "TRENTo", a model's name in a thesis — "TRENT" in small capitals at 9.6 pt, the "o" at the
        // text's 12 pt, set against it — was "ent" and "o", "ent" counted lost on eight pages, the owner's thesis)
        // (the face's other weight too: the thesis's heading "4.4 TRENTo" has "TRENT" regular and its "o" in the bold heading face)
        const smallCaps = !!last && Math.abs(origin[1] - last.y) <= 0.05 * size && (last.font === name || famOf(last.font) === famOf(name)) && /\p{Lu}/u.test(last.c) && (/\p{Lu}/u.test(ch) || (/\p{Ll}/u.test(ch) && (size < last.size || last.size < 0.9 * size)));
        // (nor where a joined script's letters stand at heights of their own: Amiri raises the ع of "الْإِيقَاعِ" and lowers its
        // إ, a word of one piece — arXiv 2612.03484, p. 5)
        const cursive = !!last && RTL_LETTER.test(last.c) && RTL_LETTER.test(ch) && Math.abs(origin[1] - last.y) < 0.6 * size;
        // (nor where a letter of a name set like a logo is dropped a little: "T_RENTo" — its R in the same small capitals as the letters
        // round it, set against them, 0.23 em lower; TeX's own logo drops its E so — the conversion writes the name whole)
        const logo = !!last && last.font === name && Math.abs(size - last.size) <= 0.03 * size && /\p{L}/u.test(last.c) && /\p{L}/u.test(ch) && b[0] - last.x1 < 0.1 * size && Math.abs(origin[1] - last.y) <= 0.35 * size;
        if (cur && last && ((Math.abs(size - last.size) > 0.15 * Math.max(size, last.size) && !smallCaps) || (Math.abs(origin[1] - last.y) > 0.15 * size && !cursive && !logo) || b[0] - last.x1 > 0.15 * size)) flush();
        // (a word set against a maths glyph with no room at all — TeX's \mathrm{rad} in rad/√Hz, GeV before its ⁻¹ — is the
        // formula's unit, not a word of the sentence: a sentence leaves a word's room before a formula)
        // (but a note's label before its first word is no formula: "ᵃNext point" of a table's note — one raised glyph at a line's
        // start or after a sentence)
        const label = !!last && last.size < 0.85 * size && origin[1] - last.y >= 0.15 * size && (!before || /[.;:!?]/u.test(before.c));
        // (and letters of an italic face right after a relation are its right-hand side: a document set with mathptmx writes its
        // maths letters in the text's own italic — "∆⁻ = ddd" of the owner's thesis)
        const rhs = !!last && /^[=<>≤≥≠≈≃∼≡∝→⟶]$/u.test(last.c) && !!font?.isItalic?.() && b[0] - last.x1 <= 0.45 * size && Math.abs(origin[1] - last.y) < 0.3 * size;
        if (!cur) {
          // (a word set against a maths symbol of the text's font is a formula's name too: ∆PCRB, set √(1 − ∆PCRB) — the ∆ of
          // Times, the word the text font's: arXiv 2612.01107)
          // (and a word right after a radical's sign is its radicand, under the bar — "RMSE-to-√PCRB": the sign's box ends where
          // its bar begins, a little before the word; MuPDF may give the sign a line of its own)
          const radicand = rads.some((r) => b[0] >= r[2] - 0.1 * size && b[0] - r[2] < 0.3 * size && b[1] < r[3] && b[3] > r[1]);
          cur = { t: '', box: b, fonts: new Set(), size, base: origin[1], first: ch, tl: 0, num: !!last && /\d/u.test(last.c) && b[0] - last.x1 < 0.6 * size && Math.abs(origin[1] - last.y) < 0.3 * size, glued: rhs || radicand || (!!last && (last.math || /^\p{Sm}$/u.test(last.c)) && !label && b[0] - last.x1 < 0.05 * size && Math.abs(origin[1] - last.y) < 0.6 * size) };
          if (raisedOn && raisedOn !== cur) cur.on = raisedOn;
          if ((op === 'op' || (op === 'phrase' && opWords < 3)) && /\p{L}/u.test(ch) && !isMath(name)) { cur.glued = true; opWords = op === 'op' ? 1 : opWords + 1; op = 'phrase'; }
          else op = null;
        }
        cur.t += ch;
        if (!isMath(name)) cur.tl += [...ch].filter((x) => /\p{L}/u.test(x)).length;
        cur.box = [Math.min(cur.box[0], b[0]), Math.min(cur.box[1], b[1]), Math.max(cur.box[2], b[2]), Math.max(cur.box[3], b[3])];
        cur.fonts.add(name);
        line.hy = false;
      } else {
        if (c.trim()) op = /^[+\-−=<>≤≥≠≈≃∼≡∝×±∓·⊂⊃⊆⊇⊊⊋∈∋∉≺≻≼≽≪≫≅]$/u.test(c) && (isMath(name) || /\p{Sm}|−/u.test(c)) ? 'op' : op === 'op' && /^[([{]$/.test(c) ? 'op' : null;
        const w = cur; flush();
        if (w && c.trim() && isMath(name) && quadBox(quad)[0] - w.box[2] < 0.05 * size) w.glued = true;
        // (a name set against an opening bracket whose contents are maths is a function's: Gamma(N, 1), quantile of the Gamma
        // distribution — the formula's, as sin x is)
        // (set against it: up to 0.1 em — TeX's \operatorname{prod} before its bracket stands 0.05 em off, the d's width in the PDF
        // a little short of TeX's box, "at most prod(F_k)" of arXiv 2611.41829, p. 34; a word's room is twice that and more)
        if (w && /^[([]$/.test(c) && quadBox(quad)[0] - w.box[2] < 0.1 * size) fnName = w;
        if (/^[-­‐]$/.test(c) && w) line.hy = true; else if (c.trim()) line.hy = false;
      }
      // (a glyph of no width on the baseline of the glyph before it — the f and i MuPDF gives after a ligature's glyph, "ffi" of
      // "efficient" as f, f, i, the last two of no width where the first starts — ends where that glyph ends: the next letter was
      // "a word's room" away from them)
      if (c.trim()) {
        const qb = quadBox(quad), x1 = qb[2] - qb[0] < 0.01 * size && last && Math.abs(origin[1] - last.y) < 0.15 * size ? Math.max(qb[2], last.x1) : qb[2];
        before = last; last = { size, y: origin[1], x0: qb[0], x1, math: isMath(name), c, font: name };
      }
    },
    endLine: () => { ended = true; },
  });
  flush();
  // (a word under a short rule — an overline, \overline{CCF}, or a fraction's bar over its denominator — is a formula's: arXiv
  // 2612.02782's display (3))
  const under = (b, size) => bars.some((r) => r[3] <= b[1] + 0.25 * size && r[1] >= b[1] - 0.6 * size && r[2] - r[0] <= 12 * size
    && Math.min(r[2], b[2]) - Math.max(r[0], b[0]) >= 0.8 * (b[2] - b[0]));
  const out = [], made = lines.map((l, li) => l.words.map((w) => ({ t: skel(w.t), first: w.first, box: w.box, base: w.base, fonts: [...w.fonts], size: w.size, maths: [...w.fonts].every((f) => isMath(f)), tl: w.tl, glued: !!w.glued || under(w.box, w.size), num: !!w.num, line: li, cuts: w.cuts, ...(w.turned ? { turned: true } : {}) })));
  for (let i = 0; i < lines.length; i++) {
    const ws = made[i];
    for (const [k, word] of ws.entries()) {
      // "ax-" + "ion": the whole word, with the next line's first word as its second part (a capital there is a hyphen of the
      // word's own: "TMD-" + "PDFs" — as printed, not as the lower-cased skeleton says)
      const next = made[i + 1]?.[0];
      if (k === ws.length - 1 && lines[i].hy) word.hy = true;
      if (k === ws.length - 1 && lines[i].hy && next && /^\p{Ll}/u.test(next.first || next.t)) { word.joined = skel(word.t + next.t); word.partner = next; }
      // (or with the first word of the next column: a word broken at a column's foot goes on at the next column's top, which
      // MuPDF gives after the column's footnotes — "com-" / "pletes" of the notes paper)
      if (k === ws.length - 1 && lines[i].hy) {
        const col = made.slice(i + 1).find((m2) => m2[0] && m2[0].box[0] > word.box[2] - 2);
        if (col && col[0] !== next && /^\p{Ll}/u.test(col[0].first || col[0].t)) { word.joined2 = skel(word.t + col[0].t); word.partner2 = col[0]; }
      }
      out.push(word);
    }
  }
  return out.filter((w) => w.t.length >= min || w.joined || w.joined2);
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
/** A glyph whose box MuPDF puts away from its ink: TeX's radical hangs from its bar (its box stands a third of an em above
 *  the ink — the top of the √ of /√Hz "stood" in the line above), a glyph of the extension font. */
// (a glyph's box where its ink can be — from an em above its baseline to a third of one below: a font that gives its bounding box
// as its ascent and descent, as the owner's thesis's CMSY10 (descent −960), has boxes reaching an em under the line — its ≈ lay
// outside the picture it was drawn in)
const inkBand = (b, o, size) => (o && size ? [b[0], Math.max(b[1], Math.min(b[3], o[1] - 1.0 * size)), b[2], Math.min(b[3], Math.max(b[1], o[1] + 0.35 * size))] : b);
// TeX's extension fonts — Computer Modern's and Latin Modern's, newtx's txexs, pxfonts' pxex, esint, MathTime's — hang a glyph
// from its origin, its ink below it and MuPDF's box (the font's) over three lines: the converter's EXT_FONT
const EXT = /^(?:CMEX\d*|LMMathExtension|esint|t[xp]ex|ntxex|MTEX|TeX-mathx)|Extension/i;
// (and a full stop, a comma, an ellipsis: their ink at the baseline, half an em under the box's middle — the picture of txfonts'
// ". . .," of "orders 12, 14, . . ., 78" holds only their ink, arXiv 2612.02349, p. 11)
const looseBox = (c, font) => /^[√∛∜.,…]$/u.test(c) || EXT.test(font || '');
/** Where TeX's slash of \neq is: a glyph of no width set where the pen stands before the relation's room, its ink over the
 *  relation (a picture that ends at the letter before it does not hold it: "a⃗" of "a⃗ ≠ 0" did not draw it). */
const slashInk = (c, b, size) => (c === '\u0338' && b[2] - b[0] < 0.05 * size ? [b[0] + 0.1 * size, b[1], b[0] + 0.6 * size, b[3]] : b);
/** … is in a picture when its box meets the picture across half its width. */
const meets = (b, r) => Math.min(b[2], r[3]) - Math.max(b[0], r[1]) >= 0.5 * (b[2] - b[0]) && Math.min(b[3], r[4]) - Math.max(b[1], r[2]) > 0;

/** The document's text size from its text font's words counted by size (to a tenth of a point): the size with the most words
 *  within 3 % of it — MuPDF gives the words of one 9-pt body 8.9, 9 and 9.1 by their matrices, and an ACM paper's body (Linux
 *  Libertine: 3,689 + 2,897 + 1,630 words) lost to its 7-pt references and tables (5,679): its 6.6-pt superscripts were then a
 *  sentence's words in the formulas' pictures (arXiv 2612.00094, p. 10). Ties: the size with more words of its own. */
export function bodySize(sizes) {
  let best = 10, most = -1, own = -1;
  for (const [s, n] of sizes) {
    let near = 0;
    for (const [z, m] of sizes) if (Math.abs(z - s) <= 0.03 * s) near += m;
    if (near > most || (near === most && n > own)) { best = s; most = near; own = n; }
  }
  return best;
}

/** The drawings of a page in no picture of the EPUB (the owner, 3 Dec 2026: "don't leave out any material from the pdf.. I want,
 *  citations , footnotes, everything!!!" — a drawing the conversion did not take into a picture is lost, and no word says so):
 *  the page drawn at 1.5 px/pt as the conversion draws it; every glyph's box taken out (a little wider: an italic's overhang, an
 *  accent; a glyph of an extension font, a radical, a full stop over three lines — their ink is not where MuPDF's box is), and
 *  every region the conversion reports (pictures, formulas, tables, the page, running heads, notes in the margin); the ink left
 *  (darker than 200 of 255) is cut into pieces — 8-connected across a pixel's gap. A piece is a speck (under 2 pt and 2 pt² —
 *  the soft edge of a glyph next to its box), a rule (a straight line: six times as long as it is thick, at most 3 pt thick — a
 *  footnote's, an underline, a fraction's bar or a radical's of a formula written as text, a table's border), a frame (a
 *  rectangle's outline round text: a box round a theorem), or a drawing — lost. */
export function inkLost(page, regions = [], scale = 1.5) {
  const pix = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
  let W, H, X, Y, S, n, px;
  try { W = pix.getWidth(); H = pix.getHeight(); X = pix.getX(); Y = pix.getY(); S = pix.getStride(); n = pix.getNumberOfComponents(); px = pix.getPixels().slice(); } finally { pix.destroy?.(); }
  const mask = new Uint8Array(W * H);
  const fill = (x0, y0, x1, y1) => {
    const a = Math.max(0, Math.floor(x0 * scale - X)), b = Math.min(W, Math.ceil(x1 * scale - X)), c = Math.max(0, Math.floor(y0 * scale - Y)), d = Math.min(H, Math.ceil(y1 * scale - Y));
    if (a < b) for (let y = c; y < d; y++) mask.fill(1, y * W + a, y * W + b);
  };
  // the page's rules — thin straight paths, filled or stroked, in any direction of the page's axes (a running head's bar cut into
  // pieces by its words' boxes was "drawings" between them)
  let rules = 0;
  const thin = (b) => {
    const w = b[2] - b[0], h = b[3] - b[1];
    if (Math.min(w, h) <= 3 && Math.max(w, h) >= 4 && Math.max(w, h) >= 3 * Math.min(w, h)) { fill(b[0] - 0.5, b[1] - 0.5, b[2] + 0.5, b[3] + 0.5); rules++; }
  };
  // (no fillShade: mupdf.js wraps a shading without a reference of its own and frees it when the wrapper is collected)
  const dev = new mupdf.Device({
    fillPath(path, _eo, ctm) { try { thin(path.getBounds(null, ctm)); } catch { /* a path MuPDF cannot measure */ } },
    strokePath(path, stroke, ctm) { try { thin(path.getBounds(stroke, ctm)); } catch { /* as above */ } },
  });
  try { page.run(dev, mupdf.Matrix.identity); dev.close(); } catch { /* what was read stays */ } finally { dev.destroy?.(); }
  const st = page.toStructuredText('preserve-whitespace');
  try {
    st.walk({
      onChar: (c, origin, font, size, quad) => {
        const b = quadBox(quad), f = String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, ''), z = size || b[3] - b[1];
        // (a font whose box MuPDF gives from the baseline up to half an em only — its descriptor's ascent 450, no descent: newtx's
        // TeX Gyre Termes X, Linux Libertine as some papers embed them — has its letters' tops and tails outside it)
        if (b[3] - b[1] < 0.6 * z && Math.abs(quad[1] - quad[3]) < 0.01 * z && Math.abs(b[3] - origin[1]) < 0.05 * z && b[1] < origin[1] - 0.2 * z) { b[1] = Math.min(b[1], origin[1] - 0.8 * z); b[3] = Math.max(b[3], origin[1] + 0.25 * z); }
        if (looseBox(c, f)) fill(b[0] - 0.6 * z, Math.min(b[1], origin[1]) - 2.5 * z, b[2] + 0.6 * z, Math.max(b[3], origin[1]) + 2.5 * z);
        else fill(b[0] - 0.15 * z - 0.5, b[1] - 0.15 * z - 0.5, b[2] + 0.15 * z + 0.5, b[3] + 0.15 * z + 0.5);
      },
    });
  } finally { st.destroy?.(); }
  for (const r of regions) fill(r[1] - 2, r[2] - 2, r[3] + 2, r[4] + 2);
  // the ink left, and its pieces (union–find over the ink's pixels; a neighbour up to two pixels away joins)
  const id = new Int32Array(W * H).fill(-1), up = [], at = [];
  const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (mask[i]) continue;
    const o = y * S + x * n;
    if (px[o] * 299 + px[o + 1] * 587 + px[o + 2] * 114 >= 200000) continue;
    const k = up.length; up.push(k); at.push(i); id[i] = k;
    for (let dy = -2; dy <= 0; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (dy === 0 && dx >= 0) break;
      const yy = y + dy, xx = x + dx;
      if (yy < 0 || xx < 0 || xx >= W) continue;
      const j = id[yy * W + xx];
      if (j >= 0) { const a = find(j), b = find(k); if (a !== b) up[a] = b; }
    }
  }
  const pieces = new Map();
  for (let k = 0; k < at.length; k++) {
    const r = find(k), x = at[k] % W, y = (at[k] - x) / W;
    let p = pieces.get(r);
    if (!p) pieces.set(r, (p = { x0: x, y0: y, x1: x, y1: y, n: 0, pts: [] }));
    p.x0 = Math.min(p.x0, x); p.y0 = Math.min(p.y0, y); p.x1 = Math.max(p.x1, x); p.y1 = Math.max(p.y1, y); p.n++; p.pts.push(x, y);
  }
  const out = { drawings: [], rules, frames: 0, specks: 0 };
  for (const p of pieces.values()) {
    const w = (p.x1 - p.x0 + 1) / scale, h = (p.y1 - p.y0 + 1) / scale, a = p.n / (scale * scale);
    const box = [(p.x0 + X) / scale, (p.y0 + Y) / scale, (p.x1 + 1 + X) / scale, (p.y1 + 1 + Y) / scale].map((v) => +v.toFixed(1));
    if (Math.max(w, h) < 2 && a < 2) { out.specks++; continue; }
    if (Math.min(w, h) <= 3 && Math.max(w, h) >= 6 * Math.min(w, h)) { out.rules++; continue; }
    // (a frame: nearly all its ink within 3 px of its box's edges, and an empty middle)
    if (w >= 6 && h >= 6) {
      let edge = 0;
      for (let q = 0; q < p.pts.length; q += 2) if (p.pts[q] - p.x0 <= 3 || p.x1 - p.pts[q] <= 3 || p.pts[q + 1] - p.y0 <= 3 || p.y1 - p.pts[q + 1] <= 3) edge++;
      if (edge >= 0.95 * p.n) { out.frames++; continue; }
    }
    out.drawings.push({ box, area: +a.toFixed(1) });
  }
  out.drawings.sort((a, b) => b.area - a.area);
  return out;
}

/** The check of one conversion: `doc` the PDF (MuPDF), `epub` its bytes, `report` the conversion's page reports. Per page:
 *  words found as text, in pictures and left out by kind, lost (with their boxes), and words of the text font drawn into a
 *  display equation or a formula in a line. */
export function integrity(doc, epub, report) {
  // (a glyph of esint has no meaning: its integrals come with the codes of accents — ∮ as "¸", the owner's WGC paper; nor one of
  // mathabx, whose Unicode map names each slot by a letter — "(" as "p", ">" as "ą": arXiv 2611.37896)
  // (and a text font's maths asterisk, U+2217 — TeX Gyre Termes' "asteriskmath", an author's mark "Zhou∗" —, is the asterisk "*",
  // as the converter writes it: every reader's font has it)
  const star = (c, f) => (c === '\u2217' && !MATH_FONT.test(String(f || '').replace(/^[A-Z]{6}\+/, '')) ? '*' : c);
  const cut = cutRepair(doc), fix = (c, f) => (c.trim() && /^(?:[A-Z]{6}\+)?(?:esint|TeX-math[abx]\d)/i.test(f || '') ? '\uFFFD' : star(cut(c, f), f));
  const z = unzipSync(epub), pages = [], isMath = mathTest(bodyFamily(doc));
  // the document's text size (the size most words of its most used font have): a word of a text face (no maths font) at that
  // size or a little smaller — a caption's, a footnote's, not a subscript's — is a sentence's word on every page, whatever the
  // page's own text font: on a page of plots whose labels are set in another font a caption drawn as a picture was not seen (the
  // owner's lattice paper), nor one in small type (TeX's \small, CMR9 beside CMR10), nor one set in another face
  const words = new Map(), docFonts = new Map();
  for (const rep of report) {
    const all = pdfPageWords(doc.loadPage(rep.page - 1), 2, fix, isMath);
    words.set(rep.page, all);
    for (const w of all) if (!w.maths) for (const f of w.fonts) docFonts.set(f, (docFonts.get(f) || 0) + 1);
  }
  // a word broken at the foot of a page goes on at the top of the next, which the conversion writes whole on the first page
  // ("Trotter-" + "ized" of arXiv 2612.03554, pp. 13 – 14: "trotter" counted lost once the page lost a note that held the word)
  // (or with the first word of a later line — the page's running text may start under a figure, its legend and its caption: "flap-"
  // at the foot of arXiv 2611.23582's p. 12 goes on with "pers" under p. 13's figure, which the conversion joins — the check took
  // the figure's "trefoil" for its partner and counted both halves lost)
  for (const rep of report) {
    const all = words.get(rep.page), nx = words.get(rep.page + 1), first = nx?.slice(0, 40).find((x) => !x.maths && /^\p{Ll}/u.test(x.first || x.t));
    // (any line's first word of the text's size, top to bottom — not only the first 60 lines: a page that opens with a figure of many
    // tick labels, each a line of its own, put "sity" under it past them, and "den-" at the foot of arXiv 2612.00187's p. 14, which the
    // conversion joins, was counted lost with it; the joined word must be in the page's text)
    const heads = (nx || []).filter((x, k) => (k === 0 || nx[k - 1].line !== x.line) && x !== first && !x.maths && !x.turned && /^\p{Ll}/u.test(x.first || x.t));
    if (all && first) for (const w of all) if (w.hy && !w.joined && !w.joined2) { w.joined2 = skel(w.t + first.t); w.partner2 = first; w.more2 = heads.filter((x) => Math.abs(x.size - w.size) <= 0.15 * w.size).map((x) => ({ j: skel(w.t + x.t), p: x })); }
  }
  const docFont = [...docFonts].sort((a, b) => b[1] - a[1])[0]?.[0], docSizes = new Map();
  for (const all of words.values()) for (const w of all) if (w.fonts.includes(docFont)) docSizes.set(+w.size.toFixed(1), (docSizes.get(+w.size.toFixed(1)) || 0) + 1);
  const docSize = bodySize(docSizes);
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
    const res = { page: rep.page, words: pw.length, text: 0, pictured: {}, lost: [], sentenceInPicture: [], ...symbolCheck(page, xhtml, regions, fix, isMath) };
    // the page's drawings in no picture of the EPUB (from 3 pt²: a legend's dot, an arrowhead)
    res.inkLost = inkLost(page, regions).drawings.filter((d) => d.area >= 3);
    // the words outside every region first: they must be text (a figure's label "balloon" must not use up its caption's)
    // (a word inside a picture the conversion made is in that picture, whatever other region it lies in)
    const regionOf = (w) => regions.find((r) => r[0] !== 'header' && r[0] !== 'margin' && within(w.box, r)) || regions.find((r) => within(w.box, r));
    const outside = pw.filter((w) => !regionOf(w)), insideR = pw.filter((w) => regionOf(w));
    // a sentence's words must never be in a formula's picture: none in a formula in a line; in a display, a word of the text
    // font may belong to the formula ("Gamma(N, 1)", "for x > 0") — two and more of one line are a sentence's
    // (its letters the text's: "2κβx" — a digit of the text font, its letters a maths font's — is no word of a sentence)
    // (a word of the text's size: a formula's subscript in the text font — newtx's \mathrm{elem}, σ_stat — is the formula's; nor
    // a unit of a quantity)
    const textWord = (w) => (w.fonts.includes(textFont) || textSized(w)) && w.size >= 0.78 * docSize && w.t.length >= 3 && /\p{L}{3}/u.test(w.t) && w.tl >= 3 && !w.glued && !OPERATOR.test(w.t) && !UNIT.test(w.t) && !(w.num && UNIT_AFTER_NUM.test(w.t));
    const perLine = new Map();
    for (const w of insideR) { const r = regionOf(w); if (r[0] === 'eq' && textWord(w)) perLine.set(w.line, (perLine.get(w.line) || 0) + 1); }
    // (a row of a display that is mostly maths, with a word or two TeX set in it — "+ Diffusion terms." of a thesis's (B.65) —
    // is the formula's: a sentence drawn into a display has more words than a quarter of the row's maths glyphs)
    const mathsOnLine = new Map(), mathsAt = [];
    if (perLine.size) {
      let li = -1;
      page.toStructuredText('preserve-whitespace').walk({
        beginLine: () => { li++; },
        onChar: (c, origin, font, _s, quad) => {
          const name = String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, '');
          if (!c.trim() || !(isMath(name) || /[\p{Sm}\p{Script=Greek}]/u.test(c))) return;
          const b = quadBox(quad), r = regions.find((x) => x[0] === 'eq' && within(b, x));
          if (!r) return;
          if (perLine.has(li)) mathsOnLine.set(li, (mathsOnLine.get(li) || 0) + 1);
          mathsAt.push({ x: b[0], base: origin[1], r });
        },
      });
    }
    // (and words a row sets after its formula, a few — TeX's \text in a display: "π_i ≥ 1   for every i ∈ N," "w_i(g) ≤ 1   for every
    // i ∈ N and g ∈ U." of an aligned display, arXiv 2611.41829, p. 5 — are the display's; a sentence's line starts with its words,
    // or holds more. The row by its baseline: MuPDF makes the formula and the words after a wide room two lines)
    const after = (w, r) => mathsAt.some((g) => g.r === r && g.x < w.box[0] && Math.abs(g.base - w.base) <= 0.3 * w.size);
    const leading = new Map();
    for (const w of insideR) { const r = regionOf(w); if (r[0] === 'eq' && textWord(w) && !after(w, r)) leading.set(w.line, (leading.get(w.line) || 0) + 1); }
    // (or a row whose sentence goes on outside the picture, right beside it on its baseline: "Consequently, ρ ≤ (n−1)/(n−2f+1) if n is
    // odd. If n is even, ρ ≤ n/(n−2f) when …", the picture drawn from the first formula on — every word in it came after a maths glyph,
    // and four were too few: none counted, arXiv 2612.02170's kind, the test of 73b5595)
    const outRow = new Map();
    for (const w of insideR) {
      const r = regionOf(w);
      if (r[0] !== 'eq' || outRow.get(w.line)) continue;
      outRow.set(w.line, outside.some((o) => textWord(o) && Math.abs(o.base - w.base) <= 0.3 * Math.max(o.size, w.size) && (Math.abs(o.box[2] - r[1]) <= 0.6 * w.size || Math.abs(o.box[0] - r[3]) <= 0.6 * w.size)));
    }
    // (judged as the words of a picture in a line are: whatever the row's maths, its words are the sentence's)
    const sentenceRow = (line) => perLine.get(line) >= 2 && ((perLine.get(line) >= 0.25 * (mathsOnLine.get(line) || 0) && (leading.get(line) > 0 || perLine.get(line) > 6)) || !!outRow.get(line));
    // (a display's: judged once the page's text is read — a line the conversion writes as text is whitened in a display's picture,
    // and a word found in the text after every word outside the pictures took its own was written so: the line over a display
    // whose tall brackets reach up into it, "deleting zero increments" over "(2m m)4^{−m} ≤ C/√(m+1)", arXiv 2612.01876, p. 27)
    const eqWords = [];
    for (const w of insideR) {
      const r = regionOf(w);
      if (!textWord(w)) continue;
      if (r[0] === 'inline') res.sentenceInPicture.push({ word: w.t, kind: r[0], box: w.box.map((v) => +v.toFixed(1)) });
      else if (r[0] === 'eq' && sentenceRow(w.line)) eqWords.push(w);
    }
    // a formula in a line is drawn from its own line: a word of another line inside its picture — of any length, in any font —
    // was taken from that line ("to" of the line above over a fraction ½); the report gives the formula's baseline and size
    // (any such picture: the glyph may lie in its own formula's picture too — the ² of x² in the line below's)
    // (a word of the text's size that far off the formula's baseline is another line's; a small one — a mark — is the mark of the
    // line it hangs from: the nearest line of glyphs at the text's size that it stands over, within 1.3 em, or hangs under, within
    // 0.6 em. The numerator m − 3 of the exponent ⌊(m−3)/2⌋ of a fraction's numerator set in a line, q^{⌊(m−3)/2⌋+i}, stands an em
    // over the line's baseline, and is its own: arXiv 2612.01079, p. 5)
    const allWords = pdfPageWords(page, 1, fix, isMath);
    // (the big operators of the page — a glyph of an extension font, which gives a sum no meaning, or ∑ ∏ ∫ … of a maths font —, for
    // their limits: a small word under or over one set on the formula's line, within an em of it beside, is its limit, whatever line
    // it is nearer — the rows of \substack hang 1.6 em under the sum, 1.26 em over the next line: "∑_{q∈P2, q≥X} 1/q", arXiv
    // 2612.02165, p. 17, the test paper maths-lm.pdf)
    const bigOps = [];
    page.toStructuredText('preserve-whitespace').walk({ onChar: (c, _o, font, _s, quad) => { if (EXT.test(font.getName().replace(/^[A-Z]{6}\+/, '')) || /^[∑∏∐∫∬∭∮⋃⋂⨁⨂⨀⨄]$/u.test(c)) bigOps.push(quadBox(quad)); } });
    // (and a name that takes its limits under it as a big operator does — TeX's \lim, \max, \min, \sup, \inf, \det, \Pr, \gcd, and
    // \operatorname*'s argmin, argmax, ess sup set with \limits in a sentence: "X_p := argmin_{X∈K_B(Θ)} ½‖X − X⁰‖²_Θ", its limits 0.9
    // em under the line, arXiv 2612.03851, p. 5, the test paper maths-lm.pdf)
    for (const w of allWords) if (!w.turned && /^(?:arg ?)?(?:min|max)$|^(?:lim|lim ?inf|lim ?sup|sup|inf|det|pr|gcd|ess ?sup|ess ?inf)$/u.test(w.t)) bigOps.push(w.box);
    const glyphs = [];
    page.toStructuredText('preserve-whitespace').walk({ onChar: (c, o, _f, sz, quad) => { if (c.trim()) glyphs.push({ size: sz, base: o[1], b: quadBox(quad) }); } });
    // (beside it by its row: a sum's \substack set in a sentence — its rows a subscript to the sum's right — has words an em and more
    // from the sum, its row starting at it: "k = ∑_{q∈P2, y≤q<q*} q", arXiv 2612.02165, p. 18, the test paper maths-lm.pdf)
    const rowX = new Map();
    for (const o of allWords) { const b = rowX.get(o.line); rowX.set(o.line, b ? [Math.min(b[0], o.box[0]), Math.max(b[1], o.box[2])] : [o.box[0], o.box[2]]); }
    const limitOf = (w, r) => { const [x0, x1] = rowX.get(w.line) || [w.box[0], w.box[2]]; return bigOps.some((o) => within(o, r) && o[1] <= r[5] + 0.3 * r[6] && o[3] >= r[5] - r[6] && Math.min(o[2] + r[6], x1) - Math.max(o[0] - r[6], x0) > 0
      && Math.abs((w.box[1] + w.box[3]) / 2 - (o[1] + o[3]) / 2) >= 0.4 * r[6] && Math.abs(w.base - r[5]) <= 2.2 * r[6]); };
    for (const w of allWords) {
      // (a turned word is never a formula's in a line: it was taken from its own line, whatever its baseline)
      const r = regions.find((x) => x[0] === 'inline' && x.length > 6 && within(w.box, x) && (w.turned || Math.abs(w.base - x[5]) > 0.9 * x[6]));
      if (!r || !/[\p{L}\p{N}]/u.test(w.t) || res.sentenceInPicture.some((x) => x.box.join() === w.box.map((v) => +v.toFixed(1)).join())) continue;
      if (w.size < 0.85 * r[6] && !w.turned) {
        const host = allWords.filter((o) => o.size >= 0.85 * r[6] && ((o.base > w.base && o.base - w.base <= 1.3 * o.size) || (o.base <= w.base && w.base - o.base <= 0.6 * o.size)))
          .sort((a, b) => Math.abs(a.base - w.base) - Math.abs(b.base - w.base))[0];
        // (or a glyph of the formula itself that stands in its picture near its baseline: the exponent n₂ of "p(z/p)^{n₂}" stands over
        // the numerator z of the small fraction, arXiv 2612.01941, p. 5)
        if (host && (Math.abs(host.base - r[5]) <= 0.3 * r[6] || (within(host.box, r) && Math.abs(host.base - r[5]) <= 0.9 * r[6]))) continue;
        if (limitOf(w, r)) continue;
        // (or a mark of a mark — set right after a larger mark of the formula, under it or over it: the t of L^∞_t and the d of
        // C^{θ_k}_{weak,d} in the subscript of "‖F_k‖_{L^∞_t(C^{θ_k}_{weak,d})}" hang 2 pt under the subscript's L and C, an em under
        // the line's baseline, arXiv 2612.02005, p. 9)
        if (glyphs.some((g) => g.size > 1.1 * w.size && within(g.b, r) && Math.abs(g.base - r[5]) <= 0.9 * r[6] && w.box[0] >= g.b[2] - 0.1 * g.size && w.box[0] - g.b[2] <= 0.3 * g.size
          && ((w.base > g.base && w.base - g.base <= 0.6 * g.size) || (w.base <= g.base && g.base - w.base <= 1.3 * g.size)))) continue;
      }
      res.sentenceInPicture.push({ word: w.t, kind: 'inline, from another line', box: w.box.map((v) => +v.toFixed(1)) });
    }
    // every inline formula a picture (the owner, 3 Dec 2026: "Just make each inline expression an image … in it's exact form"):
    // a glyph of a maths font that is no picture's — written as text — is a piece of an expression its picture left out (not a
    // list's bullet, not a footnote's mark)
    res.mathsAsText = [];
    const pictured = regions.filter((x) => x[0] !== 'header' && x[0] !== 'margin'), row = [], marks = [];
    page.toStructuredText('preserve-whitespace').walk({ onChar: (c, o, font, size, quad) => { if (c.trim()) marks.push({ c, name: String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, ''), size, o, b: quadBox(quad) }); } });
    // (a note's label: one raised glyph of a maths face at a line's start or after a sentence, set against the first letter of the
    // note's text — "ᵃNext point" of a table's note, the Thirring paper; MuPDF gives the raised glyph a line of its own)
    const label = (g) => {
      const next = marks.find((x) => /\p{L}/u.test(x.c) && !isMath(x.name) && x.b[0] >= g.b[2] - 0.1 * x.size && x.b[0] - g.b[2] <= 0.3 * x.size && g.size < 0.85 * x.size && x.o[1] - g.o[1] >= 0.15 * x.size && x.o[1] - g.o[1] <= 0.7 * x.size);
      if (!next) return false;
      const before = marks.filter((x) => x !== g && Math.abs(x.o[1] - next.o[1]) < 0.2 * next.size && x.b[2] <= g.b[0] + 0.1 * next.size && g.b[0] - x.b[2] < 1.5 * next.size).sort((a2, b2) => b2.b[2] - a2.b[2])[0];
      return !before || /[.;:!?]/u.test(before.c);
    };
    const judge = () => {
      for (const [k, g] of row.entries()) {
        // (not a combining mark: it stands on its letter, which is checked — TeX gives the arrow of ∇⃗ a box of no width before ∇)
        if (!isMath(g.name) || !g.c.trim() || /[\uFFFD\uE000-\uF8FF•◦∙‣§¶†‡∗⋆]/u.test(g.c) || /^\p{M}+$/u.test(g.c)) continue;
        if (label(g)) continue;
        // (nor a sign of a maths font set between two letters of the text with no room — the underscore of a web address drawn
        // in the Symbol font, "ntsc_aviation": the words')
        const p = row[k - 1], n = row[k + 1];
        if (!/\p{L}/u.test(g.c) && p && n && !isMath(p.name) && !isMath(n.name) && /\p{L}/u.test(p.c) && /\p{L}/u.test(n.c) && g.b[0] - p.b[2] < 0.05 * g.size && n.b[0] - g.b[2] < 0.05 * g.size) continue;
        if (!pictured.some((x) => (looseBox(g.c, g.name) ? meets(g.b, x) : within(inkBand(g.b, g.o, g.size), x, 0.5)))) res.mathsAsText.push({ glyph: g.c, box: g.b.map((v) => +v.toFixed(1)) });
      }
      row.length = 0;
    };
    page.toStructuredText('preserve-whitespace').walk({
      beginLine: () => judge(),
      onChar: (c, o, font, size, quad) => {
        const name = String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, '');
        row.push({ c: fix(c, String(font?.getName?.() || '')), name, size, o, b: quadBox(quad) });
      },
      endLine: () => judge(),
    });
    // every glyph drawn in a formula's picture is one the picture stands for: one of its description's (a "(" the line also
    // wrote as text was drawn in the picture of x⃗ ⟶ −x⃗ — shown twice, and no word noticed)
    res.notDescribed = [];
    const inl = regions.filter((x) => x[0] === 'inline' && typeof x[7] === 'string');
    if (inl.length) page.toStructuredText('preserve-whitespace').walk({
      onChar: (c, _o, font, _s, quad) => {
        c = fix(c, String(font?.getName?.() || ''));
        // (nor a variation selector — newtx's txexs writes one after its larger glyphs, "√︃": no ink, nothing to describe)
        if (!c.trim() || /[\uFFFD\uE000-\uF8FF\uFE00-\uFE0F]/u.test(c)) return;
        // (of the pictures its middle lies in, the one of its own line — the ² of Z² under an overline reaches up into the picture
        // of the line above, whose glyphs it is not: the owner's WGC paper, p. 2)
        const b = slashInk(c, quadBox(quad), _s), rs = inl.filter((x) => within(inkBand(b, _o, _s), x, 0));
        if (!rs.length) return;
        const r = rs.length > 1 ? rs.reduce((p, x) => (x.length > 6 && p.length > 6 && Math.abs(x[5] - _o[1]) < Math.abs(p[5] - _o[1]) ? x : p)) : rs[0];
        // (a glyph whose box stands away from its ink — TeX's √ hangs from its bar, its box a third of an em above its line — is
        // described by a formula its box meets: "rad/√Hz" of the line below, not "P_{rx} ≃ 0.14 W" its box's middle lies in)
        if (looseBox(c, String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, '')) && inl.some((x) => meets(b, x) && x[7].includes(c))) return;
        const alt = r[7].normalize('NFD'), ch = c.normalize('NFD');
        // (a mathematical italic or bold letter is described as its letter: 𝐾 as K — the text writes it so, in its style; and as
        // the letter under an accent: the 𝑆 of \widehat{S} in "Ŝ", which the description writes composed)
        const ok = [...ch].every((k) => alt.includes(k)) || alt.includes(c) || [...c.normalize('NFKD')].every((k) => r[7].normalize('NFKD').includes(k)) || (SPACING[c] && alt.includes(SPACING[c])) || [...(PIECES[c] || '')].some((k) => alt.includes(k))
          // (the maths italic's "/" that TeX's \notin draws over the relation: the negation of "∉")
          || (c === '/' && alt.includes('\u0338'));
        if (!ok) res.notDescribed.push({ glyph: c, alt: r[7], box: b.map((v) => +v.toFixed(1)) });
      },
    });
    // (a word broken by a hyphen at a line's end last: written whole or with its hyphen kept, it must not take the place of a
    // word that is written whole elsewhere — "Space-" + "time" took "spacetime" of "spacetime wormholes")
    const heads = new Set(outside.filter((w) => w.joined || w.joined2)), partners = new Set([...heads].flatMap((w) => [w.partner, w.partner2, ...(w.more2 || []).map((x) => x.p)].filter(Boolean)));
    const joinedLater = (w) => { const x = (w.more2 || []).find((c) => take(bag, c.j)); if (x) x.p.done = true; return !!x; };
    outside.sort((a, b) => (heads.has(a) || partners.has(a) ? 1 : 0) - (heads.has(b) || partners.has(b) ? 1 : 0));
    for (const w of outside) {
      if (w.done) { res.text++; continue; }
      if (w.joined && take(bag, w.joined)) { res.text++; w.partner.done = true; continue; }
      if (w.joined2 && take(bag, w.joined2)) { res.text++; w.partner2.done = true; continue; }
      if (joinedLater(w)) { res.text++; continue; }
      // the hyphen kept ("e-reader"): two words of the text, the one-letter half cannot be told apart in the bag
      if (w.joined && w.t.length < 2 && (bag.get(w.partner.t) || 0) > 0) { res.text++; continue; }
      if (w.t.length >= 2 && take(bag, w.t)) { res.text++; continue; }
      if (take(alts, w.t)) { res.pictured.alt = (res.pictured.alt || 0) + 1; continue; }
      // (half in a formula's picture, half in the text, cut where its face changes)
      const pictured = (b) => regions.some((r) => (r[0] === 'inline' || r[0] === 'eq') && within(b, r));
      if ((w.cuts || []).some((c) => {
        const right = w.t.startsWith(c.left) ? w.t.slice(c.left.length) : '';
        if (!right || !c.left) return false;
        const lb = [w.box[0], w.box[1], c.x, w.box[3]], rb = [c.x, w.box[1], w.box[2], w.box[3]];
        return (pictured(lb) && (pictured(rb) || take(bag, right))) || (pictured(rb) && take(bag, c.left));
      })) { res.text++; continue; }
      res.lost.push({ word: w.t, box: w.box.map((v) => +v.toFixed(1)), fonts: w.fonts });
    }
    const marker = new Set(epubPageWords(`<p>${(/<p class="pgno">([^<]*)<\/p>/.exec(xhtml) || ['', ''])[1]}</p>`).text);
    // (a running head's or a margin's words last: they have a way of their own to be found — kept on another page, or in the page's
    // marker —, and the running head "Drag, lift and torque closures …", kept on an earlier page, took the page's last "and" from
    // a line written as text beside a display, arXiv 2611.41624, p. 6)
    const lastly = (w) => { const k = regionOf(w)[0]; return k === 'header' || k === 'margin' ? 1 : 0; };
    for (const w of [...insideR].sort((a, b) => lastly(a) - lastly(b))) {
      if (w.done || (w.joined && take(bag, w.joined)) || take(bag, w.t)) { res.text++; w.asText = true; if (w.joined && w.partner) w.partner.done = true; continue; }
      if (w.joined2 && take(bag, w.joined2)) { res.text++; w.asText = true; w.partner2.done = true; continue; }
      if (joinedLater(w)) { res.text++; w.asText = true; continue; }
      const k = regionOf(w)[0];
      if ((k === 'header' || k === 'margin') && !docWords.has(w.t) && !(w.joined && docWords.has(w.joined)) && !marker.has(w.t)) { res.lost.push({ word: w.t, box: w.box.map((v) => +v.toFixed(1)), fonts: w.fonts, kind: k }); continue; }
      res.pictured[k] = (res.pictured[k] || 0) + 1;
    }
    for (const w of eqWords) if (!w.asText) res.sentenceInPicture.push({ word: w.t, kind: 'eq', box: w.box.map((v) => +v.toFixed(1)) });
    {
      // the order (the owner, 3 Dec 2026: "Download and test multi column PDF from arxiv too"): the page's words in MuPDF's order —
      // the order the page draws them; TeX draws a page column by column, a column's floats and notes where they stand — against
      // the EPUB page's text, the longest run of them in order (a common subsequence); a word of the PDF that is in the page's text
      // but not in that run is out of order (two columns read across: half the page). Not looked at: words the conversion moves or
      // draws on purpose (running heads, margin notes — text turned sideways —, formulas, figures, tables) and a word broken at a
      // line's end.
      const have = new Map(); for (const w of ew.text) have.set(w, (have.get(w) || 0) + 1);
      const b = [];
      for (const w of rtlOrder(pw)) if (w.t.length >= 2 && !w.turned && !w.joined && !w.joined2 && !regionOf(w) && take(have, w.t)) b.push(w.t);
      const a = ew.text;
      let prev = new Uint16Array(b.length + 1), cur = new Uint16Array(b.length + 1);
      for (let i = 1; i <= a.length; i++) { for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); [prev, cur] = [cur, prev]; }
      res.inOrder = prev[b.length]; res.ordered = b.length; res.outOfOrder = b.length - prev[b.length];
      res.order = b.length ? prev[b.length] / b.length : 1;
    }
    pages.push(res);
  }
  const sum = (k) => pages.reduce((a, p) => a + (typeof p[k] === 'number' ? p[k] : p[k].length), 0);
  return { pages, words: sum('words'), text: sum('text'), lost: sum('lost'), sentenceInPicture: sum('sentenceInPicture'), pairs: sum('pairs'), misplaced: sum('misplaced'), notDescribed: sum('notDescribed'), mathsAsText: sum('mathsAsText'), ordered: sum('ordered'), outOfOrder: sum('outOfOrder'), inkLost: sum('inkLost'), inkArea: Math.round(pages.reduce((a, p) => a + p.inkLost.reduce((b, d) => b + d.area, 0), 0)) };
}

/** The symbols of a formula set in a line (to-do #42: "the content integrity of the entire PDF"; a √ that left its place
 *  changed /√2 into /2 and no word noticed): every two glyphs of a formula that touch — one ending where the next begins,
 *  in a maths font or a symbol — must stand side by side in the EPUB's text (white space aside), as many times as the page
 *  has them. Glyphs inside a region drawn as a picture or left out are not looked at. Raised and lowered marks stacked at
 *  one place give a glyph two neighbours: one of them is enough (F^ρσ_µν is written F µν ρσ). */
export function symbolCheck(page, xhtml, regions = [], fix = (c) => c, isMath = mathTest()) {
  const chs = [], negs = [];
  let prev = null;
  page.toStructuredText('preserve-whitespace').walk({
    onChar: (c, origin, font, size, quad) => {
      c = fix(c, String(font?.getName?.() || ''));
      // (a negated relation — TeX's slash over "=", or a sign drawn so, ≠ ∉: the slash is a combining mark, which the pairs
      // below leave out, and a word's skeleton takes it off — "α ≠ β" written "α = β" was seen by nothing)
      if (c.normalize('NFD').includes('\u0338')) negs.push(slashInk(c, quadBox(quad), size));
      // (a glyph without a Unicode meaning — U+FFFD, private use — is never text: it is drawn, and so are the glyphs that
      // touch it; MuPDF's box of an extension font's accent reaches into the next line, where it "touched" the h of "the")
      if (/[\uFFFD\uE000-\uF8FF]/u.test(c)) { prev = null; return; }
      if (!c.trim() || ACCENT.test(c) || /\p{M}/u.test(c)) { if (!c.trim()) prev = null; return; }
      const k = skel(c); if (!k) return;
      const b = quadBox(quad), name = String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, '');
      const ch = { c, k, x0: b[0], y0: b[1], x1: b[2], y1: b[3], size, font: name, base: origin[1], maths: isMath(name) || /\p{S}/u.test(c) || /\p{Script=Greek}/u.test(c), loose: looseBox(c, name) };
      // letters of one word of the text ("Feri" of "Feri∗"): a word is never drawn into a picture, so its mark may be one
      if (prev && /^\p{L}$/u.test(c) && /^\p{L}$/u.test(prev.c) && prev.font === name && !ch.maths && Math.abs(prev.base - ch.base) < 0.1 * size && ch.x0 - prev.x1 < 0.3 * size) prev.word = ch.word = true;
      chs.push(ch); prev = ch;
    },
  });
  const inRegion = (q) => regions.some((r) => (q.loose ? meets([q.x0, q.y0, q.x1, q.y1], r) : within([q.x0, q.y0, q.x1, q.y1], r)));
  // the page's horizontal rules — a fraction's bar among them —, for the pairs below
  const bars = [];
  {
    const bar = (b) => { if (b[3] - b[1] <= 1.5 && b[2] - b[0] >= 2 && b[2] - b[0] >= 4 * (b[3] - b[1])) bars.push(b); };
    const dev = new mupdf.Device({
      fillPath(path, _eo, ctm) { try { bar(path.getBounds(null, ctm)); } catch { /* a path MuPDF cannot measure */ } },
      strokePath(path, stroke, ctm) { try { bar(path.getBounds(stroke, ctm)); } catch { /* as above */ } },
    });
    try { page.run(dev, mupdf.Matrix.identity); dev.close(); } catch { /* what was read stays */ } finally { dev.destroy?.(); }
  }
  // (a fraction set right after a glyph — "3 dµ_t/dy": its numerator over a bar on the line's maths axis, the bar beginning after
  // the glyph, or its denominator under such a bar — is no raised or lowered mark of that glyph: "3" written and the fraction drawn
  // keep the formula whole, the test paper maths-lm.pdf. The numerator of a fraction in a raised mark, e^{a/b}, stands higher, and
  // stays a mark)
  const fracPart = (c, d, r) => bars.some((b) => b[0] >= c.x1 - 0.1 * c.size && Math.min(b[2], d.x1) - Math.max(b[0], d.x0) > 0.5 * (d.x1 - d.x0)
    && (b[1] + b[3]) / 2 < c.base - 0.05 * c.size && (b[1] + b[3]) / 2 > c.base - 0.45 * c.size
    && (r === 'u' ? b[1] >= d.y1 - 0.4 * d.size : b[3] <= d.y0 + 0.4 * d.size));
  // how the second glyph stands to the first: up into a raised mark (or back up from a lowered one), down, or level
  const rel = (c, d) => {
    const r = d.size / c.size, cc = (c.y0 + c.y1) / 2, dc = (d.y0 + d.y1) / 2;
    if (r < 0.85) return dc < cc - 0.12 * c.size ? 'u' : dc > cc + 0.12 * c.size ? 'd' : '=';
    if (r > 1.18) return cc < dc - 0.12 * d.size ? 'd' : cc > dc + 0.12 * d.size ? 'u' : '=';
    return '=';
  };
  const hangs = (q) => /[√∛∜]/u.test(q.c) || EXT.test(q.font);
  const byX = [...chs].sort((a, b) => a.x0 - b.x0);
  const firstAt = (x) => { let lo = 0, hi = byX.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (byX[mid].x0 < x) lo = mid + 1; else hi = mid; } return lo; };
  const right = new Map(), left = new Map(), misplaced = [];
  for (const c of chs) {
    // (a raised mark after an italic letter starts a little further on: TeX's italic correction — C²ₙ, σ²_θ)
    for (let i = firstAt(c.x1 - 0.35); i < byX.length && byX[i].x0 <= c.x1 + 0.2 * c.size; i++) {
      const d = byX[i];
      if (d.x0 > c.x1 + 0.35 && d.size > 0.85 * c.size) continue;
      if (d === c || Math.min(c.y1, d.y1) - Math.max(c.y0, d.y0) <= 0 || !(c.maths || d.maths)) continue;
      // (a pair stands within a script's rise of each other — a raised mark is set less than 0.7 em above its glyph: with a font
      // whose boxes reach an em above its letters, the "(" of a line touched the subscript comma of f̄_{0,i} in the line above —
      // but not a glyph that hangs from its origin: TeX's radical sign has its origin at the top of the sign, 0.84 em above the
      // line it stands on (the "/" and "√" of "rad/√Hz"), and so have the extension font's big signs)
      if (!hangs(c) && !hangs(d) && Math.abs(c.base - d.base) > 0.8 * Math.max(c.size, d.size)) continue;
      // (a radical's sign hangs from its origin at the top of the sign: what stands with it is at or under that — the "n" of the
      // line above touched the box of the small √ of "Z[(1+√5)/2]" set in a sentence, arXiv 2612.02246, p. 12, the test paper
      // maths-lm.pdf)
      const over = (a, b) => /^[√∛∜]$/u.test(a.c) && b.base < a.base - 0.2 * a.size;
      if (over(c, d) || over(d, c)) continue;
      const rc = inRegion(c), rd = inRegion(d), r = rel(c, d);
      if (r !== '=' && fracPart(c, d, r)) continue;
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
  // every negation outside the pictures is one in the text: as many negated signs (≠, ∉, ≢ …, a slash on a sign) as the page
  // has slashes and negated signs written as text
  const shown = negs.filter((b) => !regions.some((r) => within(b, r, 0.5)));
  let written = 0;
  for (const m of body.matchAll(/<[^>]+>|([^<]+)/g)) if (m[1]) for (const ch of m[1].replace(/&[a-z]+;/g, ' ').normalize('NFC')) if (ch.normalize('NFD').includes('\u0338')) written++;
  pairs += shown.length;
  for (const b of shown.slice(written)) misplaced.push({ pair: '\u0338 (a negation lost: ≠ written =)', box: b.map((v) => +v.toFixed(1)) });
  return { pairs, misplaced };
}
