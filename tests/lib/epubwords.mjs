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
const quadBox = (q) => [Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]), Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7])];

/** The words of a PDF page in MuPDF's order, each with its box and fonts; a word broken by a hyphen at a line's end carries
 *  its whole form (`joined`) with the first word of the next line. A word ends at a space, a sign, or where the size or the
 *  baseline jumps (F and its subscript µν are two). */
export function pdfPageWords(page) {
  const lines = [];
  let line = null, cur = null, last = null;
  const flush = () => { if (cur && cur.t) line.words.push(cur); cur = null; };
  page.toStructuredText('preserve-whitespace').walk({
    beginLine: () => { line = { words: [], hy: false }; lines.push(line); last = null; },
    onChar: (c, origin, font, size, quad) => {
      const ch = c.normalize('NFKC'), name = String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, '');
      if (ACCENT.test(c)) return;                                    // an accent TeX set apart belongs to its letter
      if ([...ch].every(isWordChar)) {
        const b = quadBox(quad);
        if (cur && last && (Math.abs(size - last.size) > 0.15 * Math.max(size, last.size) || Math.abs(origin[1] - last.y) > 0.15 * size)) flush();
        if (!cur) cur = { t: '', box: b, fonts: new Set(), size };
        cur.t += ch; cur.box = [Math.min(cur.box[0], b[0]), Math.min(cur.box[1], b[1]), Math.max(cur.box[2], b[2]), Math.max(cur.box[3], b[3])];
        cur.fonts.add(name);
        line.hy = false;
      } else {
        const w = cur; flush();
        if (/^[-­‐]$/.test(c) && w) line.hy = true; else if (c.trim()) line.hy = false;
      }
      last = { size, y: origin[1] };
    },
    endLine: () => flush(),
  });
  const out = [], made = lines.map((l) => l.words.map((w) => ({ t: skel(w.t), box: w.box, fonts: [...w.fonts], size: w.size })));
  for (let i = 0; i < lines.length; i++) {
    const ws = made[i];
    for (const [k, word] of ws.entries()) {
      // "ax-" + "ion": the whole word, with the next line's first word as its second part
      const next = made[i + 1]?.[0];
      if (k === ws.length - 1 && lines[i].hy && next && /^\p{Ll}/u.test(next.t)) { word.joined = skel(word.t + next.t); word.partner = next; }
      out.push(word);
    }
  }
  return out.filter((w) => w.t.length >= 2 || w.joined);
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

const within = (b, r, pad = 1) => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; return cx >= r[1] - pad && cx <= r[3] + pad && cy >= r[2] - pad && cy <= r[4] + pad; };

/** The check of one conversion: `doc` the PDF (MuPDF), `epub` its bytes, `report` the conversion's page reports. Per page:
 *  words found as text, in pictures and left out by kind, lost (with their boxes), and words of the text font drawn into a
 *  display equation or a formula in a line. */
export function integrity(doc, epub, report) {
  const z = unzipSync(epub), pages = [];
  for (const rep of report) {
    const file = `OEBPS/p${String(rep.page).padStart(4, '0')}.xhtml`;
    if (!z[file]) continue;
    const page = doc.loadPage(rep.page - 1), pw = pdfPageWords(page), ew = epubPageWords(strFromU8(z[file]));
    const bag = new Map(), alts = new Map();
    for (const w of ew.text) bag.set(w, (bag.get(w) || 0) + 1);
    for (const w of ew.alt) alts.set(w, (alts.get(w) || 0) + 1);
    const take = (m, w) => { const n = m.get(w) || 0; if (!n) return false; m.set(w, n - 1); return true; };
    // the page's text font: the font most of its words are set in
    const byFont = new Map(); for (const w of pw) for (const f of w.fonts) byFont.set(f, (byFont.get(f) || 0) + 1);
    const textFont = [...byFont].sort((a, b) => b[1] - a[1])[0]?.[0];
    const regions = rep.regions || [];
    const res = { page: rep.page, words: pw.length, text: 0, pictured: {}, lost: [], sentenceInPicture: [] };
    // the words outside every region first: they must be text (a figure's label "balloon" must not use up its caption's)
    const regionOf = (w) => regions.find((r) => within(w.box, r));
    const outside = pw.filter((w) => !regionOf(w)), insideR = pw.filter((w) => regionOf(w));
    for (const w of insideR) {
      const r = regionOf(w);
      // a sentence's words must never be in a formula's picture
      if ((r[0] === 'eq' || r[0] === 'inline') && w.fonts.includes(textFont) && w.t.length >= 3 && /\p{L}{3}/u.test(w.t) && !OPERATOR.test(w.t)) res.sentenceInPicture.push({ word: w.t, kind: r[0], box: w.box.map((v) => +v.toFixed(1)) });
    }
    for (const w of outside) {
      if (w.done) { res.text++; continue; }
      if (w.joined && take(bag, w.joined)) { res.text++; w.partner.done = true; continue; }
      if (w.t.length >= 2 && take(bag, w.t)) { res.text++; continue; }
      if (take(alts, w.t)) { res.pictured.alt = (res.pictured.alt || 0) + 1; continue; }
      res.lost.push({ word: w.t, box: w.box.map((v) => +v.toFixed(1)), fonts: w.fonts });
    }
    for (const w of insideR) {
      if (w.done || (w.joined && take(bag, w.joined)) || take(bag, w.t)) { res.text++; if (w.joined && w.partner) w.partner.done = true; continue; }
      const k = regionOf(w)[0]; res.pictured[k] = (res.pictured[k] || 0) + 1;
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
  return { pages, words: sum('words'), text: sum('text'), lost: sum('lost'), sentenceInPicture: sum('sentenceInPicture') };
}
