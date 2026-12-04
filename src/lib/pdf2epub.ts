// PDF → EPUB for Kindle (Paperwhite / Scribe). MuPDF (official wasm) gives the text of each page — spans with their
// fonts —, its images and, through a device of our own, its ruled lines; reading order, columns and the page's parts
// come from an XY-cut in textcore.wasm (own C); figures (raster and vector) are found as ink outside the text in
// imgproc.wasm (own C) and drawn by MuPDF at the size the e-reader needs.
// The owner's rule (21 Nov 2026): what stands side by side in a PDF page — columns, a figure beside text, blocks left and
// right — is laid out one after another, top to bottom, spaced apart, each piece under a marker of our own: "Page 1,
// part 1", "Page 1, part 2" … (never words of the PDF). One XHTML file per PDF page keeps the page breaks. Tables and
// display equations are pictures, exactly as printed (an equation's number stays text beside it); a formula inside a
// sentence whose font gives no text is a small picture in the line; raised and lowered marks are <sup> / <sub>.
// EPUB 3 with a nav document (the PDF's bookmarks when it has them, else a list of the pages; and a page list) and an
// NCX for older readers.
import { zipSync, strToU8 } from 'fflate';
import { mupdf } from './pdf';
import { textcore } from '../wasm/textcore';
import { imgprocDirect, type Img, type Imgproc } from '../wasm/imgproc';
import { unicodeRepair } from './pdfunicode';
import { entryKey, resolveCite, linkCitations, findCites, type EntryKey } from './authoryear';

export interface EpubOptions {
  mode: 'reflow' | 'columns'; width: number; grey: boolean; removeHeaders: boolean;
  /** mark the parts of a page laid out side by side: "Page N, part K" */
  labels: boolean;
  /** inline formulas: each a picture of exactly what the PDF prints, on a line of its own (the owner, 3 Dec 2026 — the
   *  default), or text where text is exact and pictures in the line elsewhere ('text') */
  formulas?: 'pictures' | 'text';
  /** the pictures sized in em (formulas, equations, tables, small drawings) also say their size in HTML's `width` and `height`,
   *  for readers that take no notice of a style's em — Okular (owner, 4 Dec 2026: "Why is the 1.22 and the 90 degrees … so huge?
   *  … Can't you make them smaller?", and the setting chosen that day). Off by default: MuPDF (our EPUB Reader) lets the
   *  attributes win over the style, and the formulas would no longer follow its text size. */
  pcReaders?: boolean;
  pages?: number[]; title?: string; author?: string;
  /** Asked between pages: false ends the conversion with `Stopped` (a newer PDF was chosen, the tab was left). */
  alive?: () => boolean;
}
export interface PageReport {
  page: number;
  /** text columns side by side (0: one) */
  columns: number;
  /** pieces laid out one after another under "Page N, part K" (0: the page reads top to bottom as it is) */
  parts: number;
  figures: number; tables: number; equations: number;
  how: 'text' | 'columns' | 'image'; note?: string;
  /** what of the page was left out or drawn as a picture, in the PDF's points: a running header or footer and margin text
   *  left out, the page or a part drawn whole, a figure, a table, a display equation, a formula in a line — with its baseline,
   *  size and description (to-do #42: every word of the PDF is in the EPUB's text or inside one of these) */
  regions?: Array<[RegionKind, number, number, number, number, number?, number?, string?]>;
}
export type RegionKind = 'header' | 'margin' | 'page' | 'part' | 'fig' | 'table' | 'eq' | 'inline' | 'mark';
/** What the conversion runs on: the app's engines by default; the unit suite brings its own. */
export interface EpubEngines {
  m: any;
  tc: { xycut(boxes: number[][], gx?: number, gy?: number, minh?: number, heavy?: boolean[], hd?: number, span?: boolean): { order: number[]; col: number[]; part: number[] } };
  ip: {
    grayscale(i: Img): Img; expand(s: Uint8Array | Uint8ClampedArray, w: number, h: number, comps: number): Img;
    inkRegions(i: Img, skip: Array<[number, number, number, number]>, o?: { thr?: number; dil?: number; minArea?: number; max?: number }): Array<{ x: number; y: number; w: number; h: number }>;
    fpic: Imgproc['fpic'];
  };
  /** RGBA → JPEG bytes (greyscale JPEG when `grey`; quality 80 unless given). */
  jpeg(img: Img, grey: boolean, quality?: number): Promise<Uint8Array>;
}
/** The conversion ended because `alive()` said so. */
export class Stopped extends Error { constructor() { super('The conversion was stopped.'); this.name = 'Stopped'; } }

type Box = { x0: number; y0: number; x1: number; y1: number };
type Fig = Box;
/** a glyph of a run of text: its character and its box (a run keeps its first and its last) */
type Glyph = { c: string; box: Box };
/** A piece of a line: text with its marks, or a piece the PDF gives no text for (a formula in a font without a Unicode
 *  map) — drawn as a small picture in the line. */
type Run = { t: string; sup?: boolean; sub?: boolean; in?: 'sup' | 'sub'; b?: boolean; i?: boolean; box?: Box; fc?: Glyph; lc?: Glyph;
  /** a link of the PDF to a web address over it: where it leads (written as a link round its text) */
  href?: string;
  /** words of the text it holds: of two letters and more, in a text font (not a maths font, not a picture), not an operator's
   *  name — what tells a line of running text from a formula's row (`running`) */
  tw?: number;
  /** a lowered mark's: how far down its ink can reach — its baseline and 0.3 of its size (MuPDF's box of a glyph of a font that
   *  declares almost no depth stops at the baseline, and a comma's tail hangs under it) */
  low?: number } | { pic: Box; html?: string; alt?: string; parts?: Span[]; solid?: Box; expr?: boolean; glyphs?: Array<Box & { script: number; t: string; low?: number }> };
export type Line = Box & {
  size: number; bold: boolean; italic: boolean;
  /** the plain text (U+FFFC where a piece is drawn as a picture) */
  text: string;
  runs: Run[];
  /** picture mode: the runs with every expression a picture (set in place of `runs` when the line is set as text), and the
   *  text the line had before — its layout (paragraphs, headings, a word broken at its end) is read from that */
  pruns?: Run[]; stext?: string;
  /** baseline of the line's main text; top and bottom of that text (without raised or lowered marks) */
  base: number; cy0: number; cy1: number;
  /** characters other than spaces; of them, without a Unicode meaning (U+FFFD, private use, controls); in a maths font */
  chars: number; bad: number; math: number;
  /** stretches of the line between gaps of more than an em (a table row's cells) */
  frags: Array<[number, number]>;
  /** a line of its own: an entry of a contents page with its page number (no paragraph runs on from it) */
  keep?: boolean;
  /** top and foot of the line's glyphs that mean something, where it also holds glyphs without a meaning (TeX's extension font:
   *  MuPDF's box for such a glyph is far taller than its ink) */
  sy0?: number; sy1?: number;
  /** the bars of the radicals the line writes as text (√ and its radicand, in brackets where it holds more than one symbol) */
  rad?: Box[];
  /** the line cut where its last formula begins (`tail`) or its first one ends (`head`): the part that stays and the formula —
   *  a formula set against a display's fraction in this line goes to the display (null where there is no such formula) */
  split?: (which: 'tail' | 'head') => { kept: Piece; gone: Piece } | null;
  /** a line MuPDF reads turned (up or down the page, or at an angle): never one of the text's — a figure's label, else a note
   *  in the margin */
  turned?: boolean;
};
/** a piece of a line: its runs (text mode's, and picture mode's where it holds a formula), its box and its counts */
type Piece = Box & { runs: Run[]; pruns?: Run[]; chars: number; math: number; bad: number; rad?: Box[] };
type Item =
  | { kind: 'line'; l: Line }
  | { kind: 'fig'; f: Fig }
  | { kind: 'table'; f: Fig }
  | { kind: 'eq'; f: Fig; label: string; lines: Line[]; num?: Line; row?: Box; rowBase?: number; rowSize?: number }
  | { kind: 'hr'; f: Fig };
type Phase = 'read' | 'pages';

export const DEVICES = { paperwhite: 1236, scribe: 1860 } as const;
/** Characters XML 1.0 does not allow (C0 controls but tab and line ends, lone surrogates, U+FFFE / U+FFFF) and the C1
 *  controls: a PDF's text can hold them (a broken ToUnicode map), and one of them makes the whole page unreadable. */
const NOT_XML = /[^\t\n\r\u0020-\u007E\u00A0-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;
/** A zero-width space, word joiner or zero-width no-break space that stands alone (no letter or digit on both sides): it shows nothing,
 *  and a reader's font may lack it — a box on the page (arXiv 2612.00113 has 93, each on a line of its own). Inside a word it is
 *  kept, as the PDF has it. */
const LONE_ZW = /(?<![\p{L}\p{N}])[\u200B\u2060\uFEFF]|[\u200B\u2060\uFEFF](?![\p{L}\p{N}])/gu;
export const xmlText = (s: string) => s.replace(NOT_XML, '').replace(LONE_ZW, '');
const esc = (s: string) => xmlText(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const median = (a: number[]) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
/** Characters without a Unicode meaning: what a font without a Unicode map gives (often the symbols of a formula). */
const BAD = /[\uFFFD\uE000-\uF8FF\u0000-\u0008]/g;
/** What a formula drawn as a picture says in characters, for its description, written as TeX writes it: its pieces' characters
 *  that have a Unicode meaning (a wide accent of TeX's extension font has none: F̃ is "F"), a run of raised marks after ^, of
 *  lowered ones after _ — θ_{A→B→A}. */
export const texish = (xs: Array<[number, string]>) => {
  let out = '', lvl = 0, buf = '';
  const put = () => { const t = buf.replace(BAD, '').replace(/\s+/g, ' '); if (t.trim()) out += lvl ? `${lvl > 0 ? '^' : '_'}${[...t.trim()].length > 1 ? `{${t.trim()}}` : t.trim()}` : t; buf = ''; };
  for (const [l, t] of xs) { if (l !== lvl) { put(); lvl = l; } buf += t; }
  put();
  // a spacing accent TeX set before its letter onto it; a combining mark with nothing before it (MuPDF gives the arrow of ∇⃗
  // before ∇, in a font of its own) after the glyph it stands on
  // (accents stacked over one letter each onto it: ˆ¯π is π̂̄ — the hat over the bar)
  return out.replace(/([¨´`ˆ˜¯˘˙˚ˇ˝]+)(\p{L})/gu, (_m, a: string, c: string) => c + [...a].reverse().map((x) => ACCENT_BEFORE[x]).join(''))
    .replace(/(^|[\s({^_])([\u0300-\u036F\u20D0-\u20FF]+)([^\s\u0300-\u036F\u20D0-\u20FF])/gu, (_m, p: string, mk: string, b: string) => p + b + mk).normalize('NFC').trim();
};
/** The names of functions TeX sets in the text font (\\sin, \\cosh, \\exp …). */
const FN_NAME = /^(?:sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|coth|sech|csch|arsinh|arcosh|artanh|arcsinh|arccosh|arctanh|exp|log|ln|lg|det|tr|Tr|max|min|lim|sup|inf|arg|dim|ker|deg|gcd|hom|Pr|Re|Im|mod|erf|erfc|sgn|diag|rank|dist|diam)$/;
/** Fonts of mathematics: TeX's (CMMI, CMSY, CMEX, AMS, Latin Modern Math …), Word's Cambria Math, STIX, Symbol, MathType's — and
 *  newtxmath's with Libertine (LibertineMathMI, LibertineMathRM: six papers of the corpus), Fourier's (Fourier-Math-Letters-Italic,
 *  -Symbols, -Extension: arXiv 2612.02695 — its displays were read as lines of text), mathabx's (TeX-matha, -mathb, -mathx) and
 *  Mathematica's, which the pattern's last part (a name ending in "Math") does not reach. */
/** TeX's extension fonts — Computer Modern's and Latin Modern's, newtx's txexs, pxfonts' pxex, esint, MathTime's, Fourier's, mathabx's: they hang a big
 *  operator or bracket from its origin, set a wide accent above it, and give MuPDF the font's box for every glyph (three lines
 *  tall) — their ink is measured instead (measureExtGlyphs) */
const EXT_FONT = /^(?:CMEX\d*|LMMathExtension|esint|t[xp]ex|ntxex|MTEX|Fourier-Math-Extension|TeX-mathx)/i;
/** The ink of the extension fonts' glyphs of a page (measureExtGlyphs), by page: where each glyph's origin stands and its box */
const EXT_INK = new WeakMap<object, Array<{ x: number; y: number; b: Box | null }>>();
const MATH_FONT = /^(?:CM(?:MI|SY|EX|BSY|MIB)\d*|MSAM|MSBM|EU[FSRB][MB]?\d*|RSFS|LM(?:Math|MathItalic|MathSymbols|MathExtension)|LatinModernMath|STIX|XITS|Cambria ?Math|Asana|StandardSymL|TeXGyre\w*Math|NewCM\w*Math|Fira ?Math|Libertinus ?Math|Symbol|MT ?(?:SY|MI|EX|Extra)|Euclid|r?t[xp](?:sy|ex|mi)|ntx(?:sy|mi|ex)|NewTX(?:B?MI|SY|EX)|zxlr|esint|wasy|stmary|bbold|dsrom|MathJax|LibertineMath|Fourier-Math|TeX-math[abx]|Mathematica|\w*Math\b)/i;
/** An equation's number on its own: (3), (S12), (2.1a), (7'), [4], "Equation 7'.", "Eq. (5)". */
/** fonts whose characters are pictures although MuPDF reads letters from them (a chess font gives "KQRNBp") */
const PICTURE_FONT = /Skak|Chess|Figurine|Wingding|Webding|Marvosym|bbding|ifsym|FontAwesome|Starburst/i;
// (an appendix's or a chapter's letters with a dot: (C.2), (B.64), (IV.2) of a thesis — capitals only, "(Fig. 2)" is none)
const LABEL = /^\s*(?:\(\s*(?:[A-Za-z]{0,2}|[A-Z]{1,4}\s*\.)\s*\d+(?:[.-]\d+)*\s*[A-Za-z]?\s*['′]*\s*\)|\[\s*\d+(?:\.\d+)*[A-Za-z]?\s*\]|(?:[Ee]quation|[Ee][Qq][Nn]?\.?)\s*\(?\s*[A-Z]{0,2}\d+(?:\.\d+)*[A-Za-z]?['′]*\s*\)?\.?)\s*$/;
/** A list's numbered item: its label first ("(iii)", "(b)", "2.", "b)"), then its text. (A bulleted item that is one formula
 *  stays a display, its bullet in its picture — a thesis, p. 245.) */
const ITEM = /^\s*(?:\((?:[ivxlcdm]{1,6}|[a-z]|\d{1,3})\)|(?:[ivxlcdm]{1,6}|[a-z]|\d{1,3})[.)])\s/i;
/** A page number on its own: 12, "Page 12", "12 of 30", "– 12 –", or a Roman numeral (xiv — not "ill" or "civil"). */
export const pageNumberLike = /^\s*[-–—]?\s*(?:page\s*)?(?:\d{1,6}|(?=[ivxlcdm])m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3}))(?:\s*(?:of|\/)\s*\d+)?\s*[-–—]?\s*$/i;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const union = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const unionAll = (bs: Box[]): Box => bs.reduce(union);
const area = (b: Box) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
const touches = (a: Box, b: Box, pad = 0) => a.x0 <= b.x1 + pad && b.x0 <= a.x1 + pad && a.y0 <= b.y1 + pad && b.y0 <= a.y1 + pad;
const inside = (b: Box, f: Box, pad = 1) => b.x0 >= f.x0 - pad && b.x1 <= f.x1 + pad && b.y0 >= f.y0 - pad && b.y1 <= f.y1 + pad;
const centreIn = (b: Box, f: Box, pad = 0) => { const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; return cx >= f.x0 - pad && cx <= f.x1 + pad && cy >= f.y0 - pad && cy <= f.y1 + pad; };
const box = (b: Box): Box => ({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });

/** The PDF's language (/Lang of its catalogue) when it is a language tag, else English. */
export function pdfLang(doc: any): string {
  try {
    const v = doc.getTrailer().get('Root').get('Lang'), s = v?.isString?.() ? String(v.asString()).trim() : '';
    return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/.test(s) ? s : 'en';
  } catch { return 'en'; }
}

/** TeX sets an accent as a glyph of its own before its letter (\\"o: "¨" then "o") and ≠ as "=" with a slash drawn over
 *  it (MuPDF puts the slash after the letter before the sign): both are put together again — "Gröbner", "a ≠ 0". A
 *  cedilla and an ogonek come after their letter. Not in monospace text (code: a backtick is a backtick). */
const ACCENT_BEFORE: Record<string, string> = { '¨': '\u0308', '´': '\u0301', '`': '\u0300', 'ˆ': '\u0302', '˜': '\u0303', '¯': '\u0304', '˘': '\u0306', '˙': '\u0307', '˚': '\u030A', 'ˇ': '\u030C', '˝': '\u030B' };
const ACCENT_AFTER: Record<string, string> = { '¸': '\u0327', '˛': '\u0328' };
export function fixTeX(t: string, mono = false): string {
  let s = t.replace(/([¨´`ˆ˜¯˘˙˚ˇ˝])(\p{L})/gu, (m, a: string, l: string) => (mono && a === '`' ? m : l + ACCENT_BEFORE[a]));
  s = s.replace(/(\p{L})([¸˛])/gu, (_m, l: string, a: string) => l + ACCENT_AFTER[a]);
  s = s.replace(/\u0338(\s*)([=<>∈∋≡∼≃≈⊂⊃⊆⊇∃])/g, '$1$2\u0338');
  return s.normalize('NFC');
}

/** Characters every e-reader's fonts carry: WGL4, the pan-European set of Windows fonts (Latin-1, Latin Extended-A, Greek,
 *  Cyrillic, the common punctuation, arrows ← ↑ → ↓ ↔ and the few maths signs ± × ÷ − √ ∞ ≈ ≠ ≤ ≥ ∂ ∆ ∑ ∏ ∫). A maths glyph outside
 *  it (≃, ⟶, ϵ, the arrow of x⃗) may be a blank on a Kindle or a Kobo — the owner's integrity rule: it is drawn as a picture. */
const WGL4_MORE = 'ƒǺǻǼǽǾǿˆˇˉ˘˙˚˛˜˝ẀẁẂẃẄẅỲỳ…‰‹›‼‾⁄ⁿ₣₤₧€℅ℓ№™Ω℮⅛⅜⅝⅞←↑→↓↔↕↨∂∆∏∑−∕∙√∞∟∩∫≈≠≡≤≥⌂⌐⌠⌡■□▪▫▬▲►▼◄○◊●◘◙◦′″';
export const safeChar = (c: string) => {
  const u = c.codePointAt(0)!;
  return /\s/u.test(c) || (u >= 0x20 && u <= 0x7e) || (u >= 0xa0 && u <= 0x17f) || (u >= 0x384 && u <= 0x3ce) || (u >= 0x400 && u <= 0x45f) || (u >= 0x490 && u <= 0x491)
    || (u >= 0x2013 && u <= 0x2015) || (u >= 0x2017 && u <= 0x201e) || (u >= 0x2020 && u <= 0x2022) || WGL4_MORE.includes(c);
};
const ACCENT_ONLY = /^[\s¨´`ˆ˜¯˘˙˚ˇ˝\u0300-\u036F\u20D0-\u20FF]+$/u;
/** A relation TeX's slash (\\not) can stand over, at the start of the span after it. */
const NEGATED = /^\s*([=<>∈∋≡∼≃≈⊂⊃⊆⊇∃])/u;
/** A mathematical italic, bold or bold italic letter or digit (𝐾 U+1D43E, 𝛔, 𝟐; ℎ, Planck's italic h) is the plain letter in a
 *  style: K in italic, σ in bold — text a reader's font carries, written in <i> / <b> (the owner's Z2 paper, newtxmath, sets its
 *  maths in these). Script, fraktur, double-struck, sans-serif and monospace letters mean something else (ℛ is no R) and stay as
 *  they are: outside WGL4, they are drawn. */
export const mathStyle = (c: string): { c: string; b: boolean; i: boolean } | null => {
  const u = c.codePointAt(0)!;
  if (u === 0x210e) return { c: 'h', b: false, i: true };
  if (u < 0x1d400 || u > 0x1d7d7) return null;
  const b = u <= 0x1d433 || (u >= 0x1d468 && u <= 0x1d49b) || (u >= 0x1d6a8 && u <= 0x1d6e1) || (u >= 0x1d71c && u <= 0x1d755) || u >= 0x1d7ce;
  const i = (u >= 0x1d434 && u <= 0x1d49b) || (u >= 0x1d6a4 && u <= 0x1d6a5) || (u >= 0x1d6e2 && u <= 0x1d755);
  if (!b && !i) return null;
  const base = c.normalize('NFKC');
  return [...base].length === 1 && safeChar(base) ? { c: base, b, i } : null;
};
type SpanMeta = { name: string; size: number; bold: boolean; italic: boolean };
type SpanCh = { c: string; x0: number; y0: number; x1: number; y1: number; oy: number; /** the box is the glyph's ink (measured) */ ink?: boolean };
type Span = Box & { font: boolean; size: number; base: number; bold: boolean; italic: boolean; fam: string; math: boolean; text: string; n: number; bad: number; pic: boolean; script: 0 | 1 | -1;
  meta: SpanMeta; chs: SpanCh[]; bar?: Box; open?: boolean; close?: boolean; nest?: 1 | -1; expr?: boolean;
  /** a glyph of TeX's extension font moved onto its line's baseline: where its origin was (a big radical's bar is there) */
  hung?: number;
  /** an accent drawn with the letter it stands on, a letter alone of an italic or a maths font: a symbol of a formula (f̃) */
  acc?: boolean;
  /** a big operator of TeX's extension font set on its line (its origin raised): no glyph of the line's text band */
  bigop?: boolean;
  /** an accent the PDF set after a space ("operator ˆH"): the word's room is before it */
  spaced?: boolean;
  /** under a radical's bar: its radicand, of the radical's formula whatever its font */
  radicand?: boolean;
  /** of a line MuPDF reads turned (up or down the page, or at an angle — a plot's axis labels, arXiv's stamp): the number of
   *  that line; such spans make a line only with the spans of their own MuPDF line */
  turned?: number;
  /** of a right-to-left font whose glyphs the PDF gives no width: its spaces are the PDF's own, no room is measured before it */
  own?: boolean;
  /** a symbol turned in a line of text (TeX's diagonal arrow, "−→" turned 45°): of that line, drawn — never its character */
  rot?: boolean;
  /** under a link of the PDF to a web address (or an e-mail address): where it leads */
  href?: string };
type Acc = { spans: Span[]; ms: number; base: number; cy0: number; cy1: number; x0: number; x1: number; den?: number };

/** Right to left: more letters of a right-to-left script (Hebrew, Arabic, Syriac, Thaana, N'Ko …) than of any other. MuPDF gives
 *  such a line in pieces in their order on the page, left to right, each piece's characters in reading order: the pieces are put
 *  in reading order, right to left (an Arabic paper's lines came out scrambled, a word split between pieces in three places:
 *  arXiv 2612.03484, pp. 5, 18). */
const RTL_C = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/gu, RTL_L = /^[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]$/u;
export const rtlText = (t: string) => { const r = (t.match(RTL_C) || []).length; return r > 0 && 2 * r > (t.match(/\p{L}/gu) || []).length; };
/** a mark of a right-to-left script (Arabic's vowels — fatha, kasra, shadda, sukun …, Hebrew's points): it is written after the letter
 *  it stands on */
const RTL_MARK = /^(?=\p{M})[\p{scx=Arab}\p{scx=Hebr}\p{scx=Syrc}\p{scx=Thaa}\p{scx=Nkoo}]$/u;

/** The lines of a page. MuPDF's spans (each in one font) are joined into lines across its blocks — a block may end in
 *  the middle of a line —, raised and lowered marks (a footnote number, an exponent, a fraction's parts in a line) with
 *  the line they belong to; a line takes the size and the weight most of its characters have (a line that starts with
 *  a bold word, "Theorem 1.", is not a bold line). Spans whose characters have no Unicode meaning become pictures in
 *  the line. Lines that run up or down the page (a stamp in the margin: arXiv's, the Federal Register's) are kept apart. */
export function readPage(page: any, W: number, H: number, hr?: Box[], fix?: (c: string, font: string) => string, docBody?: string, exprPics = false): { lines: Line[]; vertical: Line[]; images: Fig[]; fams: Map<string, number>; needRules?: boolean; glyphs: Float32Array } {
  const images: Fig[] = [], spans: Span[] = [], byFam = new Map<string, number>(), inked = EXT_INK.get(page);
  // every visible glyph's box, its baseline and its size (six numbers a glyph): what of a line's box is no glyph's (an icon between
  // two words) is looked for there
  let gb = new Float32Array(7 * 4096), gn = 0;
  const web = webLinks(page);
  // MuPDF's characters, one span a font and size: a span's box and baseline are its visible characters' (the space MuPDF puts
  // before a span stands where the glyph before it stood — after a superscript the next span's box and baseline were the
  // superscript's, and the text after it was read as raised; to-do #42, the owner's arvix1). A mark set before its letter (TeX's
  // \vec: the arrow first) goes after it, by where it stands; TeX's long arrows, a minus and an arrow drawn into each other, are one
  type Ch = SpanCh;
  let cs: (SpanMeta & { chs: Ch[] }) | null = null;
  const MARK = /^[\u0300-\u036F\u20D0-\u20FF]$/u;
  const makeSpan = (meta: SpanMeta, chs: Ch[]): Span | null => {
    // the room TeX leaves round a relation or an operator (a thick or medium space), which MuPDF gives no space for inside a
    // span: "(ê₁ ± iê₂)", "x⃗ ⟶ −x⃗"
    const sz = meta.size || 10;
    // (and a word's room where MuPDF wrote no space: none after the "Ω" — U+2126 — of "for almost every x ∈ Ω and all t", its 0.33 em
    // as wide as the word spaces it did write on the line; "Ωand" was one word, the Ω not the formula's, arXiv 2612.03529, p. 8. TeX's
    // word spaces are 0.22 em and more, its thin and medium spaces (\, \:) narrower)
    // (the room after the furthest glyph so far: a ligature's parts after its glyph are of no width — MuPDF may set them where the
    // glyph starts — and no room opens after them)
    let end = -Infinity;
    const raw = chs.map((x, i) => {
      end = Math.max(end, x.x1);
      const n = chs[i + 1];
      return n && x.c.trim() && n.c.trim() && ((n.x0 - end > 0.2 * sz && (/^[\p{Sm}·]$/u.test(x.c) || /^[\p{Sm}·]$/u.test(n.c))) || n.x0 - end >= 0.25 * sz) ? x.c + ' ' : x.c;
    }).join(''), ink = chs.filter((x) => x.c.trim());
    if (!raw.trim() || !ink.length) return null;
    const name = meta.name.replace(/#20/g, ' ').replace(/^[A-Z]{6}\+/, '');
    // (an asterisk of a text font that its map calls the maths asterisk, U+2217 — TeX Gyre Termes' "asteriskmath", an author's mark
    // "Zhou∗" and its note's label — is the asterisk: a reader's font may lack U+2217, every one has "*" (arXiv 2611.37616, p. 1);
    // a maths font's ∗ is drawn, as any glyph of one outside WGL4)
    const text = fixTeX(raw, /TT|Mono|Courier|Consol|Typewriter/i.test(name)).replace(/\u2217/g, (c) => (MATH_FONT.test(name) ? c : '*'));
    const fam = name.replace(/[-,+].*$/, '').replace(/\d+$/, ''), n = text.replace(/\s/g, '').length, size = meta.size || 10;
    const x0 = Math.min(...ink.map((x) => x.x0)), y0 = Math.min(...ink.map((x) => x.y0)), x1 = Math.max(...ink.map((x) => x.x1)), y1 = Math.max(...ink.map((x) => x.y1));
    return { font: PICTURE_FONT.test(name), x0, y0, x1, y1, size, base: ink[0].oy, bold: meta.bold, italic: meta.italic, fam, math: MATH_FONT.test(name) || /^CMR$/i.test(fam), text, n, bad: (text.match(BAD) || []).length, pic: false, script: 0, meta, chs };
  };
  /** Every inline expression a picture (the owner, 3 Dec 2026: "Just make each inline expression an image and put it on the
   *  next line in it's exact form"): marks the spans of a line's expressions `expr` (drawn as pictures where the line is set as text). An expression is the glyphs of
   *  a maths font, their raised and lowered marks (and a number's: 10⁴), and what the text font sets against them — digits,
   *  signs, brackets, capital Greek, an operator's name (exp, sin), a unit of a letter or two (μm), the sentence's punctuation
   *  right after it; a text span is cut where the expression ends. Not one: a footnote's mark after a word (Reader∗, word¹), a
   *  list's bullet, the sentence's words; a bracket whose partner is not in the expression stays the sentence's. */
  const exprMarks = (ss: Span[], size: number, carry = false) => {
    const fontOf = (q: Span) => q.meta.name.replace(/^[A-Z]{6}\+/, '');
    const MARKS = /^[•◦∙‣§¶†‡∗⋆]$/u, OP = FN_NAME;
    const blank = (c: string) => !c.trim();
    // (the document's own text face is never a formula's, whatever its name: STIX General and XITS set the text of some papers)
    const mathFace = (q: Span) => MATH_FONT.test(fontOf(q)) && q.fam !== (docBody ?? bodyFam);
    // the core: glyphs of a maths font (not a bullet, not a footnote's mark after a word), and raised or lowered marks of an
    // expression or of a number
    for (const [k, q] of ss.entries()) {
      const t = q.text.trim(), prev = ss.slice(0, k).reverse().find((x) => x.text.trim());
      if (!t) continue;
      // (an author's marks set as one raised run after the name, "Zucchelli^{a,∗}": the asterisk after the run's letter and comma
      // is the name's as much as one set right after it — the name was drawn as a formula with its marks, arXiv 2611.41624, p. 1)
      let lead = prev, first = q;
      if (q.script) for (let i = k - 1; i >= 0; i--) {
        const x = ss[i], xt = x.text.trim();
        if (!xt) continue;
        if (x.script === q.script && !x.expr && !mathFace(x) && /^[\p{L}\d,]{1,3}$/u.test(xt) && first.x0 - x.x1 < 0.2 * size) { first = x; lead = undefined; continue; }
        if (first !== q) lead = /\p{L}{2}$/u.test(xt) ? x : undefined;
        break;
      }
      const onWord = !!lead && !lead.expr && /\p{L}$/u.test(lead.text.trim()) && first.x0 - lead.x1 < 0.2 * size && !mathFace(lead);
      // (a sign of a maths font set between two words of the text with no room — the underscore of a web address drawn in the
      // Symbol font, "ntsc_aviation" — is the words'; not in a raised or lowered mark, where it is the formula's: the minus of
      // "A^{one−loop, φ}_ℛ", a paper set in Fourier — arXiv 2612.02695, p. 15)
      const next = ss.slice(k + 1).find((x) => x.text.trim());
      const between = !q.script && !!prev && !!next && !/\p{L}/u.test(t) && [...t].length === 1 && /\p{L}$/u.test(prev.text.trim()) && /^\p{L}/u.test(next.text.trim())
        && !mathFace(prev) && !mathFace(next) && q.x0 - prev.x1 < 0.05 * size && next.x0 - q.x1 < 0.05 * size;
      // (nor a note's mark set before its first word: "(Sec. III E). ᵃNext point, …" of a table's notes — the owner's Thirring paper)
      const noteMark = q.script === 1 && [...t].length === 1 && (!prev || /[.;:!?]$/u.test(prev.text.trim())) && !!next && /^\p{L}/u.test(next.text.trim())
        && !mathFace(next) && next.x0 - q.x1 < 0.3 * size;
      if (q.acc) { q.expr = true; continue; }
      // (what stands under a radical's bar is its radicand, whatever its font: "√(2 log N)" of a paper set in Times drew "√(2 log"
      // and wrote N — the text's italic — after the picture)
      if (q.radicand) { q.expr = true; continue; }
      if (mathFace(q)) { if (!(MARKS.test(t) && (onWord || !prev)) && !between && !noteMark) q.expr = true; continue; }
      // (a bracket of words or a citation's before it is the sentence's, and the mark a note's: "(MCAS)⁸", "[23]¹" — the Federal
      // Register's mark was drawn as a formula on a line of its own; TeX's "(a + b)²" sets its ")" alone, after maths glyphs)
      const words = !!prev && (/(?:\(\p{L}{2,}[\p{L}\s.'’-]*\)|\[[\d,\s–-]+\])$/u.test(prev.text.trim()) || (/\(\p{L}\)$/u.test(prev.text.trim()) && !prev.italic && !mathFace(prev)));
      // (a number's power: after a number or a bracket on the line, not one raised as high — the dash of a citation "¹⁻³", a span of
      // its own after its raised "1", made the citation a formula's picture, arXiv 2612.02191, p. 1)
      if (q.script && prev && q.x0 - prev.x1 < 0.3 * size && !words && (prev.expr || (/[\d)\]′]$/u.test(prev.text.trim()) && prev.script !== q.script))) q.expr = true;
    }
    // what the text font sets against an expression (TeX takes digits, = + ( ) and the names of functions from the text font):
    // grown out from the maths glyphs a piece at a time, as TeX writes a formula — a relation or an operator after an
    // expression goes on with it (the room round it is stretched in a justified line: "g = 1" stood 0.6 em apart, and "= 1"
    // was left as text), and so does a number after one ("= 1") or before one ("0 < ω"); a bracket set against it, a
    // function's name ("(cos θ"), a number set against it (2κ), a unit or an ending of a letter or two (μm); the sentence's
    // punctuation right after it ends it; a word of the sentence ends it
    type Tok = { k: number; i: number; j: number; t: string; kind: 'num' | 'word' | 'op' | 'rel' | 'bin' | 'open' | 'close' | 'punct' | 'sym' | 'stop' | 'acc'; x0: number; x1: number; take: boolean };
    type Ent = { span: Span } | Tok;
    // (a hyphen or a dash of the text font is never a formula's — TeX's minus is U+2212 of its maths font: the κ-dependence, "κ-" at
    // a line's end; nor a quotation mark or an apostrophe: ‘κ’, κ’s)
    const RELC = /^[=<>≤≥≠≈≃∼≡≪≫∝→←↔⇒⇔⟶⟵⟹⟷⊂⊃⊆⊇∈∉≲≳]$/u, BINC = /^[+−×·÷/±∓∘]$/u, OPENC = /^[([{⟨]$/u, CLOSEC = /^[)\]}⟩]$/u, PUNCTC = /^[.,;:!?]$/u;
    // (an accent TeX set apart over a letter: the hat of ê — a modifier letter to Unicode, no word)
    const kindOf = (c: string): Tok['kind'] => (/^[¨´`ˆ˜¯˘˙˚ˇ˝\u0300-\u036F\u20D0-\u20FF]$/u.test(c) ? 'acc' : /^[-‐‑–—'’‘"“”«»„‚]$/u.test(c) ? 'stop' : RELC.test(c) ? 'rel' : BINC.test(c) ? 'bin' : OPENC.test(c) ? 'open' : CLOSEC.test(c) ? 'close' : PUNCTC.test(c) ? 'punct' : 'sym');
    const seq: Ent[] = [];
    for (const [k, q] of ss.entries()) {
      if (q.expr || q.bar || q.open || q.close) { if (q.text.trim()) seq.push({ span: q }); continue; }
      const chs = q.chs;
      for (let i = 0; i < chs.length;) {
        const c = chs[i].c;
        if (blank(c)) { i++; continue; }
        let j = i + 1, kind: Tok['kind'];
        if (/^\d$/u.test(c)) { while (j < chs.length && (/^\d$/u.test(chs[j].c) || (/^[.,]$/.test(chs[j].c) && /^\d$/u.test(chs[j + 1]?.c || '')))) j++; kind = 'num'; }
        // (a word ends at a word's room too, where MuPDF wrote no space — "Ω and" of arXiv 2612.03529: makeSpan writes the space)
        else if (/^\p{L}$/u.test(c) && !/^[¨´`ˆ˜¯˘˙˚ˇ˝]$/u.test(c)) { let end = chs[i].x1; while (j < chs.length && /^[\p{L}\p{M}]$/u.test(chs[j].c) && !/^[¨´`ˆ˜¯˘˙˚ˇ˝]$/u.test(chs[j].c) && chs[j].x0 - end < 0.25 * (q.size || size)) { end = Math.max(end, chs[j].x1); j++; } kind = OP.test(chs.slice(i, j).map((x) => x.c).join('')) ? 'op' : 'word'; }
        else kind = kindOf(c);
        const part = chs.slice(i, j), wide = part.filter((x) => x.x1 - x.x0 > 0.05), ext = wide.length ? wide : part;
        seq.push({ k, i, j, t: part.map((x) => x.c).join(''), kind, x0: Math.min(...ext.map((x) => x.x0)), x1: Math.max(...ext.map((x) => x.x1)), take: false });
        i = j;
      }
    }
    // (a formula TeX broke after a relation or an operator at the end of the line before goes on here: "m = g =" | "1 where …")
    if (carry && seq[0] && !('span' in seq[0]) && ['num', 'open', 'op', 'sym', 'rel', 'bin', 'close'].includes(seq[0].kind)) seq[0].take = true;
    const isIn = (e: Ent) => ('span' in e ? !!e.span.expr : e.take);
    const scriptOf = (e: Ent) => ('span' in e ? e.span.script : ss[e.k]?.script) || 0;
    // (the room between two words of the line — TeX sets them alike: a thin space before a unit, \,mW, is narrower)
    const wordGaps = seq.flatMap((e, n) => { const b = seq[n - 1]; return !('span' in e) && e.kind === 'word' && b && !('span' in b) && b.kind === 'word' ? [e.x0 - b.x1] : []; }).sort((a, b) => a - b);
    // (a line with no room between two of its words to measure — "(≈ 4.18 GeV) and top (≈ 173 GeV)" of the thesis — takes a
    // tight word space, a quarter of an em: a word after a word space is the sentence's, "GeV) and top" was taken into the formula)
    const wordGap = wordGaps.length ? wordGaps[wordGaps.length >> 1] : 0.25 * size;
    // (a span's extent by its glyphs that have a width: TeX's vector arrow, a combining mark of no width, stands where the pen was
    // before the room after the word in front — "some a⃗", "choice a⃗" of the NLS paper: the word was taken for a unit set against
    // the formula)
    const solidX = (q: Span): [number, number] => { const g = q.chs.filter((c) => c.c.trim() && c.x1 - c.x0 > 0.05); return g.length ? [Math.min(...g.map((c) => c.x0)), Math.max(...g.map((c) => c.x1))] : [q.x0, q.x1]; };
    const x0Of = (e: Ent) => ('span' in e ? solidX(e.span)[0] : e.x0), x1Of = (e: Ent) => ('span' in e ? solidX(e.span)[1] : e.x1);
    // (TeX's slash of \neq is of no width too, but it negates the relation after it: the formula's left side is set against it —
    // "Suppose that Λ ≠ 0." of the NLS paper drew "≠ 0." and wrote Λ, its slash outside the picture)
    const wide = (e: Ent) => !('span' in e) || e.span.chs.some((c) => c.c.trim() && (c.x1 - c.x0 > 0.05 || c.c === '\u0338'));
    // an expression's edge: a relation or an operator (it goes on), an opening bracket, a separator of the maths font (the
    // comma of "(cos θ, sin θ)"), the sentence's punctuation (it ends there), else an atom
    const edge = (e: Ent, end: boolean): string => {
      if (!('span' in e)) return e.kind === 'num' || e.kind === 'close' || e.kind === 'sym' || e.kind === 'word' ? 'atom' : e.kind;
      // (a raised or lowered mark ends as an atom: the + of P₊ is a label, not an operator the formula goes on after — "P₊ (resp.
      // P₋)" of the NLS paper took "(resp.")
      if (e.span.script) return 'atom';
      const cs = [...e.span.text.trim()], c = (end ? cs[cs.length - 1] : cs[0]) || '';
      return RELC.test(c) || c === '\u0338' ? 'rel' : BINC.test(c) ? 'bin' : OPENC.test(c) ? 'open' : /^[,;]$/.test(c) ? 'sep' : 'atom';
    };
    const em = (v: number) => v / size, GREEK1 = /^\p{Script=Greek}$/u;
    // (a raised or lowered mark, a span of its own or a piece of one: smaller than the line)
    const small = (e: Ent) => { const q = 'span' in e ? e.span : ss[e.k]; return !!q && (!!q.script || q.size < 0.85 * size); };
    const right = (n: number) => {
      const e = seq[n], t = seq[n + 1], after = seq[n + 2];
      if (!t || 'span' in t) return false;
      // (the piece reaches as far right as the furthest of its glyphs so far: MuPDF gives a mark stacked under another after it —
      // the lowered d of "C^{θ_k}_{weak, d}" came after "weak", 15 pt left of the ")" that closes the formula's bracket, which was
      // written as text: "∑‖F_k‖_{L^∞_t(C^{θ_k}_{weak,d})} ≪ c₀ < 1" cut in two at it, arXiv 2612.02005, p. 9)
      // (not an accent's: it stands over its letter, shifted by the letter's slant — the comma after f̃ stays the sentence's)
      // (a word after the piece is measured from its last glyph, as it always was: a word of the sentence after stacked marks —
      // "α^{exhaust}_{opt} that" (arXiv 2611.37616, p. 19) — or after a wide hat of TeX's extension font, whose box reaches past
      // its letter — "θ̂ has been obtained" (2612.02805, p. 28) —, stood a tight word's room from the furthest glyph and joined the
      // formula's picture)
      let reach = x1Of(e);
      if (t.kind !== 'word') for (let m = n - 1; m >= 0 && isIn(seq[m]); m--) { const x = seq[m]; if ('span' in x ? !x.span.acc && !ACCENT_ONLY.test(x.span.text) : x.kind !== 'acc') reach = Math.max(reach, x1Of(x)); }
      const g = em(t.x0 - reach), ek = edge(e, true);
      if (ek === 'punct') return false;
      const goesOn = ek === 'rel' || ek === 'bin' || ek === 'open' || ek === 'sep';
      switch (t.kind) {
        case 'rel': case 'bin': return g <= 1.0;
        case 'num': return (goesOn && g <= 1.0) || g < 0.12;
        case 'open': return g < 0.15 || (goesOn && g <= 1.0);
        case 'close': return g < 0.3;
        // (a function's name: TeX sets a thin space between it and its argument, 0.167 em, which a justified line does not stretch
        // — the room between two words of a line is 0.222 em and more: "reads as rank A" is \operatorname{rank} A, "the log x" no)
        // (after a raised or lowered mark TeX adds its \scriptspace too: "m_T sinh y" of the Times paper stood 0.25 em apart)
        case 'op': return goesOn || g < (small(e) ? 0.27 : 0.21);
        // (a unit or an ending set right against it, standing alone: μm, Nth; a word set against it with no room at all — TeX's
        // \mathrm{rad} before /√Hz, GeV before ⁻¹; a unit after a thin space, narrower than the line's room between words: 2.7 mW)
        // (not against a glyph of no width: TeX's vector arrow stands where the pen was, before the room after the word in front)
        // (a unit is short: "2 + 1dimensional" of a title, the word set against the formula with no room, is the sentence's — the
        // owner's Z2 paper)
        // (and the letters after a relation, in an italic face, the relation's right-hand side: a document set with mathptmx writes
        // its maths letters in the text's own italic — "∆⁻ = ddd" of the owner's thesis left ddd out of its picture; a formula
        // does not end with a relation)
        case 'word': if (GREEK1.test(t.t) && goesOn && g <= 1.0) return true;
          // (not the first word of a phrase after an opening bracket — TeX's \text after "[": "P[some grid interior contains two marks
          // | environment]" drew "P[some" and wrote the rest, arXiv 2612.01876, p. 48)
          if (ek === 'open' && after && !('span' in after) && after.kind === 'word' && em(after.x0 - t.x1) >= 0.15) return false;
          return wide(e) && ((g < 0.05 && [...t.t].length <= 6) || (g < 0.12 && [...t.t].length <= 2 && (!after || 'span' in after ? !after : after.kind === 'punct' || em(after.x0 - t.x1) >= 0.12))
          || ([...t.t].length <= 4 && g < 0.25 && g * size < 0.7 * wordGap)
          || (ek === 'rel' && [...t.t].length <= 6 && g <= 0.45 && !!ss[t.k]?.italic && !ss[t.k]?.bold));
        case 'acc': return g < 0.15;
        case 'punct': return g < 0.12;
        case 'sym': return g < 0.15;
      }
      return false;
    };
    const left = (n: number) => {
      const e = seq[n], t = seq[n - 1], before = seq[n - 2];
      if (!t || 'span' in t) return false;
      const g = em(x0Of(e) - t.x1), sk = edge(e, false);
      // (what stands right before the piece, set against it)
      const glued = !!before && em(t.x0 - x1Of(before)) < 0.12;
      switch (t.kind) {
        // (not the digits that end a word at the formula's room — "phot_g_scanangle_sig24 > 7.28": the 24 of the column's name at
        // the relation's room took "_sig24" into the formula, arXiv 2612.03531; a mark set right against them is theirs, "O7⁻-plane",
        // arXiv 2612.02647)
        // (on the baseline: a lowered digit is an index of the formula's left side — "∆BIC_{K0} = BIC_{K0A∗H∗} − BIC₁ > 0" lost "∆BIC_{K0}"
        // to the sentence, its K and 0 written apart, arXiv 2612.02820, p. 6 — on the word's own baseline: the 0 raised over the dx of
        // a fraction's denominator, du^j/dx^0 set in a sentence, took the denominator into the formula without its numerator, and the
        // fraction was cut in two — "du" written as a raised mark of the sentence and drawn in the picture too: a thesis, p. 246)
        case 'num': if (glued && !('span' in before) && before.kind === 'word' && g >= 0.12 && !(ss[t.k]?.script && !ss[t.k]?.nest)) return false;
          return ((sk === 'rel' || sk === 'bin') && g <= 1.0) || g < 0.15;
        // (a sign after a word set against it is the word's: non-κ, a dash in "case—κ")
        case 'rel': case 'bin': return g <= 1.0 && !(glued && !('span' in before) && (before.kind === 'word' || before.kind === 'op'));
        case 'open': return g < 0.15;
        case 'close': return g < 0.3 && sk !== 'atom';
        case 'op': return g < 0.21;
        // (a letter or two set against it, on their own: the d of dx; a word with no room at all before it: rad of rad/√Hz)
        // (a Greek letter alone, as a number is, at a relation's or an operator's room: TeX takes the capitals from the text font —
        // "Let Λ ∈ ℝ¹² with" of the NLS paper wrote Λ and drew "∈ ℝ¹²")
        case 'word': if (GREEK1.test(t.t) && (sk === 'rel' || sk === 'bin') && g <= 1.0) return true;
          // (not a word of the text's face set against a bracket of another face: "BCH(63, 36)" — the code's name typed outside the
          // formula, Times before Computer Modern's bracket — is the sentence's word, arXiv 2612.01012, p. 7; an upright word on its
          // line's baseline only: where the maths letters are the text's own italic, "E_A(Θ̂, Θ)" — E and its lowered A in Times
          // italic, the bracket Computer Modern's — was cut in two, E_A written and "(Θ̂, Θ)" drawn, arXiv 2612.03851, p. 6)
          if (sk === 'open' && !ss[t.k]?.italic && !ss[t.k]?.script && ss[t.k]?.fam === (docBody ?? bodyFam) && ('span' in e ? e.span.fam : ss[e.k]?.fam) !== ss[t.k]?.fam) return false;
          // (TeX sets its \scriptspace, half a point, after a raised or lowered mark: the lowered A of "E_A(Θ̂, Θ)" stood 0.498 pt from
          // the bracket — 0.04998 em in that 10-pt line, more in a smaller one, where the formula was cut in two)
          return wide(e) && ((g < 0.05 + (ss[t.k]?.script ? 0.5 / size : 0) && [...t.t].length <= 6) || (g < 0.12 && [...t.t].length <= 2 && !glued));
        case 'acc': return g < 0.15;
        case 'sym': return g < 0.15;
        // (a colon set against the relation the piece begins with is the relation's — ":=": TeX sets no room between two relations,
        // and the sentence's colon has a word's room after it. "X_p := argmin_{X∈K_B(Θ)} ½‖X − X⁰‖²_Θ" was cut at its colon — X_p
        // drawn, ":" written on a line of its own, "= argmin …" drawn: arXiv 2612.03851, p. 5, the test paper maths-lm.pdf)
        case 'punct': return t.t === ':' && sk === 'rel' && g < 0.05;
      }
      return false;
    };
    // a bracket group set between pieces of the formula — its opening bracket taken, its closing one set against more of it or
    // against another opening bracket — is the formula's whatever it holds: TeX's \text inside a formula, "ε⁴(quartic terms)(u₀)" of
    // the NLS paper (its words were cut from the formula, and the formula in two)
    const closeOf = (n: number) => {
      let depth = 0;
      for (let m = n; m < seq.length; m++) {
        const e = seq[m];
        for (const c of 'span' in e ? e.span.text : e.t) {
          if (OPENC.test(c)) depth++;
          else if (CLOSEC.test(c) && --depth === 0) return 'span' in e ? -1 : m;
        }
      }
      return -1;
    };
    for (let changed = true; changed;) {
      changed = false;
      for (let n = 0; n < seq.length; n++) {
        if (!isIn(seq[n])) continue;
        if (n + 1 < seq.length && !isIn(seq[n + 1]) && right(n)) { (seq[n + 1] as Tok).take = true; changed = true; }
        if (n > 0 && !isIn(seq[n - 1]) && left(n)) { (seq[n - 1] as Tok).take = true; changed = true; }
      }
      for (let n = 0; n < seq.length; n++) {
        const e = seq[n];
        if ('span' in e || e.kind !== 'open' || !e.take) continue;
        const m = closeOf(n), c = seq[m] as Tok | undefined, after = seq[m + 1];
        if (m < 0 || !c || c.take || !after || em(x0Of(after) - c.x1) >= 0.15 || !(isIn(after) || (!('span' in after) && after.kind === 'open'))) continue;
        for (let q = n + 1; q <= m; q++) { const x = seq[q]; if (!('span' in x) && !x.take) { x.take = true; changed = true; } }
      }
      // a raised and a lowered mark stacked at one place go together: the one in the formula takes the other, all of it, and the
      // glyph they stand on follows by the rules above — the lowered Φ of "s⁺_Φ, s⁻_Φ" was taken 0.5 pt from the formula's comma
      // (TeX's \scriptspace), the raised + over it stayed the word's sign: the formula was cut between them, s⁺ written and "_Φ,"
      // drawn (arXiv 2611.38328, p. 5); "RR^{solitary}_{S,i}" kept RR^{solitary} as text
      for (let n = 0; n < seq.length; n++) {
        const a = seq[n], sa = scriptOf(a);
        if (!sa || !isIn(a)) continue;
        // (where each mark begins — a mark of several words, "pre-hearing", is one span: its last word stands next to the other mark)
        for (const m of [n - 1, n + 1]) {
          const b = seq[m];
          if (!b || 'span' in b || b.take || !scriptOf(b) || scriptOf(b) === sa || Math.abs(ss[b.k].x0 - ('span' in a ? a.span.x0 : ss[a.k].x0)) >= 0.2 * size) continue;
          for (const x of seq) if (!('span' in x) && x.k === b.k && !x.take) { x.take = true; changed = true; }
        }
      }
    }
    // the text spans cut where an expression begins and ends (from the last, so that the indexes hold); the room between two
    // pieces taken goes with them
    const cutAt = [...new Set(seq.filter((e): e is Tok => !('span' in e) && e.take).map((e) => e.k))].sort((a, b) => b - a);
    for (const k of cutAt) {
      const q = ss[k], chs = q.chs, flag = new Uint8Array(chs.length);
      for (const e of seq) if (!('span' in e) && e.k === k && e.take) for (let i = e.i; i < e.j; i++) flag[i] = 1;
      for (let i = 0; i < chs.length; i++) {
        if (flag[i] || !blank(chs[i].c)) continue;
        let a = i, b = i;
        while (a > 0 && blank(chs[a - 1].c)) a--;
        while (b < chs.length - 1 && blank(chs[b + 1].c)) b++;
        const lt = a === 0 ? !!ss[k - 1]?.expr : !!flag[a - 1], rt = b === chs.length - 1 ? !!ss[k + 1]?.expr : !!flag[b + 1];
        if (lt && rt) for (let x = a; x <= b; x++) flag[x] = 1;
        i = b;
      }
      const made: Span[] = [];
      for (let i = 0; i < chs.length;) {
        let j = i; while (j < chs.length && flag[j] === flag[i]) j++;
        const sp = makeSpan(q.meta, chs.slice(i, j));
        if (sp) { Object.assign(sp, { math: q.math, script: q.script, nest: q.nest, pic: q.pic, font: q.font }, flag[i] ? { expr: true } : {}); made.push(sp); }
        i = j;
      }
      if (made.length) ss.splice(k, 1, ...made);
    }
    // a bracket of the sentence's at an expression's edge, without its partner inside: the sentence's — "(x is small)"
    for (let i = 0; i < ss.length;) {
      if (!ss[i].expr) { i++; continue; }
      let e = i; while (e + 1 < ss.length && ss[e + 1].expr) e++;
      const text = ss.slice(i, e + 1).map((x) => x.text).join(''), pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
      const stack: number[] = [], loose: number[] = [];
      [...text].forEach((c, n) => { if ('([{'.includes(c)) stack.push(n); else if (pairs[c]) { if (stack.length && [...text][stack[stack.length - 1]] === pairs[c]) stack.pop(); else loose.push(n); } });
      const chars = [...text], first = chars.findIndex((c) => c.trim()), lastI = chars.length - 1 - [...chars].reverse().findIndex((c) => c.trim());
      const unmark = (at: Span, from: 'start' | 'end', n: number) => {
        // the first / last n glyphs of a span of the text font go back to the sentence
        if (mathFace(at)) return false;
        const k2 = ss.indexOf(at), chs = at.chs, cutAt = from === 'start' ? n : chs.length - n;
        const a2 = makeSpan(at.meta, chs.slice(0, cutAt)), b2 = makeSpan(at.meta, chs.slice(cutAt));
        const keep = (sp: Span | null, e2: boolean) => { if (sp) Object.assign(sp, { math: at.math, script: at.script, nest: at.nest, pic: at.pic, font: at.font, expr: e2 }); return sp; };
        const out = (from === 'start' ? [keep(a2, false), keep(b2, true)] : [keep(a2, true), keep(b2, false)]).filter((x): x is Span => !!x);
        ss.splice(k2, 1, ...out);
        return true;
      };
      // a closing bracket before its end whose opening one is the sentence's — "(average_rv_error) < 2.0": the ")" at the room of
      // the relation after it was taken, and the formula grew back through it into the identifier, "_rv_error) < 2.0" drawn (arXiv
      // 2612.03531): what stands up to it goes back to the sentence, when it is of the text's fonts (not the first piece of a line
      // that goes on with the formula of the line before: TeX broke it there)
      if (!(carry && i === ss.findIndex((x) => x.expr))) {
        let depth = 0, at = -1, ci = -1;
        out: for (let k = i; k <= e; k++) for (const [n, ch] of ss[k].chs.entries()) {
          if ('([{'.includes(ch.c)) depth++;
          else if (')]}'.includes(ch.c) && --depth < 0) { at = k; ci = n; break out; }
        }
        // (a closing bracket with nothing after it but the sentence's punctuation is the end's: the rule below gives it back)
        const after = at >= 0 ? [...ss[at].chs.slice(ci + 1), ...ss.slice(at + 1, e + 1).flatMap((x) => x.chs)].map((c) => c.c).join('') : '';
        if (at >= 0 && /[^\s.,;:]/u.test(after) && !ss.slice(i, at + 1).some((x) => mathFace(x))) {
          for (let k = i; k < at; k++) ss[k].expr = false;
          if (ci + 1 >= ss[at].chs.length) { ss[at].expr = false; i = at + 1; continue; }
          if (unmark(ss[at], 'start', ci + 1)) { i = at + 1; continue; }
        }
      }
      if (stack.includes(first)) {
        // an opening bracket at its start whose partner it does not hold
        const at = ss[i], n = [...at.text].findIndex((c) => c.trim()) + 1;
        if (unmark(at, 'start', at.chs.findIndex((c) => c.c.trim()) + 1) && n) continue;
      }
      // (and an opening bracket at its end, its partner the sentence's: "P[" of "P[some grid interior contains two marks | …]" — the
      // sentence's words right after it; not a bracket that ends its piece of the line, its partner in the next piece: "≤ log(" of a
      // fraction "log(√p + 1)/(X log X)", whose radical's tall box began a piece of its own — the "(" was written as text and drawn
      // in the formula's picture, arXiv 2612.02165, p. 17)
      if (stack.includes(lastI) && lastI > first && !!ss[e + 1] && !ss[e + 1].expr && /^\s*[\p{L}\d]/u.test(ss[e + 1].text)) {
        const at = ss[e], k3 = at.chs.findLastIndex((c) => !!c.c.trim());
        if (k3 >= 0 && '([{'.includes(at.chs[k3].c) && unmark(at, 'end', at.chs.length - k3)) continue;
      }
      if (loose.includes(lastI) || (/^[.,;:]$/.test(chars[lastI]) && loose.includes(lastI - 1))) {
        const at = ss[e], n = chars.length - (loose.includes(lastI) ? lastI : lastI - 1);
        if (unmark(at, 'end', Math.min(n, at.chs.length))) continue;
      }
      i = e + 1;
    }
  };
  const flush = () => {
    if (!cs) return;
    const c0 = cs; cs = null;
    const turned = flat ? undefined : turnedId;
    const chs = c0.chs;
    // (a combining mark, a cedilla or an ogonek goes after the letter it stands on: TeX's \c{s} in "Ambruş" came "u", "¸", "s" —
    // a cedilla is written after its letter, and it went on the u: "Ambru̧s", a thesis's references)
    // (an Arabic vowel too, where MuPDF gives it before its letter — "ُم" for مُ, the vowel and the letter drawn at one place: arXiv
    // 2612.03484, p. 5; the letter before it is the last one before its marks — a second mark of one letter stays on it)
    // (all the marks before it: Arabic's shadda and a vowel on one letter — "ّ", "ً", "ب" for بًّ)
    const isMark = (c: string) => MARK.test(c) || RTL_MARK.test(c);
    for (let i = 0; i + 1 < chs.length; i++) {
      const m = chs[i];
      if (!(isMark(m.c) || /^[¸˛]$/u.test(m.c))) continue;
      let j = i + 1; while (j < chs.length && isMark(chs[j].c)) j++;
      const q = chs[j], p = chs.slice(0, i).findLast((x) => !isMark(x.c));
      if (!q || !/^\p{L}$/u.test(q.c)) { i = j - 1; continue; }
      const cx = (m.x0 + m.x1) / 2, dq = Math.abs(cx - (q.x0 + q.x1) / 2), dp = p && /^\p{L}$/u.test(p.c) ? Math.abs(cx - (p.x0 + p.x1) / 2) : Infinity;
      if (dq < dp) { chs.splice(i, j - i + 1, q, ...chs.slice(i, j)); i = j; }
      else i = j - 1;
    }
    for (let i = 0; i + 1 < chs.length; i++) {
      const a2 = chs[i], b2 = chs[i + 1], pair = a2.c + b2.c;
      const into = b2.x0 < a2.x1 - 0.1 * Math.min(a2.x1 - a2.x0, b2.x1 - b2.x0);   // (\joinrel overlaps them by 3mu)
      const long = pair === '\u2212\u2192' ? '\u27F6' : pair === '\u2190\u2212' ? '\u27F5' : pair === '=\u21D2' ? '\u27F9' : pair === '\u21D0=' ? '\u27F8' : pair === '\u2190\u2192' ? '\u27F7' : '';
      if (long && into) chs.splice(i, 2, { c: long, x0: Math.min(a2.x0, b2.x0), y0: Math.min(a2.y0, b2.y0), x1: Math.max(a2.x1, b2.x1), y1: Math.max(a2.y1, b2.y1), oy: b2.oy });
    }
    // an accent TeX set over a letter of another font ends the span of the words before it ("and ˜", then "F" in the maths
    // font): a span of its own, so that the accent rule puts it on its letter — or draws the two, when no character a
    // reader's font carries is both (F̃ was written F + U+0303, which a Kindle's font may not place; to-do #42)
    // mathematical italic and bold letters as plain letters in their style (mathStyle): a span a style
    // (and the characters under a link of the PDF to a web address a span of their own, with its address: the link is written round
    // them — the owner, 3 Dec 2026: "don't leave out any material from the pdf")
    const runs: Array<{ meta: SpanMeta; chs: Ch[]; href?: string }> = [];
    for (const ch of chs) {
      const st = mathStyle(ch.c), b = c0.bold || !!st?.b, it = c0.italic || !!st?.i, k = st ? { ...ch, c: st.c } : ch;
      const h = web.length ? hrefAt(web, ch) : undefined, last = runs[runs.length - 1];
      if (last && last.meta.bold === b && last.meta.italic === it && last.href === h) last.chs.push(k);
      else runs.push({ meta: { name: c0.name, size: c0.size, bold: b, italic: it }, chs: [k], ...(h ? { href: h } : {}) });
    }
    for (const run of runs) {
      const rc = run.chs;
      let tail = rc.length;
      while (tail > 0 && /^[¨´`ˆ˜¯˘˙˚ˇ˝]$/u.test(rc[tail - 1].c)) tail--;
      const parts = tail > 0 && tail < rc.length && !/TT|Mono|Courier|Consol|Typewriter/i.test(c0.name) ? [rc.slice(0, tail), rc.slice(tail)] : [rc];
      // (the space the PDF set before such an accent — " ˆ" of "the Hamiltonian operator ˆH", a size smaller than the words — is the
      // word's room: dropped with its part, "operatorĤ" was one word in the text setting, the owner's thesis, p. 39)
      let spaced = false;
      for (const part of parts) {
        const sp = makeSpan(run.meta, part);
        if (!sp) { spaced = part.every((x) => !x.c.trim()); continue; }
        if (spaced && ACCENT_ONLY.test(sp.text)) sp.spaced = true;
        if (run.href) sp.href = run.href;
        spaced = false;
        if (turned !== undefined) sp.turned = turned;
        spans.push(sp);
        byFam.set(sp.fam, (byFam.get(sp.fam) || 0) + sp.n);
      }
    }
  };
  // (MuPDF's line runs left to right: a baseline that jumps inside it is another line of a display)
  // (a turned line is one with the MuPDF lines that go on along it: MuPDF gives each glyph of a label set at 45° a line of its own —
  // "N4SID", "DMD" under a plot of arXiv 2612.02349 were a note a letter, and no word of them was in the book. The next line goes on
  // where its first glyph stands along the direction, a glyph or two from the last one, on its baseline)
  let flat = true, lineNo = 0, turnedId = 0, dirNow: number[] = [1, 0], first = false;
  let lastTurned: { dir: number[]; x: number; y: number; size: number; id: number } | null = null;
  page.toStructuredText('preserve-images,preserve-whitespace,preserve-spans').walk({
    onImageBlock: (b: number[]) => { flush(); images.push({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] }); },
    beginLine: (_b: number[], _w: number, dir?: number[]) => { flush(); lineNo++; flat = !dir || (dir[0] > 0.9 && Math.abs(dir[1]) < 0.1); dirNow = dir || [1, 0]; first = true; turnedId = lineNo; },
    endLine: () => flush(),
    onChar: (c: string, origin: number[], font: any, size: number, q: number[]) => {
      const name = String(font?.getName?.() || '');
      // (a glyph of a maths font that MuPDF gives as a space draws all the same: TeX's radical sign without a Unicode map)
      const mf = MATH_FONT.test(name.replace(/^[A-Z]{6}\+/, ''));
      if (c.trim() || mf) {
        if (gn + 7 > gb.length) { const g2 = new Float32Array(gb.length * 2); g2.set(gb); gb = g2; }
        gb[gn++] = Math.min(q[0], q[2], q[4], q[6]); gb[gn++] = Math.min(q[1], q[3], q[5], q[7]); gb[gn++] = Math.max(q[0], q[2], q[4], q[6]); gb[gn++] = Math.max(q[1], q[3], q[5], q[7]);
        gb[gn++] = origin[1]; gb[gn++] = size; gb[gn++] = mf || /[\u2200-\u22FF\u2A00-\u2AFF\u27C0-\u27EF\u2980-\u29FF\uFFFD]/u.test(c) ? 1 : 0;
      }
      if (!flat) {
        const lt = lastTurned;
        if (first && lt && Math.abs(lt.dir[0] - dirNow[0]) < 0.02 && Math.abs(lt.dir[1] - dirNow[1]) < 0.02 && Math.abs(lt.size - size) < 0.05 * size) {
          const vx = origin[0] - lt.x, vy = origin[1] - lt.y, along = vx * dirNow[0] + vy * dirNow[1], across = Math.abs(vx * dirNow[1] - vy * dirNow[0]);
          if (along > 0 && along < 1.5 * size && across < 0.2 * size) turnedId = lt.id;
        }
        first = false;
        if (c.trim()) lastTurned = { dir: dirNow, x: origin[0], y: origin[1], size, id: turnedId };
      }
      if (fix) c = fix(c, name);   // what MuPDF cut to 16 bits, put back (src/lib/pdfunicode.ts)
      // (esint's integrals come with the codes of accents — ∮ read as "¸", ∫ as "ˆ" or "˛", the owner's WGC paper: no glyph of
      // that font has a meaning to write; drawn as a picture, as a glyph without a Unicode map is)
      // (and mathabx's: its Unicode map names each slot by a letter — "ϕ(ε) > 0." is read "ϕpεq ą 0.", its "(" a "p", ")" a "q",
      // ">" an "ą", and those letters were written into the book: arXiv 2611.37896, p. 5)
      if (c.trim() && /^(?:[A-Z]{6}\+)?(?:esint|TeX-math[abx]\d)/i.test(name)) c = '\uFFFD';
      // (a variation selector of a maths font — newtx's txexs writes its larger glyphs "∑︁", "√︂", a selector after the sign —
      // has no glyph and nothing to write)
      if (/^[\uFE00-\uFE0F]$/u.test(c) && MATH_FONT.test(name.replace(/^[A-Z]{6}\+/, ''))) return;
      if (cs && (cs.name !== name || Math.abs(cs.size - size) > 0.01)) flush();
      // a run of one font and size whose baseline jumps by half an em is cut there: MuPDF gave "] = (" of a display as one
      // span — a fraction's closing bracket, the relation on the axis and the next fraction's opening bracket on three
      // baselines —, its box reached over the two lines, and the denominator's line took in the next numerator (the owner's
      // Thirring paper, (A11)); a raised or lowered mark of the same size moves less, an accent over a capital too
      if (cs && flat && c.trim()) { const lv = cs.chs.findLast((x) => !!x.c.trim()); if (lv && Math.abs(lv.oy - origin[1]) > 0.5 * size) flush(); }
      if (!cs) cs = { name, size, bold: !!font?.isBold?.(), italic: !!font?.isItalic?.(), chs: [] };
      // a glyph of an extension font: its ink, measured, in place of MuPDF's box (the font's, three lines tall — a wide hat over
      // the S of Ŝ_N, set 4 pt above its letter, made its line 48 pt tall, and two displays and the sentence between them were
      // drawn as one picture: arXiv 2612.02936, p. 5)
      // (only where MuPDF's box is the font's, far taller than any glyph: elsewhere its box was kept, and the rules that judge an
      // extension font's glyphs were made on it)
      const qy0 = Math.min(q[1], q[3], q[5], q[7]), qy1 = Math.max(q[1], q[3], q[5], q[7]);
      const g = inked?.length && qy1 - qy0 > 2.5 * size && EXT_FONT.test(name.replace(/^[A-Z]{6}\+/, '')) ? inked.find((e) => Math.abs(e.x - origin[0]) < 0.25 && Math.abs(e.y - origin[1]) < 0.25) : undefined;
      // (its height only: across, MuPDF's box is the glyph's advance — where TeX sets what follows it, and where a radical's bar
      // begins: the ink of txex's √ runs 1.6 pt under its bar, and the bar was not found)
      // a font whose box MuPDF gives from the baseline up to half an em only — the regular face of newtx's TeX Gyre Termes X and
      // Linux Libertine as some papers embed them — has its glyphs' ink far outside its box: the tops of its capitals and its
      // descenders were "drawings" round every line, and a bibliography's lines of web addresses and DOIs became figures that cut
      // its entries apart (arXiv 2612.02170, p. 16: six citations no longer linked); its box is given a text font's height, 0.7 em
      // over the baseline and 0.2 under it (Computer Modern's are 0.69 and 0.19)
      // (only that shape — a box standing on the baseline, nothing under it —: txfonts' rtxmi, whose ascent and descent MuPDF reads
      // as 0 and −207, hangs its box under the baseline, and the rules for its glyphs were made on that box)
      const short = flat && !g && !!c.trim() && qy1 - qy0 < 0.6 * size && Math.abs(qy1 - origin[1]) < 0.05 * size && qy0 < origin[1] - 0.2 * size;
      cs.chs.push({ c, x0: Math.min(q[0], q[2], q[4], q[6]), y0: g?.b ? g.b.y0 : short ? Math.min(qy0, origin[1] - 0.7 * size) : qy0, x1: Math.max(q[0], q[2], q[4], q[6]), y1: g?.b ? g.b.y1 : short ? Math.max(qy1, origin[1] + 0.2 * size) : qy1, oy: origin[1], ...(g?.b ? { ink: true } : {}) });
    },
  });
  flush();
  // a right-to-left font whose glyphs the PDF gives no width (Arabic's joined forms, each drawn where the shaper put it, the
  // room it takes where the next glyph begins): MuPDF takes that room for a gap and puts a space in it — "مُ نْ صَ بًّا" for
  // مُنْصَبًّا, a word a letter (arXiv 2612.03484, p. 5, a figure drawn with Amiri). Its spaces are the PDF's own: those the page
  // has read without MuPDF's (where the font has any — a PDF that writes none relies on MuPDF's), no room measured
  // (a letter of a right-to-left script of no width marks the font; a space the PDF gives as a piece of its own is where the room
  // before the next piece is a word's: ownSpaces)
  const zeroW = (c: Ch) => RTL_L.test(c.c) && !RTL_MARK.test(c.c) && c.x1 - c.x0 < 0.01;
  const ownFonts = new Set(spans.filter((s) => s.chs.some(zeroW)).map((s) => s.meta.name));
  const ownSpaces: Array<{ font: string; x0: number; x1: number; oy: number }> = [];
  if (ownFonts.size) {
    const key = (font: string, x: number, y: number) => `${font} ${x.toFixed(1)} ${y.toFixed(1)}`, real = new Set<string>(), has = new Set<string>();
    page.toStructuredText('preserve-whitespace,preserve-spans,inhibit-spaces').walk({
      onChar: (c: string, origin: number[], font: any, _size: number, q: number[]) => {
        const name = String(font?.getName?.() || '');
        if (c.trim() || !ownFonts.has(name)) return;
        const x0 = Math.min(q[0], q[2], q[4], q[6]), x1 = Math.max(q[0], q[2], q[4], q[6]);
        real.add(key(name, x0, origin[1])); has.add(name); ownSpaces.push({ font: name, x0, x1, oy: origin[1] });
      },
    });
    for (const [i, s] of spans.entries()) {
      if (!has.has(s.meta.name) || !rtlText(s.text)) continue;
      const chs = s.chs.filter((c) => !!c.c.trim() || real.has(key(s.meta.name, c.x0, c.oy)));
      const t = chs.length < s.chs.length ? makeSpan(s.meta, chs) : s;
      if (!t) continue;
      if (t !== s) Object.assign(t, { turned: s.turned });
      t.own = true;
      spans[i] = t;
    }
  }
  // a symbol turned in a line of text — TeX's diagonal step "↘", a "−" and a "→" turned 45° between "↓," and "steps" — is a piece of
  // that line, not sideways text: without a letter or a digit it was no note either, and it was in no picture (arXiv 2612.02276,
  // p. 5). A turned group of at most four signs, no letter or digit, a glyph's size, beside a flat span on its band
  {
    const groups = new Map<number, Span[]>();
    for (const sp of spans) if (sp.turned !== undefined) groups.set(sp.turned, [...(groups.get(sp.turned) || []), sp]);
    for (const g of groups.values()) {
      const text = g.map((x) => x.text).join('').replace(/\s+/g, ''), b = unionAll(g), z = Math.max(...g.map((x) => x.size));
      if (!text || [...text].length > 4 || /[\p{L}\p{N}]/u.test(text) || b.x1 - b.x0 > 2 * z || b.y1 - b.y0 > 2 * z) continue;
      const beside = spans.some((o) => o.turned === undefined && !!o.text.trim() && Math.min(o.y1, b.y1) - Math.max(o.y0, b.y0) >= 0.4 * Math.min(o.y1 - o.y0, b.y1 - b.y0)
        && Math.max(o.x0, b.x0) - Math.min(o.x1, b.x1) <= o.size);
      if (!beside) continue;
      // (its glyphs where their ink is: the box of a glyph turned 45° is half as wide again as the glyph — "steps", 0.3 pt into the
      // box, was set against the formula and drawn into its picture)
      for (const x of g) {
        const i = spans.indexOf(x), t = makeSpan(x.meta, x.chs.map((ch) => { const cx = (ch.x0 + ch.x1) / 2, cy = (ch.y0 + ch.y1) / 2, hw = 0.35 * (ch.x1 - ch.x0), hh = 0.35 * (ch.y1 - ch.y0); return { ...ch, x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh }; }));
        if (t && i >= 0) { t.rot = true; t.math = true; spans[i] = t; }
        else { x.turned = undefined; x.rot = true; x.math = true; }
      }
    }
  }
  // the face most of the page is set in is its text whatever its name (plain LaTeX sets its text in CMR)
  // — and the document's own text face, also where another face fills the page: a page of plots, their labels set in another
  // face, made CMR's caption "FIG. 15. Unpolarized quasi-TMDPDFs …" maths and drew it as a display (the owner's lattice paper)
  const bodyFam = [...byFam].sort((a, b) => b[1] - a[1])[0]?.[0], isBody = (f: string) => f === bodyFam || (!!docBody && f === docBody);
  for (const s of spans) { if (isBody(s.fam) && !s.rot) s.math = false; s.pic = (s.bad > 0 && (s.bad >= 0.3 * s.n || s.n <= 4)) || s.font || !!s.rot; }
  // a big operator of TeX's extension fonts set in a line hangs from its origin, which TeX raises by about 0.8 em to centre it
  // on the maths axis: its ink is under the origin and MuPDF's box above it. It takes the baseline of what stands right before
  // or after it (∮ of "(∮ dτ = 0)" stood on a line of its own, and its picture showed the line above's "(τ" — the owner's WGC
  // paper, p. 11); a wide accent's origin is on its letter's baseline
  // (not an accent standing on its letter: across a glyph whose baseline is its origin — the wide tilde of W_Q̃ went to the next
  // line's comma, the WGC paper p. 4; of what stands beside it, the baseline TeX raised it from, about 0.8 em under its origin)
  const meaningless = (o: Span) => o.bad > 0 && o.bad >= 0.5 * o.n;
  // (a big operator with a meaning hangs the same way — newtx's txexs gives its ∫ and ∑ their Unicode: the ∫ of "(so that
  // ∫_{𝕊²} dx̂ = 4π)" took the line above, and the rest of its formula was drawn as a display of its own, the glyphs of the line
  // written as text whitened in it — arXiv 2612.02936, pp. 2 and 25. Its box is the font's, three lines tall: it takes the box of
  // its ink, which hangs from the origin centred on the maths axis — a quarter of an em over the baseline it is set on)
  const BIG_OP = /^[\u222B-\u2233\u2A0B-\u2A1C\u2211\u220F\u2210\u22C0-\u22C3\u2A00-\u2A0A][\uFE00-\uFE0F]*$/u;
  for (const s of spans) {
    const op = !meaningless(s) && BIG_OP.test(s.text.trim());
    if ((!op && !meaningless(s)) || !EXT_FONT.test(s.meta.name.replace(/^[A-Z]{6}\+/, ''))) continue;
    if (!op && spans.some((o) => o !== s && !meaningless(o) && Math.min(o.x1, s.x1) - Math.max(o.x0, s.x0) > 0.3 * Math.min(o.x1 - o.x0, s.x1 - s.x0)
      && Math.abs(o.base - s.base) <= 0.3 * Math.max(o.size, s.size))) continue;
    const q = spans.filter((o) => o !== s && !meaningless(o) && o.size >= 0.8 * s.size && o.base - s.base >= 0.4 * s.size && o.base - s.base <= 1.3 * s.size
      && (Math.abs(o.x0 - s.x1) <= 0.6 * s.size || Math.abs(s.x0 - o.x1) <= 0.6 * s.size))
      .sort((a, b) => Math.abs(a.base - s.base - 0.8 * s.size) - Math.abs(b.base - s.base - 0.8 * s.size))[0];
    if (!q) continue;
    if (op) {
      s.bigop = true;
      // (where its ink could not be measured, its box from where TeX sets it)
      if (!s.chs.every((c) => c.ink)) {
        const top = s.base - 0.1 * s.size, bottom = s.base + Math.max(0.6 * s.size, 2 * (q.base - s.base - 0.25 * q.size));
        s.y0 = top; s.y1 = bottom;
        for (const c of s.chs) { c.y0 = top; c.y1 = bottom; }
      }
    }
    s.hung = s.base; s.base = q.base;
  }
  // TeX hangs a radical sign from the top of its bar: its origin, and the box MuPDF gives it, stand far above the line it is
  // set on. It takes the baseline of its radicand — what stands right after it — so that it joins that line, not the line
  // above (the √ of "/√2" stood between the line above's "cir-" and "cular", and "rad/√Hz" lost its √; to-do #42)
  const flags = (s: Span) => { if (isBody(s.fam) && !s.rot) s.math = false; s.pic = (s.bad > 0 && (s.bad >= 0.3 * s.n || s.n <= 4)) || s.font || !!s.rot; };
  let needRules = false;
  for (const s of [...spans]) {
    // (and, in the text setting, TeX's big radical — a glyph of its extension font without a meaning — with a bar from its right
    // end at its top: the text setting drew the sign alone and wrote what stands under its bar as text after it — "‖X‖_Θ :=
    // √(g_Θ(X, X))" read "‖X‖_Θ := √ g_Θ(X, X)", the radical's extent lost: the test paper maths-lm.pdf, as arXiv 2612.03851, p. 5)
    const big = !exprPics && s.text.trim() === '\uFFFD';
    if (!/^[√∛∜]$/u.test(s.text.trim()) && !big) continue;
    // (the big one has taken its line's baseline already, with the other glyphs of the extension font: its bar is at its origin)
    const top = big ? s.hung ?? s.base : s.base, q = spans.find((o) => o !== s && Math.abs(o.x0 - s.x1) <= 0.8 && (big ? Math.abs(o.base - s.base) <= 0.3 * s.size
      : o.base > s.base && o.base - s.base < 1.5 * s.size && o.y0 < s.y1 + 0.5 * s.size));
    if (!q) continue;
    // (the page is read again with its rules where it has one: a Unicode √ shows in a line's text, the big one does not)
    if (big && !hr) needRules = true;
    // its bar (a rule drawn from the sign's right end, level with its top) says how far the radicand goes: the spans are cut
    // where it ends, and a radicand of more than one symbol is written in brackets — √(Nη), not √Nη (to-do #42)
    const bar = hr?.find((r) => Math.abs(r.x0 - s.x1) <= 1.5 && Math.abs((r.y0 + r.y1) / 2 - top) <= 0.25 * s.size + 1 && r.x1 - r.x0 >= 0.25 * s.size);
    if (big && !bar) continue;
    s.base = q.base;
    if (!bar) continue;
    // what stands under the bar: a baseline below it, and not the line under it (a subscript a little lower, a superscript higher)
    const zone = (o: Span) => o !== s && o.base >= bar.y1 + 0.2 * s.size && o.base <= s.base + 0.5 * s.size;
    for (const o of [...spans]) {
      if (!zone(o) || o.x0 >= bar.x1 - 0.3 || o.x1 <= bar.x1 + 0.3) continue;
      const left = o.chs.filter((c) => (c.x0 + c.x1) / 2 < bar.x1), right = o.chs.filter((c) => (c.x0 + c.x1) / 2 >= bar.x1);
      const a2 = left.length ? makeSpan(o.meta, left) : null, b2 = right.length ? makeSpan(o.meta, right) : null;
      if (!a2 || !b2) continue;
      flags(a2); flags(b2);
      spans.splice(spans.indexOf(o), 1, a2, b2);
    }
    const under = spans.filter((o) => zone(o) && o.x0 >= s.x1 - 0.5 && o.x1 <= bar.x1 + 0.5).sort((p, r) => p.x0 - r.x0);
    if (!under.length) continue;
    s.bar = bar;
    for (const o of under) o.radicand = true;
    // (a sign drawn — the big radical — is drawn with its radicand: the picture shows how far the bar goes)
    if (big && s.pic) for (const o of under) o.pic = true;
    const t = under.map((o) => o.text).join('').replace(/\s+/g, '');
    const plain = [...t].length === 1 || /^\d+(?:[.,]\d+)?$/.test(t) || (/^\p{L}+$/u.test(t) && under.every((o) => !o.italic && !o.math)) || /^\(.*\)$/.test(t);
    // a letter or a digit set right after the bar is a factor of its own: √N·η is "√(N)η", never "√Nη"
    const next = spans.filter((o) => zone(o) && !under.includes(o) && o.x0 >= bar.x1 - 0.3).sort((p, r) => p.x0 - r.x0)[0];
    const tight = !!next && next.x0 - bar.x1 < 0.3 * s.size && /^[\p{L}\p{N}([{]/u.test(next.text);
    if (!plain || (tight && !/^\(.*\)$/.test(t))) { s.open = true; under[under.length - 1].close = true; }
  }

  // TeX's \notin (plain TeX's \c@ncel) draws the maths italic's "/" over the relation: that slash is the relation's negation
  // (U+0338, as \not's) — "f_0 ∉ ran(J)" was cut in two at it, the ∈ starting a new line (it stands left of the slash's start),
  // arXiv 2612.02838
  for (const s of spans) {
    if (s.text.trim() !== '/' || !s.math) continue;
    const rel = spans.find((o) => o !== s && NEGATED.test(o.text) && Math.abs(o.base - s.base) <= 0.3 * s.size && Math.min(o.x1, s.x1) - Math.max(o.x0, s.x0) > 0.5 * (s.x1 - s.x0));
    const c = s.chs.find((x) => x.c === '/');
    if (!rel || !c) continue;
    c.c = '\u0338'; s.text = s.text.replace('/', '\u0338'); s.n = 1;
  }
  const lines: Line[] = [], vertical: Line[] = [];
  // (how far a glyph of a maths font reaches down, for telling lines apart: MuPDF gives CMSY's glyphs the font's depth, nearly an
  // em — the "−" of a display's "− ∑ … + Θ_n" reached down over the "T(x)" under it and the two were read as one line, a
  // thesis, p. 253; a radical sign does hang down, and a glyph without a meaning is placed by rules of its own)
  const low = (s: Span) => (s.math && !s.bad && !/[√∛∜]/u.test(s.text) ? Math.max(s.y0, Math.min(s.y1, s.base + 0.4 * s.size)) : s.y1);
  const start = (s: Span): Acc => ({ spans: [s], ms: s.size, base: s.base, cy0: s.y0, cy1: low(s), x0: s.x0, x1: s.x1 });
  const grow = (a: Acc, s: Span) => {
    a.spans.push(s); a.x0 = Math.min(a.x0, s.x0); a.x1 = Math.max(a.x1, s.x1);
    if (s.size > a.ms) {
      a.ms = s.size; a.base = s.base; a.cy0 = Infinity; a.cy1 = -Infinity; // the main text: spans of at least 0.8 of the largest size
      for (const x of a.spans) if (x.size >= 0.8 * a.ms) { a.cy0 = Math.min(a.cy0, x.y0); a.cy1 = Math.max(a.cy1, low(x)); }
    } else if (s.size >= 0.8 * a.ms) { a.cy0 = Math.min(a.cy0, s.y0); a.cy1 = Math.max(a.cy1, low(s)); }
  };
  // the denominator of a stacked fraction whose numerator begins at span k: MuPDF gives it right after the numerator's glyphs,
  // under them, starting further left (its first span, or -1)
  const fracDen = (k: number) => {
    const s = spans[k];
    for (let j = k + 1; j < Math.min(spans.length, k + 8); j++) {
      const o = spans[j];
      if (o.size > 1.2 * s.size || o.turned !== undefined) break;
      if (o.x0 >= s.x0 - 0.1) continue;
      return o.base > s.base + 0.12 * s.size && o.x1 > s.x0 ? j : -1;
    }
    return -1;
  };
  const fits = (a: Acc, s: Span) => {
    // a span of a turned line goes only with the spans of its own MuPDF line, all of them (its baseline runs up the page): a
    // heatmap's 41 axis labels, each turned 90°, their boxes side by side, were joined into one line across the plot and drawn
    // as a formula under it (arXiv 2612.02276, p. 17)
    if (s.turned !== undefined || a.spans[0].turned !== undefined) return s.turned === a.spans[0].turned;
    // a line begun by the denominator of a fraction of the script size whose numerator stands on a line of its own above it
    // takes nothing of the sentence's size: the sentence's line goes on as a line of its own, and the fraction is a display between
    // its halves as every such fraction is — a radical's tall box in the denominator took the sentence's line after it into the
    // denominator's, "Let ℓ = 1/√2 (‖ψ‖² + ‖φ‖²), …, Choose θ ∈ R", and the numerator "1", a line of its own, was read after "R"
    // (arXiv 2610.22823, p. 33; the test paper maths-lm.pdf)
    if (a.den && s.size >= 0.85 * a.den) return false;
    const last = a.spans[a.spans.length - 1], small = s.size < 0.8 * a.ms;
    // not back to the left (a smaller mark may stand a little before the last one: a fraction's parts; a letter under the
    // accent or the wide symbol TeX set just before it — F̃'s tilde, x⃗'s arrow), and not more than 1.5 em to the right: wider
    // gaps are a column's gutter (two-column papers leave about 18 pt — equations side by side in both columns came as one
    // run of spans), a table's next cell or an equation's number
    const under = s.x0 < last.x1 && s.x1 > last.x0 && (last.pic || ACCENT_ONLY.test(last.text));
    // (a lowered mark stacked under a raised one starts where the raised one did, at the end of their letter: P^{−1/2}_{rx})
    const letter = small ? [...a.spans].reverse().find((x) => x.size >= 0.8 * a.ms) : undefined;
    const stackedMark = !!letter && s.x0 >= letter.x1 - 0.5 && s.x0 <= letter.x1 + 0.3 * a.ms;
    // (a fraction's denominator under its numerator — both of the line's small type, one over the other: Q(t₂)/Q(t₁) in an italic
    // sentence of arXiv 2612.01941 came after its numerator's ")" and was read as a new line)
    // (right under it, within an em and a half — not the next line of text under a line with a tall glyph, which makes the text
    // "small": "The value of AB" at 40 pt took the line under it into its own)
    // (small next to the line's own text — the largest size of a span of three characters and more —, not to a lone tall glyph:
    // IEEE's large initial letter, "T" of "TURN-TAKING is essential …", made the text of its lines small, and the next two lines of the
    // paragraph went into the first, "critical" and "role" run together, arXiv 2612.03513, p. 1)
    const ref = Math.max(0, ...a.spans.filter((x) => x.n >= 3).map((x) => x.size)) || a.ms;
    const underSmall = small && s.size < 0.8 * ref && a.spans.some((x) => x.size < 0.8 * ref && Math.min(x.x1, s.x1) - Math.max(x.x0, s.x0) >= 0.5 * Math.min(x.x1 - x.x0, s.x1 - s.x0)
      && (s.y0 + s.y1) / 2 > (x.y0 + x.y1) / 2 + 0.3 * s.size && (s.y0 + s.y1) / 2 - (x.y0 + x.y1) / 2 <= 1.4 * Math.max(s.size, x.size));
    // (a relation on the line's baseline under the small mark set just before it — TeX's \stackrel{d}{=}, "N₁(t₂) − N₁(t₁) =ᵈ I_B",
    // cut its line in two at the "=", arXiv 2612.01941, p. 4)
    const underMark = !small && last.size < 0.8 * a.ms && Math.abs(s.base - a.base) <= 0.3 * a.ms && last.base < a.base - 0.3 * a.ms
      && Math.min(s.x1, last.x1) - Math.max(s.x0, last.x0) > 0.3 * Math.min(s.x1 - s.x0, last.x1 - last.x0);
    // (a reference's label set apart from its entry may stand up to 3 em before it — ACM's "[1]" in a column of its own)
    const far = s.x0 - a.x1 > 1.5 * Math.max(s.size, a.ms)
      && !(a.spans.length <= 5 && LABEL_ONLY.test(a.spans.map((x) => x.text).join('').trim()) && s.x0 - a.x1 <= 3 * Math.max(s.size, a.ms) && Math.abs(s.base - a.base) <= 0.3 * Math.max(s.size, a.ms));
    if ((s.x0 < last.x0 - (small ? 1.5 * s.size : 0.5) && !under && !stackedMark && !underSmall && !underMark) || far) return false;
    // on the line's baseline: one line, whatever its box (TeX's extension font gives a glyph a box far below the line it stands
    // on — the line was cut in three at F̃'s tilde, to-do #42)
    if (!small && Math.abs(s.base - a.base) <= 0.3 * Math.max(s.size, a.ms)) return true;
    if (!small) {
      const ov = Math.min(a.cy1, low(s)) - Math.max(a.cy0, s.y0);
      // never a glyph standing over the line's letters (not an accent, a picture or the same text printed again for bold): the
      // √ of "/√2", its box in the line above, stood between that line's "cir-" and "cular" (to-do #42)
      if (!s.pic && !ACCENT_ONLY.test(s.text) && a.spans.some((x) => !x.pic && !ACCENT_ONLY.test(x.text) && Math.min(x.x1, s.x1) - Math.max(x.x0, s.x0) > 0.5 * (s.x1 - s.x0) && !(x.text.trim() === s.text.trim() && Math.abs(x.x0 - s.x0) < 0.25 * s.size))) return false;
      return ov > 0.6 * Math.min(a.cy1 - a.cy0, low(s) - s.y0);
    }
    // (a smaller span on the line's own baseline is no raised or lowered mark: small capitals after a word's room — "4.3 TRENTo
    // thickness functions" of a thesis's contents, "TRENT" a size smaller 1.1 em after its number, was a line of its own, and the
    // numbers 4.3 and 4.4 were read before their entries, "4.34.4TRENTo": the owner's thesis, p. 14)
    if (Math.abs(s.base - a.base) <= 0.05 * a.ms) return true;
    // (not one under the line's text band, two ems and more before its end: a word processor wraps a citation "¹⁻³" to the next
    // line's start, raised there — the line above was one span from the margin, and the citation, under its start, was its lowered
    // mark after "measurements.": arXiv 2612.02191, p. 1)
    if (s.x1 < a.x1 - 2 * a.ms && Math.min(s.y1, a.cy1) - Math.max(s.y0, a.cy0) < 0.25 * (s.y1 - s.y0) && !under && !stackedMark && !underSmall) return false;
    // a smaller span close beside the line, at most ¾ em above or below its text: a raised / lowered mark
    return s.y0 >= a.cy0 - 0.75 * a.ms && s.y1 <= a.cy1 + 0.75 * a.ms && s.x0 - a.x1 <= 0.8 * a.ms;
  };
  // a glyph without a Unicode meaning (a wide accent or a big bracket of TeX's extension font: MuPDF's box for it is not its ink)
  const hangs = (s: Span) => s.bad > 0 && s.bad >= 0.5 * s.n;
  // (picture mode: the line closed last, when it ends in a formula that goes on — the next line's start may be its)
  let openAbove: { x0: number; x1: number; base: number; size: number } | null = null;
  const close = (a: Acc) => {
    const ss = a.spans;
    // the line's size: the largest that holds a quarter of its characters at least (its many small sub- and superscripts
    // do not make a line of maths a small line), and the baseline of the longest span of that size
    // (glyphs without a meaning do not vote: the wide accents of TeX's extension font, set at 10 pt over the 9-pt letters of a
    // caption, stand on a baseline of their own — they made the caption's letters "raised" and the line's box reach into the
    // next line, the owner's WGC paper p. 8)
    const voters = ss.some((s) => !hangs(s)) ? ss.filter((s) => !hangs(s)) : ss;
    const bySize = new Map<number, number>(); for (const s of voters) bySize.set(s.size, (bySize.get(s.size) || 0) + s.n);
    const all = voters.reduce((k, s) => k + s.n, 0);
    let size = voters[0].size, most = -1; for (const [z, k] of bySize) if (k > most || (k === most && z > size)) { most = k; size = z; }
    // (or the largest size on one baseline with every smaller span raised or lowered off it: a formula's line of scripts,
    // "S^{1/2}_{θ,shot} =" — two glyphs of eleven at the text's size, to-do #42)
    for (const [z, k] of [...bySize].sort((p, q) => q[0] - p[0])) {
      if (k >= 0.25 * all) { size = z; break; }
      const big = voters.filter((x) => Math.abs(x.size - z) <= 0.5), b0 = big[0].base;
      // (one glyph will do when it is a maths letter — w_laser, D_max —, never a drop cap in the text's face)
      // (a smaller span off the baseline of the large glyph it follows: the i of w_i stands 0.15 em under its w, and the ∑ of
      // Symbol before them a little lower than the w — a thesis's denominator "∑_{i=1}^{N_ev} w_i", read at the size of its N)
      const offOwn = (x: Span) => { const b = [...big].filter((y) => y.x0 <= x.x0 + 0.5).sort((p, q) => q.x0 - p.x0)[0] ?? big[0]; return Math.abs(x.base - b.base) > 0.12 * z; };
      if ((k >= 2 || big.every((x) => x.math)) && big.every((x) => Math.abs(x.base - b0) <= 0.12 * z) && voters.every((x) => x.size > z - 0.5 || offOwn(x))) { size = z; break; }
    }
    const mains = voters.filter((s) => Math.abs(s.size - size) <= 0.5);
    let base = mains[0].base, bn = -1; for (const s of mains) if (s.n > bn) { bn = s.n; base = s.base; }
    // (the text's band: from glyphs whose boxes stand on the baseline, as a letter's does — not a radical sign, which hangs
    // from its bar in the line above, nor one much taller than the text: a formula in the line drawn to that band took in
    // the line above's words, "to" over a fraction ½, to-do #42)
    const band = mains.filter((s) => !s.bigop && s.y1 - s.y0 <= 1.4 * size && s.y0 < base && s.y1 > base - 0.05 * size), bs = band.length ? band : mains;
    const cy0 = Math.min(...bs.map((s) => s.y0)), cy1 = Math.max(...bs.map((s) => s.y1));
    // a raised / lowered mark: smaller, and off the baseline — by its origin, or by its box (a rise MuPDF's origin does not show)
    const mid = (cy0 + cy1) / 2;
    for (const [k, s] of ss.entries()) {
      let off = Math.abs(s.base - base) > 0.12 * size ? s.base - base : Math.abs((s.y0 + s.y1) / 2 - mid) > 0.2 * size ? (s.y0 + s.y1) / 2 - mid : 0;
      // a span of TeX's script size (0.7 of the text) set against the glyph before it is raised or lowered by however little
      // it is moved: a caption's g_aγγ is 1 pt lower (it was written "gaγγ", to-do #42)
      const prev = ss[k - 1];
      if (!off && s.size <= 0.75 * size && prev && !/^\s/.test(s.text) && s.x0 - prev.x1 < 0.15 * size && Math.abs(s.base - base) >= 0.05 * size) off = s.base - base;
      // (not a letter of a name set like a logo: the size of the letters right before and after it, set against both and dropped by
      // a fraction of an em — "T_RENTo" of the owner's thesis, its R 0.23 em under "T" and "ENT" in the same small capitals, was
      // written T<sub>R</sub>ENTo; TeX's own logo drops its E so)
      const nx = ss[k + 1], same = (o: Span) => Math.abs(o.size - s.size) <= 0.03 * s.size;
      const logo = !!prev && !!nx && same(prev) && same(nx) && /\p{L}$/u.test(prev.text) && /^\p{L}/u.test(nx.text) && /^\p{L}+$/u.test(s.text.trim())
        && s.x0 - prev.x1 < 0.1 * s.size && nx.x0 - s.x1 < 0.1 * s.size && Math.abs(nx.base - prev.base) <= 0.05 * s.size && Math.abs(s.base - prev.base) <= 0.35 * s.size;
      s.script = !logo && s.size <= 0.85 * size && off ? (off < 0 ? 1 : -1) : 0;
      // a mark of a mark: smaller than the raised or lowered mark right before it, and off its baseline — e^{−βL_{path}}
      // (written inside it: "path" was raised with "−βL", to-do #42)
      const p2 = ss[k - 1];
      if (s.script && p2?.script && s.size <= 0.85 * p2.size && s.x0 - p2.x1 < 0.3 * size) {
        const d2 = s.base - p2.base;
        if (Math.abs(d2) > 0.12 * p2.size) { s.nest = d2 > 0 ? -1 : 1; s.script = p2.script; }
      } else if (s.script && p2?.nest && p2.script === s.script && Math.abs(s.size - p2.size) <= 0.5 && Math.abs(s.base - p2.base) <= 0.12 * p2.size && s.x0 - p2.x1 < 0.3 * size) s.nest = p2.nest;
    }
    // a glyph of a maths font that a reader's font may not carry (outside WGL4: ≃, ⟶, ϵ, x⃗'s arrow) is drawn, as is an accent
    // that makes no such single letter with the letter it stands over (F̃, k̂, L̄): the owner's integrity rule — on a Kindle the
    // text could show a blank where the PDF has the sign (to-do #42; MuPDF's own fonts showed "x  −x" for "x⃗ ⟶ −x⃗")
    for (const s of ss) {
      if (s.pic) continue;
      const unsafe = MATH_FONT.test(s.meta.name.replace(/^[A-Z]{6}\+/, '')) && [...s.text].some((c) => !safeChar(c));
      if (!ACCENT_ONLY.test(s.text)) { if (unsafe) s.pic = true; continue; }
      // (accents stacked over one letter — a hat over a bar, ˆ¯π of a thesis set with mathptmx — each its combining mark)
      const a = s.text.trim(), comb = [...a].every((c) => ACCENT_BEFORE[c] || /\p{M}/u.test(c)) ? [...a].map((c) => ACCENT_BEFORE[c] ?? c).join('') : '';
      // a mark of a maths font is judged with the glyph it stands on. TeX's \neq is CMSY's slash (U+0338, of no width) set before
      // "=" and drawn over it: together "≠", which a reader's font has — drawn apart, the slash was a picture of nothing and the
      // text said "α = β" (to-do #42); a slash that makes no such sign (≢, ∉) is drawn with its relation
      let letter: string | undefined, under: Span | undefined;
      if (a === '\u0338') {
        under = ss.find((o) => o !== s && (o.x0 >= s.x0 - 0.1 * size || Math.min(o.x1, s.x1) - Math.max(o.x0, s.x0) > 0.5 * (s.x1 - s.x0)) && o.x0 - s.x1 <= 0.6 * size && NEGATED.test(o.text));
        letter = under ? NEGATED.exec(under.text)?.[1] : undefined;
      } else {
        // (the glyph it stands over: under its middle, or the one it overlaps most — TeX moves an accent over an italic letter to
        // the right by the letter's slant, and its middle stood past the narrow f of a thesis set with mathptmx: "f̃" was
        // written with U+0303, which a reader's font may not place)
        const mid = (s.x0 + s.x1) / 2, ov = (c: SpanCh) => Math.min(c.x1, s.x1) - Math.max(c.x0, s.x0);
        const under2 = ss.filter((o) => o !== s && !ACCENT_ONLY.test(o.text)).flatMap((o) => o.chs.filter((c) => !!c.c.trim()).map((c) => ({ c, o })));
        const hit = under2.find(({ c }) => c.x0 <= mid && c.x1 >= mid) ?? under2.filter(({ c }) => ov(c) > 0.3 * Math.min(c.x1 - c.x0, s.x1 - s.x0)).sort((p2, q2) => ov(q2.c) - ov(p2.c))[0];
        letter = hit?.c.c;
        // (a letter alone of an italic or a maths font under an accent is a symbol — $\tilde f$ of a thesis set with mathptmx,
        // where no glyph of a maths font says so: picture mode draws it on a line of its own, as every formula)
        if (hit && hit.o.text.trim().length === 1 && (hit.o.italic || hit.o.math)) under = hit.o;
      }
      if (comb && letter) {
        const made = (letter + comb).normalize('NFC');
        if ([...made].length > 1 || !safeChar(made)) { s.pic = true; if (under) { under.pic = true; if (a !== '\u0338') s.acc = under.acc = true; } }
      } else if (unsafe) s.pic = true;
    }
    // marks the text cannot write as printed are drawn (the text writes a mark and a mark of it, in MuPDF's order): a run of marks
    // of one side holding a third level — "C^{θ^k_weak}_d" in a subscript, k and weak over and under θ, itself C's mark — or a mark
    // MuPDF gives after a later one, back under or over a glyph before it (the d of C, given after "weak"): written so they read
    // "C^{θk} weak d" (arXiv 2612.02005, p. 9, the test paper maths-lm.pdf); the whole run is drawn, and what it stands on with it
    if (!exprPics) for (let i = 0; i < ss.length; i++) {
      const s = ss[i];
      if (!s.script) continue;
      let b = i, reach = s.x1;
      while (b + 1 < ss.length && ss[b + 1].script === s.script && ss[b + 1].x0 - reach < 0.3 * size) reach = Math.max(reach, ss[++b].x1);
      // (the marks' level from the first that is no accent: a hat over a raised letter stands higher — "e^{−i Ĥt}" of the thesis)
      const run = ss.slice(i, b + 1), b0 = (run.find((q) => !ACCENT_ONLY.test(q.text)) ?? s).base, nestAt: Record<number, number | undefined> = {};
      let deep = false;
      for (const [j, q] of run.entries()) {
        const p = run[j - 1];
        if (p && !ACCENT_ONLY.test(p.text) && !ACCENT_ONLY.test(q.text) && q.x0 < p.x0 - 0.1 * size) deep = true;
        if (Math.abs(q.base - b0) <= 0.12 * q.size) { nestAt[1] = nestAt[-1] = undefined; continue; }
        if (!q.nest) { if (!ACCENT_ONLY.test(q.text)) deep = true; continue; }
        const at = nestAt[q.nest];
        if (at !== undefined && Math.abs(q.base - at) > 0.12 * q.size) deep = true;
        else nestAt[q.nest] = q.base;
      }
      if (deep) for (const q of run) q.pic = true;
      // (and limits under or over a word — "argmin_{X∈K_B(Θ)}" with \limits in a sentence: its run of marks starts well inside the
      // word before it. Written as a mark after the word, its picture took the word's letters in too, drawn twice: the word is
      // drawn with them, cut from the words before it in its span — the test paper maths-lm.pdf, as arXiv 2612.03851, p. 5)
      const prev = ss[i - 1];
      // (the word over the middle of the limits — TeX centres them on it — and one that takes limits: \lim, \max, \sup, \det,
      // argmin …; not a word of the line over a mark of the next line that joined this one — the affiliation mark "²" of the line
      // under "School of Physics and Astronomy, …" was taken for a limit of "School", and the line drawn: the owner's lattice paper,
      // p. 1)
      const mid = (s.x0 + reach) / 2, chs = prev?.chs || [], k0 = chs.findLastIndex((c) => !c.c.trim() && c.x1 <= mid) + 1;
      const k1 = chs.findIndex((c, k) => k >= k0 && !c.c.trim()), opName = chs.slice(k0, k1 < 0 ? chs.length : k1).map((c) => c.c).join('');
      if (prev && !prev.script && !ACCENT_ONLY.test(s.text) && s.x0 < prev.x1 - 0.3 * size && s.x0 >= prev.x0 - 0.1 * size && LIMIT_OP.test(opName)) {
        let word = prev;
        if (k0 > 0 && k0 < chs.length) {
          const a2 = makeSpan(prev.meta, chs.slice(0, k0)), b2 = makeSpan(prev.meta, chs.slice(k0));
          if (a2 && b2) {
            for (const sp of [a2, b2]) Object.assign(sp, { math: prev.math, script: prev.script, nest: prev.nest, pic: prev.pic, font: prev.font });
            ss.splice(i - 1, 1, a2, b2); word = b2; i++; b++;
          }
        }
        word.pic = true;
        for (const q of ss.slice(i, b + 1)) q.pic = true;
      }
      i = b;
    }
    // a raised or lowered mark drawn so takes its letter (R_⊕, e^∗, B_∥: the letter as text and its mark as a picture split them)
    // — a letter of a formula: a maths font's, or a short piece of the text; not a word of the document's own upright text face
    // (an author's name "Zucchelli^{a,∗}" of a paper set in STIX, whose STIXGeneral is a maths font by its name, was drawn as a
    // formula with its marks — arXiv 2611.41624, p. 1)
    const letterOf = (p0: Span) => p0.math || (p0.n <= 3 && !(isBody(p0.fam) && !p0.italic && /\p{L}{2}/u.test(p0.text) && !FN_NAME.test(p0.text.trim())));
    for (let i = 1; i < ss.length; i++) {
      if (!ss[i].pic || !ss[i].script) continue;
      let k = i - 1;
      while (k > 0 && ss[k].script && ss[k + 1].x0 - ss[k].x1 < 0.3 * size) k--;
      const p0 = ss[k];
      if (!p0.script && !p0.pic && ss[k + 1].x0 - p0.x1 < 0.3 * size && letterOf(p0)) for (let j = k; j < i; j++) ss[j].pic = true;
    }
    // a picture standing over a letter (a wide accent of TeX's extension font that has no Unicode meaning, F̃'s tilde) is drawn
    // with that letter and its marks: the accent alone, drawn apart from its letter, would say nothing (to-do #42)
    for (let i = 0; i < ss.length; i++) {
      if (!ss[i].pic) continue;
      for (let k = i + 1; k < ss.length && !ss[k].pic; k++) {
        const q = ss[k], p0 = ss[i];
        if (q.n <= 3 && q.x0 < p0.x1 - 0.2 && q.x1 > p0.x0 + 0.2) { q.pic = true; continue; }
        if (q.script && ss[k - 1].pic && q.x0 - ss[k - 1].x1 < 0.3 * size) { q.pic = true; continue; }
        break;
      }
    }
    // … and a lowered or raised mark made a picture so (a subscript under a wide accent, Q̃ of W_Q̃) takes its letter too, past
    // the accent set before it: "W" as text and Q̃ drawn apart split them (the owner's WGC paper)
    for (let i = 1; i < ss.length; i++) {
      if (!ss[i].pic || !ss[i].script) continue;
      let k = i - 1;
      // (past an accent only: a glyph without a meaning over the letter after it — not a bracket beside it, the ")" of
      // "(det D_f)^*", whose * is the bracket's)
      const across = (p: Span, q: Span) => Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0) > 0.3 * Math.min(p.x1 - p.x0, q.x1 - q.x0);
      while (k > 0 && (ss[k].script || (ss[k].pic && ss[k].bad >= 0.5 * ss[k].n && across(ss[k], ss[k + 1]))) && ss[k + 1].x0 - ss[k].x1 < 0.3 * size) k--;
      const p0 = ss[k];
      if (k < i - 1 && !p0.script && !p0.pic && ss[k + 1].x0 - p0.x1 < 0.3 * size && letterOf(p0)) for (let j = k; j < i; j++) ss[j].pic = true;
    }
    // what stands between two pictures and belongs to their formula (a bracket, a digit, a mark, a maths letter) is
    // drawn with them; and a raised / lowered mark right after a picture is its own (an exponent)
    for (let i = 1; i < ss.length - 1; i++) if (!ss[i].pic && ss[i - 1].pic && ss[i + 1].pic && (ss[i].math || ss[i].script || /^[\s\d()[\]{}=+\-−×·.,;:'′^_|/<>]{0,3}$/.test(ss[i].text))) ss[i].pic = true;
    for (let i = 1; i < ss.length; i++) if (!ss[i].pic && ss[i].script && ss[i - 1].pic && ss[i].x0 - ss[i - 1].x1 < 0.3 * size) ss[i].pic = true;
    // the line's runs: text, raised and lowered marks, pictures (a span drawn as a picture: one without a Unicode meaning, and in
    // picture mode an expression's)
    const buildRuns = (ss: Span[]): Run[] => {
      const runs: Run[] = [];
      // (a line of a right-to-left script: its pieces right to left, the room between two of them measured that way)
      const rtl = rtlText(ss.map((x) => x.text).join(''));
      // (a piece of a right-to-left script begins where its first letter stands — a glyph of no width is at its place; a piece
      // of another script at its right end)
      const startX = (s: Span) => { const c = rtlText(s.text) ? s.chs.find((x) => !!x.c.trim() && !RTL_MARK.test(x.c)) : undefined; return c ? c.x0 : s.x1; };
      if (rtl) ss = [...ss].sort((p, q) => startX(q) - startX(p));
      // (before a piece of a font whose glyphs have no width: a word's room where the PDF has a space between it and the piece before)
      const ownGap = (s: Span) => (ownSpaces.some((o) => o.font === s.meta.name && Math.abs(o.oy - s.base) < 0.3 * s.size && o.x0 >= startX(s) - 0.5 && o.x1 <= prevX0 + 0.5) ? Infinity : 0);
      let prevX1 = -Infinity, prevX0 = Infinity, prevS: Span | undefined;
      // where a span's glyphs begin to show: a mark of no width TeX sets before the glyph it stands on (the arrow of ∇⃗, right
      // after the comma before it) is where that glyph is; an accent standing over the next span's letter begins with that letter
      // (F̃'s tilde stands right of its F). The room before a formula, and inside its description, is measured from there
      // ("gauge,∇⃗·A⃗" lost its space; "−F̃" was described "− F̃"; to-do #42)
      const shows = (k: number, list: Span[]) => {
        const s2 = list[k], n = list[k + 1];
        if (ACCENT_ONLY.test(s2.text)) {
          if (!n || n.x0 > s2.x1 + 0.6 * size || n.x1 < s2.x0 - 0.6 * size) return s2.x0;
          return s2.x1 - s2.x0 < 0.05 * size ? n.x0 : Math.min(s2.x0, n.x0);
        }
        const c = s2.chs.find((x) => x.c.trim() && !(/^\p{M}$/u.test(x.c) && x.x1 - x.x0 < 0.05 * size));
        return c ? c.x0 : s2.x0;
      };
      // (two spans whose letters touch: a word that runs from one into the other is no word of the text — "N" + "life" of a
      // subscript set at its letter's size, TeX's smallest)
      const glued = (a2: Span | undefined, b2: Span | undefined) => !!a2 && !!b2 && /\p{L}$/u.test(a2.text) && /^\p{L}/u.test(b2.text) && b2.x0 - a2.x1 < 0.15 * size;
      for (const [k, s] of ss.entries()) {
        const r = runs[runs.length - 1];
        if (s.pic || s.expr) {
          // (two pieces of one expression stay one picture however far a justified line stretched the room between them: the
          // thick space round a relation, 0.68 em in "D_T ≃" of the maths paper — as wide as the marking allows, an em)
          if (r && 'pic' in r && (rtl ? r.pic.x0 - s.x1 : s.x0 - r.pic.x1) < (s.expr && r.expr ? 1.0 : 0.6) * size) { r.pic = union(r.pic, s); r.parts?.push(s); if (s.expr) r.expr = true; }
          else {
            // a formula is a word of its own — where the PDF leaves room before it (F_µν F̃^µν is a product: none); the space a
            // run of its own, not inside a raised mark or the italics
            if (r && !('pic' in r) && !/[\s([{‘“'"/]$/.test(r.t) && (rtl ? (s.own ? ownGap(s) : prevX0 - s.x1) : shows(k, ss) - prevX1) > 0.15 * size) runs.push({ t: ' ' });
            runs.push({ pic: box(s), parts: [s], ...(s.expr ? { expr: true } : {}) });
          }
        } else {
          let t = s.text;
          if (s.open) t = t.replace(/\s+$/, '') + '(';
          if (r) {
            const gap = rtl ? (s.own ? ownGap(s) : prevX0 - s.x1) : s.x0 - prevX1;
            if ('pic' in r) { if (!/^[\s.,;:!?)\]}’”'"%]/.test(t) && gap > 0.15 * s.size) t = ' ' + t; }
            // a space where the PDF leaves a gap and gives none — but none before a raised or lowered mark, nor before an accent
            // TeX set over the letter after it (it moves onto that letter: "−F̃", not "− F̃")
            // (nor after an accent standing over this span's first letter: "iê", not "iˆ e")
            else if (!/\s$/.test(r.t) && !/^\s/.test(t) && gap > 0.15 * s.size && !(s.script && gap < 0.35 * size) && !ACCENT_ONLY.test(t)
              && !(prevS && ACCENT_ONLY.test(prevS.text) && prevS.x0 < s.x1 && prevS.x1 > s.x0)) t = ' ' + t;
            if (ACCENT_ONLY.test(t)) {
              t = t.trim();
              // (in a raised or lowered mark the space stays inside it, after the mark's piece before: "e^{−i Ĥt}" of the thesis, p. 51 —
              // a mark's own text keeps no space at its ends)
              if (s.spaced && ('pic' in r || !/\s$/.test(r.t))) { if (!s.script) t = ' ' + t; else if (!('pic' in r) && (r.sup ? 1 : r.sub ? -1 : 0) === s.script) r.t += ' '; }
            }
          }
          const f = { sup: s.script === 1, sub: s.script === -1, in: s.nest === 1 ? 'sup' as const : s.nest === -1 ? 'sub' as const : undefined, b: s.bold, i: s.italic };
          if (s.script) t = t.trim();                                    // a mark keeps no space of its own inside <sup>
          if (s.close && !s.script) t = t.replace(/\s+$/, '') + ')';
          // (its first and last glyph: a sign set against a formula may be drawn in the formula's picture — see inline())
          const vis = s.chs.filter((x) => x.c.trim()), gOf = (x: Ch | undefined): Glyph | undefined => (x ? { c: x.c, box: { x0: x.x0, y0: x.y0, x1: x.x1, y1: x.y1 } } : undefined);
          const fc = gOf(vis[0]), lc = gOf(vis[vis.length - 1]);
          const tw = s.math || s.script ? 0 : textWordsIn(s.text, glued(ss[k - 1], s), glued(s, ss[k + 1]));
          const low = f.sub || f.in === 'sub' ? s.base + 0.3 * s.size : undefined;
          if (r && !('pic' in r) && !!r.sup === f.sup && !!r.sub === f.sub && r.in === f.in && !!r.b === f.b && !!r.i === f.i && r.href === s.href) { r.t += t; r.box = r.box ? union(r.box, s) : box(s); if (lc) r.lc = lc; if (!r.fc) r.fc = fc; if (tw) r.tw = (r.tw || 0) + tw; if (low !== undefined) r.low = Math.max(r.low ?? low, low); }
          else {
            runs.push({ t, ...(f.sup ? { sup: true } : {}), ...(f.sub ? { sub: true } : {}), ...(f.in ? { in: f.in } : {}), ...(f.b ? { b: true } : {}), ...(f.i ? { i: true } : {}), box: box(s), ...(fc ? { fc, lc } : {}), ...(tw ? { tw } : {}), ...(low !== undefined ? { low } : {}), ...(s.href ? { href: s.href } : {}) });
          }
          if (s.close && s.script) runs.push({ t: ')' });                 // after a lowered mark, not inside it: √(P_rx)
        }
        if (!ACCENT_ONLY.test(s.text)) { prevX1 = Math.max(prevX1, s.x1); prevX0 = Math.min(prevX0, s.x0); }   // an accent stands over the next letter: no gap from it
        prevS = s;
      }
      // (the room TeX leaves round a relation or an operator between two pieces, as inside one: "∇⃗ · A⃗", not "∇⃗ ·A⃗")
      for (const r of runs) if ('pic' in r && r.parts) {
        const ps = r.parts, opens: number[] = [];
        r.alt = texish(ps.flatMap((q, j): Array<[number, string]> => {
          const p = ps[j - 1];
          // (and round a function's name, as TeX writes it — "m_T cosh y", not "m_Tcoshy": a document set with mathptmx leaves less
          // room there than a word space, so MuPDF gives no space)
          const fnRoom = !!p && !/\s$/.test(p.text) && !/^\s/.test(q.text) && ((FN_NAME.test(q.text.trim()) && !/[([{⟨]$/u.test(p.text.trim()))
            || (FN_NAME.test(p.text.trim()) && !q.script && !/^[([{⟨]/u.test(q.text.trim()))
            || (/[,;]$/.test(p.text.trim()) && !q.script && shows(j, ps) - p.x1 > 0.08 * size));
          const room = fnRoom || (!!p && p.script === q.script && !ACCENT_ONLY.test(p.text) && !/\s$/.test(p.text) && !/^\s/.test(q.text) && shows(j, ps) - p.x1 > 0.2 * size
            && (/[\p{Sm}·]$/u.test(p.text.trim()) || /^[\p{Sm}·]/u.test(q.text.trim())));
          // (a radicand of more than one symbol in brackets, as the text writes it: √(λL/π) — the closing one on the radical's
          // level, not inside a lowered mark that ends the radicand: √(P_{rx}), not √(P_{rx)})
          // (TeX's big radical has no meaning of its own: its bar makes it "√")
          const qt = (room ? ' ' : '') + (q.open ? (q.bar && q.text.trim() === '\uFFFD' ? '√' : q.text.replace(/\s+$/, '')) + '(' : q.text);
          if (q.open) opens.push(q.script);
          if (!q.close) return [[q.script, qt]];
          const lv = opens.pop() ?? q.script;
          return lv === q.script ? [[q.script, qt + ')']] : [[q.script, qt], [lv, ')']];
        })).replace(/\u0338(\s*)([=<>∈∋≡∼≃≈⊂⊃⊆⊇∃])/g, '$1$2\u0338').normalize('NFC');
        // the box of its glyphs that have a meaning (MuPDF's box of a glyph of TeX's extension font is not where its ink is), a
        // glyph on the line's baseline down to where letters reach (MuPDF gives a glyph of CMSY the font's depth, nearly an em:
        // "∆x_x ≤ 0.2" reached into the next line and took in its "∆x" — a thesis, p. 157)
        const solid = ps.filter((x) => !(x.bad > 0 && x.bad >= 0.5 * x.n)).map((x) => ({ ...box(x), y1: x.script ? x.y1 : Math.max(Math.min(x.y1, x.base + 0.35 * x.size), x.y0) }));
        if (solid.length) r.solid = solid.slice(1).reduce<Box>((u, x) => union(u, x), solid[0]);
        // (where its glyphs stand: a picture of the line above or below must not take them in)
        r.glyphs = ps.map((x) => ({ x0: x.x0, y0: x.y0, x1: x.x1, y1: x.y1, script: x.script, t: x.text, ...(x.script === -1 ? { low: x.base + 0.3 * x.size } : {}) }));
        delete r.parts;
      }
      // white space at the ends of the line and runs of it inside; a slash over a sign two spans brought together
      for (const r of runs) if (!('pic' in r)) r.t = r.t.replace(/([¨´ˆ˜¯˘˙˚ˇ˝])(\p{L})/gu, (_m, a: string, c: string) => c + ACCENT_BEFORE[a]).replace(/\s+/g, ' ').replace(/\u0338(\s*)([=<>∈∋≡∼≃≈⊂⊃⊆⊇∃])/g, '$1$2\u0338').normalize('NFC');
      const first = runs[0], last = runs[runs.length - 1];
      if (first && !('pic' in first)) first.t = first.t.replace(/^\s+/, '');
      if (last && !('pic' in last)) last.t = last.t.replace(/\s+$/, '');
      const keep = runs.filter((r) => 'pic' in r || r.t);
      // a slash drawn over a relation sign that MuPDF put at the end of the span before it (an italic "a", a superscript):
      // onto the sign (a ≠ 0, b² ≠ 0, N) ≠ ∅)
      for (let k = 0; k < keep.length - 1; k++) {
        const r = keep[k], q = keep[k + 1];
        if ('pic' in r || 'pic' in q) continue;
        const m = /\u0338(\s*)$/.exec(r.t);
        if (m && /^\s*[=<>∈∋≡∼≃≈⊂⊃⊆⊇∃]/.test(q.t)) { r.t = r.t.slice(0, m.index) + m[1]; q.t = q.t.replace(/^(\s*)([=<>∈∋≡∼≃≈⊂⊃⊆⊇∃])/, '$1$2\u0338').normalize('NFC'); }
      }
      // an accent TeX set before its letter in a run of another style (an upright dot over an italic q): onto the letter
      for (let k = 0; k < keep.length - 1; k++) {
        const r = keep[k], q = keep[k + 1];
        if ('pic' in r || 'pic' in q) continue;
        const m = /([¨´ˆ˜¯˘˙˚ˇ˝])$/.exec(r.t);
        if (m && /^\p{L}/u.test(q.t)) { r.t = r.t.slice(0, m.index); q.t = (q.t.replace(/^(\p{L})/u, (c: string) => c + ACCENT_BEFORE[m[1]])).normalize('NFC'); }
      }
      for (let k = keep.length - 1; k >= 0; k--) { const r = keep[k]; if (!('pic' in r) && !r.t) keep.splice(k, 1); }
      return keep;
    };
    const keep = buildRuns(ss);
    const text = keep.map((r) => ('pic' in r ? '\uFFFC' : r.t)).join('');
    if (!text.trim() || a.x1 < 0 || a.x0 > W || Math.max(...ss.map((s) => s.y1)) < 0 || Math.min(...ss.map((s) => s.y0)) > H) return; // nothing, or off the page
    const n = ss.reduce((k, s) => k + s.n, 0);
    const sorted = [...ss].sort((p, q) => p.x0 - q.x0), frags: Array<[number, number]> = [];
    for (const s of sorted) { const f = frags[frags.length - 1]; if (f && s.x0 - f[1] <= 1.2 * size) f[1] = Math.max(f[1], s.x1); else frags.push([s.x0, s.x1]); }
    const l: Line = {
      x0: Math.max(0, a.x0), y0: Math.max(0, Math.min(...ss.map((s) => s.y0))), x1: Math.min(W, a.x1), y1: Math.min(H, Math.max(...ss.map((s) => s.y1))),
      size, bold: ss.reduce((k, s) => k + (s.bold ? s.n : 0), 0) >= 0.85 * n, italic: ss.reduce((k, s) => k + (s.italic ? s.n : 0), 0) >= 0.85 * n,
      text, runs: keep, base, cy0, cy1, chars: n, bad: ss.reduce((k, s) => k + s.bad, 0), math: ss.reduce((k, s) => k + (s.math || s.pic ? s.n : 0), 0), frags,
      ...(ss.some((x) => x.bar) ? { rad: ss.filter((x) => x.bar).map((x) => x.bar as Box) } : {}),
    };
    { const so = ss.filter((x) => !hangs(x)); if (so.length && so.length < ss.length) { l.sy0 = Math.max(0, Math.min(...so.map((x) => x.y0))); l.sy1 = Math.min(H, Math.max(...so.map((x) => x.y1))); } }
    // picture mode: the line as text mode reads it (its layout decides displays, tables and paragraphs), and beside it the runs
    // with every expression a picture, used when the line is set as text (an expression's pictures counted as maths made a
    // paragraph's line a display: "For ψ = e^{−iωt}R(x)(cos θ, sin θ) the current has …" of the Thirring paper)
    // (text mode reads the line's formulas too, on a copy of its spans: where its first and last formulas are — a formula set
    // against a display's fraction goes to the display, below)
    {
      // (a formula TeX broke at the end of the line above — after a relation, an operator, an opening bracket — goes on at the
      // start of this one: "We set m = g =" | "1 where convenient")
      const carry = !!openAbove && base - openAbove.base > 0.8 * openAbove.size && base - openAbove.base < 2.2 * openAbove.size && Math.min(l.x1, openAbove.x1) - Math.max(l.x0, openAbove.x0) > 0;
      const es = exprPics ? ss : ss.map((x) => ({ ...x }));
      exprMarks(es, size, carry);
      if (exprPics) {
        (globalThis as any).__exprDebug?.(ss);
        if (ss.some((x) => x.expr)) l.pruns = buildRuns(ss);
      }
      const end = [...es].reverse().find((x) => x.text.trim());
      openAbove = end?.expr && /[=<>≤≥≠≈≃∼≡+−×·÷/±∓([{⟨→⟶]$/u.test(end.text.trim()) ? { x0: l.x0, x1: l.x1, base, size } : null;
      if (es.some((x) => x.expr) && es.some((x) => !x.expr)) l.split = (which) => {
        let k = 0;
        if (which === 'tail') { k = es.length; while (k > 0 && es[k - 1].expr) k--; } else while (k < es.length && es[k].expr) k++;
        if (k === 0 || k === es.length) return null;
        const left = es.slice(0, k), right = es.slice(k);
        // (cut cleanly: everything of the one part left of everything of the other)
        if (Math.min(...right.map((x) => x.x0)) < Math.max(...left.map((x) => x.x1)) - 0.1 * size) return null;
        const piece = (xs: Span[]): Piece => ({
          ...unionAll(xs), runs: buildRuns(xs.map((x) => ({ ...x, expr: false }))), ...(exprPics && xs.some((x) => x.expr) ? { pruns: buildRuns(xs) } : {}),
          chars: xs.reduce((n2, x) => n2 + x.n, 0), math: xs.reduce((n2, x) => n2 + (x.math || x.pic ? x.n : 0), 0), bad: xs.reduce((n2, x) => n2 + x.bad, 0),
          ...(xs.some((x) => x.bar) ? { rad: xs.filter((x) => x.bar).map((x) => x.bar as Box) } : {}),
        });
        const a2 = piece(left), b2 = piece(right);
        return which === 'tail' ? { kept: a2, gone: b2 } : { kept: b2, gone: a2 };
      };
    }
    const h = l.y1 - l.y0;
    if (ss[0].turned !== undefined) l.turned = true;
    (l.turned || (h > 2.5 * size && h > 3 * (l.x1 - l.x0)) ? vertical : lines).push(l);
  };
  // a glyph without a Unicode meaning (a wide accent of TeX's extension font, whose box MuPDF puts below its own
  // baseline) goes with the letter it stands over — the line's last span (set before it) or the next one (set after it), when
  // that one is the line's: the Q̃ of a subscript W_Q̃ cut its line in three ("W" | Q̃ | "are invariant under …"), and the
  // pieces drew the sentence beside them into a display (the owner's WGC paper, p. 4)
  // (over a letter: across it, its origin on that letter's baseline — TeX sets the accent's origin there; a big bracket of the
  // display below that stands under the line's last letter has its origin far off it)
  const over = (s: Span, o: Span | undefined) => !!o && o.chs.some((c) => c.c.trim() && Math.min(c.x1, s.x1) - Math.max(c.x0, s.x0) > 0.3 * Math.max(0.1, Math.min(s.x1 - s.x0, c.x1 - c.x0)) && Math.abs(s.base - c.oy) <= 0.3 * Math.max(s.size, o.size));
  // a reference's label set apart from its entry (ACM sets "[1]" in a column of its own beside the entry's text — as three spans,
  // "[", "1", "]" —, and MuPDF gives the labels after the entries' text: each closed a line of its own, the list was read as all
  // its entries, then all its labels, and nothing was linked — arXiv 2612.04070, p. 20): the label is taken in just before the
  // first span on its baseline to its right, up to 3 em away
  for (let i = 0; i < spans.length; i++) {
    let j = i, text = spans[i].text;
    while (!LABEL_ONLY.test(text.trim()) && j + 1 < spans.length && j - i < 4 && Math.abs(spans[j + 1].base - spans[i].base) <= 0.3 * spans[i].size
      && spans[j + 1].x0 >= spans[j].x1 - 0.5 && spans[j + 1].x0 - spans[j].x1 <= 0.5 * spans[i].size) text += spans[++j].text;
    if (!LABEL_ONLY.test(text.trim())) continue;
    const s0 = spans[i], s1 = spans[j];
    // (only a label with nothing just before it on its baseline: the "2." that ends "x²/2." in a left-hand column, or a citation
    // "[12]" at a line's end, is no label — taken to the right-hand column's line beside it, it joined the two columns, and the
    // page was read across them, a line of each in turn: arvix1 p. 8, the Z2 paper pp. 3 and 15)
    if (spans.some((t, k) => (k < i || k > j) && !!t.text.trim() && Math.abs(t.base - s0.base) <= 0.3 * Math.max(s0.size, t.size) && t.x1 <= s0.x0 + 0.5 && t.x1 >= s0.x0 - 1.2 * s0.size)) { i = j; continue; }
    let best = -1;
    for (let k = 0; k < spans.length; k++) {
      if (k >= i && k <= j) continue;
      const t = spans[k], z = Math.max(s0.size, t.size);
      if (Math.abs(t.base - s0.base) > 0.3 * z || t.x0 < s1.x1 - 0.5 || t.x0 - s1.x1 > 3 * z || !t.text.trim()) continue;
      if (best < 0 || t.x0 < spans[best].x0) best = k;
    }
    if (best < 0 || best === j + 1) { i = j; continue; }
    const group = spans.splice(i, j - i + 1);
    spans.splice(best > j ? best - group.length : best, 0, ...group);
    if (best > j) i--; else i += group.length - 1;
  }
  // a glyph set in a hole of a line — a run of spaces under it, on its baseline — is that line's: Word sets a letter of Cambria
  // Math into a run of spaces of a chart's legend ("0 < v̤ < 0.8 PSS25 Detectability"), and MuPDF gives it before that text — the
  // line went back left after it and the legend became three lines, the letter read after it (arXiv 2612.01848, p. 10). The span
  // with the hole is cut there and the glyph taken in between its halves. (Two spaces and more: TeX leaves no such runs.)
  for (let i = 0; i < spans.length; i++) {
    const g = spans[i], ink = g.chs.filter((c) => c.c.trim());
    if (!ink.length || ink.length > 3) continue;
    let gx0 = Math.min(...ink.map((c) => c.x0)), gx1 = Math.max(...ink.map((c) => c.x1));
    // (with the spans right after it over the same place: a letter and its accent, given as two — "෤", "푣")
    let j = i;
    while (j + 1 < spans.length) {
      const o = spans[j + 1], oi = o.chs.filter((c) => c.c.trim());
      if (!oi.length || oi.length > 3 || Math.abs(o.base - g.base) > 0.35 * Math.max(o.size, g.size)) break;
      const ox0 = Math.min(...oi.map((c) => c.x0)), ox1 = Math.max(...oi.map((c) => c.x1));
      if (Math.min(ox1, gx1) - Math.max(ox0, gx0) <= 0) break;
      gx0 = Math.min(gx0, ox0); gx1 = Math.max(gx1, ox1); j++;
    }
    const mid = (gx0 + gx1) / 2;
    let host = -1, cut = -1;
    for (let k = 0; k < spans.length && host < 0; k++) {
      const t = spans[k], z = Math.max(g.size, t.size);
      if ((k >= i && k <= j) || t.size < g.size || Math.abs(t.base - g.base) > 0.35 * z) continue;
      for (let n = 0, a2 = -1; n <= t.chs.length; n++) {
        const blank = n < t.chs.length && !t.chs[n].c.trim();
        if (blank && a2 < 0) a2 = n;
        if (blank || a2 < 0) continue;
        if (n - a2 >= 2 && a2 > 0 && n < t.chs.length && t.chs[a2].x0 <= gx0 + 0.3 * z && t.chs[n - 1].x1 >= gx1 - 0.3 * z) { host = k; cut = t.chs.findIndex((c, m) => m >= a2 && (c.x0 + c.x1) / 2 >= mid); }
        a2 = -1;
      }
    }
    if (host < 0 || cut <= 0 || (host >= i && host <= j)) { i = j; continue; }
    const t = spans[host], keep = (sp: Span | null) => (sp ? Object.assign(sp, { math: t.math, script: t.script, nest: t.nest, pic: t.pic, font: t.font }) : null);
    const t1 = keep(makeSpan(t.meta, t.chs.slice(0, cut))), t2 = keep(makeSpan(t.meta, t.chs.slice(cut)));
    if (!t1 || !t2) { i = j; continue; }
    const group = spans.splice(i, j - i + 1);
    const h = spans.indexOf(t);
    spans.splice(h, 1, t1, ...group, t2);
    i = h < i ? i + group.length : i - 1;
  }
  // a line's own stacked parts that MuPDF gives before the rest of it — the second row of a sum's limits (\substack), a radical's
  // sign whose box reaches up over the line's band — with the line going on right after them (a span further on fits it again):
  // the line's — the line goes on on its own baseline (not a big bracket, whose box fits any line). Its first piece did not fit, and
  // the line was cut in seven at it and its pieces scattered, one before the sentence:
  // "∑_{q∈P2, q≥X} 1/q ≤ log(√p+1)/(X log X)" of arXiv 2612.02165, p. 17 (the test paper maths-lm.pdf)
  // (small pieces — of the script size, or a glyph without a meaning —, within 2 em of the line's band, from 2 em before its last
  // span, at most twelve; the span after them measured from the line with them, its band as it was — a matrix's tall brackets,
  // pieces too, would make its rows the line's: the matrix of "let W be the unitary matrix (1/√2)(1 e^{iθ}; 1 −e^{iθ})", the test
  // paper; the first piece is grown into the line, the next ones are judged in turn)
  // (only a line of running text so far — three words of three letters and more in the text's faces on its baseline: a display's
  // row holds no sentence, and its pieces taken so cut its fractions from their denominators — "N₁⁽⁵⁾ = ½ Re ∫ …, N₂⁽⁵⁾ = …" of the
  // owner's NLS paper, p. 38, the "2" of ½ left at the row's end)
  const prose = (a: Acc) => a.spans.reduce((k, x) => k + (!x.math && Math.abs(x.base - a.base) <= 0.12 * a.ms ? (x.text.match(/\p{L}{3,}/gu) || []).length : 0), 0) >= 3;
  const stacked = (a: Acc, k: number) => {
    if (a.spans[0].turned !== undefined || !prose(a)) return false;
    const last = a.spans[a.spans.length - 1], v: Acc = { ...a, spans: [...a.spans] }, first = spans[k];
    // (parts of a formula the line has begun: the first piece stands under or over the line's own glyphs, or right against its end;
    // not a tall formula set after a word's room — the integral of "the gamma function ∫₀^∞ x^{α−1}e^{−x}dx. For a > 0", whose limits
    // stand apart from the line, is a display between the sentence's halves, as every formula taller than the line is: the sans test
    // paper, arXiv 2612.01941, p. 3)
    if (!a.spans.some((x) => Math.min(x.x1, first.x1) - Math.max(x.x0, first.x0) > 0.3 * Math.min(x.x1 - x.x0, first.x1 - first.x0)) && first.x0 - a.x1 > 0.12 * a.ms) return false;
    for (let j = k; j < Math.min(spans.length, k + 12); j++) {
      const o = spans[j];
      if (j > k && !hangs(o) && Math.abs(o.base - a.base) <= 0.3 * a.ms && fits(v, o)) return true;
      if (!(o.size < 0.85 * a.ms || hangs(o)) || o.turned !== undefined || o.y0 < a.cy0 - 2 * a.ms || o.y1 > a.cy1 + 2 * a.ms
        || o.x0 < last.x0 - 2 * a.ms || o.x1 > v.x1 + 2 * a.ms) return false;
      grow(v, o); v.ms = a.ms; v.base = a.base; v.cy0 = a.cy0; v.cy1 = a.cy1;
    }
    return false;
  };
  let a: Acc | null = null;
  // (a fraction of the script size whose numerator did not fit the sentence's line: its denominator's span, and the sentence's size)
  let num = { den: -1, ms: 0 };
  for (const [k, s] of spans.entries()) {
    if (a && fits(a, s)) {
      const last = a.spans[a.spans.length - 1];
      // the same text printed again a hair to the right (bold made by printing twice): once is enough
      if (s.text.trim() === last.text.trim() && Math.abs(s.x0 - last.x0) < 0.25 * s.size && Math.abs(s.base - last.base) < 0.25 * s.size) continue;
      grow(a, s);
    } else if (a && s.turned === undefined && a.spans[0].turned === undefined && hangs(s) && (over(s, a.spans[a.spans.length - 1]) || (over(s, spans[k + 1]) && fits(a, spans[k + 1])))) grow(a, s);
    else if (a && stacked(a, k)) grow(a, s);
    else {
      const prev = a?.ms ?? 0;
      if (a) close(a);
      a = start(s);
      if (k === num.den && s.size < 0.85 * num.ms) a.den = num.ms;
      num = prev && s.size < 0.85 * prev ? { den: fracDen(k), ms: prev } : { den: -1, ms: 0 };
    }
  }
  if (a) close(a);
  // a line that is only an accent (a dot over a letter of the line under it, set where MuPDF starts a line of its own):
  // its letter cannot be told, so it adds nothing to the text — but its ink stays in the line's box (a formula's picture)
  const accentOnly = (l: Line) => /^[¨´`ˆ˜¯˘˙˚ˇ˝\u0300-\u036F\s]+$/u.test(l.text);
  for (let i = lines.length - 1; i >= 0; i--) {
    const a2 = lines[i];
    if (!accentOnly(a2)) continue;
    const host = lines.find((l) => l !== a2 && !accentOnly(l) && a2.x0 < l.x1 && a2.x1 > l.x0 && a2.y1 >= l.y0 - 0.6 * l.size && a2.y0 <= l.y1);
    if (host) { host.y0 = Math.min(host.y0, a2.y0); host.y1 = Math.max(host.y1, a2.y1); lines.splice(i, 1); }
  }
  return { lines, vertical, images, fams: byFam, needRules, glyphs: gb.slice(0, gn) };
}

/** The straight ruled lines a page draws (table borders, rules, fraction bars), through a device of our own run over the
 *  page: thin filled rectangles (how Word and InDesign draw a table's borders), thin stroked paths, and the straight
 *  sides of other stroked paths (a cell drawn as a rectangle). Collinear pieces are joined.
 *  Over the page, not its display list: a display list hands a device "packed" paths, which MuPDF says must never be kept
 *  or dropped — and mupdf.js keeps and drops every path it gives a JavaScript device (the heap was corrupted, 21 Nov 2026). */
/** A picture the page draws (an image, or an image mask painted in a colour) — the owner's strict rule (21 Nov 2026):
 *  every picture of the PDF is kept, exactly. `vis`: the part a clip leaves visible; `plain`: drawn upright, opaque, not
 *  clipped and not inside a soft mask or a blended group; `over`: something visible is drawn over it afterwards; `x`: its
 *  image object in the PDF (for the exact bytes); `lossy`: its data is JPEG or JPEG 2000. */
export type Pic = Box & { vis: Box; seq: number; mask: boolean; plain: boolean; over: boolean; w: number; h: number; lossy: boolean; x?: { img: any; o: any } };
const xform = (ctm: number[], x: number, y: number) => [x * ctm[0] + y * ctm[2] + ctm[4], x * ctm[1] + y * ctm[3] + ctm[5]];
const unitBox = (ctm: number[]): Box => {
  const c = [xform(ctm, 0, 0), xform(ctm, 1, 0), xform(ctm, 0, 1), xform(ctm, 1, 1)];
  return { x0: Math.min(...c.map((p) => p[0])), y0: Math.min(...c.map((p) => p[1])), x1: Math.max(...c.map((p) => p[0])), y1: Math.max(...c.map((p) => p[1])) };
};
const meet = (a: Box, b: Box): Box => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });

/** The ink of the glyphs of TeX's extension fonts on a page (EXT_FONT), for readPage: MuPDF gives every glyph of such a font the
 *  font's box, three lines tall — each glyph is set alone and bounded by MuPDF (its outline's box). Only on a page whose fonts
 *  (its own, its forms') include one; once a page. */
export function measureExtGlyphs(m: any, page: any): void {
  if (EXT_INK.has(page)) return;
  const found: Array<{ x: number; y: number; b: Box | null }> = [];
  EXT_INK.set(page, found);
  const seen = new Set<number>();
  const has = (res: any, depth: number): boolean => {
    if (!res || depth > 6) return false;
    let hit = false;
    try {
      const f = res.get('Font');
      if (f?.isDictionary?.()) f.forEach((v: any) => { if (hit) return; try { const bf = v.resolve().get('BaseFont'); if (bf?.isName?.() && EXT_FONT.test(bf.asName().replace(/^[A-Z]{6}\+/, ''))) hit = true; } catch { /* a font MuPDF cannot read */ } });
      const x = hit ? null : res.get('XObject');
      if (x?.isDictionary?.()) x.forEach((v: any) => {
        if (hit) return;
        try {
          if (v.isIndirect()) { const k = v.asIndirect(); if (seen.has(k)) return; seen.add(k); }
          const o = v.resolve(), st = o.get('Subtype');
          if (st?.isName?.() && st.asName() === 'Form' && has(o.get('Resources'), depth + 1)) hit = true;
        } catch { /* an object MuPDF cannot read */ }
      });
    } catch { /* no resources */ }
    return hit;
  };
  let any = true;
  try { any = has(page.getObject().getInheritable('Resources'), 0); } catch { /* not a PDF page: measure */ }
  if (!any) return;
  const walk = (t: any, ctm: number[]) => {
    try {
      t.walk({ showGlyph(font: any, trm: number[], gid: number, uni: number) {
        if (found.length >= 20000 || !EXT_FONT.test(String(font?.getName?.() || '').replace(/^[A-Z]{6}\+/, ''))) return;
        const [x, y] = xform(ctm, trm[4], trm[5]);
        let b: Box | null = null;
        if (gid >= 0) {
          const one = new m.Text();
          try {
            one.showGlyph(font, trm, gid, uni, 0);
            const r = one.getBounds(null, ctm);
            if (r[2] > r[0] && r[3] > r[1] && r[2] - r[0] < 1e4 && r[3] - r[1] < 1e4) b = { x0: r[0], y0: r[1], x1: r[2], y1: r[3] };
          } finally { one.destroy?.(); }
        }
        found.push({ x, y, b });
      } });
    } catch { /* a text MuPDF cannot walk: MuPDF's boxes stay */ }
  };
  const dev = new m.Device({
    fillText: (t: any, ctm: number[]) => walk(t, ctm), strokeText: (t: any, _s: any, ctm: number[]) => walk(t, ctm),
    clipText: (t: any, ctm: number[]) => walk(t, ctm), clipStrokeText: (t: any, _s: any, ctm: number[]) => walk(t, ctm), ignoreText: (t: any, ctm: number[]) => walk(t, ctm),
  });
  try { page.run(dev, m.Matrix.identity); dev.close?.(); } catch { /* what was measured stays */ } finally { dev.destroy?.(); }
}

export function readRules(m: any, page: any, doc?: any): { h: Box[]; v: Box[]; shown: number; hidden: number; pics: Pic[]; release(): void } {
  const h: Box[] = [], v: Box[] = [];
  // characters drawn, and characters set invisible (render mode 3: the OCR layer over a scanned page)
  let shown = 0, hidden = 0, seq = 0;
  // what is drawn, in order: the points where visible characters stand, the boxes of paths (for what lies over a picture)
  const pts: number[] = [], paths: Array<Box & { seq: number; stroke: boolean }> = [];
  const glyphs = (t: any, ctm?: number[], keep = false) => {
    let n = 0;
    try { t.walk({ showGlyph(_f: any, trm: number[]) { n++; if (keep && ctm && pts.length < 300000) { const [x, y] = xform(ctm, trm[4], trm[5]); pts.push(x, y, seq); } } }); } catch { n = 1; }
    return n;
  };
  // the page's image objects (also inside its forms), by the image MuPDF hands the device — the same object, so a picture
  // drawn can be traced to its bytes in the PDF
  const xo = new Map<number, { img: any; o: any }>();
  if (doc?.loadImage) {
    const seen = new Set<number>();
    const walk = (res: any, depth: number) => {
      if (!res || depth > 6) return;
      let x: any; try { x = res.get('XObject'); if (!x?.isDictionary?.()) return; } catch { return; }
      x.forEach((val: any) => {
        try {
          if (val.isIndirect()) { const k = val.asIndirect(); if (seen.has(k)) return; seen.add(k); }
          // (the reference, not the resolved dictionary: a stream's bytes are read through its object number)
          const o = val.resolve(), st = o.get('Subtype');
          if (st.isName() && st.asName() === 'Image') { const img = doc.loadImage(val); xo.set(img.pointer, { img, o: val.isIndirect() ? val : o }); }
          else if (st.isName() && st.asName() === 'Form') walk(o.get('Resources'), depth + 1);
        } catch { /* an object MuPDF cannot read: that picture is drawn from the page */ }
      });
    };
    try { walk(page.getObject().getInheritable('Resources'), 0); } catch { /* no resources */ }
  }
  const pics: Pic[] = [], clips: Array<Box | null> = [], groups: boolean[] = [];
  let maskDef = 0;
  const clipNow = () => clips.reduce<Box | null | undefined>((a, c) => (a === null || c === null ? null : a ? meet(a, c) : c), undefined);
  const pic = (image: any, ctm: number[], alpha: number, mask: boolean) => {
    if (maskDef) return;
    const b = unitBox(ctm), cl = clipNow(), vis = cl === null ? b : cl ? meet(b, cl) : b;
    if (vis.x1 - vis.x0 <= 0.1 || vis.y1 - vis.y0 <= 0.1) return;
    const clipped = cl === null || (!!cl && (vis.x0 > b.x0 + 0.5 || vis.y0 > b.y0 + 0.5 || vis.x1 < b.x1 - 0.5 || vis.y1 < b.y1 - 0.5));
    const x = mask ? undefined : xo.get(image.pointer);
    let lossy = true;
    try { const f = x?.o.get('Filter'); const names = !f || f.isNull() ? [] : f.isArray() ? Array.from({ length: f.length }, (_, i) => f.get(i).asName()) : [f.asName()]; lossy = !x || names.some((n) => n === 'DCTDecode' || n === 'JPXDecode' || n === 'DCT'); } catch { /* lossy */ }
    pics.push({ ...b, vis, seq: seq++, mask, over: false, w: image.getWidth(), h: image.getHeight(), lossy: mask ? false : lossy, x,
      plain: !mask && alpha >= 0.999 && !clipped && !groups.some(Boolean) && Math.abs(ctm[1]) < 1e-6 && Math.abs(ctm[2]) < 1e-6 && ctm[0] > 0 && ctm[3] > 0 });
  };
  // a rule as far as its clip lets it show: a plot's line drawn long and clipped at the plot's frame reached across the page,
  // joined a column's fraction bars to the plot's grid and made both columns one "table" (the owner's arvix1, p. 13, to-do #42)
  const rule = (r: Box, dir: 'h' | 'v') => {
    const cl = clipNow();
    if (cl) {
      if (dir === 'h') { if ((r.y0 + r.y1) / 2 < cl.y0 || (r.y0 + r.y1) / 2 > cl.y1) return; r = { ...r, x0: Math.max(r.x0, cl.x0), x1: Math.min(r.x1, cl.x1) }; if (r.x1 - r.x0 < 3) return; }
      else { if ((r.x0 + r.x1) / 2 < cl.x0 || (r.x0 + r.x1) / 2 > cl.x1) return; r = { ...r, y0: Math.max(r.y0, cl.y0), y1: Math.min(r.y1, cl.y1) }; if (r.y1 - r.y0 < 3) return; }
    }
    (dir === 'h' ? h : v).push(r);
  };
  const thin = (b: number[]) => {
    const w = b[2] - b[0], ht = b[3] - b[1];
    if (ht <= 2.5 && w >= 3) { rule({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] }, 'h'); return true; }
    if (w <= 2.5 && ht >= 3) { rule({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] }, 'v'); return true; }
    return false;
  };
  let budget = 100000; // straight pieces walked on a page at most (a plot of a million points has no table in it)
  const drawn = (b: number[], stroke: boolean) => { if (!maskDef && paths.length < 50000) paths.push({ x0: b[0], y0: b[1], x1: b[2], y1: b[3], seq: seq++, stroke }); };
  const dev = new m.Device({
    fillText(t: any, ctm: number[]) { shown += glyphs(t, ctm, !maskDef); seq++; }, strokeText(t: any, _s: any, ctm: number[]) { shown += glyphs(t, ctm, !maskDef); seq++; },
    clipText(t: any) { shown += glyphs(t); clips.push(null); }, clipStrokeText() { clips.push(null); }, ignoreText(t: any) { hidden += glyphs(t); },
    fillImage(image: any, ctm: number[], alpha: number) { try { pic(image, ctm, alpha, false); } catch { /* an image MuPDF cannot measure */ } },
    fillImageMask(image: any, ctm: number[]) { try { pic(image, ctm, 1, true); } catch { /* as above */ } },
    clipPath(path: any, _eo: boolean, ctm: number[]) { try { const b = path.getBounds(null, ctm); clips.push({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] }); } catch { clips.push(null); } },
    clipStrokePath(path: any, stroke: any, ctm: number[]) { try { const b = path.getBounds(stroke, ctm); clips.push({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] }); } catch { clips.push(null); } },
    clipImageMask(image: any, ctm: number[]) { try { clips.push(unitBox(ctm)); } catch { clips.push(null); } void image; },
    popClip() { clips.pop(); },
    // a soft mask: what defines it draws nothing; what it masks is clipped by it (until its popClip)
    beginMask() { maskDef++; }, endMask() { maskDef = Math.max(0, maskDef - 1); clips.push(null); },
    beginGroup(_b: any, _cs: any, _iso: boolean, _ko: boolean, blend: string, alpha: number) { groups.push(alpha < 0.999 || (!!blend && blend !== 'Normal')); },
    endGroup() { groups.pop(); },
    // (no fillShade: mupdf.js 1.28.6 wraps a shading for it without taking a reference — unlike its paths, texts and pictures —
    // yet frees it when the wrapper is collected, while the document still holds it: a later page read freed memory, "Unexpected
    // mesh type 9808383" and "table index is out of bounds" from page 70 of the owner's 262-page thesis on. Without the method
    // the wrapper is never made; a shading drawn over a picture is seen in the page's pixels.)
    fillPath(path: any, _eo: boolean, ctm: number[]) { try { const b = path.getBounds(null, ctm); drawn(b, false); thin(b); } catch { /* a path MuPDF cannot measure */ } },
    strokePath(path: any, stroke: any, ctm: number[]) {
      try {
        const sb = path.getBounds(stroke, ctm); drawn(sb, true);
        if (thin(sb) || budget <= 0) return;
        const lw = Math.max(0.3, (stroke.getLineWidth?.() || 1) * Math.hypot(ctm[0], ctm[1]));
        const xf = (x: number, y: number) => [x * ctm[0] + y * ctm[2] + ctm[4], x * ctm[1] + y * ctm[3] + ctm[5]];
        let sx = 0, sy = 0, px = 0, py = 0;
        const seg = (ax: number, ay: number, bx: number, by: number) => {
          if (--budget < 0) return;
          if (Math.abs(by - ay) <= 0.5 && Math.abs(bx - ax) >= 3) rule({ x0: Math.min(ax, bx), y0: (ay + by) / 2 - lw / 2, x1: Math.max(ax, bx), y1: (ay + by) / 2 + lw / 2 }, 'h');
          else if (Math.abs(bx - ax) <= 0.5 && Math.abs(by - ay) >= 3) rule({ x0: (ax + bx) / 2 - lw / 2, y0: Math.min(ay, by), x1: (ax + bx) / 2 + lw / 2, y1: Math.max(ay, by) }, 'v');
        };
        path.walk({
          moveTo(x: number, y: number) { [px, py] = xf(x, y); sx = px; sy = py; },
          lineTo(x: number, y: number) { const [qx, qy] = xf(x, y); seg(px, py, qx, qy); px = qx; py = qy; },
          curveTo(_a: number, _b: number, _c: number, _d: number, x: number, y: number) { [px, py] = xf(x, y); },
          closePath() { seg(px, py, sx, sy); px = sx; py = sy; },
        });
      } catch { /* as above */ }
    },
  });
  try { page.run(dev, m.Matrix.identity); } finally { try { dev.close(); } catch { /* closed */ } dev.destroy?.(); }
  // over a picture: a visible character, a path (not a frame stroked around it) or another picture drawn after it
  for (const p of pics) {
    const inner = { x0: p.vis.x0 + 1, y0: p.vis.y0 + 1, x1: p.vis.x1 - 1, y1: p.vis.y1 - 1 };
    const cuts = (b: Box) => b.x0 < inner.x1 && b.x1 > inner.x0 && b.y0 < inner.y1 && b.y1 > inner.y0;
    let over = pics.some((q) => q.seq > p.seq && cuts(q.vis)) || paths.some((q) => q.seq > p.seq && cuts(q) && !(q.stroke && q.x0 <= p.vis.x0 + 1 && q.y0 <= p.vis.y0 + 1 && q.x1 >= p.vis.x1 - 1 && q.y1 >= p.vis.y1 - 1));
    for (let i = 0; i < pts.length && !over; i += 3) if (pts[i + 2] > p.seq && pts[i] > inner.x0 && pts[i] < inner.x1 && pts[i + 1] > inner.y0 && pts[i + 1] < inner.y1) over = true;
    p.over = over;
  }
  // pieces of one rule (Word draws a row's border cell by cell) become one
  const join = (rs: Box[], dir: 'h' | 'v') => {
    const s = [...rs].sort((p, q) => (dir === 'h' ? p.y0 - q.y0 || p.x0 - q.x0 : p.x0 - q.x0 || p.y0 - q.y0)), out: Box[] = [];
    for (const r of s) {
      let at: Box | undefined;
      for (let k = out.length - 1; k >= 0 && !at; k--) {
        const q = out[k];
        // (they must meet: sorted by their top edge, a thicker line comes first, and a tick at the left of a plot was joined to
        // a √ bar 340 pt to its right — the owner's arvix1, p. 13)
        if (dir === 'h' ? Math.abs((q.y0 + q.y1) / 2 - (r.y0 + r.y1) / 2) <= 1 && r.x0 <= q.x1 + 2.5 && r.x1 >= q.x0 - 2.5 : Math.abs((q.x0 + q.x1) / 2 - (r.x0 + r.x1) / 2) <= 1 && r.y0 <= q.y1 + 2.5 && r.y1 >= q.y0 - 2.5) at = q;
      }
      if (at) Object.assign(at, union(at, r)); else out.push({ ...r });
    }
    return out;
  };
  return { h: join(h, 'h'), v: join(v, 'v'), shown, hidden, pics, release: () => { for (const x of xo.values()) x.img.destroy?.(); } };
}

/** A picture's exact bytes: a JPEG in the PDF (grey or RGB, no Decode array, no mask) is copied byte for byte; any other
 *  image is its own pixels, losslessly as PNG (colours of another space turned to RGB, which the reader shows). Null when
 *  it cannot be done (a mask painted in a colour, an image without its object, a picture beyond the size limit). */
export function picBytes(m: any, p: Pic, maxPixels: number): { bytes: Uint8Array; mime: 'image/jpeg' | 'image/png'; w: number; h: number } | null {
  if (!p.x || p.mask || p.w * p.h > maxPixels || p.w > 16384 || p.h > 16384) return null;
  const { img, o } = p.x;
  try {
    const none = (k: string) => { const v = o.get(k); return !v || v.isNull(); };
    if (!none('SMask') || !none('Mask') || img.getImageMask()) return null;
    const f = o.get('Filter'), names = f.isNull() ? [] : f.isArray() ? Array.from({ length: f.length }, (_, i) => f.get(i).asName()) : [f.asName()];
    const comps = img.getNumberOfComponents();
    if (names.length === 1 && (names[0] === 'DCTDecode' || names[0] === 'DCT') && (comps === 1 || comps === 3) && none('Decode')) {
      const raw = o.readRawStream(), bytes = new Uint8Array(raw.asUint8Array()); raw.destroy?.();
      if (bytes[0] === 0xff && bytes[1] === 0xd8) return { bytes, mime: 'image/jpeg', w: p.w, h: p.h };
    }
    let pix = img.toPixmap();
    const cs = pix.getColorSpace();
    if (cs && !cs.isRGB() && !cs.isGray()) { const rgb = pix.convertToColorSpace(m.ColorSpace.DeviceRGB, false); pix.destroy?.(); pix = rgb; }
    try { return { bytes: new Uint8Array(pix.asPNG()), mime: 'image/png', w: pix.getWidth(), h: pix.getHeight() }; } finally { pix.destroy?.(); }
  } catch { return null; }
}

/** Running headers / footers: lines near the top or bottom that repeat (digits ignored) on many pages, and bare page numbers. */
export function headerKeys(pages: Array<{ lines: Line[]; H: number; i?: number }>) {
  const count = new Map<string, number>();
  // letters only, first 12: page numbers and OCR slips at the end ("VICKSBUEG") still match
  const key = (l: Line) => l.text.toLowerCase().replace(/[^\p{L}]+/gu, '').slice(0, 12) || l.text.replace(/\s+/g, '');
  const band = (l: Line, H: number) => l.y1 < H * 0.1 || l.y0 > H * 0.9;
  for (const p of pages) {
    const seen = new Set<string>();
    for (const l of p.lines) if (band(l, p.H)) seen.add(key(l));
    for (const k of seen) count.set(k, (count.get(k) || 0) + 1);
  }
  const min = Math.max(2, Math.ceil(pages.length * 0.4));
  // the page numbers a document prints go up with its pages: a bare number at the head or foot of a page is its number only where
  // it stands as far from the page's index as the numbers of three pages and more do (a plot's tick label "60" at the top of page 36
  // was taken for its number — the label left its figure, and the number the page does print, 34 at its foot, counted lost: arXiv
  // 2611.37616); where no such run of numbers is found, every bare number there is one, as before
  const BARE = /^\s*[-–—]?\s*(?:page\s*)?(\d{1,6})\s*[-–—]?\s*$/i, offsets = new Map<number, number>();
  for (const p of pages) if (p.i !== undefined) {
    const seen = new Set<number>();
    for (const l of p.lines) { const m = band(l, p.H) && BARE.exec(l.text); if (m) seen.add(+m[1] - p.i); }
    for (const d of seen) offsets.set(d, (offsets.get(d) || 0) + 1);
  }
  const runs = new Set([...offsets].filter(([, n]) => n >= Math.max(3, Math.ceil(0.15 * pages.length))).map(([d]) => d));
  return (l: Line, H: number, i?: number) => {
    if (!band(l, H)) return false;
    const m = BARE.exec(l.text);
    if (m && runs.size && i !== undefined && !runs.has(+m[1] - i)) return false;
    return pageNumberLike.test(l.text) || (count.get(key(l)) || 0) >= min;
  };
}

/** Running heads and page numbers, as the owner's rule wants them (3 Dec 2026: "don't leave out any material from the pdf"):
 *  which lines are (`headerKeys`), the number a page prints — a bare page number, or a number at either end of a running head
 *  that changes from page to page (not a volume, not a year) — and the form under which a running head repeats (its digits
 *  left out: a head is kept the first time it is seen). */
export function headerInfo(pages: Array<{ lines: Line[]; H: number; i?: number }>) {
  const isHeader = headerKeys(pages);
  const key = (l: Line) => l.text.toLowerCase().replace(/[^\p{L}]+/gu, '').slice(0, 12) || l.text.replace(/\s+/g, '');
  const edge = (t: string) => /^\s*(\d{1,5})\s+\S|\S\s+(\d{1,5})\s*$/.exec(t);
  const nums = new Map<string, Set<string>>();
  for (const p of pages) for (const l of p.lines) {
    if (!isHeader(l, p.H, p.i) || pageNumberLike.test(l.text)) continue;
    const m = edge(l.text);
    if (m) { const k = key(l); if (!nums.has(k)) nums.set(k, new Set()); nums.get(k)!.add(m[1] || m[2]); }
  }
  const printed = (l: Line): string | undefined => {
    if (pageNumberLike.test(l.text)) return l.text.replace(/^\s*[-–—]?\s*(?:page\s*)?/i, '').replace(/\s*(?:(?:of|\/)\s*\d+)?\s*[-–—]?\s*$/i, '').trim() || undefined;
    const m = edge(l.text);
    return m && (nums.get(key(l))?.size || 0) >= 2 ? m[1] || m[2] : undefined;
  };
  // (the page number aside, a running head that differs is another: the printer's slug at the foot of the Federal Register
  // carries each page's frame number — "Frm 00002" — and is kept on every page)
  const same = (l: Line) => {
    const m = pageNumberLike.test(l.text) ? null : edge(l.text), n = m && (nums.get(key(l))?.size || 0) >= 2 ? m[1] || m[2] : '';
    const t = n ? (m![1] ? l.text.replace(/^\s*\d+/, '') : l.text.replace(/\d+\s*$/, '')) : l.text;
    return t.replace(/\s+/g, ' ').trim().toLowerCase();
  };
  return { isHeader, printed, same };
}

/** A line's HTML: its text escaped, raised / lowered marks as <sup> / <sub>, italic and bold (not in a heading), and its
 *  formula pictures (made before). */
/** The PDF's links to web addresses on a page (http, https, ftp; mailto) — the rectangles they stand on and where they lead, as a
 *  link's address must be written (the browser's URL parser: a space or a non-ASCII letter percent-encoded); a link to anything
 *  else (a file, a script, a page of the document — those are the citations') is none. */
export function webLinks(page: any): Array<Box & { href: string }> {
  const out: Array<Box & { href: string }> = [];
  let links: any[] = [];
  try { links = page.getLinks(); } catch { return out; }
  for (const l of links) {
    try {
      if (!l.isExternal()) continue;
      const uri = String(l.getURI() || '').trim();
      if (!/^(?:https?|ftp|mailto):/i.test(uri)) continue;
      let href: string;
      try { href = new URL(uri).href; } catch { continue; }
      const [x0, y0, x1, y1] = l.getBounds();
      if (x1 > x0 && y1 > y0) out.push({ x0, y0, x1, y1, href });
    } catch { /* a link MuPDF cannot read */ }
  }
  return out;
}
/** The web link a character stands under: its middle inside the link's rectangle (the smallest that holds it). */
function hrefAt(links: Array<Box & { href: string }>, ch: Box): string | undefined {
  const cx = (ch.x0 + ch.x1) / 2, cy = (ch.y0 + ch.y1) / 2;
  let best: (Box & { href: string }) | undefined;
  for (const k of links) if (cx >= k.x0 - 0.5 && cx <= k.x1 + 0.5 && cy >= k.y0 - 0.5 && cy <= k.y1 + 0.5 && (!best || area(k) < area(best))) best = k;
  return best?.href;
}
/** One link round a web address the text writes in pieces — a link of the PDF on each line of it, or a run of each style —: the
 *  anchors with the same address that only white space parts are one. */
export function joinLinks(html: string): string {
  let prev = '';
  while (prev !== html) { prev = html; html = html.replace(/(<a class="url" href="([^"]*)">)((?:(?!<\/?a[ >]).)*?)<\/a>(\s*)<a class="url" href="\2">/gs, '$1$3$4'); }
  return unnestLinks(html);
}
/** No link inside a link (XHTML forbids it): a web link round a citation's link or an entry's link back — a publisher links
 *  "[1]" or a whole reference entry to its DOI — is cut round it, and its pieces without a letter or a digit (the brackets) are
 *  no link. */
export function unnestLinks(html: string): string {
  if (!html.includes('<a class="url"')) return html;
  const TAG = /<a\b[^>]*>|<\/a>/g;
  let out = '', at = 0, m: RegExpExecArray | null;
  while ((m = TAG.exec(html))) {
    if (!m[0].startsWith('<a class="url"')) continue;
    // its end, and what it holds
    let depth = 1, end = -1;
    const inner = new RegExp(TAG.source, 'g');
    inner.lastIndex = TAG.lastIndex;
    let k: RegExpExecArray | null;
    while ((k = inner.exec(html))) { if (k[0] === '</a>') { if (--depth === 0) { end = k.index; break; } } else depth++; }
    if (end < 0) break;
    const body = html.slice(TAG.lastIndex, end);
    if (!/<a\b/.test(body)) { TAG.lastIndex = end + 4; continue; }
    // the anchors inside stay; the text between them is the web link's where it holds a letter or a digit (each run of text
    // between two tags a link of its own: a tag opened before an anchor inside and closed after it stays well nested)
    const pieces = body.split(/(<a\b[^>]*>[\s\S]*?<\/a>)/), a = m[0];
    out += html.slice(at, m.index) + pieces.map((q, i) => (i % 2 ? q : q.split(/(<[^>]+>)/).map((t) => (t.startsWith('<') || !/[\p{L}\p{N}]/u.test(t) ? t : t.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${a}$2</a>$3`))).join(''))).join('');
    at = end + 4; TAG.lastIndex = at;
  }
  return out + html.slice(at);
}
function lineHtml(l: Line, marks: boolean, dehyphen = false): string {
  let out = '';
  const runs = l.runs;
  for (const [k, r] of runs.entries()) {
    if ('pic' in r) { out += r.html || ''; continue; }
    let t = r.t;
    if (dehyphen && k === runs.length - 1) t = t.replace(/[-\u00AD]$/, '');
    let s = esc(t);
    // white space outside the italics and the bold (a sentence's space is no part of a formula's letter)
    const lead = /^\s*/.exec(s)![0], tail = /\s*$/.exec(s.slice(lead.length))![0], core = s.slice(lead.length, s.length - tail.length);
    if (core && marks && (r.i || r.b)) s = lead + (r.b ? `<b>${r.i ? `<i>${core}</i>` : core}</b>` : `<i>${core}</i>`) + tail;
    if (r.in) s = `<${r.in}>${s}</${r.in}>`;
    if (r.sup) s = `<sup>${s}</sup>`; else if (r.sub) s = `<sub>${s}</sub>`;
    // (a link of the PDF to a web address round its text, the white space outside it)
    if (r.href && core.trim()) { const l2 = /^\s*/.exec(s)![0], t2 = /\s*$/.exec(s.slice(l2.length))![0]; s = `${l2}<a class="url" href="${esc(r.href)}">${s.slice(l2.length, s.length - t2.length)}</a>${t2}`; }
    out += s;
  }
  // one raised or lowered mark one element, however many runs it is made of: "∆BIC_{K0}", its K italic and its 0 upright, was
  // written <sub><i>K</i></sub><sub>0</sub> — two marks, "K" and "0" (arXiv 2612.02820, p. 6)
  return out.replace(/<\/sub><sub>/g, '').replace(/<\/sup><sup>/g, '');
}

/** A link of the PDF inside the document: where it stands on its page and where it leads (a citation's link leads to its
 *  reference) — page index and point, in page space. */
/** a link of the PDF to its own pages: where it stands, where it leads, and the text under it (the characters whose middle lies in
 *  its rectangle — "1" for a citation, "∗" for an author's footnote) */
export type PageLink = Box & { page: number; x: number; y: number; text?: string };
/** The PDF's links to its own pages, on one page. */
function pageLinks(p: any, doc: any): PageLink[] {
  const out: PageLink[] = [];
  let links: any[] = [];
  try { links = p.getLinks(); } catch { return out; }
  for (const l of links) {
    try {
      if (l.isExternal()) continue;
      const [x0, y0, x1, y1] = l.getBounds(), d = doc.resolveLinkDestination(l);
      if (d && d.page >= 0 && Number.isFinite(d.x) && Number.isFinite(d.y)) out.push({ x0, y0, x1, y1, page: d.page, x: d.x, y: d.y, text: '' });
    } catch { /* a link MuPDF cannot resolve */ }
  }
  if (out.length) {
    try {
      p.toStructuredText('preserve-whitespace').walk({
        onChar: (c: string, _o: number[], _f: any, _z: number, q: number[]) => {
          const cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4;
          for (const k of out) if (cx >= k.x0 - 0.5 && cx <= k.x1 + 0.5 && cy >= k.y0 - 0.5 && cy <= k.y1 + 0.5) k.text += c;
        },
      });
    } catch { /* the text under the links stays unknown */ }
  }
  return out;
}

/** A web address broken at a line's end ("https:" | "//example.org/…/" | "2026/data/"): the next line goes on with it, without a
 *  space (and a hyphen there is the address's own). */
const urlGoesOn = (pt: string, next: string) => {
  const w = /\S+$/.exec(pt)?.[0] || '', n = /^\S+/.exec(next)?.[0] || '';
  const url = /^[(<]?(?:https?:|ftp:|www\.|doi:|doi\.org\/|10\.\d{4,}\/|\/\/)/i.test(w) || /^[\w-]+(?:\.[\w-]+)+\/\S*$/.test(w);
  // (LaTeX's url package breaks after / : . - and the like; the next line goes on with more of the address)
  return url && /[/:._#?=&~-]$/.test(w) && /^[\w/%~-]/.test(n) && /[/.]/.test(n);
};
/** A numbered reference of a bibliography ("[12] A. Author, …"): its number, where its label stands, in which list. */
type RefEntry = { n: number; page: number; order: number; file: string; x0: number; y0: number; list: number; ay?: EntryKey | null; alpha?: string };
/** What the paragraphs of a book tell the references' pass: the entries of its bibliographies, the links on each paragraph,
 *  and where a list of references goes on (to-do #42: "the references in square brackets … clickable footnotes"). */
export type RefContext = { refs: RefEntry[]; cites: PageLink[][]; refNext: number; list: number; lastN: number; page: number; order: number; file: string; links: PageLink[]; vocab?: Vocab;
  /** a bibliography under a heading "References" goes on into the next part: its kind — "12." labels or author–year entries — and how many entries it has */
  bib: { on: boolean; mode: '' | 'ay' | 'dot' | 'alpha'; n: number } };
export const newRefContext = (): RefContext => ({ refs: [], cites: [], refNext: 0, list: 0, lastN: 0, page: 0, order: 0, file: '', links: [], bib: { on: false, mode: '', n: 0 } });
/** The document's own words (lower case; not the pieces of a word broken at a line's end) and the compounds it writes with a
 *  hyphen inside a line. */
export type Vocab = { words: Map<string, number>; hyph: Set<string> };
export async function vocabulary(doc: any, pause: () => Promise<void> = async () => {}): Promise<Vocab> {
  const words = new Map<string, number>(), hyph = new Set<string>();
  const n = doc.countPages();
  for (let i = 0; i < n; i++) {
    // (a breath between pages: the whole text of a long PDF read in one go held the page a second — 300 pages, to-do #42)
    await pause();
    const page = doc.loadPage(i);
    try {
      const j = JSON.parse(page.toStructuredText('preserve-whitespace').asJSON());
      let skip = false;
      for (const b of j.blocks || []) for (const ln of b.lines || []) {
        const t = String(ln.text || ''), toks = [...t.matchAll(/\p{L}[\p{L}\p{M}'’]*(?:-\p{L}[\p{L}\p{M}'’]*)*/gu)].map((x) => x[0]);
        const hy = /\p{L}[-\u00AD]\s*$/u.test(t);
        toks.forEach((w, k) => {
          if ((k === 0 && skip) || (k === toks.length - 1 && hy)) return;
          const lw = w.toLowerCase();
          if (lw.includes('-')) { hyph.add(lw); for (const q of lw.split('-')) words.set(q, (words.get(q) || 0) + 1); } else words.set(lw, (words.get(lw) || 0) + 1);
        });
        skip = hy;
      }
    } finally { page.destroy?.(); }
  }
  return { words, hyph };
}
/** A hyphen at a line's end before `b`, after `a`: the word's own, or a break TeX made? By the document's own words — written
 *  with that hyphen inside a line: its own; written whole: a break; both halves words of the document (lattice-constrained,
 *  root-mean-square, Soler-type): its own; else a break (experi-ment, re-gion). Measured on five of the owner's papers: 58 of
 *  their compounds (hep-ph of an arXiv number, excited-state, space-time) were joined before; no joined form of the 13 kept by
 *  the third rule is a word (to-do #42). Without the document's words: a break. */
export function keepsHyphen(a: string, b: string, v?: Vocab, after = ''): boolean {
  // (a compound that goes on with another hyphen after the next half, "point-" + "of-interest": a hyphen of its own — it was
  // joined to "pointof-interest", arXiv 2612.04070)
  if (a && b && /^[-‐]\p{L}/u.test(after)) return true;
  if (!v || !a || !b) return false;
  const A = a.toLowerCase(), B = b.toLowerCase();
  if (v.hyph.has(`${A}-${B}`)) return true;
  if (v.words.has(A + B)) return false;
  return A.length >= 3 && B.length >= 3 && v.words.has(A) && v.words.has(B);
}
// markers in a paragraph's HTML until the references' pass replaces them: C0 controls, which XML never lets the text hold
const ENTRY = (i: number) => `\u0003${i}\u0004`, CITES = (k: number) => `\u0001${k}\u0002`;
/** The citations a text holds, in order, each once: brackets of numbers ("[12]", "[3, 5–7]") or of labels ("[ZCG16]", "[AS23,
 *  Theorem 1.1]"), and authors with a year ("Smith et al. 2020", "Hunt & Reffert 2021, 2023") — the candidates of a figure's or
 *  a table's line of citations: what the references' pass cannot link to an entry is left out of that line there. */
export function citesIn(text: string): string[] {
  const found: Array<[number, string]> = [];
  const NUMS = /^\s*\d{1,4}(?:\s*[–‒-]\s*\d{1,4})?(?:\s*[,;]\s*\d{1,4}(?:\s*[–‒-]\s*\d{1,4})?)*\s*$/;
  const LABELS = /^\p{Lu}[\p{L}+\-]{0,8}\d{2,4}[a-z]?(?:\s*[,;]\s*\p{Lu}[\p{L}+\-]{0,8}\d{2,4}[a-z]?)*(?:,\s*[^\]]{1,40})?$/u;
  for (const m of text.matchAll(/\[([^[\]]{1,120})\]/g)) if (NUMS.test(m[1]) || LABELS.test(m[1])) found.push([m.index!, m[0]]);
  let cur: [number, number] | null = null;
  for (const c of findCites(text)) {
    if (cur && c.a0 - cur[1] <= 3) cur[1] = c.y1;
    else { if (cur) found.push([cur[0], text.slice(cur[0], cur[1])]); cur = [c.a0, c.y1]; }
  }
  if (cur) found.push([cur[0], text.slice(cur[0], cur[1])]);
  const seen = new Set<string>();
  return found.sort((a, b) => a[0] - b[0]).map(([, t]) => t.replace(/\s+/g, ' ').trim()).filter((t) => t && !seen.has(t) && !!seen.add(t));
}
/** A span that is only a reference's label, "[12]" or "12." */
const LABEL_ONLY = /^(?:\[\d{1,4}\]|\d{1,4}\.|\[\p{Lu}[\p{L}+\-]{0,8}\d{2,4}[a-z]?\])$/u;
/** A line that starts with a reference's label: its number. */
const refLabel = (l: Line) => { const m = /^\[(\d{1,4})\](?=\s|$)/.exec(lineText(l)); return m ? +m[1] : 0; };
/** A bibliography's heading: "References", "REFERENCES", "7 References", "Bibliography", "Literature Cited", "Works Cited". */
// the head of a page's running text: past what may stand before it at the top of a page — the part's marker, figures and tables, a
// caption ("FIG. 7.", "Figure 3:", "Table 1."), an equation's number, a line of citations under a picture — its first paragraph: where a
// word broken at the foot of the page before goes on
const HEAD_OF_TEXT = new RegExp(String.raw`^((?:\s*(?:<h4 class="part">[^<]*<\/h4>|<div class="fig[^"]*">(?:(?!<\/div>)[\s\S])*<\/div>|<p class="(?:eqno|cites)">(?:(?!<\/p>)[\s\S])*<\/p>|<p>(?:FIG(?:URE)?|Fig(?:ure)?|TABLE|Table|Tab)\.?\s*(?:[\dIVXL]+|[A-Z]\d*)\b(?:(?!<\/p>)[\s\S])*<\/p>))*\s*<p>)(\p{Ll}[\p{L}\p{M}]*)([.,;:!?)\]]*)\s*`, 'u');
const BIB_HEAD = /^(?:(?:\d{1,2}|[IVXLC]{1,6}|[A-Z])\.?\s+)?(?:references?(?:\s+(?:and|&)\s+notes)?|bibliography|literature\s+cited|works\s+cited|references\s+cited|cited\s+literature)\s*:?$/i;
/** An alphabetic label of a reference, "[AS23]", "[CdP18]", "[ABC+20]" (amsalpha's, alpha's): the label. */
const ALPHA = /^\p{Lu}[\p{L}+\-]{0,8}\d{2,4}[a-z]?$/u;
const alphaLabel = (l: Line) => { const m = /^\[([^\]\s]{2,14})\](?=\s|$)/.exec(lineText(l)); return m && ALPHA.test(m[1]) ? m[1] : ''; };
/** A line that starts with a reference's label "12." (the Royal Society's, Vancouver's): its number. */
const dotLabel = (l: Line) => { const m = /^(\d{1,4})\.\s+\S/.exec(lineText(l)); return m ? +m[1] : 0; };
/** The first line of an author–year entry: a surname (with its particles) and a comma or initials, or a body's name before its
 *  year ("Smith, J.", "Roze D,", "van der Walt, S.", "ACER (2022"). */
const entryStart = (t: string) => /^(?:(?:van|von|de|der|den|del|della|di|da|du|la|le|ten|ter)\s+)*\p{Lu}[\p{L}\p{M}'’\-‐]+(?:\s+\p{Lu}[\p{L}\p{M}'’\-‐]+)?(?:,|\s+\p{Lu}{1,3}[,.\s]|\s*\()/u.test(t.trim())
  // (or initials first: "A. Abaskohi, A. Dabiriaghdam, …", "O. Chapelle. Modeling …", "J.-P. Serre and …" — abbrvnat's)
  || /^(?:\p{Lu}\.(?:[-‐]\p{Lu}\.)?\s*){1,3}(?:(?:van|von|de|der|den|del|della|di|da|du|la|le|ten|ter)\s+)*\p{Lu}[\p{L}\p{M}'’\-‐]+(?:,|\.|\s+and\b|\s*\()/u.test(t.trim());
/** A line's text as its layout is read: in picture mode the text it had before its expressions became pictures. */
const lineText = (l: Line) => l.stext ?? l.text;
/** An entry of a bibliography reads like one: a year, "et al.", a journal's abbreviation, a DOI or arXiv number. */
const bibLike = (t: string) => /\b(1[6-9]\d\d|20\d\d)[a-z]?\b|\bet al\b|\b(arXiv|doi|DOI|ISBN|Proc|Phys|Rev|Lett|J|Vol|vol|pp|Ann|Nat|Sci)\b\.?/.test(t);

/** Paragraphs and headings from the lines of one part of a page, in order. A short line that ends without a full stop
 *  keeps its line break (an address, a list of names, a title block); a hyphen at a line's end joins the word. A list of
 *  references — lines that start "[1]", "[2]", "[3]" … — is an entry a paragraph, whatever its lines' indents (LaTeX hangs
 *  the labels: a continuation line is indented after a line that ends "J."). */
function toHtml(lines: Line[], body: number, pagePitch: number, ctx?: RefContext): string {
  const out: string[] = [];
  // line pitch (top to top) is steadier than the gaps between line boxes
  const pitch = pagePitch || body * 1.2, left = Math.min(...lines.map((l) => l.x0)), width = Math.max(...lines.map((l) => l.x1)) - left;
  let para: Array<{ l: Line; join: string; cut: boolean }> = [], kind: 'p' | 'h' = 'p', prev: Line | null = null, hsize = 0;
  // the paragraph's place in a list of references: an entry's number, -1 the end of an entry begun before this part
  let paraRef = 0, paraAy = false, paraAlpha = '';
  const flush = () => {
    if (!para.length) return;
    const isH = kind === 'h';
    const html = para.map((x, k) => (k ? x.join : '') + lineHtml(x.l, !isH, x.cut)).join('').trim();
    // (a paragraph of a right-to-left script says so: the reader sets it from the right, its punctuation where it belongs)
    const dir = rtlText(para.map((x) => lineText(x.l)).join(' ')) ? ' dir="rtl"' : '';
    if (html && isH) out.push(`<h${hsize >= body * 1.6 ? 2 : 3}${dir}>${html}</h${hsize >= body * 1.6 ? 2 : 3}>`);
    else if (html) {
      let mark = '';
      if (ctx && paraRef > 0) {
        const l = para[0].l;
        ctx.refs.push({ n: paraRef, page: ctx.page, order: ctx.order, file: ctx.file, x0: l.x0, y0: l.y0, list: ctx.list, ay: paraAy ? entryKey(para.map((x) => lineText(x.l)).join(' ')) : undefined, alpha: paraAlpha || undefined });
        if (!paraAy && !paraAlpha) ctx.lastN = paraRef;
        mark += ENTRY(ctx.refs.length - 1);
      }
      // the PDF's links on the paragraph's lines (where a citation's number stands): where they lead
      const on = ctx ? ctx.links.filter((k) => { const cx = (k.x0 + k.x1) / 2, cy = (k.y0 + k.y1) / 2; return para.some(({ l }) => cy >= l.y0 && cy <= l.y1 && cx >= l.x0 - 1 && cx <= l.x1 + 1); }) : [];
      if (ctx && on.length) { ctx.cites.push(on); mark += CITES(ctx.cites.length - 1); }
      out.push(`<p${paraRef ? ' class="ref"' : ''}${dir}>${mark}${html}</p>`);
    }
    para = [];
  };
  // a heading: a line set larger than the text; a short bold line that ends no sentence — not a line of a bold paragraph (IEEE
  // sets its abstract in bold: a line of it that began with a capital was taken for a heading, the abstract cut in pieces); a
  // title in capitals of the text's size or smaller, centred or after its number (IEEE's sections in small capitals, "II.
  // PRELIMINARIES AND SYMBOLS", were run into their first paragraph, and a list of references took in "VIII. PROOFS" and the
  // appendix after it); an italic title after its letter or number, over a paragraph ("A. Proof of Proposition 1", IEEE's
  // subsections) — arXiv 2612.03851
  const right = left + width;
  const boldPara = (i: number) => {
    const l = lines[i], just = (q: Line) => q.x1 >= right - 1.5;
    const sameBold = (q: Line | undefined, below: boolean) => !!q && q.bold && Math.abs(q.size - l.size) <= 0.5 && Math.abs(q.x0 - l.x0) <= 1.5 * body
      && (below ? q.cy0 - l.cy0 : l.cy0 - q.cy0) > 0 && (below ? q.cy0 - l.cy0 : l.cy0 - q.cy0) <= 1.6 * l.size;
    return (just(l) && sameBold(lines[i + 1], true)) || (sameBold(lines[i - 1], false) && just(lines[i - 1]));
  };
  const NUMBERED = /^(?:[IVXLC]{1,6}|\d{1,2}(?:\.\d{1,2})*|[A-Z])\.?\s+/;
  const capsTitle = (l: Line) => {
    const t = lineText(l).trim(), core = t.replace(NUMBERED, ''), letters = core.match(/\p{L}/gu) || [];
    // (not in italics: a thesis's running head "6.2. CODE STRUCTURE", italic capitals over its page, is no title — p. 145)
    if (l.italic || letters.length < 4 || t.length > 70 || /[.,;:]$/.test(t) || l.size > body * 1.05 || letters.some((c) => c === c.toLowerCase())) return false;
    const centred = Math.abs((l.x0 + l.x1) / 2 - (left + right) / 2) <= 0.06 * width && l.x1 - l.x0 < 0.9 * width;
    return centred || (core !== t && l.x1 < right - 1.5);
  };
  // (not a line of names with their initials — "A. Researcher and B. Scientist", the authors under a title in italics, was made a
  // heading: the test paper two-column-paper.pdf, since this rule came in)
  const italicTitle = (i: number) => {
    const l = lines[i], t = lineText(l).trim(), n = lines[i + 1];
    return l.italic && !l.bold && /^(?:[A-Z]|\d{1,2}(?:\.\d{1,2})*)\.\s+\p{Lu}/u.test(t) && t.length < 70 && !/[.,;:]$/.test(t) && l.x1 < right - 0.15 * width && !!n && !n.italic && n.cy0 - l.cy0 <= 2.5 * body
      && !/\s\p{Lu}\.\s/u.test(t.replace(NUMBERED, ''));
  };
  const head = lines.map((l, i) => l.size >= body * 1.18 || (l.bold && lineText(l).length < 80 && !/[.,;:]$/.test(lineText(l)) && /^[\p{Lu}\d]/u.test(lineText(l)) && !boldPara(i)) || capsTitle(l) || italicTitle(i));
  // more than three such lines of one size in a row are text set larger than most of the page (a page that is mostly
  // footnotes), not a heading
  for (let i = 0; i < lines.length;) {
    if (!head[i]) { i++; continue; }
    let j = i; while (j < lines.length && head[j] && Math.abs(lines[j].size - lines[i].size) <= 0.5) j++;
    if (j - i > 3) for (let k = i; k < j; k++) head[k] = false;
    i = j;
  }
  // a bibliography without "[n]" labels (to-do #42i): from a heading "References" — in any size or style: LaTeX's econometrics
  // class sets it in small capitals of the text's size — to the next heading; an entry a paragraph: a label "12." (the Royal
  // Society's), else the first line of each at the list's left with its next lines indented (a hanging indent: natbib, A&A,
  // Chicago, APA, Econometrica), else blank space between entries
  let bibFrom = -1, bibTo = lines.length, ayStart: Set<number> | null = null, ayTail = -1;
  if (ctx) {
    const at = lines.findIndex((l) => { const t = lineText(l).trim(); return t.length <= 40 && BIB_HEAD.test(t); });
    if (at >= 0) { head[at] = true; bibFrom = at + 1; ctx.bib = { on: true, mode: '', n: 0 }; }
    else if (ctx.bib.on) bibFrom = 0;
    if (bibFrom >= 0) { const end = head.findIndex((h, i) => h && i >= bibFrom); if (end >= 0) bibTo = end; }
  }
  const region = bibFrom >= 0 ? lines.map((_, i) => i).filter((i) => i >= bibFrom && i < bibTo && !head[i]) : [];
  const alphas = ctx && region.length ? region.filter((i) => alphaLabel(lines[i])) : [];
  if (ctx && region.length && !region.some((i) => refLabel(lines[i]) > 0) && (ctx.bib.mode === 'alpha'
    || (ctx.bib.mode === '' && alphas.length >= 1 && (alphas.length >= 2 || alphas[0] === region[0])
      && alphas.map((s, k) => lines.slice(s, k + 1 < alphas.length ? alphas[k + 1] : Math.min(bibTo, s + 6)).map((l) => lineText(l)).join(' ')).filter(bibLike).length * 2 >= alphas.length))) {
    // (alphabetic labels: each starts an entry; the lines before the first, in a part after the list's first, end the entry begun
    // there)
    if (ctx.bib.mode !== 'alpha') ctx.list++;
    ctx.bib.mode = 'alpha';
  } else if (ctx && region.length && !region.some((i) => refLabel(lines[i]) > 0)) {
    // (labels set right-aligned — Springer's LNCS: "9." starts half an em right of "10." — are at the list's left too)
    const dots = region.filter((i) => dotLabel(lines[i]) > 0 && lines[i].x0 - Math.min(...region.map((j) => lines[j].x0)) <= 1.2 * body);
    const chained = dots.filter((i, k) => k > 0 && dotLabel(lines[i]) === dotLabel(lines[dots[k - 1]]) + 1).length;
    // ("1." labels: numbers in a row at the list's left, from 1 — or going on with the list of the part before)
    const dotTexts = dots.map((s, k) => lines.slice(s, k + 1 < dots.length ? dots[k + 1] : Math.min(bibTo, s + 6)).map((l) => lineText(l)).join(' '));
    const dotList = dots.length >= 1 && chained >= dots.length - 1 - Math.floor(dots.length / 4) && dotTexts.filter(bibLike).length * 2 >= dotTexts.length
      && (dots.length >= 3 || dotLabel(lines[dots[0]]) === (ctx.bib.mode === 'dot' ? ctx.refNext || 1 : 1));
    if (ctx.bib.mode === 'dot' || (ctx.bib.mode === '' && dotList)) ctx.bib.mode = 'dot';
    else {
      const L = Math.min(...region.map((i) => lines[i].x0));
      const flushed = region.filter((i) => lines[i].x0 - L <= 0.3 * body), ind = region.filter((i) => lines[i].x0 - L > 0.3 * body && lines[i].x0 - L <= 4 * body);
      // (which lines start the entries: with a hanging indent, the group whose lines read like an entry's start more often — a
      // list may indent its first lines instead; without one, a line that reads like an entry's start after an entry's end or
      // blank space)
      const like = (g: number[]) => (g.length ? g.filter((i) => entryStart(lineText(lines[i]))).length / g.length : 0);
      const hanging = ind.length >= Math.max(1, 0.15 * region.length) && flushed.length >= 1;
      const startsAt = (i: number, k: number) => {
        // (the first lines flush and the next ones indented, unless the indented ones read clearly more like an entry's start: a
        // title's line that runs on, "Linguistics (ACL Findings), 2024.", reads like a name with its bracket)
        if (hanging) return like(ind) < like(flushed) + 0.3 ? lines[i].x0 - L <= 0.3 * body : lines[i].x0 - L > 0.3 * body;
        const p = k > 0 ? lines[region[k - 1]] : null, t = lineText(lines[i]);
        if (!p) return entryStart(t) || ctx.bib.n === 0;
        const gapped = lines[i].cy0 - p.cy0 > pitch * 1.35 + 0.5 && lines[i].y0 - p.y1 > 0.35 * pitch;
        return gapped || (entryStart(t) && (/[.!?)\]]$/.test(lineText(p).trim()) || p.x1 < left + width - 2 * body));
      };
      const starts = region.filter((i, k) => startsAt(i, k));
      // (it is a bibliography when most of its entries read like one: an author and a year — else, an appendix the heading's
      // finder did not see, the lines are read as before)
      const texts = starts.map((s, k) => region.filter((i) => i >= s && (k + 1 >= starts.length || i < starts[k + 1])).map((i) => lineText(lines[i])).join(' '));
      const keyed = texts.filter((t) => entryKey(t)).length;
      // (a part of a list already found gets the benefit of the doubt: entries "in press", a part of one or two entries)
      const need = ctx.bib.mode === 'ay' ? (texts.length <= 2 ? 0 : 0.3 * texts.length) : Math.max(1, 0.6 * texts.length);
      if (starts.length && keyed >= need) {
        if (ctx.bib.mode !== 'ay') ctx.list++;
        ctx.bib.mode = 'ay';
        ayStart = new Set(starts);
        // (the lines before the first start: the end of an entry begun in the part before)
        ayTail = ctx.bib.n > 0 ? starts[0] : -1;
      } else if (ctx.bib.mode === 'ay' || (texts.length >= 3 && keyed === 0)) { ctx.bib.on = false; bibTo = bibFrom; }
    }
  }
  // a list of references: from the label that goes on with the list of the part before (the lines above it end the entry
  // begun there), or from the first of three labels in a row (n, n + 1, n + 2) whose entries read like references
  const labs = lines.map((l, i) => (head[i] ? 0 : refLabel(l) || (ctx?.bib.mode === 'dot' && i >= bibFrom && i < bibTo ? dotLabel(l) : 0)));
  let listFrom = -1, tail = 0;
  if (ctx && ctx.refNext > 1 && labs.includes(ctx.refNext)) {
    listFrom = labs.indexOf(ctx.refNext);
    if (!head.slice(0, listFrom).some(Boolean)) tail = listFrom;
  } else {
    for (let i = 0; i < lines.length && listFrom < 0; i++) {
      if (!labs[i]) continue;
      const chain = [i];
      for (let j = i + 1; j < lines.length && !head[j] && chain.length < 12; j++) if (labs[j] === labs[chain[chain.length - 1]] + 1) chain.push(j);
      if (chain.length < 3) continue;
      const texts = chain.map((s, k) => lines.slice(s, k + 1 < chain.length ? chain[k + 1] : Math.min(lines.length, s + 6)).map((l) => lineText(l)).join(' '));
      if (texts.filter(bibLike).length * 2 >= texts.length && texts.reduce((a, t) => a + t.length, 0) / texts.length <= 600) listFrom = i;
    }
    // (under a heading "References": the list's first label, however few entries the part holds — when they read like
    // references: a contents page under such a heading numbers its lines too)
    if (listFrom < 0 && region.length) {
      const chain = region.filter((i) => labs[i] > 0), texts = chain.map((s, k) => lines.slice(s, k + 1 < chain.length ? chain[k + 1] : Math.min(bibTo, s + 6)).map((l) => lineText(l)).join(' '));
      if (chain.length && labs[chain[0]] === 1 && texts.filter(bibLike).length * 2 >= texts.length) listFrom = chain[0];
    }
    // (a list that starts where the last one stopped is that list going on — something between them broke the thread)
    if (ctx && listFrom >= 0 && !(ctx.lastN > 0 && labs[listFrom] === ctx.lastN + 1)) ctx.list++;
  }
  let inList = false, expect = 0;
  for (const [li, l] of lines.entries()) {
    const isHead = head[li];
    if (li === listFrom) { inList = true; expect = labs[li]; }
    if (isHead) inList = false;
    // in a list of references a label starts an entry (up to three numbers on: a label lost in a picture), and nothing else
    // but a heading or blank space starts a paragraph
    const label = inList && labs[li] >= expect && labs[li] <= expect + 3 ? labs[li] : 0;
    // (an author–year entry: its first line starts it; without a hanging indent, blank space does)
    const ay = !!ayStart && !isHead && li >= bibFrom && li < bibTo;
    // (an entry with an alphabetic label: its label starts it)
    const alphaIn = ctx?.bib.mode === 'alpha' && !isHead && li >= bibFrom && li < bibTo, alpha = alphaIn ? alphaLabel(l) : '';
    const listed = !isHead && (inList || li < tail || ay || alphaIn);
    const ends = (p: Line) => /[.!?:"”)\]]$/.test(lineText(p));
    const gap = !!prev && l.cy0 - prev.cy0 > pitch * 1.35 + 0.5 && l.y0 - prev.y1 > 0.35 * pitch;   // blank space (a line with a tall formula has more room above it, but no gap)
    // (two pieces of one printed line — on one baseline, the second after the first: a note's words and the picture of the formula
    // set in them — go on with a space, never with a break or as a new paragraph)
    const sameRow = !!prev && !isHead && kind === 'p' && Math.abs(l.base - prev.base) <= 0.3 * Math.max(l.size, prev.size) && l.x0 >= prev.x1 - 1;
    const newBlock = sameRow ? false : listed ? !prev || kind === 'h' || label > 0 || (ay && ayStart!.has(li)) || !!alpha || (gap && li >= tail)
      : !prev || isHead !== (kind === 'h') || (isHead && Math.abs(l.size - hsize) > 0.5) || (Math.abs(l.size - prev.size) > 0.8 && ends(prev)) // caption → text (OCR layers vary the size line by line, so only after a sentence end)
      || (isHead && NUMBERED.test(lineText(l)) && (capsTitle(l) || italicTitle(li) || capsTitle(prev) !== capsTitle(l)))                                  // a numbered title under another ("VIII. PROOFS" over "A. Proof of …")
      || gap
      || (!isHead && ends(prev) && (l.x0 > prev.x0 + body * 0.8 || prev.x1 < prev.x0 + width * 0.8));               // indent / short last line
    if (newBlock) {
      flush(); kind = isHead ? 'h' : 'p'; hsize = l.size; para = [{ l, join: '', cut: false }];
      paraRef = ay ? (ayTail >= 0 && li < ayTail ? -1 : ++ctx!.bib.n) : alphaIn ? (alpha ? ++ctx!.bib.n : -1) : label || (li < tail ? -1 : 0);
      paraAy = ay && paraRef > 0; paraAlpha = alpha;
      if (label) expect = label + 1;
    } else {
      const pt = lineText(prev!), lt = lineText(l);
      let join = ' ';
      if (prev!.keep || l.keep) join = '<br/>';                                                    // contents: an entry a line
      else if (sameRow) join = ' ';                                                                // one printed line in pieces
      else if (urlGoesOn(pt, lt)) join = '';                                                   // a web address broken at the line's end
      else if (/\p{L}{2,}[-\u00AD]$/u.test(pt) && /^\p{Ll}/u.test(lt)
        && !(pt.endsWith('-') && keepsHyphen(/(\p{L}+)-$/u.exec(pt)?.[1] || '', /^\p{L}+/u.exec(lt)?.[0] || '', ctx?.vocab, lt.slice((/^\p{L}+/u.exec(lt)?.[0] || '').length)))) { join = ''; para[para.length - 1].cut = true; } // de-hyphenate ("experi-ment"; not "lattice-constrained")
      else if (/[-\u00AD]$/.test(pt)) join = '';                                                   // "e-reader": a one-letter prefix keeps its hyphen
      else if (!isHead && !listed && prev!.x1 < left + width * 0.7 && !/[,;]$/.test(pt)) join = '<br/>'; // a short line: its break is the author's
      para.push({ l, join, cut: false });
    }
    prev = l;
  }
  flush();
  if (ctx) ctx.refNext = inList ? expect : listFrom >= 0 ? 0 : ctx.refNext;
  // (a heading after the list ends the bibliography)
  if (ctx && bibFrom >= 0 && bibTo < lines.length) ctx.bib.on = false;
  return out.join('\n');
}

/** The references' pass (to-do #42): a citation's number in square brackets ("[2, 3]", "[5–8]") becomes a link to its entry
 *  in the bibliography, as EPUB 3 marks a note's reference (epub:type="noteref"), and each entry's label links back to where
 *  it was first cited (Kindle's pop-up notes want the two ways). Where the PDF links its citations (LaTeX's hyperref,
 *  Word's cross-references), a number is linked only when a link of the PDF on its paragraph leads to that entry — an
 *  interval [1, 2] in a sentence stays text; where it does not, a bracket of numbers that are all entries' is a citation of
 *  the next bibliography after it (one a chapter: its own). Returns the pages' HTML without the paragraphs' markers. */
export function linkReferences(pages: Array<{ file: string; html: string }>, ctx: RefContext): string[] {
  // (a picture's line of citations the pass did not reach — a document without references — is left out whole)
  const strip = (s: string) => s.replace(/<p class="cites">[^\u0006]*\u0006[\s\S]*?<\/p>\n?/g, '').replace(/\u0001\d+\u0002|\u0003\d+\u0004/g, '');
  const refs = ctx.refs;
  if (!refs.length) return pages.map((p) => strip(p.html));
  // an entry's id: its number, or its list's and its number when lists share numbers (a bibliography a chapter)
  const shared = new Set(refs.map((r) => r.n)).size < refs.length;
  const rid = refs.map((r) => (shared ? `ref-${r.list}-${r.n}` : `ref-${r.n}`));
  // where a link of the PDF leads: the entry on that page whose label stands at its destination (hyperref's is at the
  // entry's top, a little above its first line, at its left)
  const resolve = (d: PageLink) => {
    let best = -1, bs = Infinity;
    refs.forEach((r, i) => {
      if (r.page !== d.page) return;
      const dy = r.y0 - d.y, dx = Math.abs(r.x0 - d.x);
      if (dy < -8 || dy > 30 || dx > 80) return;
      const s = Math.abs(dy) + 0.3 * dx;
      if (s < bs) { bs = s; best = i; }
    });
    return best;
  };
  const pooled = ctx.cites.map((ds) => ds.map((d) => ({ i: resolve(d), t: d.text ?? '' })).filter((x) => x.i >= 0));
  const pools = pooled.map((p) => p.map((x) => x.i));
  const byLinks = pools.some((p) => p.length);
  // without links: the list after the citation's page (else the last one), its entries by number
  type List = { first: number; byN: Map<number, number> };
  const lists = new Map<number, List>();
  refs.forEach((r, i) => {
    let L = lists.get(r.list);
    if (!L) lists.set(r.list, (L = { first: r.order, byN: new Map() }));
    if (!r.ay && !r.alpha && !L.byN.has(r.n)) L.byN.set(r.n, i);
  });
  const listAfter = (order: number): List => {
    let best: List | null = null;
    for (const L of lists.values()) if (L.first >= order && (!best || L.first < best.first)) best = L;
    return best || [...lists.values()].reduce((a, b) => (b.first > a.first ? b : a));
  };
  const cited = refs.map(() => 0), firstCite: string[] = refs.map(() => ''), hasAy = refs.some((r) => !!r.ay), hasAlpha = refs.some((r) => !!r.alpha);
  const CITE = /\[(\s*\d{1,4}(?:\s*[–‒-]\s*\d{1,4})?(?:\s*[,;]\s*\d{1,4}(?:\s*[–‒-]\s*\d{1,4})?)*\s*)\]/g;
  /** the text of a paragraph's HTML (outside tags, not inside <sup>, <sub> or a link) with its citations linked: `pick` gives
   *  the entries of a bracket's numbers, or null when the bracket is no citation */
  // (a link of the PDF to a web address does not hide a citation under it — a publisher's "[1]" linked to its DOI: the citation is
  // linked to its entry, and `unnestLinks` takes the web link off the citation)
  const linkText = (html: string, file: string, pick: (nums: number[]) => number[] | null, guard: boolean) => {
    let depth = 0;
    const open: boolean[] = [];
    return html.split(/(<[^>]+>)/).map((seg) => {
      if (seg.startsWith('<')) {
        if (/^<(sup|sub|a)\b/.test(seg)) { const c = !seg.startsWith('<a class="url"'); open.push(c); if (c) depth++; }
        else if (/^<\/(sup|sub|a)>/.test(seg)) { if (open.pop() ?? true) depth--; }
        return seg;
      }
      if (depth > 0) return seg;
      return seg.replace(CITE, (whole: string, inner: string, at: number, all: string) => {
        // (without the PDF's links: not an interval after a relation, "t ∈ [1, 2]")
        if (guard && /[∈∉=<>≤≥⊂⊆⊃⊇×∪∩→↦]\s*$/.test(all.slice(0, at))) return whole;
        const idx = pick(inner.match(/\d{1,4}/g)!.map(Number));
        if (!idx) return whole;
        let k = 0;
        return `[${inner.replace(/\d{1,4}/g, (num: string) => {
          const i = idx[k++];
          const id = `cite-${rid[i].slice(4)}-${++cited[i]}`;
          if (!firstCite[i]) firstCite[i] = `${file}#${id}`;
          return `<a epub:type="noteref" href="${refs[i].file}#${rid[i]}" id="${id}">${num}</a>`;
        })}]`;
      });
    }).join('');
  };
  const PARA = /(<p(?: class="([^"]*)")?(?: dir="rtl")?>)([\s\S]*?)(<\/p>)/g;   // (a paragraph of a right-to-left script says so)
  // raised numbers where the PDF links none of its citations — Nature's, Science's and the ACS's style without hyperref
  // ("…distribution.⁴", "Zhao et al.¹⁸", "measurements. ¹⁻³": arXiv 2612.02191, its 32 citations linked to nothing): only in a
  // document whose raised numbers, read in order, are such citations — the style numbers its references in the order they are first
  // cited, so the numbers come new 1, 2, 3 … (ranges counted whole) —, every number an entry of the numbered list after it; never a
  // footnote's mark (a note with that label on the page), a power of a letter or a unit (R², m², cm²), nor a mark before the
  // paper's first heading (the authors' affiliations)
  const SUP = /([\p{L}.,;:)\]’”'"%](?:<\/[ib]>)*)(\s?)<sup>(\d{1,4}(?:\s*[–‒-]\s*\d{1,4})?(?:\s*[,;]\s*\d{1,4}(?:\s*[–‒-]\s*\d{1,4})?)*)<\/sup>/gu;
  const UNITS = new Set(['cm', 'mm', 'km', 'nm', 'µm', 'μm', 'pm', 'fm', 'ms', 'µs', 'μs', 'ns', 'ps', 'fs', 'kg', 'mg', 'µg', 'μg', 'Hz', 'kHz', 'MHz', 'GHz', 'THz', 'eV', 'keV', 'MeV', 'GeV', 'TeV', 'mol', 'Pa', 'kPa', 'MPa', 'GPa', 'rad', 'sr', 'ft', 'yd']);
  const expand = (inner: string) => inner.split(/\s*[,;]\s*/).flatMap((q) => { const r = q.split(/\s*[–‒-]\s*/).map(Number); return r.length === 2 && r[1] > r[0] && r[1] - r[0] <= 100 ? Array.from({ length: r[1] - r[0] + 1 }, (_, i) => r[0] + i) : r; });
  const noteLabels = (html: string) => new Set([...html.matchAll(/<p class="fnote"[^>]*>\s*(?:<sup>(?:<[ib]>)*(\d{1,3})(?:<\/[ib]>)*<\/sup>|(\d{1,3})(?=\s))/g)].map((m) => m[1] || m[2]));
  /** a raised number at `at` in a paragraph (the whole match `len` long) that may be a citation */
  const supCite = (str: string, at: number, len: number, pre: string, inner: string, labels: Set<string>) => {
    if ((inner.match(/\d{1,4}/g) || []).some((n) => labels.has(n))) return false;
    const after = str[at + len];
    if (after !== undefined && !/[\s.,;:)\]<]/u.test(after)) return false;
    if (/\p{L}/u.test(pre[0])) { const w = /(\p{L}+)$/u.exec(str.slice(0, at + pre.length).replace(/<[^>]+>/g, ''))?.[1] || ''; if (w.length < 2 || UNITS.has(w)) return false; }
    return true;
  };
  const headAt = (html: string) => { const i = html.search(/<h\d[ >]/); return i < 0 ? 0 : i; };
  let supOn = false;
  if (!byLinks && lists.size) {
    const firsts: number[] = [], seen = new Set<number>();
    let missing = 0;
    pages.forEach((pg, order) => {
      const L = listAfter(order), labels = noteLabels(pg.html), head = order === 0 ? headAt(pg.html) : 0;
      for (const pm of pg.html.matchAll(PARA)) {
        if (pm[2] || pm.index! < head) continue;
        for (const m of pm[3].matchAll(SUP)) {
          if (!supCite(pm[3], m.index!, m[0].length, m[1], m[3], labels)) continue;
          for (const n of expand(m[3])) { if (!L.byN.has(n)) missing++; if (!seen.has(n)) { seen.add(n); firsts.push(n); } }
        }
      }
    });
    supOn = firsts.length >= 5 && firsts.filter((n, k) => Math.abs(n - (k + 1)) <= 2).length >= 0.8 * firsts.length && missing <= 0.05 * firsts.length;
  }
  const linked = pages.map((pg, order) => pg.html.replace(PARA, (whole: string, open: string, cls: string | undefined, body: string, close: string, at: number) => {
    if (cls && cls !== 'ref' && cls !== 'fnote' && cls !== 'cites') return whole;
    const free = !cls || cls === 'fnote' || cls === 'cites';
    const entry = /^\u0003\d+\u0004/.test(body), cites = /\u0001(\d+)\u0002/.exec(body);
    // the entry's own label is no citation
    const label = entry ? /^(?:\u0003\d+\u0004)?(?:\u0001\d+\u0002)?(?:<[^>]+>)*(?:\[\d+\]|\d+\.(?=\s)|\[\p{Lu}[\p{L}+\-]{0,8}\d{2,4}[a-z]?\])/u.exec(body)?.[0] || '' : '';
    let rest = body.slice(label.length);
    if (byLinks) {
      // each link of the PDF on the paragraph stands for one number: a bracket is a citation when every number in it has a
      // link of its own to its entry ("[2]" cited, then "the interval [1, 2]": the 2's link is used)
      if (cites) {
        const pool = pools[+cites[1]], under = pooled[+cites[1]].map((x) => x.t), used = pool.map(() => false);
        // (`own`: the link must stand on the number itself — the digits under it are that number)
        const pick = (nums: number[], own = false) => {
          const take: number[] = [];
          for (const n of nums) {
            const j = pool.findIndex((i, q) => !used[q] && !take.includes(q) && refs[i].n === n && !refs[i].ay && !refs[i].alpha && (!own || (under[q].match(/\d{1,4}/g) || ([] as string[])).includes(String(n))));
            if (j < 0) return null;
            take.push(j);
          }
          for (const q of take) used[q] = true;
          return take.map((q) => pool[q]);
        };
        rest = linkText(rest, pg.file, pick, false);
        // and raised numbers — Nature's, Science's and the cite package's citations, "antiferromagnets¹⁻⁵", "polarization¹⁹" —
        // right after a word, a bracket or the sentence's punctuation: a raised number is a footnote's mark or an exponent as
        // often, so only where the PDF links each of its numbers to its entry (arXiv 2612.01564: none of 56 citations was linked),
        // with a link that stands on the number — REVTeX's author footnote ("∗") sits at the head of the bibliography, and its
        // link, on the same line as the affiliations' "¹", leads right above entry 1 (arXiv 2612.01491, p. 1)
        rest = rest.replace(/([\p{L}.,;:)\]’”'"%](?:<\/[ib]>)*)<sup>(\d{1,4}(?:\s*[–‒-]\s*\d{1,4})?(?:\s*[,;]\s*\d{1,4}(?:\s*[–‒-]\s*\d{1,4})?)*)<\/sup>/gu,
          (whole: string, pre: string, inner: string) => {
            const idx = pick(inner.match(/\d{1,4}/g)!.map(Number), true);
            if (!idx) return whole;
            let k = 0;
            return `${pre}<sup>${inner.replace(/\d{1,4}/g, (num: string) => {
              const i = idx[k++], id = `cite-${rid[i].slice(4)}-${++cited[i]}`;
              if (!firstCite[i]) firstCite[i] = `${pg.file}#${id}`;
              return `<a epub:type="noteref" href="${refs[i].file}#${rid[i]}" id="${id}">${num}</a>`;
            })}</sup>`;
          });
      }
    } else if (free) {
      const L = listAfter(order);
      rest = linkText(rest, pg.file, (nums) => { const out = nums.map((n) => L.byN.get(n) ?? -1); return out.some((i) => i < 0) ? null : out; }, true);
      if (supOn && !cls && !(order === 0 && at < headAt(pg.html))) {
        const labels = noteLabels(pg.html);
        rest = rest.replace(SUP, (w: string, pre: string, sp: string, inner: string, off: number, str: string) => {
          if (!supCite(str, off, w.length, pre, inner, labels)) return w;
          const idx = inner.match(/\d{1,4}/g)!.map((n) => L.byN.get(+n) ?? -1);
          if (idx.some((i) => i < 0)) return w;
          let k = 0;
          return `${pre}${sp}<sup>${inner.replace(/\d{1,4}/g, (num: string) => {
            const i = idx[k++], id = `cite-${rid[i].slice(4)}-${++cited[i]}`;
            if (!firstCite[i]) firstCite[i] = `${pg.file}#${id}`;
            return `<a epub:type="noteref" href="${refs[i].file}#${rid[i]}" id="${id}">${num}</a>`;
          })}</sup>`;
        });
      }
    }
    // alphabetic labels ("[AS23]", "[AS23, Theorem 1.1]", "[BN83; CdP18]"): each label of an entry of the list after the page
    // (else the last) is linked where it starts a part of a bracket
    if (hasAlpha && free) {
      const L = listAfter(order), byLabel = new Map<string, number>();
      refs.forEach((r, i) => { if (r.alpha && lists.get(r.list) === L && !byLabel.has(r.alpha)) byLabel.set(r.alpha, i); });
      let depth = 0;
      rest = rest.split(/(<[^>]+>)/).map((seg) => {
        if (seg.startsWith('<')) { if (/^<(sup|sub|a)\b/.test(seg)) depth++; else if (/^<\/(sup|sub|a)>/.test(seg)) depth--; return seg; }
        if (depth > 0) return seg;
        return seg.replace(/\[([^\[\]]{2,200})\]/g, (whole: string, inner: string) => {
          let any = false;
          const out = inner.replace(/(^|[,;]\s*)(\p{Lu}[\p{L}+\-]{0,8}\d{2,4}[a-z]?)(?![\p{L}\d])/gu, (w: string, pre: string, lab: string) => {
            const i = byLabel.get(lab);
            if (i === undefined) return w;
            any = true;
            const id = `cite-${rid[i].slice(4)}-${++cited[i]}`;
            if (!firstCite[i]) firstCite[i] = `${pg.file}#${id}`;
            return `${pre}<a epub:type="noteref" href="${refs[i].file}#${rid[i]}" id="${id}">${lab}</a>`;
          });
          return any ? `[${out}]` : whole;
        });
      }).join('');
    }
    // author–year citations (to-do #42i): of the entries of the bibliography after the page (else the last), the one each names;
    // the PDF's own links on the paragraph decide between entries that fit alike
    if (hasAy && free) {
      const L = listAfter(order), keys = refs.map((r) => (r.ay && lists.get(r.list) === L ? r.ay : null));
      const pool = cites ? new Set(pools[+cites[1]]) : undefined;
      rest = linkCitations(rest, (c) => resolveCite(c, keys, pool && pool.size ? pool : undefined), (i) => {
        const id = `cite-${rid[i].slice(4)}-${++cited[i]}`;
        if (!firstCite[i]) firstCite[i] = `${pg.file}#${id}`;
        return `<a epub:type="noteref" href="${refs[i].file}#${rid[i]}" id="${id}">`;
      }).html;
    }
    // a picture's line of citations: only those linked to an entry stay (a year in a table's cell, "[0, 1]", are none); none, no line
    if (cls === 'cites') {
      const at = rest.indexOf('\u0006'), items = rest.slice(at + 1).split(/\s*\u0005\s*/).map((x) => x.trim()).filter((x) => x.includes('epub:type="noteref"'));
      return items.length ? open + rest.slice(0, at) + ' ' + items.join('; ') + close : '';
    }
    return open + label + rest + close;
  }));
  // the entries: their ids, and their labels linked back to where each was first cited
  return linked.map((html) => strip(html
    .replace(/<p class="ref"( dir="rtl")?>\u0003(\d+)\u0004((?:\u0001\d+\u0002)?(?:<[^>]+>)*)(?:\[(\d+|\p{Lu}[\p{L}+\-]{0,8}\d{2,4}[a-z]?)\]|(\d+)\.(?=\s))/gu, (_w: string, dir: string | undefined, i: string, pre: string, n: string | undefined, d: string | undefined) => {
      const k = +i, lab = n ? `[${n}]` : `${d}.`, back = firstCite[k] ? `<a epub:type="backlink" href="${firstCite[k]}">${lab}</a>` : lab;
      return `<p class="ref" id="${rid[k]}" epub:type="endnote"${dir || ''}>${pre}${back}`;
    })
    // an author–year entry: its authors and year a link back to where it was first cited
    .replace(/<p class="ref"( dir="rtl")?>\u0003(\d+)\u0004((?:\u0001\d+\u0002)?)([^<]*)/g, (_w: string, dir: string | undefined, i: string, pre: string, head: string) => {
      const k = +i, y = firstCite[k] ? /(?<![\p{L}\p{N}])(?:1[5-9]\d\d|20\d\d)[a-z]?(?![\p{L}\p{N}])/u.exec(head) : null;
      const back = y && y.index < 400 ? `<a epub:type="backlink" href="${firstCite[k]}">${head.slice(0, y.index + y[0].length)}</a>${head.slice(y.index + y[0].length)}` : head;
      return `<p class="ref" id="${rid[k]}" epub:type="endnote"${dir || ''}>${pre}${back}`;
    })));
}

/** A footnote's label at the start of a line (to-do #42h): a raised mark — a number, a letter, ∗ † ‡ § ¶ ‖ # — or one of the
 *  symbols at the text's height followed by a space ("* Corresponding author"), with the note's text after it. */
const NOTE_LABEL = /^(?:\d{1,3}|[a-z]|[∗*†‡§¶‖#]{1,3})$/u;
export function noteLabel(l: Line, plain = false): string | null {
  const rs = l.runs.filter((r) => !('t' in r) || r.t.trim());
  const r = rs[0];
  if (!r) return null;
  if ('t' in r) {
    const t = r.t.trim();
    if (r.sup) return rs.length > 1 && NOTE_LABEL.test(t) ? t : null;
    // (and, under a footnote rule, a number at the text's height: "1 A footnote that …" — `plain`)
    return /^([∗*†‡§¶‖])\s+\S/u.exec(r.t.trimStart())?.[1] ?? (plain ? /^(\d{1,3})\s+\S/u.exec(r.t.trimStart())?.[1] ?? null : null);
  }
  // (a mark drawn: arvix1's ∗ of a maths font, a picture in either setting)
  const t = (r.parts || []).map((p) => p.text).join('').trim();
  return rs.length > 1 && t && (r.parts || []).every((p) => p.script === 1 || /^[∗*†‡§¶‖]+$/u.test(p.text.trim())) && NOTE_LABEL.test(t) ? t : null;
}

/** A page's footnotes linked both ways (to-do #42h — the owner, 3 Dec 2026: "I want, citations, footnotes, everything!!!"):
 *  each note under the page's footnote rule (`<p class="fnote">`, from the line with its label) and the mark with the same
 *  label in the text before it — the last such mark set after a word or a sign ("product.¹", an author's "Feri∗"; an
 *  affiliation's number in the title block comes before it), never one inside a note or a link. The mark becomes a link to
 *  the note (epub:type="noteref"), the note's label a link back (epub:type="backlink"): Kindle's pop-up notes want the two
 *  ways. The notes stay where they stand, visible on every reader; a note whose mark is not found stays as it is. */
export function linkNotes(html: string, pageNo: number): string {
  const OPEN = '<p class="fnote"';
  // a label or a mark: raised text, or a picture of a raised mark (its class "m", its description "^∗")
  const IMG = String.raw`<img\b(?=[^>]*\bclass="m\b)[^>]*?\balt="\^?([^"]{1,3})"[^>]*\/>`;
  // (or a number at the text's height, followed by the note: "1 A footnote that …")
  const LABEL_AT = new RegExp(String.raw`^(<sup>(?:<[ib]>)*([^<]{1,3})(?:<\/[ib]>)*<\/sup>|${IMG}|(\d{1,3})(?=\s))`);
  // a raised label, or a formula's picture (its description), or raised labels apart by commas — an author's "Yunes^{1,¶}": an
  // affiliation and a note (once the ¶ stayed text beside its "1," the note was linked to nothing: arXiv 2612.02660, p. 1)
  const LAB = String.raw`(?:<[ib]>)*[^<,]{1,3}(?:<\/[ib]>)*`;
  const CAND = new RegExp(String.raw`<sup>(?:<[ib]>)*([^<]{1,3})(?:<\/[ib]>)*<\/sup>|<img\b(?=[^>]*\bclass="m\b)[^>]*?\balt="([^"]*)"[^>]*\/>|<sup>((?:${LAB},\s?)+${LAB})<\/sup>`, 'g');
  // a note that runs on under the next column's rule (the Federal Register sets its notes across three columns) joins its
  // start: a note under a rule without a label, after a note of this page
  for (let from = 0; ;) {
    const hr = html.indexOf('<hr class="fn"/>', from);
    if (hr < 0) break;
    from = hr + 1;
    const m = /^<hr class="fn"\/>\s*<p class="fnote"(?: dir="rtl")?>([\s\S]*?)<\/p>/.exec(html.slice(hr));
    const prevOpen = html.lastIndexOf(OPEN, hr), prevClose = prevOpen < 0 ? -1 : html.indexOf('</p>', prevOpen);
    if (!m || LABEL_AT.test(m[1]) || prevOpen < 0 || prevClose < 0 || prevClose > hr) continue;
    const head = html.slice(prevOpen, prevClose), cont = m[1];
    // (a word broken at the column's end: its halves joined)
    const glued = /\p{L}-$/u.test(head) && /^\p{Ll}/u.test(cont) ? head.slice(0, -1) + cont : head + ' ' + cont;
    html = html.slice(0, prevOpen) + glued + html.slice(prevClose, hr) + '<hr class="fn"/>' + html.slice(hr + m[0].length);
  }
  let k = 0;
  for (let i = 0; ; i++) {
    // the i-th note, found again in the page as it now stands (a note linked already has its id)
    let at = -1;
    for (let j = 0, from = 0; j <= i; j++) { at = html.indexOf(OPEN, from); if (at < 0) break; from = at + OPEN.length; }
    if (at < 0) break;
    // (a note linked already has its id; one of a right-to-left script says so, and keeps saying so)
    const tagEnd = html.indexOf('>', at), dir = html.slice(at + OPEN.length, tagEnd);
    if (dir && dir !== ' dir="rtl"') continue;
    const open = tagEnd + 1, lm = LABEL_AT.exec(html.slice(open));
    if (!lm) continue;
    const label = (lm[2] ?? lm[3] ?? lm[4]).trim();
    // the marks before it with its label, outside notes and links, best first: raised after a word (two letters and more, or
    // one of the text's own — "balloon B¹") or a sign, or a picture of the raised label alone ("Feri∗", "p₀ ⁶"); raised after
    // a bracket or a picture; raised after a lone italic letter ("resonances i⁹" — a formula's exponent as often); last, a
    // formula's picture that ends with the label raised (TeX gives "σ_gg²" no sign of which it is: the picture is the link).
    // Never after a digit (10⁴). The last of the best.
    const before = html.slice(0, at), lre = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // (in a picture's description too: "10^4" is a number's power, "σ_{gg}^4" may be the mark)
    const inAlt = new RegExp(String.raw`(?:^|[^\d])\^\{?${lre}\}?$`);
    let best: { at: number; len: number; tier: number } | null = null, inNote = false, inA = 0, last = 0;
    for (const mm of before.matchAll(CAND)) {
      for (const t of before.slice(last, mm.index).matchAll(/<(\/?)(p|a)\b([^>]*)>/g)) {
        if (t[2] === 'p') inNote = !t[1] && /class="fnote"/.test(t[3]);
        else inA += t[1] ? -1 : 1;
      }
      last = mm.index!;
      if (inNote || inA > 0) continue;
      let tier: number, at0 = mm.index!, len0 = mm[0].length;
      if (mm[3] !== undefined) {
        // (one of the labels: the one that is this note's, linked alone — below a label raised alone, so that the text's own mark,
        // after the authors' lines, wins)
        const items = [...mm[3].matchAll(new RegExp(LAB, 'g'))].filter((q) => q[0].replace(/<[^>]+>/g, '').trim() === label);
        if (!items.length) continue;
        const it = items[items.length - 1], prev = before.slice(Math.max(0, mm.index! - 400), mm.index).replace(/<[^>]+>/g, '').trimEnd();
        if (!/\p{L}{2}$/u.test(prev)) continue;
        at0 = mm.index! + '<sup>'.length + it.index!; len0 = it[0].length; tier = 2;
      } else if (mm[1] !== undefined) {
        if (mm[1].trim() !== label) continue;
        const tail = before.slice(Math.max(0, mm.index! - 400), mm.index).replace(/^[^<]*>/, '');
        const prev = tail.replace(/<img\b[^>]*>/g, '\uFFFC').replace(/<[^>]+>/g, '').trimEnd();
        const italic = /<\/i>\s*$/.test(tail);
        tier = /\p{L}{2}$/u.test(prev) || (/(?:^|[^\p{L}])\p{L}$/u.test(prev) && !italic) || /[.,;:!?’”"'»]$/u.test(prev) ? 3
          : /[)\]\uFFFC]$/u.test(prev) ? 2 : /(?:^|[^\p{L}])\p{L}$/u.test(prev) ? 1 : -1;
      } else tier = mm[2] === '^' + label ? 3 : inAlt.test(mm[2]) ? 0 : -1;
      if (tier < 0) continue;
      if (!best || tier >= best.tier) best = { at: at0, len: len0, tier };
    }
    if (!best) continue;
    const id = `fn-${pageNo}-${++k}`, ref = `fnref-${pageNo}-${k}`;
    const wrap = (x: string, attrs: string) => (x.startsWith('<sup>') ? x.replace(/^<sup>([\s\S]*)<\/sup>$/, `<sup><a ${attrs}>$1</a></sup>`) : `<a ${attrs}>${x}</a>`);
    const mark = wrap(html.slice(best.at, best.at + best.len), `epub:type="noteref" href="#${id}" id="${ref}"`);
    const lab = wrap(lm[1], `epub:type="backlink" href="#${ref}"`);
    html = html.slice(0, best.at) + mark + html.slice(best.at + best.len, at) + `<p class="fnote" id="${id}" epub:type="footnote"${dir}>` + lab + html.slice(open + lm[1].length);
  }
  return html;
}

/** Boxes that touch or overlap (within `pad`) become one, until no two touch. */
function mergeBoxes(boxes: Fig[], pad = 4): Fig[] {
  const out = boxes.map((b) => ({ ...b }));
  for (let again = true; again;) {
    again = false;
    for (let a = 0; a < out.length && !again; a++) for (let b = a + 1; b < out.length; b++) {
      const p = out[a], q = out[b];
      if (q.x0 < p.x1 + pad && q.x1 > p.x0 - pad && q.y0 < p.y1 + pad && q.y1 > p.y0 - pad) {
        p.x0 = Math.min(p.x0, q.x0); p.y0 = Math.min(p.y0, q.y0); p.x1 = Math.max(p.x1, q.x1); p.y1 = Math.max(p.y1, q.y1);
        out.splice(b, 1); again = true; break;
      }
    }
  }
  return out;
}

/** Running text: a line of words (a column's, a paragraph's) — five words of two letters and more, and two of them words of the
 *  text, on its baseline, in a text font (`textWords`). (Not the letters of a formula: a row of a display whose fractions hold a
 *  sum with "N_life", "t_now" and "exp" — arXiv 2610.22896's (D15) – (D17) — has five "words" by its subscripts, its maths
 *  italic's "Nmλ", "pt" and its operator names, and none of the text; read as running text, its numerators were no fraction's
 *  pieces, the display's "=" and its small fractions "formulas set in a sentence", and the summand of (D16) was written as text
 *  between the display's pictures. Two of the text are enough: a sentence's line full of maths has few — "For n ≥ k + 1, since
 *  min{k, n − 1} = k, we have" four (arXiv 2611.10574, p. 36), "eventually εn ≤ ε, hence (1 − ε) ≤ (1 − εn) and" three
 *  (2612.01032, p. 31), "R0,0 = 0, Rt,0 = (1 + Rt−1,0)Lt, for all t = 1, 2, …" two (2612.02773, p. 5): needing five, they were
 *  taken for a display's rows and drawn into the display beside them.) */
const running = (l: Line) => l.frags.length === 1 && l.text.length >= 40 && (l.text.match(/\p{L}{2,}/gu) || []).length >= 5 && textWords(l) >= 2;
/** Words of two letters and more in a text of a text font, but operators' names ("exp", "log") and a word at either end glued to
 *  the letters of the text before or after it (`head`, `tail`). */
function textWordsIn(t: string, head = false, tail = false): number {
  return [...t.matchAll(/\p{L}{2,}/gu)].filter((m) => !OPNAME.test(m[0]) && !(head && m.index === 0) && !(tail && m.index! + m[0].length === t.length)).length;
}
/** The words of a line that stand on their own: letters of `min` and more inside one text run on its baseline — not glued to a
 *  letter of another run (the subscript "life" of N_life set at its letter's size, TeX's smallest, in a fraction's denominator:
 *  "Nlife" is no word), not an operator's name. */
function ownWords(l: Line, min = 3): string[] {
  const at: Array<[number, number, Run]> = [];
  let pos = 0, text = '';
  for (const r of l.runs) { const t = 'pic' in r ? '\uFFFC' : r.t; at.push([pos, pos + t.length, r]); pos += t.length; text += t; }
  const out: string[] = [];
  for (const m of text.matchAll(/\p{L}+/gu)) {
    const a = m.index!, b = a + m[0].length, r = at.find(([x, y]) => a >= x && b <= y)?.[2];
    if (r && !('pic' in r) && !r.sup && !r.sub && m[0].length >= min && !OPNAME.test(m[0])) out.push(m[0]);
  }
  return out;
}
/** The words of the text a line holds on its baseline (`Run.tw`). */
const textWords = (l: Line) => l.runs.reduce((n, r) => n + ('pic' in r || r.sup || r.sub ? 0 : r.tw || 0), 0);
/** Where a line's text stands: its box, cut to its text band with room for raised and lowered marks (a maths font's glyph boxes,
 *  a sum's limits reach far above and below the line's text). */
function bandOf(l: Line): Box {
  return l.cy1 > l.cy0 ? { x0: l.x0, y0: Math.max(l.y0, l.cy0 - 0.3 * l.size), x1: l.x1, y1: Math.min(l.y1, l.cy1 + 0.3 * l.size) } : l;
}
/** A page's text columns, from its running lines (clusters of overlapping extents, three lines and more): their extent, and
 *  where their lines start and end — the most common left and right edges of the running lines (a justified paragraph's
 *  lines end at the column's right edge; an overfull line or a paragraph's first line does not move the edge). */
function textColumns(lines: Line[]): Array<{ x0: number; x1: number; left: number; right: number }> {
  const groups: Line[][] = [];
  for (const l of lines.filter(running).sort((a, b) => a.x0 - b.x0)) { const g = groups[groups.length - 1]; if (g && l.x0 <= Math.max(...g.map((q) => q.x1)) + 1) g.push(l); else groups.push([l]); }
  const mode = (xs: number[]) => { const n = new Map<number, number>(); for (const x of xs) n.set(Math.round(x), (n.get(Math.round(x)) || 0) + 1); const best = [...n].sort((a, b) => b[1] - a[1])[0][0]; return median(xs.filter((x) => Math.abs(x - best) <= 1)); };
  return groups.filter((g) => g.length >= 3).map((g) => ({ x0: Math.min(...g.map((l) => l.x0)), x1: Math.max(...g.map((l) => l.x1)), left: mode(g.map((l) => l.x0)), right: mode(g.map((l) => l.x1)) }));
}
/** The gutters between a page's text columns, from its running lines: the lines' extents sorted from the left and joined where
 *  they overlap; two neighbouring columns of three lines and more, 6 pt apart or more, have a gutter between them. */
function columnGutters(lines: Line[]): Array<[number, number]> {
  const cols: Array<[number, number, number]> = [];
  for (const l of lines.filter(running).sort((a, b) => a.x0 - b.x0)) { const c = cols[cols.length - 1]; if (c && l.x0 <= c[1] + 1) { c[1] = Math.max(c[1], l.x1); c[2]++; } else cols.push([l.x0, l.x1, 1]); }
  const out: Array<[number, number]> = [];
  for (let i = 1; i < cols.length; i++) if (cols[i - 1][2] >= 3 && cols[i][2] >= 3 && cols[i][0] - cols[i - 1][1] >= 6) out.push([cols[i - 1][1], cols[i][0]]);
  return out;
}

/** The gutters the reading order keeps a jutting box out of: [left edge, right edge, top, bottom]. From the running lines no
 *  wider than 0.6 of the text (a caption or an abstract set across the page is no column's — on a page with one, columnGutters()
 *  finds none), grouped by where they start (an indent, a centred line stay in their column); a column of three lines and more
 *  ends where most of its lines end (its 80th percentile — an overfull formula line that runs into the gutter does not move it)
 *  and the next starts where its lines start (the 10th percentile), 6 pt apart and more; only between the tops and bottoms of
 *  the two columns' lines (a page's one-column part below is not cut). */
function orderGutters(lines: Line[]): Array<[number, number, number, number]> {
  const run = lines.filter(running);
  if (run.length < 6) return [];
  const lo = Math.min(...run.map((l) => l.x0)), tw = Math.max(...run.map((l) => l.x1)) - lo;
  const col = run.filter((l) => l.x1 - l.x0 <= 0.6 * tw).sort((a, b) => a.x0 - b.x0);
  const groups: Line[][] = [];
  for (const l of col) { const g = groups[groups.length - 1]; if (g && l.x0 - g[g.length - 1].x0 <= Math.max(36, 0.12 * tw)) g.push(l); else groups.push([l]); }
  const pct = (xs: number[], q: number) => { const b = [...xs].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; };
  const cols = groups.filter((g) => g.length >= 3);
  const out: Array<[number, number, number, number]> = [];
  const sz = median(run.map((l) => l.size));
  for (let i = 1; i < cols.length; i++) {
    const a = cols[i - 1], b = cols[i], ga = pct(a.map((l) => l.x1), 0.8), gb = pct(b.map((l) => l.x0), 0.1);
    if (gb - ga < 6) continue;
    let y0 = Math.min(...a.map((l) => l.y0), ...b.map((l) => l.y0)), y1 = Math.max(...a.map((l) => l.y1), ...b.map((l) => l.y1));
    // (to the head and the foot of the two columns, whatever kind of line stands there — lines wholly on one side of the gutter, one
    // after another: a display at the foot of each column, (10) and (14) side by side under the columns' last lines of words, was
    // outside the gutter, and the two were joined across it into one picture — the page's columns were then read across at their
    // tops, arXiv 2611.10333, p. 3; a block set across the page stops it)
    const ax0 = Math.min(...a.map((l) => l.x0)), bx1 = Math.max(...b.map((l) => l.x1)), mid = (ga + gb) / 2;
    const side = lines.filter((l) => (l.x0 >= ax0 - 2 && l.x1 <= mid) || (l.x0 >= mid && l.x1 <= bx1 + 2));
    for (let more = true; more;) {
      more = false;
      for (const l of side) {
        const bd = bandOf(l);
        if (l.y1 > y1 && bd.y0 >= y1 - 1 && bd.y0 - y1 <= 1.5 * sz) { y1 = l.y1; more = true; }
        else if (l.y0 < y0 && bd.y1 <= y0 + 1 && y0 - bd.y1 <= 1.5 * sz) { y0 = l.y0; more = true; }
      }
    }
    out.push([ga, gb, y0, y1]);
  }
  return out;
}

/** The names that take their limits under them in a sentence as a big operator does: \\lim, \\max, \\min, \\sup, \\inf, \\det, \\Pr,
 *  \\gcd, and \\operatorname*'s argmin, argmax, ess sup … */
const LIMIT_OP = /^(?:arg ?)?(?:min|max)$|^(?:lim|liminf|limsup|sup|inf|det|Pr|gcd|plim|esssup|essinf)$/;

/** TeX's operator names and a few more set upright in formulas: such a word beside a formula is the formula's, not a sentence's. */
const OPNAME = /^(?:arc(?:cos|sin|tan)h?|arg|cos|cosh|cot|coth|csc|csch|deg|det|dim|exp|gcd|hom|inf|ker|lcm|lim|liminf|limsup|log|max|min|sec|sech|sin|sinh|sup|tan|tanh|sgn|sign|span|Span|diag|rank|Tr|tr|const|erf|erfc|mod|Res|Ker|Hom|End|Aut|Spec|supp|card|Var|Cov|var|cov|grad|div|curl|rot|Arg|Log|Exp|Max|Min|Sup|Inf|Lim|Det|Dim|dist|diam)$/;

/** A sentence's words in a line: words of three Latin letters and more at the text's size (not raised or lowered, not an
 *  operator's name: "tanhρ", "Ω_compressed" have none). */
const sentenceWords = (l: Line) => l.runs.flatMap((r) => ('pic' in r || r.sup || r.sub ? [] : r.t.match(/[A-Za-z\u00C0-\u024F]{3,}/g) || [])).filter((w) => !OPNAME.test(w));

/** Rows of lines: the lines on one baseline. */
function rowsOf(lines: Line[]): Line[][] {
  const rows: Line[][] = [];
  for (const l of [...lines].sort((a, b) => a.base - b.base || a.x0 - b.x0)) {
    const r = rows[rows.length - 1];
    if (r && Math.abs(r[0].base - l.base) <= 0.4 * Math.max(r[0].size, l.size)) r.push(l); else rows.push([l]);
  }
  return rows;
}
/** The cells of a row: the stretches of its lines between gaps of more than an em. */
const cellsOf = (row: Line[]) => row.reduce((k, l) => k + l.frags.length, 0);
/** A table's row: two cells or more, and short ones — lines of text columns side by side are long (40 characters and
 *  more), a table's cells are numbers, names, short phrases. */
const tableRow = (row: Line[]) => { const c = cellsOf(row); return c >= 2 && row.reduce((k, l) => k + l.text.length, 0) / c <= 30; };
/** Prose: a long line of words that fills most of its region (rules above and below an abstract make no table). A row of
 *  numbers is none, however long — "1.566 (−1.7 ± 5.5) × 10⁻⁶ +0.060 ± 0.001 …", its cells an em apart, cut a booktabs table at
 *  its second rule, and its rows went to the text (arXiv 2612.02035, p. 26). */
const prose = (l: Line, w: number) => l.text.length >= 50 && l.x1 - l.x0 >= 0.7 * w && l.frags.length === 1 && (l.text.match(/\p{L}{2,}/gu) || []).length >= 5;

/** Tables drawn with rules: a grid (rules across and down, touching), or rules across of one extent stacked with rows
 *  of cells between them (booktabs, Word's simple tables). The region holds the rules and the text inside them. */
function ruledTables(hr: Box[], vr: Box[], lines: Line[], W: number): Box[] {
  const out: Box[] = [];
  // (a line of running text across the region, between its top and foot, reaching out of it: the region cuts through the text —
  // two fraction bars of one extent in the displays (E.15) and (E.17) of arXiv 2612.02647, p. 40, were "rules of a table", and the
  // sentence between them, its centre left of the bars, was taken into it and lost)
  const across = (l: Line, r: Box) => l.y0 >= r.y0 - 1 && l.y1 <= r.y1 + 1 && Math.min(l.x1, r.x1) - Math.max(l.x0, r.x0) > 0.5 * (r.x1 - r.x0)
    && (l.x0 < r.x0 - 10 || l.x1 > r.x1 + 10) && prose(l, r.x1 - r.x0);
  const valid = (r: Box) => {
    const ins = lines.filter((l) => centreIn(l, r, 1));
    if (ins.length < 2 || lines.some((l) => across(l, r))) return false;
    const rows = rowsOf(ins), multi = rows.filter(tableRow).length;
    return multi >= 2 && ins.filter((l) => prose(l, r.x1 - r.x0)).length <= 0.3 * ins.length;
  };
  // a ruled region grows over the table rows just above and below it (a table that goes on past its last rule — on to the
  // next page —, or whose top rule is on the page before)
  const grow = (reg: Box) => {
    const w = reg.x1 - reg.x0, body = median(lines.map((l) => l.size)) || 10;
    const near = lines.filter((l) => !centreIn(l, reg, 1) && l.x0 >= reg.x0 - 4 && l.x1 <= reg.x1 + 4);
    const rows = rowsOf(near), ok = (row: Line[]) => tableRow(row) && !row.some((l) => prose(l, w));
    let r = reg;
    for (const row of rows.filter((row) => row[0].y0 >= r.y1 - 1)) { const b = unionAll(row); if (b.y0 - r.y1 <= 2.6 * body && ok(row)) r = union(r, b); else break; }
    for (const row of rows.filter((row) => row[0].y1 <= reg.y0 + 1).reverse()) { const b = unionAll(row); if (r.y0 - b.y1 <= 2.6 * body && ok(row)) r = union(r, b); else break; }
    return r;
  };
  // grids: rules across and down that touch, at least three of one kind
  const all = [...hr.map((b) => ({ b, h: true })), ...vr.map((b) => ({ b, h: false }))], up = all.map((_, i) => i);
  const find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])));
  if (all.length <= 3000) for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) if (all[i].h !== all[k].h && touches(all[i].b, all[k].b, 1.5)) up[find(i)] = find(k);
  const groups = new Map<number, typeof all>();
  for (let i = 0; i < all.length; i++) { const g = groups.get(find(i)) || []; g.push(all[i]); groups.set(find(i), g); }
  const used = new Set<Box>();
  for (const g of groups.values()) {
    const nh = g.filter((x) => x.h).length, nv = g.length - nh;
    if (nh < 2 || nv < 2 || (nh < 3 && nv < 3)) continue;
    const r = grow(unionAll(g.map((x) => x.b)));
    if (r.x1 - r.x0 < 40 || r.y1 - r.y0 < 16 || !valid(r)) continue;
    out.push(r); for (const x of g) used.add(x.b);
  }
  // rules across of one extent, stacked: split where prose stands between two of them
  const free = hr.filter((b) => !used.has(b) && b.x1 - b.x0 >= 50 && !out.some((t) => touches(t, b, 1)));
  const seen = new Set<Box>();
  for (const r of free) {
    if (seen.has(r)) continue;
    const same = free.filter((q) => !seen.has(q) && Math.abs(q.x0 - r.x0) <= 6 && Math.abs(q.x1 - r.x1) <= 6).sort((p, q) => p.y0 - q.y0);
    let chain: Box[] = [];
    const end = () => {
      // two rules or more; or one long rule with table rows beside it
      if (chain.length >= 2 || (chain.length === 1 && chain[0].x1 - chain[0].x0 >= 0.4 * W)) {
        const reg = unionAll(chain), ins = lines.filter((l) => centreIn(l, reg, 1));
        const t = grow(ins.length ? union(reg, unionAll(ins)) : reg);
        if (t.y1 - t.y0 >= 8 && valid(t)) { out.push(t); for (const c of chain) seen.add(c); }
      }
      chain = [];
    };
    for (const q of same) {
      if (chain.length) {
        const prev = chain[chain.length - 1], gap: Box = { x0: q.x0, y0: prev.y1, x1: q.x1, y1: q.y0 };
        if (q.y0 - prev.y1 > 0.6 * 792 || lines.some((l) => (centreIn(l, gap) && prose(l, q.x1 - q.x0)) || across(l, gap))) end();
      }
      chain.push(q);
    }
    end();
    seen.add(r);
  }
  // inner rules shorter than the outer ones (a rule under part of the header) are inside a table already
  return mergeBoxes(out, 1);
}

/** Tables without rules: three rows or more in a row, each of three short cells or more, whose cells line up (by their
 *  left or right edges) in at least three places. Text in columns is no table: its "cells" are long lines. */
function alignedTables(lines: Line[], W: number, body: number): Box[] {
  const rows = rowsOf(lines), out: Box[] = [];
  const tabular = (row: Line[]) => {
    const fr = row.flatMap((l) => l.frags);
    if (fr.length < 3) return false;
    const widths = fr.map((f) => f[1] - f[0]), chars = row.reduce((k, l) => k + l.text.length, 0) / fr.length;
    return median(widths) <= 0.2 * W && Math.max(...widths) <= 0.45 * W && chars <= 24;
  };
  for (let i = 0; i < rows.length;) {
    if (!tabular(rows[i])) { i++; continue; }
    let j = i + 1;
    while (j < rows.length && tabular(rows[j]) && rows[j][0].base - rows[j - 1][0].base <= 2.6 * body) j++;
    if (j - i >= 3) {
      const run = rows.slice(i, j), fr = run.map((row) => row.flatMap((l) => l.frags));
      // edges shared by most rows
      const support = (edge: 0 | 1) => {
        const xs = fr.flatMap((f, row) => f.map((c) => [c[edge], row])).sort((a, b) => a[0] - b[0]), cl: number[][][] = [];
        for (const x of xs) { const c = cl[cl.length - 1]; if (c && x[0] - c[c.length - 1][0] <= 3) c.push(x); else cl.push([x]); }
        return cl.filter((c) => new Set(c.map((x) => x[1])).size >= 0.6 * run.length).length;
      };
      if (Math.max(support(0), support(1)) >= 3) {
        let reg = unionAll(run.flat());
        // the header row just above: two cells or more
        const above = rows[i - 1];
        if (above && run[0][0].base - above[0].base <= 2.6 * body && cellsOf(above) >= 2 && !above.some((l) => prose(l, reg.x1 - reg.x0))) reg = union(reg, unionAll(above));
        out.push(reg);
      }
    }
    i = j;
  }
  return out;
}

type TocItem = { label: string; file: string; kids: TocItem[] };
/** The PDF's bookmarks pointing at the converted pages (a bookmark of a page left out goes to the next page that is in). */
function outlineToc(doc: any, fileOf: (page: number) => string | null): TocItem[] {
  let items: any[] | null = null;
  try { items = doc.loadOutline(); } catch { return []; }
  const walk = (list: any[] | undefined, depth: number): TocItem[] => {
    const out: TocItem[] = [];
    for (const o of list || []) {
      const kids = depth < 6 ? walk(o.down, depth + 1) : [];
      const label = esc(String(o.title || '').replace(/\s+/g, ' ').trim());
      const file = typeof o.page === 'number' && o.page >= 0 ? fileOf(o.page) : null;
      if (label && file) out.push({ label, file, kids });
      else out.push(...kids);                                   // an entry without a page here: its children move up
    }
    return out;
  };
  return walk(items || [], 0);
}

async function appEngines(): Promise<EpubEngines> {
  const [m, tc, ip, { encodeImg }] = await Promise.all([mupdf(), textcore(), imgprocDirect(), import('./imgio')]);
  return { m, tc, ip, jpeg: async (img, grey, quality) => new Uint8Array(await (await encodeImg(img, 'jpeg', quality ?? 80, grey ? { color_space: 1 } : {})).arrayBuffer()) };
}

/** Pictures larger than this many pixels (or 16,384 a side) are drawn smaller: they are for an e-reader's screen. */
const MAX_PIXELS = 32e6;

/** A picture's size in pixels, read from its PNG or JPEG header (0 × 0 when it cannot be read). */
export function imageSize(b: Uint8Array): { width: number; height: number } {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const u32 = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    return { width: u32(16), height: u32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const mk = b[i + 1];
      if (mk === 0xff) { i++; continue; }
      if (mk === 0xd8 || mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { i += 2; continue; }
      const len = (b[i + 2] << 8) | b[i + 3];
      // a frame's header (SOF0 – SOF15 but DHT, JPG and DAC): its height, then its width
      if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { width: (b[i + 7] << 8) | b[i + 8], height: (b[i + 5] << 8) | b[i + 6] };
      if (mk === 0xda || len < 2) break;
      i += 2 + len;
    }
  }
  return { width: 0, height: 0 };
}

/** CSS pixels to the em in a reader that takes no notice of a style's em: Okular's text, a 10-point font on a 96-dpi screen
 *  (13.3 px), a little over — a formula a shade larger than its words reads better than one a shade smaller */
export const PX_EM = 14;
/** With `pcReaders`: a picture sized in em by its style (a formula, a small drawing, an equation, a table) also says its size in
 *  HTML's `width` and `height`, in CSS pixels at PX_EM to the em — Okular (Qt's rich text) takes neither a style's em nor
 *  `display: block` and showed formula pictures at their own size, drawn at about 170 px to the em: ten times the text's. A reader
 *  that takes the style keeps the em size (Kindle, Kobo, browsers: a style is stronger than these attributes; MuPDF lets the
 *  attributes win). A picture sized otherwise (a figure in % of its column) is left as it is. */
export function sizeAttrs(attrs: string, width: number, height: number): string {
  if (!(width > 0 && height > 0) || /(?:^|\s)width="/.test(attrs)) return attrs;
  const style = /\bstyle="([^"]*)"/.exec(attrs)?.[1] || '';
  const ew = /(?:^|;)\s*width:\s*([\d.]+)em\b/.exec(style), eh = /(?:^|;)\s*height:\s*([\d.]+)em\b/.exec(style);
  if (!ew && !eh) return attrs;
  let w = ew ? +ew[1] * PX_EM : +eh![1] * PX_EM * width / height, h = eh ? +eh[1] * PX_EM : w * height / width;
  // (never wider or taller than Okular's page holds — it lays an EPUB out on pages of 600 × 800 px with 20 px round the text: a
  // picture of an equation or a table wider than 560 px went off the page; Okular shrinks only a picture without a size to fit)
  const k = Math.min(1, PC_PAGE.w / w, PC_PAGE.h / h);
  w *= k; h *= k;
  return `${attrs} width="${Math.max(1, Math.round(w))}" height="${Math.max(1, Math.round(h))}"`;
}
/** Okular's EPUB page without its padding (EpubDocument: setPageSize(600, 800), padding 20) */
export const PC_PAGE = { w: 560, h: 760 };
const STYLE = `body { margin: 0 3%; line-height: 1.45; } p { margin: 0 0 0.6em; text-indent: 0; text-align: left; } h2, h3 { margin: 1em 0 0.4em; line-height: 1.25; }
.pgno { font-size: 0.75em; color: #666; margin: 0 0 0.8em; border-bottom: 1px solid #bbb; } .page { page-break-before: always; }
h4.part { font-size: 0.8em; color: #555; font-weight: bold; margin: 1.8em 0 0.6em; padding-top: 0.5em; border-top: 1px dashed #999; text-transform: none; }
.pgno + h4.part { margin-top: 0.4em; padding-top: 0; border-top: 0; } p.margin, p.rh { font-size: 0.75em; color: #555; }
.fig { text-align: center; margin: 0.6em 0; } .fig img { max-width: 100%; height: auto; } .full img { width: 100%; }
p.eqno { text-align: right; margin: -0.2em 0 0.8em; font-size: 0.9em; } img.m { max-width: 100%; } img.own { display: block; margin: 0.3em auto; }
hr.fn { width: 30%; margin: 1.2em auto 0.6em 0; border: 0; border-top: 1px solid #888; } sup, sub { font-size: 0.7em; line-height: 0; }
p.fnote { font-size: 0.85em; margin: 0 0 0.4em; }
p.cites { font-size: 0.85em; color: #555; margin: 0.2em 0 0.8em; }
`;

export async function pdfToEpub(doc: any, o: EpubOptions, onProgress?: (done: number, of: number, phase: Phase) => void, engines?: EpubEngines): Promise<{ epub: Uint8Array; report: PageReport[] }> {
  const { m, tc, ip, jpeg } = engines || await appEngines();
  const alive = () => { if (o.alive && !o.alive()) throw new Stopped(); };
  let lastYield = performance.now();
  const pause = async () => { if (performance.now() - lastYield > 30) { await tick(); lastYield = performance.now(); } alive(); };
  const n = doc.countPages(), list = (o.pages?.length ? o.pages : Array.from({ length: n }, (_, i) => i)).filter((i) => i >= 0 && i < n);
  if (!list.length) throw new Error(n ? 'None of the chosen pages is in this PDF.' : 'This PDF has no pages.');
  const lang = pdfLang(doc);
  // pass 1: text of every chosen page (needed to spot running headers) and where its images are (a logo in every footer)
  const pages: Array<{ i: number; p: any; W: number; H: number; lines: Line[]; vertical: Line[]; images: Fig[]; fams: Map<string, number>; needRules?: boolean; glyphs: Float32Array }> = [];
  const imageKey = (b: Fig) => [b.x0, b.y0, b.x1, b.y1].map((v) => Math.round(v / 6)).join(',');
  const imageCount = new Map<string, number>();
  const uni = unicodeRepair(doc), exprPics = o.formulas !== 'text';
  for (const [k, i] of list.entries()) {
    if (k % 10 === 0) onProgress?.(k, list.length, 'read');
    const p = doc.loadPage(i), [x0, y0, x1, y1] = p.getBounds(), W = x1 - x0, H = y1 - y0;
    measureExtGlyphs(m, p);
    const r = readPage(p, W, H, undefined, uni.fix, undefined, exprPics);
    pages.push({ i, p, W, H, ...r });
    for (const key of new Set(r.images.filter((b) => b.y1 < H * 0.12 || b.y0 > H * 0.88).map(imageKey))) imageCount.set(key, (imageCount.get(key) || 0) + 1);
    await pause();
  }
  // the document's own text face (the face most of its characters are set in) is text on every page: a page whose own commonest
  // face is another (plots with their labels) is read again with it
  const docFams = new Map<string, number>();
  for (const pg of pages) for (const [f, k] of pg.fams) docFams.set(f, (docFams.get(f) || 0) + k);
  const docBody = [...docFams].sort((a, b) => b[1] - a[1])[0]?.[0];
  // (and its text size, the size most characters of its lines have: a page of plots has only its caption's, smaller than the
  // labels of its plots — 9.9-pt labels under an 8-pt caption were "larger than the text", and a note at the page's end, arXiv
  // 2612.02349, p. 15)
  const docSizes = new Map<number, number>();
  for (const pg of pages) for (const l of pg.lines) { const k2 = Math.round(l.size * 2) / 2; docSizes.set(k2, (docSizes.get(k2) || 0) + l.text.length); }
  const docSize = [...docSizes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] || 10;
  for (const pg of pages) {
    const local = [...pg.fams].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (docBody && local !== docBody && pg.fams.has(docBody)) { Object.assign(pg, readPage(pg.p, pg.W, pg.H, undefined, uni.fix, docBody, exprPics)); await pause(); }
  }
  const heads = o.removeHeaders ? headerInfo(pages) : null, isHeader = heads ? heads.isHeader : () => false, headSeen = new Set<string>(), decoSeen = new Set<string>();
  const repeatMin = Math.max(2, Math.ceil(pages.length * 0.4));
  const files: Record<string, any> = {}, report: PageReport[] = [], manifest: string[] = [], spine: string[] = [], toc: TocItem[] = [], fileOfPage = new Map<number, string>();
  let imgNo = 0;
  const addFile = (bytes: Uint8Array, mime: 'image/jpeg' | 'image/png', attrs: string, size?: { width: number; height: number }) => {
    const name = `images/i${String(++imgNo).padStart(4, '0')}.${mime === 'image/png' ? 'png' : 'jpg'}`;
    files[`OEBPS/${name}`] = [bytes, { level: 0 }]; manifest.push(`<item id="img${imgNo}" href="${name}" media-type="${mime}"/>`);
    if (o.pcReaders) { const s = size || imageSize(bytes); attrs = sizeAttrs(attrs, s.width, s.height); }
    return `<img src="${name}" ${attrs}/>`;
  };
  /** a drawing of ours (a formula, a table, a vector figure): greyscale when chosen; a picture of the PDF keeps its colours */
  const addImage = async (img: Img, attrs = 'alt=""', colour = false, quality?: number) => {
    const grey = o.grey && !colour, bytes = await jpeg(grey ? ip.grayscale(img) : img, grey, quality);
    alive();
    return addFile(bytes, 'image/jpeg', attrs, { width: img.width, height: img.height });
  };
  const rctx = newRefContext(), made: Array<{ file: string; pageNo: number; html: string; top: string; bottom: string; printed: string }> = [];
  rctx.vocab = await vocabulary(doc, pause);
  for (const [k, pg] of pages.entries()) {
    onProgress?.(k, pages.length, 'pages');
    // what the page draws: its ruled lines, its pictures, and how much of its text is visible. A page with a radical sign is
    // read again with its rules: the bar over a radicand says how far the radicand goes (to-do #42)
    const rl = readRules(m, pg.p, doc);
    if (pg.lines.some((l) => /[√∛∜]/u.test(l.text)) || pg.needRules) { const again = readPage(pg.p, pg.W, pg.H, rl.h, uni.fix, docBody, exprPics); pg.lines = again.lines; pg.vertical = again.vertical; }
    const headers = pg.lines.filter((l) => isHeader(l, pg.H, pg.i)), lines = pg.lines.filter((l) => !isHeader(l, pg.H, pg.i)), dl = pg.p.toDisplayList();
    // MuPDF draws a part of the page (in points) at `sc` pixels per point, within MAX_PIXELS
    const drawPix = (r: Fig, sc: number): any => {
      const w = Math.max(1, r.x1 - r.x0), h = Math.max(1, r.y1 - r.y0);
      sc = Math.min(sc, 16384 / w, 16384 / h, Math.sqrt(MAX_PIXELS / (w * h)));
      const x0 = Math.floor(r.x0 * sc), y0 = Math.floor(r.y0 * sc), b = [x0, y0, x0 + Math.max(1, Math.round(w * sc)), y0 + Math.max(1, Math.round(h * sc))];
      const pix = new m.Pixmap(m.ColorSpace.DeviceRGB, b, false);
      try {
        pix.clear(255);
        const dev = new m.DrawDevice(m.Matrix.identity, pix);
        try { dl.run(dev, m.Matrix.scale(sc, sc)); dev.close(); } finally { dev.destroy?.(); }
        return pix;
      } catch (e) { pix.destroy?.(); throw e; }
    };
    const draw = (r: Fig, sc: number): Img => { const pix = drawPix(r, sc); try { return ip.expand(pix.getPixels(), pix.getWidth(), pix.getHeight(), pix.getNumberOfComponents()); } finally { pix.destroy?.(); } };
    const drawPNG = (r: Fig, sc: number): Uint8Array => { const pix = drawPix(r, sc); try { return new Uint8Array(pix.asPNG()); } finally { pix.destroy?.(); } };
    const pageNo = pg.i + 1, file = `p${String(pageNo).padStart(4, '0')}.xhtml`, page = { x0: 0, y0: 0, x1: pg.W, y1: pg.H };
    // the references' pass needs the page's links and where its paragraphs go
    rctx.page = pg.i; rctx.order = k; rctx.file = file; rctx.links = pageLinks(pg.p, doc);
    let html = '', rep: PageReport;
    const regs: NonNullable<PageReport['regions']> = [], reg = (k: RegionKind, b: Box) => regs.push([k, b.x0, b.y0, b.x1, b.y1]);
    /** the citations a picture holds, linked under it (the owner, 3 Dec 2026: "citations, footnotes, everything!!!" — a table of
     *  datasets drawn as a picture took five citation links with it: arXiv 2611.37616, p. 18): our words, then the citations, the
     *  PDF's links inside the picture with them (U+0006 and U+0005 mark them for the references' pass, which keeps those it links) */
    const citedUnder = (b: Box, what: string) => {
      const held = pg.lines.filter((l) => !l.turned && centreIn(l, b, 1)).sort((a, c) => a.cy0 - c.cy0 || a.x0 - c.x0);
      const cs = citesIn(held.map((l) => lineText(l)).join(' '));
      if (!cs.length) return '';
      const on = rctx.links.filter((k) => centreIn(k, b, 1));
      let mark = '';
      if (on.length) { rctx.cites.push(on); mark = CITES(rctx.cites.length - 1); }
      return `<p class="cites">${mark}Cited in the ${what} above:\u0006${cs.map(esc).join(' \u0005 ')}</p>`;
    };
    // nothing of the PDF left out (the owner, 3 Dec 2026: "don't leave out any material from the pdf.. I want, citations ,
    // footnotes, everything!!!"): a running head is kept the first time it is seen — later pages repeat it —, the number a page
    // prints goes into the page's marker, and text up or down the margin (arXiv's stamp) is a note at the end of its page
    let printed = '';
    const headTop: string[] = [], headBottom: string[] = [];
    for (const l of headers) {
      const n = heads?.printed(l);
      if (n && !printed) printed = n;
      const k = heads ? heads.same(l) : '';
      if (pageNumberLike.test(l.text) || headSeen.has(k)) { reg('header', l); continue; }
      headSeen.add(k);
      (l.y1 < pg.H / 2 ? headTop : headBottom).push(`<p class="rh">${esc(l.text)}</p>`);
    }
    // (the notes in the margin: set once the page's figures are known — text turned sideways in a figure is the figure's)
    let marginNotes: string[] = [];
    const coverage = pg.images.reduce((a, b) => Math.max(a, ((b.x1 - b.x0) * (b.y1 - b.y0)) / (pg.W * pg.H)), 0);
    // (text that runs on up or down the page: lines tall and narrow — not a plot's labels, turned too but a word or a number each)
    const vText = pg.vertical.reduce((a, l) => a + (l.y1 - l.y0 > 2.5 * l.size && l.y1 - l.y0 > 3 * (l.x1 - l.x0) ? l.text.length : 0), 0), hText = lines.reduce((a, l) => a + l.text.length, 0);
    const blank = { columns: 0, parts: 0, figures: 0, tables: 0, equations: 0 };
    const pics = rl.pics.map((p) => ({ ...p, vis: meet(p.vis, page) })).filter((p) => p.vis.x1 - p.vis.x0 > 0.1 && p.vis.y1 - p.vis.y0 > 0.1);
    const meetArea = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
    /** a region drawn without the glyphs of `others` (lines written as text) that reach into it: each dark component of a
     *  drawing with room round the region that lies mostly inside one of their boxes is whitened, whole — the brackets of an
     *  equation's number "(A1)", which TeX set under a formula that fills the line, rise above the box MuPDF gives them and
     *  stood at the foot of the formula's picture (to-do #42) */
    const drawWithout = (r: Fig, sc: number, others: Box[]): Img => {
      const z = 0.6 * Math.max(...others.map((b) => b.y1 - b.y0), 1);
      const R = { x0: Math.max(0, r.x0 - z), y0: Math.max(0, r.y0 - z), x1: Math.min(pg.W, r.x1 + z), y1: Math.min(pg.H, r.y1 + z) };
      const near = others.filter((b) => touches(b, R));
      if (!near.length) return draw(r, sc);
      const img = draw(R, sc), w = img.width, h = img.height, d = img.data;
      const lab = new Int32Array(w * h).fill(-1), stack: number[] = [], white: number[] = [], gone: boolean[] = [];
      const isDark = (i: number) => d[4 * i] + d[4 * i + 1] + d[4 * i + 2] < 600;
      for (let i0 = 0, k = 0; i0 < w * h; i0++) {
        if (lab[i0] >= 0 || !isDark(i0)) continue;
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        const px: number[] = [];
        lab[i0] = k; stack.push(i0);
        while (stack.length) {
          const i = stack.pop()!, x = i % w, y = (i - x) / w;
          px.push(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = yy * w + xx;
            if (lab[j] < 0 && isDark(j)) { lab[j] = k; stack.push(j); }
          }
        }
        const g = { x0: R.x0 + x0 / sc, y0: R.y0 + y0 / sc, x1: R.x0 + (x1 + 1) / sc, y1: R.y0 + (y1 + 1) / sc }, ga = area(g);
        gone[k] = near.some((b) => meetArea(g, b) >= 0.6 * ga && centreIn(g, b));
        if (gone[k]) for (const i of px) white.push(i);
        k++;
      }
      // with the soft edge round each (two pixels), but not over the formula's own ink
      for (const i of white) {
        const x = i % w, y = (i - x) / w;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy, j = yy * w + xx;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && (lab[j] < 0 || gone[lab[j]])) { d[4 * j] = 255; d[4 * j + 1] = 255; d[4 * j + 2] = 255; }
        }
      }
      // the region itself, out of the drawing with room round it (the same scale: the same pixels)
      const ox = Math.round((r.x0 - R.x0) * sc), oy0 = Math.round((r.y0 - R.y0) * sc), ow = Math.min(w - ox, Math.round((r.x1 - r.x0) * sc)), oh0 = Math.min(h - oy0, Math.round((r.y1 - r.y0) * sc));
      // (and without the blank rows the whitened lines left at its top and foot, past its margin: a big bracket of TeX's extension
      // font has a box MuPDF makes far taller than its ink, and the display's picture reached down over two lines of the sentence
      // under it — blank there, but the picture's box held their words: arXiv 2612.02936, p. 16)
      const inkRow = (y: number) => { for (let x = 0; x < ow; x++) { const i = ((y + oy0) * w + ox + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 600) return true; } return false; };
      const keep = Math.ceil(1.5 * sc), slack = Math.ceil(3 * sc);
      let top = 0, bot = 0;
      while (top < oh0 && !inkRow(top)) top++;
      while (bot < oh0 - top && !inkRow(oh0 - 1 - bot)) bot++;
      top = top > slack && top < oh0 ? top - keep : 0; bot = bot > slack && bot < oh0 - top ? bot - keep : 0;
      // (never into the boxes of the formula's own glyphs that mean something)
      if (keepRows) { top = Math.max(0, Math.min(top, Math.floor((keepRows.y0 - r.y0) * sc))); bot = Math.max(0, Math.min(bot, Math.floor((r.y1 - keepRows.y1) * sc))); }
      lastTrim = top || bot ? { top: top / sc, bottom: bot / sc } : null;
      const oy = oy0 + top, oh = oh0 - top - bot;
      const out = new Uint8ClampedArray(ow * oh * 4);
      for (let y = 0; y < oh; y++) out.set(d.subarray(((y + oy) * w + ox) * 4, ((y + oy) * w + ox + ow) * 4), y * ow * 4);
      return { data: out, width: ow, height: oh };
    };
    let lastTrim: { top: number; bottom: number } | null = null, keepRows: { y0: number; y1: number } | null = null;
    /** a region as a picture. Pictures of the PDF in it keep their colours and their own resolution (never less than the
     *  screen's), losslessly as PNG when none of them is a JPEG (the owner's strict rule, 21 Nov 2026: "preserve all original
     *  images exactly"); `others`: lines whose glyphs are not drawn in it */
    const region = async (r: Fig, sc: number, attrs: string, others?: Box[]): Promise<string> => {
      const ps = pics.filter((p) => meetArea(p.vis, r) > 0.25 * area(p.vis));
      if (!ps.length) return addImage(others?.length ? drawWithout(r, sc, others) : draw(r, sc), attrs);
      const native = Math.max(sc, ...ps.map((p) => Math.max(p.w / Math.max(0.5, p.x1 - p.x0), p.h / Math.max(0.5, p.y1 - p.y0))));
      if (ps.every((p) => !p.lossy)) { const png = drawPNG(r, native); alive(); return addFile(png, 'image/png', attrs); }
      return addImage(draw(r, native), attrs, true, 92);
    };
    /** one picture of the PDF exactly as it is (its own bytes) when nothing is drawn over it; else its region */
    const exact = async (p: Pic & { vis: Box }, r: Fig, sc: number, attrs: string, force = false): Promise<string> => {
      const b = (force || (p.plain && !p.over)) ? picBytes(m, p, MAX_PIXELS) : null;
      return b ? addFile(b.bytes, b.mime, attrs) : region(r, sc, attrs);
    };
    /** the page as a picture: the one picture that fills it exactly as it is (its own bytes), and what visible text the page
     *  has after it as text (a caption on a photo); else the page drawn */
    const wholePage = async (attrs: string, text: Line[]): Promise<string> => {
      const big = pics.filter((p) => area(p.vis) >= 0.9 * pg.W * pg.H);
      if (big.length === 1 && pics.length === 1) {
        const b = picBytes(m, big[0], MAX_PIXELS);
        if (b) return `<div class="fig full">${addFile(b.bytes, b.mime, `${attrs} style="width:100%"`)}</div>${text.length ? `\n${toHtml(text, text[0].size, 0)}` : ''}`;
      }
      return `<div class="fig full">${await region(page, o.width / pg.W, `${attrs} style="width:100%"`)}</div>`;
    };
    if (pics.length && rl.hidden > 0 && rl.hidden >= 0.8 * (rl.hidden + rl.shown)) {
      // a scanned page: its text is someone's OCR set invisible over the picture — the page stays its picture and the OCR
      // text is not used (owner, 21 Nov 2026: "maintain original images as images … Don't do OCR of any sort. If in the
      // original PDF it's an image, preserve it as an image in the new EPUB")
      html = await wholePage('alt="page"', []); reg('page', page);
      rep = { page: pageNo, ...blank, how: 'image', note: 'scanned page — kept as its picture' };
    } else if (vText > hText) {
      // most of the text runs up or down the page (a table turned on its side): the page as a picture
      html = `<div class="fig full">${await region(page, o.width / pg.W, 'alt="page" style="width:100%"')}</div>`; reg('page', page);
      rep = { page: pageNo, ...blank, how: 'image', note: 'text turned sideways' };
    } else if (lines.length < 2 && (coverage > 0.5 || !lines.length)) {
      // scanned page without a text layer, or an empty page: the page as a picture
      html = await wholePage('alt="page"', lines); reg('page', page);
      rep = { page: pageNo, ...blank, how: 'image', note: lines.length ? undefined : 'no text layer' };
    } else {
      // a small drawing of the page: where the ink is
      const s2 = 1.5, small = draw(page, s2), sx = small.width / pg.W, sy = small.height / pg.H;
      /** the darkest pixel along a ruled line (a white rule draws nothing) */
      const visible = (r: Box) => {
        const y = Math.min(small.height - 1, Math.max(0, Math.round(((r.y0 + r.y1) / 2) * sy))), x = Math.min(small.width - 1, Math.max(0, Math.round(((r.x0 + r.x1) / 2) * sx)));
        let min = 255;
        for (let k2 = 0; k2 <= 16; k2++) {
          const px = r.x1 - r.x0 > r.y1 - r.y0 ? Math.min(small.width - 1, Math.max(0, Math.round((r.x0 + ((r.x1 - r.x0) * k2) / 16) * sx))) : x;
          const py = r.x1 - r.x0 > r.y1 - r.y0 ? y : Math.min(small.height - 1, Math.max(0, Math.round((r.y0 + ((r.y1 - r.y0) * k2) / 16) * sy)));
          for (let d = -1; d <= 1; d++) {
            const yy = Math.min(small.height - 1, Math.max(0, py + (r.x1 - r.x0 > r.y1 - r.y0 ? d : 0))), xx = Math.min(small.width - 1, Math.max(0, px + (r.x1 - r.x0 > r.y1 - r.y0 ? 0 : d)));
            const i = (yy * small.width + xx) * 4; min = Math.min(min, (small.data[i] + small.data[i + 1] + small.data[i + 2]) / 3);
          }
        }
        return min < 235;
      };
      // ruled lines; those of the running header / footer (across the page near its top or bottom) are decoration
      const band = (b: Box) => b.y1 < pg.H * 0.1 || b.y0 > pg.H * 0.9;
      // (not a table's rules: a booktabs table at the head of a page has its top rule and the rule under its header in the top tenth
      // of the page — taken for a running head's rules, the one under the header was ink inside the table, which was dropped as a
      // figure and its cells read as loose text, arXiv 2611.38183, p. 4. A rule of the band that lines up with a rule of the same
      // width further in the page is a table's — not one right over or under the page's running head)
      const byHead = (r: Box) => headers.some((l) => Math.min(l.x1, r.x1) - Math.max(l.x0, r.x0) > 0 && r.y0 - l.y1 <= 1.5 * l.size && l.y0 - r.y1 <= 1.5 * l.size);
      const tableRule = (r: Box) => !byHead(r) && rl.h.some((q) => q !== r && visible(q) && !band(q) && Math.abs(q.x0 - r.x0) <= 6 && Math.abs(q.x1 - r.x1) <= 6 && Math.abs(q.y0 - r.y0) <= 0.5 * pg.H);
      const hr = rl.h.filter((r) => visible(r) && !(band(r) && r.x1 - r.x0 > 0.5 * pg.W && !tableRule(r))), vr = rl.v.filter(visible);
      // tables drawn with rules: their text is theirs
      // a ruled region with drawn ink inside it besides its rules and its text (curves, marks: a plot's frame) is a figure
      const drawnIn = (t: Box) => {
        const y0 = Math.max(0, Math.floor(t.y0 * sy)), y1 = Math.min(small.height, Math.ceil(t.y1 * sy)), x0 = Math.max(0, Math.floor(t.x0 * sx)), x1 = Math.min(small.width, Math.ceil(t.x1 * sx));
        const masks = [...pg.lines.filter((l) => touches(l, t)), ...hr.filter((r) => touches(r, t)), ...vr.filter((r) => touches(r, t))].map((b) => [b.x0 * sx - 1.5, b.y0 * sy - 1.5, b.x1 * sx + 1.5, b.y1 * sy + 1.5]);
        let dark = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const i = (y * small.width + x) * 4;
          if (small.data[i] + small.data[i + 1] + small.data[i + 2] < 450 && !masks.some((m2) => x >= m2[0] && x <= m2[2] && y >= m2[1] && y <= m2[3])) dark++;
        }
        return dark > 0.004 * (x1 - x0) * (y1 - y0) + 12;
      };
      let tables = ruledTables(hr, vr, lines, pg.W).filter((t) => !drawnIn(t) && !pics.some(({ vis: im }) => area(im) > 0 && Math.min(im.x1, t.x1) - Math.max(im.x0, t.x0) > 0 && Math.min(im.y1, t.y1) - Math.max(im.y0, t.y0) > 0.3 * (t.y1 - t.y0)));
      // a line a table takes (its centre inside it) is drawn whole with it: the legend "√sNN = 27 GeV" under a plot read as a ruled
      // table (its histograms' steps are rules) reached 18 pt past the plot's right frame, and its "GeV" was cut off the picture —
      // in neither the text nor the picture (the owner's thesis, p. 181). Not a line wider than the table (a caption across it)
      for (let again = true; again;) {
        again = false;
        for (const t of tables) for (const l of lines) {
          if (!centreIn(l, t, 1) || l.x1 - l.x0 > t.x1 - t.x0 || (l.x0 >= t.x0 && l.x1 <= t.x1 && l.y0 >= t.y0 && l.y1 <= t.y1)) continue;
          Object.assign(t, union(t, l)); again = true;
        }
      }
      const inTable = (b: Box) => tables.some((t) => centreIn(b, t, 1));
      // figures: every picture of the PDF — the owner's strict rule (21 Nov 2026: "Don't drop any images from the original
      // page at all … preserve all original images exactly"): whatever its size, also a logo repeated in the running header
      // or footer, also one that fills the page — + drawings found as ink outside the text and outside the pictures (every
      // line's ink is text — also of the running headers left out, or their ink would come back as a "figure"), minus rules
      // (a footnote's, a table's)
      const skip = [...pg.lines, ...pg.vertical, ...tables].map((l) => [l.x0 * sx - 2, l.y0 * sy - 2, (l.x1 - l.x0) * sx + 4, (l.y1 - l.y0) * sy + 4] as [number, number, number, number]);
      // (the page's text size, before the figures are known: what most characters of its lines are set in)
      const body0 = (() => { const m2 = new Map<number, number>(); for (const l of lines) { const k2 = Math.round(l.size * 2) / 2; m2.set(k2, (m2.get(k2) || 0) + l.text.length); } return [...m2].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] || 10; })();
      const ink = ip.inkRegions(small, skip, { thr: 215, dil: 7, minArea: Math.round(36 * 36 * sx * sy) }).filter((r) => r.w > 4 && r.h > 4).map((r) => ({ x0: r.x / sx, y0: r.y / sy, x1: (r.x + r.w) / sx, y1: (r.y + r.h) / sy }));
      // a drawing of the running head or foot (a logo beside it) is kept the first time, as the head is (nothing of the PDF left
      // out — the owner, 3 Dec 2026); on later pages it is a repeat
      const decoration = (f: Fig) => {
        if (!(o.removeHeaders && band(f) && ((imageCount.get(imageKey(f)) || 0) >= repeatMin || headers.some((l) => Math.min(l.y1, f.y1) - Math.max(l.y0, f.y0) > 0)))) return false;
        if (!decoSeen.has(imageKey(f))) { decoSeen.add(imageKey(f)); return false; }
        return true;
      };
      // a picture with running text over it (a slide's background) stands before the page's text exactly as it is, and the
      // text is read as text
      const backdrops = pics.filter((p) => area(p.vis) >= 0.3 * pg.W * pg.H && lines.some((l) => running(l) && centreIn(l, p.vis, 1)));
      const shown = pics.filter((p) => !backdrops.includes(p)).map((p) => ({ x0: p.vis.x0, y0: p.vis.y0, x1: p.vis.x1, y1: p.vis.y1 }));
      // a picture's own ink is no drawing (it would widen its figure); nor is a formula's: a tall radical or bracket of TeX's
      // extension font draws far outside the box MuPDF gives it (display (16) of arvix1: the radical's ink became a "figure" that
      // took half the fraction — to-do #42)
      const formulaInk = (f: Fig) => f.y1 - f.y0 <= 4 * body0 && f.x1 - f.x0 <= 0.5 * pg.W
        && lines.some((l) => touches(l, f, 2) && (l.runs.some((r) => 'pic' in r) || (l.math >= 0.5 * l.chars && l.math >= 2)));
      const drawings = ink.filter((f) => f.x1 - f.x0 >= 24 && f.y1 - f.y0 >= 18 && !decoration(f) && !formulaInk(f) && !pics.some((p) => meetArea(f, { x0: p.vis.x0 - 6, y0: p.vis.y0 - 6, x1: p.vis.x1 + 6, y1: p.vis.y1 + 6 }) >= 0.9 * area(f)));
      // a plot of marks — dots, error bars, short strokes, each too small to be a drawing, its grid too light to be ink —: marks close
      // to one another, as a plot's are, make one drawing (arXiv 2612.03499, p. 9: rows of error bars under labels turned 45° — read
      // as a table's cells before those labels were kept apart as sideways text, after it the lower row's marks were in no picture)
      // (not a line's own ink — an underline, a radical's sign beside a maths line —, nor a mark a drawing, a picture or a table holds)
      drawings.push(...(() => {
        const held = [...drawings, ...pics.map((p) => p.vis), ...tables];
        const sp = ip.inkRegions(small, skip, { thr: 215, dil: 1, minArea: 4, max: 6000 }).map((r) => ({ x0: r.x / sx, y0: r.y / sy, x1: (r.x + r.w) / sx, y1: (r.y + r.h) / sy }))
          .filter((f) => !held.some((g) => touches(f, g, 1)) && !lines.some((l) => touches(l, f, 2) && (running(l) || (l.math >= 2 && l.math >= 0.5 * l.chars))));
        if (sp.length < 8 || sp.length >= 6000) return [];
        // (linked up to 1.5 em apart, through a grid of cells that size)
        const d = 1.5 * body0, up = sp.map((_, i) => i), find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i]))), grid = new Map<string, number[]>();
        sp.forEach((f, i) => { for (let gx = Math.floor(f.x0 / d); gx <= Math.floor(f.x1 / d); gx++) for (let gy = Math.floor(f.y0 / d); gy <= Math.floor(f.y1 / d); gy++) { const k2 = `${gx} ${gy}`; grid.set(k2, [...(grid.get(k2) || []), i]); } });
        for (const [k2, is] of grid) {
          const [gx, gy] = k2.split(' ').map(Number);
          for (let ax = gx - 1; ax <= gx + 1; ax++) for (let ay = gy - 1; ay <= gy + 1; ay++) for (const j of grid.get(`${ax} ${ay}`) || []) for (const i of is) if (i < j && touches(sp[i], sp[j], d)) up[find(i)] = find(j);
        }
        const groups = new Map<number, Fig[]>();
        sp.forEach((f, i) => { const r2 = find(i); groups.set(r2, [...(groups.get(r2) || []), f]); });
        // (and a few marks further off, within 3 em of such a plot: its lowest points under a gap of an empty stretch of the axis)
        const big = [...groups.values()].filter((g) => g.length >= 8).map(unionAll), few = [...groups.values()].filter((g) => g.length < 8).map(unionAll);
        for (let again = true; again;) {
          again = false;
          for (const f of [...few]) { const b = big.find((g) => touches(f, g, 2 * d)); if (b) { Object.assign(b, union(b, f)); few.splice(few.indexOf(f), 1); again = true; } }
        }
        return big.filter((f) => f.x1 - f.x0 >= 36 && f.y1 - f.y0 >= 36 && !decoration(f) && !lines.some((l) => running(l) && meetArea(l, f) > 0.3 * area(l)));
      })());
      // a narrow drawing beside a figure, level with it — a heatmap's colour bar, a legend's strip — is that figure's: the bar 13 pt
      // right of its plot was a figure of its own, its numbers a part of the page beside it (arXiv 2612.02276, p. 17)
      const strips = (fs: Fig[]) => {
        const out = mergeBoxes(fs);
        for (let again = true; again;) {
          again = false;
          for (const q of out) {
            const p = out.find((o) => o !== q && q.x1 - q.x0 <= 0.15 * (o.x1 - o.x0) && Math.min(q.y1, o.y1) - Math.max(q.y0, o.y0) >= 0.8 * (q.y1 - q.y0)
              && (q.x0 >= o.x1 ? q.x0 - o.x1 : o.x0 - q.x1) <= 2 * body0 && !(q.x0 < o.x1 && q.x1 > o.x0));
            if (!p) continue;
            Object.assign(p, union(p, q)); out.splice(out.indexOf(q), 1); again = true; break;
          }
        }
        return mergeBoxes(out);
      };
      let figs = strips([...shown, ...drawings].filter((f) => !inTable(f)));
      // lines inside a figure (labels in a diagram) and short lines touching it belong to the figure
      // (and a row of numbers under or over it, however wide — an axis's tick labels, "100 120 140 160 180 200 220" across the plot:
      // they were written as text between the plots and their caption, arXiv 2612.01491, p. 23)
      const ticks = (l: Line) => /^[\s\d.,·−\-–+×%()]+$/u.test(l.text) && (l.text.match(/\d+(?:[.,]\d+)?/g) || []).length >= 3;
      // (and a short title centred over it, however wide: "T-maze, median" over a panel of a grid of heatmaps was read as text, the
      // titles column by column — arXiv 2611.29888, p. 9)
      const title = (l: Line, f: Fig) => l.text.length <= 40 && l.y1 <= f.y0 + 2 && Math.abs((l.x0 + l.x1) / 2 - (f.x0 + f.x1) / 2) <= 0.15 * (f.x1 - f.x0) && l.x1 - l.x0 <= f.x1 - f.x0 + 12;
      // (and a legend over it, further off than a label: a short line in smaller type than the text, no sentence, within its width,
      // up to an em and a half of its own size above it — "• linear string, T = Kν   • Hooke, T = K(ν − 1)" 8 pt over two stacked
      // panels was a paragraph of the page, its markers in no picture, and the page before's last word "flap-" took its "linear",
      // arXiv 2611.23582, p. 13)
      const legend = (l: Line, f: Fig) => l.size <= 0.85 * body0 && l.text.length <= 60 && !running(l) && !/[.!?]$/.test(l.text.trim())
        && l.y1 <= f.y0 + 2 && f.y0 - l.y1 <= 1.5 * l.size + 2 && l.x0 >= f.x0 - 6 && l.x1 <= f.x1 + 6;
      const label = (l: Line, f: Fig) => inside(l, f, 1) || (!/^(fig(ure)?|table|tab)\.?\s*(\d|[IVX]+\b)/i.test(l.text) && ((touches(l, f, 6) && ((l.text.length <= 40 && l.x1 - l.x0 <= 0.6 * (f.x1 - f.x0))
        || (ticks(l) && l.x0 >= f.x0 - 6 && l.x1 <= f.x1 + 6) || title(l, f))) || legend(l, f)));
      // (and an axis's tick labels each a line of its own, a little further off than a label: "100 80 60 40 20 0" up the left of a
      // bar chart, 6.1 pt from its frame, were paragraphs between the charts, the top one read as the page's printed number —
      // arXiv 2612.03777, p. 8): three bare numbers and more beside it, one under another (or on one baseline under or over it) at
      // even steps, their values in order, within an em and a half of it and level with it (along it)
      const tickNum = (l: Line) => {
        const m = /^\s*([−\-–+]?)\s*(\d+(?:[.,]\d+)?)\s*%?\s*$/u.exec(l.text);
        return m && !l.turned ? (m[1] && m[1] !== '+' ? -1 : 1) * parseFloat(m[2].replace(/,(?=\d{3}$)/, '').replace(',', '.')) : NaN;
      };
      const axisTicks = (f: Fig): Line[] => {
        const free = lines.filter((l) => !Number.isNaN(tickNum(l)) && !inTable(l) && !figs.some((g) => inside(l, g, 0.5)));
        const near = 1.5 * body0, level = (l: Line) => l.y0 >= f.y0 - l.size && l.y1 <= f.y1 + l.size, along = (l: Line) => l.x0 >= f.x0 - 2 * l.size && l.x1 <= f.x1 + 2 * l.size;
        const sides: Array<[Line[], boolean]> = [
          [free.filter((l) => l.x1 <= f.x0 + 1 && f.x0 - l.x1 <= near && level(l)), true],
          [free.filter((l) => l.x0 >= f.x1 - 1 && l.x0 - f.x1 <= near && level(l)), true],
          [free.filter((l) => l.y0 >= f.y1 - 1 && l.y0 - f.y1 <= near && along(l)), false],
          [free.filter((l) => l.y1 <= f.y0 + 1 && f.y0 - l.y1 <= near && along(l)), false],
        ];
        return sides.flatMap(([ls, up]) => {
          if (ls.length < 3) return [];
          const at = (l: Line) => (up ? (l.y0 + l.y1) / 2 : (l.x0 + l.x1) / 2), o = [...ls].sort((a, b) => at(a) - at(b));
          // one column (right, left or middle edges together) or one row (one baseline)
          const one = (g: (l: Line) => number) => Math.max(...o.map(g)) - Math.min(...o.map(g)) <= 1.5;
          if (up ? !one((l) => l.x1) && !one((l) => l.x0) && !one((l) => (l.x0 + l.x1) / 2) : !one((l) => l.base)) return [];
          const steps = o.slice(1).map((l, i) => at(l) - at(o[i])), v = o.map(tickNum), d = v.slice(1).map((x, i) => x - v[i]);
          if (Math.min(...steps) < 0.5 * Math.max(...o.map((l) => (up ? l.y1 - l.y0 : l.x1 - l.x0))) || Math.max(...steps) > 1.25 * Math.min(...steps)) return [];
          return d.every((x) => x > 0) || d.every((x) => x < 0) ? o : [];
        });
      };
      // and a column of short labels beside it, a little further off than a label: a chart's values and their differences, one a row
      // ("1.65", "1.74 +5.1%" … 6.5 pt right of the bars, and "mean vs. Ancoda" over them) were read as text after the chart —
      // arXiv 2612.03368, p. 5 —: three short lines and more, no sentence, beside it and level with it, within an em and a half,
      // their near edges together (left-aligned on its right, right-aligned on its left), none further from the next than three
      // lines' height
      const labelColumn = (f: Fig): Line[] => {
        const free = lines.filter((l) => !l.turned && !running(l) && l.text.trim().length <= 24 && !/^(fig(ure)?|table|tab)\.?\s*(\d|[IVX]+\b)/i.test(l.text)
          && !/[.!?]$/.test(l.text.trim()) && !inTable(l) && !figs.some((g) => inside(l, g, 0.5)) && l.y0 >= f.y0 - l.size && l.y1 <= f.y1 + l.size);
        const near = 1.5 * body0;
        return ([[free.filter((l) => l.x0 >= f.x1 - 1 && l.x0 - f.x1 <= near), (l: Line) => l.x0], [free.filter((l) => l.x1 <= f.x0 + 1 && f.x0 - l.x1 <= near), (l: Line) => l.x1]] as Array<[Line[], (l: Line) => number]>)
          .flatMap(([ls, edge]) => {
            if (ls.length < 3) return [];
            // (the lines whose near edge is the most common one, within 1.5 pt)
            const at = ls.map(edge), best = at.reduce((b, x) => (at.filter((y) => Math.abs(y - x) <= 1.5).length > at.filter((y) => Math.abs(y - b) <= 1.5).length ? x : b), at[0]);
            const col = ls.filter((l) => Math.abs(edge(l) - best) <= 1.5).sort((a, b) => a.y0 - b.y0);
            if (col.length < 3 || col.some((l, i) => i > 0 && l.y0 - col[i - 1].y1 > 3 * l.size)) return [];
            return col;
          });
      };
      // and text turned sideways in or beside it — an axis's title, a heatmap's labels turned 90° (one line across the plot, they were
      // drawn as a formula under it, arXiv 2612.02276, p. 17) —: not a stamp up the margin, larger than the text and longer than
      // the figure
      // (an axis's title stands further off than a label: "C_ε^(K)" 7.5 pt left of its panels' frames, arXiv 2611.41665, p. 9)
      const side = (l: Line, f: Fig) => inside(l, f, 1) || (touches(l, f, l.turned ? 1.5 * body0 : 6) && l.size <= 1.2 * Math.max(body0, docSize) && l.text.length <= 60
        && Math.max(l.x1 - l.x0, l.y1 - l.y0) <= 1.1 * Math.max(f.x1 - f.x0, f.y1 - f.y0));
      // (to the nearest figure it may belong to: the turned title "Amplitude G (mag)" of a plot of the right column, just right of the
      // gutter, went to the left column's plot 15 pt off — the first figure in reach —, which then reached across the gutter, and the
      // two columns were read as one, arXiv 2612.03491, p. 8)
      // (one it stands beside — its middle level with the figure, or over or under it — before one whose corner it only comes near:
      // the title "FP / appliance-day" of a lower panel stood 4 pt from the upper panel's corner and 7 pt beside its own, went to the
      // upper one, which then reached down over the lower: the two became one figure level with the left column's text, and the
      // columns were read as rows — arXiv 2612.02260, p. 5)
      const apart = (a: Box, b: Box) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
      const corner = (l: Box, f: Box) => { const cx = (l.x0 + l.x1) / 2, cy = (l.y0 + l.y1) / 2; return (cx < f.x0 || cx > f.x1) && (cy < f.y0 || cy > f.y1); };
      const reach = (l: Box, f: Box) => (corner(l, f) ? 1e6 : 0) + apart(l, f);
      // the drawings the finder above passes over (the owner, 3 Dec 2026: "don't leave out any material from the pdf.. I want …
      // everything!!!"): it looks for ink darker than 215 in regions of 36 × 36 pt and more, and the patches of a legend 10 pt under
      // its plot (the owner's arvix1, p. 7), the markers of a legend over a row of panels ("seven", pp. 8 – 26; the thesis, p. 170),
      // a panel's letter or an axis's title drawn as outlines (arXiv 2612.01564, 2611.34735), the icons of a chart (2612.01918) and a
      // donut chart drawn in pale colours (2612.04093) were in no picture. Here: the ink a pixel apart, paler ink too (to 235 of
      // 255), from 2 pt², outside the text (with the room a glyph's ink may take beside its box), the pictures, the tables and the
      // figures — not a formula's own ink (a radical's sign, a big bracket, a fraction's bar), not the shading or the frame of a
      // paragraph, not a decoration of the running head
      type Loose = Box & { thin: boolean; frame: boolean; used?: boolean };
      // (a line mostly maths, or a formula's picture in a line: not the line round it — the crest after "²" of an affiliation was
      // "a formula's ink" by the line's other picture, arXiv 2612.04093, p. 1 —, and only ink no larger than the formula and an em:
      // a Feynman diagram drawn as the left side of an equation, its momenta "q" over its lines, is no ink of the "q" — 2612.02695)
      // (and ink over or under the formula, not beside it: the diagram of (88), the left side of its equation, touched the "=" after
      // it — half its width at least within the formula's, and up to two thirds of an em beyond it)
      const over = (b: Box, f: Box, z: number) => Math.min(f.x1, b.x1 + 0.6 * z) - Math.max(f.x0, b.x0 - 0.6 * z) >= 0.5 * (f.x1 - f.x0);
      const mathAt = (l: Line, f: Box) => f.x1 - f.x0 <= l.x1 - l.x0 + 1.2 * l.size && f.y1 - f.y0 <= l.y1 - l.y0 + 1.2 * l.size
        && (l.runs.some((r) => 'pic' in r && touches(r.pic, f, 2) && over(r.pic, f, l.size)) || (l.math >= 2 && l.math >= 0.5 * l.chars && touches(l, f, 2) && over(l, f, l.size)));
      // (and the ink of a maths glyph that runs out of its box, beside it: TeX's radical sign hangs from its bar, and MuPDF's box of it
      // stops a third of an em above its tail — the tail, under the box of "√", was a small picture put into the sentence, and the
      // radicand's description was cut, the maths paper; a big operator's or a bracket's ink the same)
      const mathInk = (f: Box) => {
        const G = pg.glyphs, w = f.x1 - f.x0, h = f.y1 - f.y0;
        for (let i = 0; i < G.length; i += 7) {
          if (!G[i + 6]) continue;
          const z = G[i + 5] || G[i + 3] - G[i + 1];
          if (w <= 2.5 * z && h <= 3.5 * z && f.x0 <= G[i + 2] + 0.4 * z && f.x1 >= G[i] - 0.4 * z && f.y0 <= G[i + 3] + 0.4 * z && f.y1 >= G[i + 1] - 0.4 * z) return true;
        }
        return false;
      };
      const loose: Loose[] = (() => {
        const pad = (l: Line) => 0.15 * l.size + 0.5, wide = (l: Line): Box => ({ x0: l.x0 - pad(l), y0: l.y0 - pad(l), x1: l.x1 + pad(l), y1: l.y1 + pad(l) });
        const mask = [...pg.lines.map(wide), ...pg.vertical.map(wide), ...tables, ...figs, ...pics.map((p) => p.vis)]
          .map((b) => [b.x0 * sx - 1, b.y0 * sy - 1, (b.x1 - b.x0) * sx + 2, (b.y1 - b.y0) * sy + 2] as [number, number, number, number]);
        return ip.inkRegions(small, mask, { thr: 235, dil: 1, minArea: Math.max(3, Math.round(2 * sx * sy)), max: 20000 })
          .map((r) => ({ x0: r.x / sx, y0: r.y / sy, x1: (r.x + r.w) / sx, y1: (r.y + r.h) / sy }))
          // (a box drawn round a formula is no ink of it: the boxes round "U^h" and "(U^h)†" of a flowchart, "seven", p. 6)
          .filter((f) => !pg.lines.some((l) => mathAt(l, f) && !centreIn(l, f)) && !mathInk(f) && !lines.some((l) => running(l) && centreIn(l, f)) && !decoration(f))
          .map((f) => {
            const w = f.x1 - f.x0, h = f.y1 - f.y0;
            // (a rule's ink — thin — goes only with others; a frame round a line of text alone is that text's)
            return { ...f, thin: Math.min(w, h) <= 2.6 && Math.max(w, h) >= 3 * Math.min(w, h), frame: pg.lines.some((l) => centreIn(l, f)) };
          });
      })();
      // and an icon between two words of a line — the pen before "Bench-DoReMi" in a sentence and in a heading, a college's crest in
      // an affiliation (arXiv 2612.04093, pp. 1, 4) —: inside the line's box but no glyph's (each glyph's box with the room its ink
      // may take; a font whose boxes stand on the baseline half an em tall — TeX Gyre Termes X, Linux Libertine as some papers embed
      // them — has its letters' tops and tails outside them), a third of an em and more each way, round no glyph
      {
        const G = pg.glyphs, gm: Array<[number, number, number, number]> = [], centres: number[] = [];
        for (let i = 0; i < G.length; i += 7) {
          let y0 = G[i + 1], y1 = G[i + 3];
          const x0 = G[i], x1 = G[i + 2], base = G[i + 4], z = G[i + 5] || y1 - y0, pd = 0.15 * z + 0.5;
          if (y1 - y0 < 0.6 * z && Math.abs(y1 - base) < 0.05 * z && y0 < base - 0.2 * z) { y0 = Math.min(y0, base - 0.8 * z); y1 = Math.max(y1, base + 0.25 * z); }
          gm.push([(x0 - pd) * sx - 1, (y0 - pd) * sy - 1, (x1 - x0 + 2 * pd) * sx + 2, (y1 - y0 + 2 * pd) * sy + 2]);
          centres.push((x0 + x1) / 2, (y0 + y1) / 2);
        }
        const held = [...tables, ...figs, ...pics.map((p) => p.vis), ...pg.vertical].map((b) => [b.x0 * sx - 1, b.y0 * sy - 1, (b.x1 - b.x0) * sx + 2, (b.y1 - b.y0) * sy + 2] as [number, number, number, number]);
        const flatLines = lines.filter((l) => !l.turned);
        if (flatLines.length) for (const r of ip.inkRegions(small, [...gm, ...held], { thr: 235, dil: 1, minArea: Math.max(3, Math.round(2 * sx * sy)), max: 20000 })) {
          const f = { x0: r.x / sx, y0: r.y / sy, x1: (r.x + r.w) / sx, y1: (r.y + r.h) / sy }, l = flatLines.find((q) => centreIn(f, q));
          if (!l || f.x1 - f.x0 < 0.33 * l.size || f.y1 - f.y0 < 0.33 * l.size || pg.lines.some((q) => mathAt(q, f)) || mathInk(f)) continue;
          let round = false;
          for (let i = 0; i < centres.length && !round; i += 2) round = centres[i] > f.x0 && centres[i] < f.x1 && centres[i + 1] > f.y0 && centres[i + 1] < f.y1;
          if (!round) loose.push({ ...f, thin: false, frame: false });
        }
      }
      // a "table" whose edge cuts through drawings — the boxes of a flowchart, their straight sides ruled lines, their rounded tops
      // above them: the top of every box was left out ("seven", p. 6) — is a drawing
      for (const t of [...tables]) {
        if (loose.filter((f) => touches(f, t, 1.5) && !inside(f, t, 0)).length < 3) continue;
        tables = tables.filter((x) => x !== t); figs.push({ ...t });
      }
      // pieces an em apart or less are one drawing; a drawing of 20 × 16 pt and more that is not only frames round text, and holds no
      // running text, is a figure of its own (a pale donut chart, a chart of icons, a flowchart in pale colours) — its labels go with
      // it below
      {
        const strong = loose.filter((f) => !f.thin), d = 0.8 * body0, up = strong.map((_, i) => i), find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])));
        // (boxes round text — a flowchart's, an arrow joined to the box it points at — two ems apart: "Prepare" → "Rotate" → "Measure"
        // stood 9 pt apart, three groups of one frame each, and none was a figure)
        // (and small drawings of a like size in a row, up to four of their heights apart, nothing written between them: the spins of a
        // magnetic structure drawn one by one on a pale band (its band lighter than the finder's ink), 20 – 40 pt apart — each alone too
        // small for a figure and on no line, the lower half of a figure was in no picture, arXiv 2612.01564, pp. 21 – 28)
        const G = pg.glyphs;
        // (small drawings in a line of text — on its band, no taller than one and a half of its letters, each no wider than two, its
        // words within an em on either side: stars in a sentence, "★★★★★ Excellent" — are that line's small pictures, `marks`, not a
        // figure taken out of it; a diagram's long line beside an equation is no icon)
        const inLine = (ps: Box[]) => {
          const u = unionAll(ps), my = (u.y0 + u.y1) / 2;
          return lines.some((l) => !l.turned && my >= l.y0 && my <= l.y1 && u.y1 - u.y0 <= 1.5 * l.size && ps.every((p) => p.x1 - p.x0 <= 2 * l.size)
            && l.x1 >= u.x0 - l.size && l.x0 <= u.x1 + l.size && !(l.x0 >= u.x0 && l.x1 <= u.x1));
        };
        const row = (a: Loose, b: Loose) => {
          if (a.frame || b.frame) return false;
          const ha = a.y1 - a.y0, hb = b.y1 - b.y0, h = Math.max(ha, hb);
          if (h < 3 || h > 2 * body0 || Math.min(ha, hb) < 0.65 * h || Math.abs(a.y0 + a.y1 - b.y0 - b.y1) / 2 > 0.15 * h) return false;
          const x0 = Math.min(a.x1, b.x1), x1 = Math.max(a.x0, b.x0), y0 = Math.min(a.y0, b.y0), y1 = Math.max(a.y1, b.y1);
          if (x1 - x0 > 4 * h) return false;
          for (let i = 0; i < G.length; i += 7) { const cx = (G[i] + G[i + 2]) / 2, cy = (G[i + 1] + G[i + 3]) / 2; if (cx > x0 && cx < x1 && cy > y0 && cy < y1) return false; }
          return !inLine([a, b]);
        };
        const near = (a: Loose, b: Loose) => touches(a, b, a.frame && b.frame ? 2 * body0 : d) || row(a, b);
        // (through a grid of cells of 4 ems: a page may hold thousands of specks)
        const cell = 4 * body0, grid = new Map<string, number[]>();
        strong.forEach((f, i) => {
          const dd = f.frame ? 2 * body0 : Math.max(d, f.y1 - f.y0 <= 2 * body0 ? 4 * (f.y1 - f.y0) : 0);
          for (let gx = Math.floor((f.x0 - dd) / cell); gx <= Math.floor((f.x1 + dd) / cell); gx++) for (let gy = Math.floor((f.y0 - dd) / cell); gy <= Math.floor((f.y1 + dd) / cell); gy++) {
            const k2 = `${gx} ${gy}`, at = grid.get(k2);
            if (at) { for (const j of at) if (find(i) !== find(j) && near(strong[i], strong[j])) up[find(i)] = find(j); at.push(i); } else grid.set(k2, [i]);
          }
        });
        const groups = new Map<number, Loose[]>();
        strong.forEach((f, i) => { const r = find(i); groups.set(r, [...(groups.get(r) || []), f]); });
        for (const g of groups.values()) {
          const u = unionAll(g);
          // (or three pieces and more in a row as wide: a diagram's dots and boxes on its line — 2612.02695; or one as long as three
          // ems and more, half an em tall: its wavy line with the dots and boxes on it in one piece — the diagram of (88))
          const low = g.length >= 3 || (u.x1 - u.x0 >= 3 * body0 && !figs.some((f) => apart(f, u) <= 1.5 * body0));
          // (frames only: boxes round text, two and more, none round a word of running text — a key "Ctrl" boxed in a sentence)
          const boxes = g.every((f) => f.frame) && (g.length < 2 || g.some((f) => lines.some((l) => running(l) && centreIn(f, l))));
          if (u.x1 - u.x0 < 20 || u.y1 - u.y0 < (low ? 5 : 16) || boxes || lines.some((l) => running(l) && centreIn(l, u)) || figs.some((f) => meetArea(f, u) > 0) || inLine(g)) continue;
          figs.push({ ...u }); for (const f of g) f.used = true;
        }
        figs = strips(figs);
      }
      // a legend's entries — a marker (a patch, a dot, a short line) right before a short line of text on its band — a block of
      // them in small type near a figure, up to three ems off, is the figure's (the legend of arvix1's Fig. 2, 10 pt under the
      // plot; a legend 25 pt over two panels, the thesis, p. 170)
      const legendBlocks = (() => {
        const es = loose.flatMap((p) => {
          if (p.x1 - p.x0 > 3 * body0 || p.y1 - p.y0 > 2 * body0 || p.frame) return [];
          // (up to two ems off: matplotlib centres a marker in a handle two ems long, then leaves 0.8 em — the square of "MPS, N=10,
          // T=1.5" stood 10 pt from its 7-pt label, "seven", p. 26)
          const l = lines.find((q) => !running(q) && q.text.length <= 60 && q.x0 >= p.x1 - 0.5 && q.x0 - p.x1 <= 2 * q.size && Math.abs((q.y0 + q.y1) / 2 - (p.y0 + p.y1) / 2) <= 0.5 * (q.y1 - q.y0));
          return l ? [{ p, l, b: union(p, l) }] : [];
        });
        if (es.length > 2000) return [];
        const up = es.map((_, i) => i), find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])));
        for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) if (touches(es[i].b, es[j].b, 1.5 * Math.max(es[i].l.size, es[j].l.size))) up[find(i)] = find(j);
        const bs = new Map<number, typeof es>();
        es.forEach((e, i) => { const r = find(i); bs.set(r, [...(bs.get(r) || []), e]); });
        return [...bs.values()].filter((b) => b.every((e) => e.l.size <= 0.92 * body0)).map((b) => ({ box: unionAll(b.map((e) => e.b)), es: b, used: false }));
      })();
      /** the gap between a block and a figure: along the side they face (across, over or under it; level, beside it) */
      const facing = (b: Box, f: Box) => {
        const ov = Math.min(b.x1, f.x1) - Math.max(b.x0, f.x0), oh = Math.min(b.y1, f.y1) - Math.max(b.y0, f.y0);
        if (ov >= 0.3 * Math.min(b.x1 - b.x0, f.x1 - f.x0)) return Math.max(0, b.y0 - f.y1, f.y0 - b.y1);
        if (oh >= 0.5 * Math.min(b.y1 - b.y0, f.y1 - f.y0)) return Math.max(0, b.x0 - f.x1, f.x0 - b.x1);
        return Infinity;
      };
      /** a figure grown over `b`, unless that takes in running text it did not hold */
      const grow = (f: Fig, b: Box) => {
        const u = union(f, b);
        if (lines.some((l) => running(l) && centreIn(l, u) && !centreIn(l, f))) return false;
        Object.assign(f, u); return true;
      };
      for (let again = true; again;) {
        again = false;
        // (the loose drawings near a figure, an em and a half off at most, and a legend's block up to three: theirs — their labels
        // then go with it)
        // (a thin piece only when it is short and nearer: what is left of a circle round a panel's number its glyph's box hides —
        // arXiv 2612.04093, p. 23 —, not a footnote's rule under a figure)
        for (const f of figs) for (const p of loose) {
          if (p.used) continue;
          if (inside(p, f, 0.5)) { p.used = true; continue; }
          if ((p.thin ? apart(p, f) <= 0.6 * body0 && Math.max(p.x1 - p.x0, p.y1 - p.y0) <= 1.2 * body0 : apart(p, f) <= 1.5 * body0) && grow(f, p)) { p.used = true; again = true; }
        }
        for (const b of legendBlocks) {
          if (b.used) continue;
          const f = figs.filter((g) => facing(b.box, g) <= 3 * body0).sort((g, h) => facing(b.box, g) - facing(b.box, h))[0];
          if (f && grow(f, b.box)) { b.used = true; for (const e of b.es) e.p.used = true; again = true; }
        }
        // (a line one figure holds joins no other: the subtitle "(b) Transferred alarm workload" between two panels went to the upper
        // one, then — the lower grown up to it by its axis title — to the lower too, and the two panels became one figure level
        // with the left column's text: the columns were read as rows, arXiv 2612.02260, p. 5)
        for (const f of figs) for (const l of lines) if (!inside(l, f, 0.5) && !figs.some((g) => g !== f && inside(l, g, 0.5)) && !inTable(l) && label(l, f)) { Object.assign(f, union(f, l)); again = true; }
        for (const f of figs) for (const l of axisTicks(f)) { Object.assign(f, union(f, l)); again = true; }
        for (const f of figs) for (const l of labelColumn(f)) { Object.assign(f, union(f, l)); again = true; }
        // (a line under or over figures side by side and across them — their axes' labels, which MuPDF reads as one line across the
        // plots: "100 120 … 220 100 120 … 220" — joins them into one figure with it: no single plot could take it, and the tick
        // labels and the axes' titles were written as text between the plots and their caption, arXiv 2612.01491, p. 23)
        for (const l of lines) {
          if (running(l) || inTable(l) || figs.some((f) => inside(l, f, 0.5))) continue;
          const hit = figs.filter((f) => touches(l, f, 6) && Math.min(l.x1, f.x1) - Math.max(l.x0, f.x0) > 0);
          if (hit.length < 2) continue;
          const u = unionAll(hit);
          if (l.x0 < u.x0 - 6 || l.x1 > u.x1 + 6) continue;
          if (!hit.every((a) => hit.every((b) => a === b || Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) >= 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0)))) continue;
          Object.assign(hit[0], union(u, l));
          figs = figs.filter((f) => f === hit[0] || !hit.includes(f));
          again = true;
        }
        // (judged by the figures as they stood before this round's titles: grown by its own title, the upper panel's box reached
        // over the empty corner under that title, and the lower panel's title stood under the box — the same page)
        const at = figs.map((g) => ({ ...g }));
        for (const l of pg.vertical) {
          if (inTable(l) || figs.some((f) => inside(l, f, 0.5))) continue;
          const k = at.map((_, i) => i).filter((i) => side(l, at[i])).sort((i, j) => reach(l, at[i]) - reach(l, at[j]))[0];
          if (k !== undefined) { Object.assign(figs[k], union(figs[k], l)); again = true; }
        }
        // (panels of one figure side by side in a row — level with each other over half the smaller one's height, within an em, nothing
        // of the page's text between them, no gutter of its text columns between them — are one figure: the panels of Figure 1 of arXiv
        // 2612.02128, p. 21, a heatmap 6.3 pt from a scatter plot, were two pictures (and, with the drawings found that were lost, five,
        // their labels text between them); they had been joined by an axis's labels touching both)
        if (!again) {
          // (the gutters of the text columns, both readings: two plots of two columns reach into the gutter between them — "two plots:
          // the right one's title just right of the gutter", the test page of arXiv 2612.03491 — and stand on its two sides)
          const gutters = [...columnGutters(lines), ...orderGutters(lines).map(([g0, g1]) => [g0, g1] as [number, number])];
          for (let i = 0; i < figs.length && !again; i++) for (let j = 0; j < figs.length && !again; j++) {
            const a = figs[i], b = figs[j];
            if (a === b || a.x0 > b.x0) continue;
            const gap = b.x0 - a.x1, ov = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
            if (gap <= 0 || gap > body0 || ov < 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0)) continue;
            const mid = { x0: a.x1, x1: b.x0, y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) };
            if (lines.some((l) => touches(l, mid) && !inside(l, a, 0.5) && !inside(l, b, 0.5)) || gutters.some(([g0, g1]) => (a.x0 + a.x1) / 2 < (g0 + g1) / 2 && (b.x0 + b.x1) / 2 > (g0 + g1) / 2)) continue;
            Object.assign(a, union(a, b)); figs = figs.filter((f) => f !== b); again = true;
          }
        }
        if (again) figs = strips(figs);
      }
      // short lines beside a ruled region (the label of an arrow beside a diagram drawn with boxes) belong to it too
      for (const t of tables) for (const l of lines) {
        if (inTable(l) || inside(l, t, 1) || Math.min(l.y1, t.y1) - Math.max(l.y0, t.y0) <= 0) continue;
        if ((l.x0 >= t.x1 - 1 ? l.x0 - t.x1 : t.x0 - l.x1) <= 6 && l.text.length <= 40 && l.x1 - l.x0 <= 0.6 * (t.x1 - t.x0) && !/^(fig(ure)?|table|tab\.)\s*\d/i.test(l.text)) Object.assign(t, union(t, l));
      }
      // and the drawings an em and a half off it at most: a plot drawn with its grid is a ruled region to the table finder, and the
      // top of its axis with the first point on it stood over the grid's top rule ("seven", p. 18)
      // (taking in no line of text it did not hold: a short item under a table, its bullet drawn, stays the page's)
      for (const t of tables) for (const p of loose) {
        if (p.used || p.thin || apart(p, t) > 1.5 * body0) continue;
        const u = union(t, p);
        if (!lines.some((l) => centreIn(l, u) && !centreIn(l, t))) { Object.assign(t, u); p.used = true; }
      }
      // and text turned sideways beside it, as a figure's: a plot drawn with its grid is a ruled region to the table finder, and its
      // axis's title turned 90° beside the ticks — "D₀°/D₉₀° = f∥g∥/(f⊥g⊥)" — was a note at the page's end, its maths written as text
      // (arXiv 2611.41624, p. 11)
      // (not a title a figure holds already, or one a figure is nearer to: Table VIII of arXiv 2612.01107, p. 8, took the turned title
      // of the plot right of the gutter, inside that plot's picture, and reached across the gutter — the two columns' tops were read as
      // rows)
      for (let again = true; again;) {
        again = false;
        for (const l of pg.vertical) {
          if (!l.turned || inTable(l) || figs.some((f) => inside(l, f, 0.5))) continue;
          const t = tables.filter((g) => side(l, g)).sort((g, h) => reach(l, g) - reach(l, h))[0];
          if (!t || figs.some((f) => side(l, f) && reach(l, f) < reach(l, t))) continue;
          Object.assign(t, union(t, l)); again = true;
        }
      }
      const inFig = (b: Box) => figs.some((f) => inside(b, f, 1));
      // the rest of the text turned sideways: a note at the end of the page — arXiv's stamp up the margin, a label of a drawing no
      // figure holds (nothing of the PDF left out — the owner, 3 Dec 2026); not what a figure's or a table's picture shows, nor a
      // tall bracket of TeX's extension font ("sideways" by its box: a piece of its formula's picture)
      // (with the links of the PDF round its words: arXiv's stamp links to the paper's page — its link's rectangle stands beside
      // MuPDF's boxes of the turned glyphs, which reach an em out from the baseline: the line's own box holds the link's half)
      const wl = pg.vertical.length ? webLinks(pg.p) : [];
      marginNotes = pg.vertical.filter((l) => !inFig(l) && !inTable(l)).flatMap((l) => {
        const t = l.turned ? l.runs.map((q) => ('pic' in q ? ' ' : q.t)).join('').replace(/\s+/g, ' ').trim() : l.text;
        if (!(l.turned ? /[\p{L}\p{N}]/u.test(t) : /[\p{L}\p{N}]{3}/u.test(t) && !l.runs.some((q) => 'pic' in q))) return [];
        let h = l.runs.map((q) => ('pic' in q ? ' ' : q.href && q.t.trim() ? `<a class="url" href="${esc(q.href)}">${esc(q.t.trim())}</a>${/\s$/.test(q.t) ? ' ' : ''}` : esc(q.t))).join('').replace(/\s+/g, ' ').trim();
        // (along the line nearly all of it, across a fifth of it at least)
        const ov = (k: Box) => { const ox = Math.min(k.x1, l.x1) - Math.max(k.x0, l.x0), oy = Math.min(k.y1, l.y1) - Math.max(k.y0, l.y0), w = l.x1 - l.x0, hh = l.y1 - l.y0;
          return hh > w ? oy >= 0.8 * hh && ox >= 0.2 * w : ox >= 0.8 * w && oy >= 0.2 * hh; };
        const whole = !l.runs.some((q) => !('pic' in q) && q.href) ? wl.find(ov) : undefined;
        if (whole) h = `<a class="url" href="${esc(whole.href)}">${h}</a>`;
        return [`<p class="margin">${h}</p>`];
      });
      // pieces drawn as pictures that draw nothing (spaces of a font without a Unicode map: Word's before an equation's
      // number) are left out
      const inkIn = (b: Box) => {
        const y0 = Math.max(0, Math.floor(b.y0 * sy)), y1 = Math.min(small.height, Math.ceil(b.y1 * sy)), x0 = Math.max(0, Math.floor(b.x0 * sx)), x1 = Math.min(small.width, Math.ceil(b.x1 * sx));
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * small.width + x) * 4; if (small.data[i] + small.data[i + 1] + small.data[i + 2] < 600) return true; }
        return false;
      };
      for (const l of lines) {
        if (!l.runs.some((r) => 'pic' in r && !inkIn(r.pic))) continue;
        l.runs = l.runs.filter((r) => !('pic' in r) || inkIn(r.pic));
        const f = l.runs[0], z = l.runs[l.runs.length - 1];
        if (f && !('pic' in f)) f.t = f.t.replace(/^\s+/, '');
        if (z && !('pic' in z)) z.t = z.t.replace(/\s+$/, '');
        l.text = l.runs.map((r) => ('pic' in r ? '\uFFFC' : r.t)).join('');
        if (!l.runs.some((r) => 'pic' in r)) l.math = Math.min(l.math, l.chars - l.bad);
      }
      let rest = lines.filter((l) => !inTable(l) && !inFig(l));
      // a small drawing on a line of text — a list's bullet drawn as a square (arXiv 2612.04070), an icon before a name in a title,
      // a sentence or a heading, a logo in an affiliation (2612.04093) — is a small picture at its place in the line (`marks`, put
      // in when the line is written); one that is no line's stays where it was found
      const marks = new Map<Line, Box[]>();
      for (const p of loose) {
        if (p.used || p.thin || p.frame || inFig(p) || inTable(p)) continue;
        // (a bar of a chart between a label and its number — "Clean ▬▬▬ 100.0" — is as wide as it is drawn: arXiv 2612.04093, p. 23)
        const near = rest.filter((l) => !l.turned && p.y1 - p.y0 <= 2 * l.size && p.x1 - p.x0 <= (p.y1 - p.y0 <= 1.5 * l.size ? 8 : 3) * l.size && (p.y0 + p.y1) / 2 >= l.y0 - 0.15 * l.size && (p.y0 + p.y1) / 2 <= l.y1 + 0.15 * l.size
          && p.x1 >= l.x0 - 2.5 * l.size && p.x0 <= l.x1 + 2.5 * l.size);
        const l = near.sort((a, b) => Math.max(0, a.x0 - p.x1, p.x0 - a.x1) - Math.max(0, b.x0 - p.x1, p.x0 - b.x1))[0];
        if (!l) continue;
        p.used = true; marks.set(l, [...(marks.get(l) || []), p]);
      }
      // the body text's size: the size most characters of the page have (outside its figures and tables)
      const sizeOf = (ls: Line[]) => { const bySize = new Map<number, number>(); for (const l of ls) { const k2 = Math.round(l.size * 2) / 2; bySize.set(k2, (bySize.get(k2) || 0) + l.text.length); } return [...bySize].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] || 10; };
      let body = sizeOf(rest);
      // running text: a line of words (a column's, a paragraph's); maths: a line mostly in a maths font, or without text (a
      // formula)
      // (a line without a word, with two glyphs of a maths font and more: a display's line set in the text font's digits and
      // brackets round maths letters — "(κ + 1)β² … (κ + 1)(m + |ω|)(1 − y²)", the numerators of the Thirring paper's (10), ran into
      // its paragraph)
      // (raised and lowered marks and a function's name are no words of the sentence: a display's row whose letters are the
      // text's own italic — mathptmx, "∆N^{max}_{a,i} ≡ 2|d³σ_a| ∫_k (u·k) f_{0i} = …" of a thesis — was held to the row under it
      // only by its integral's box, three lines tall, and read as a paragraph's line once that box was the glyph's ink)
      // (not Re and Im: "Re" is as often the Reynolds number — "… for rods below Re = 1 [35].", the last line of a paragraph, was
      // drawn as a display with its citation: arXiv 2611.41624, p. 9)
      const FUNC = /\b(?:a?(?:sin|cos|tan|cot|sec|csc)h?|arc(?:sin|cos|tan)|exp|log|ln|lg|max|min|sup|inf|lim|det|Tr|tr|arg|deg|dim|ker|mod|gcd)\b/g;
      // (at the text's size, as a fraction's pieces: a fraction set in a sentence is at script size — the denominator
      // "cos a(1+ε)" of "u_ε(x₀) ≤ 1/(cos a(1+ε)). Hence, for …" joined the display above it, whose picture then took the
      // sentence's words: arXiv 2612.03523, p. 8)
      // (and a line that cites, "[35]", is a sentence's)
      const CITED = /(?:^|\s)\[\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\]/;
      // (or one glyph of a maths font with a letter of an italic face standing alone: a row of an aligned display set in a font
      // whose maths letters are the text's own italic — txfonts, mathptmx —, "w_i(g) ≤ 1", was read as a paragraph's line and
      // joined to the paragraph after the display: arXiv 2611.41829's (1), p. 5, set again in txfonts)
      const lone = (l: Line) => l.runs.some((r) => !('pic' in r) && r.i && !r.sup && !r.sub && !r.in && /^\p{L}$/u.test(r.t.trim()));
      const mathy = (l: Line) => (l.math >= 0.5 * l.chars && l.math >= 2)
        || (l.size >= 0.85 * body && !CITED.test(l.text) && l.runs.length > 0 && l.runs.every((r) => 'pic' in r || r.sup || r.sub || !!r.in || !/\p{L}{2}/u.test(r.t.replace(FUNC, ''))) && (l.runs.some((r) => 'pic' in r) || l.math >= 2 || (l.math >= 1 && lone(l))));
      // a contents page: page numbers flush right (three or more sharing their right edge) belong to the entry on their
      // row — on their own they made a narrow column, a "part" of 3, 4, 5, 7 … (test_2, 21 Nov 2026)
      {
        const num = /^\s*(?:\d{1,4}|[ivxlcdm]{1,7})\s*$/i, nums = rest.filter((l) => num.test(l.text)).sort((a2, b2) => a2.x1 - b2.x1);
        const clusters: Line[][] = [];
        for (const l of nums) { const c = clusters[clusters.length - 1]; if (c && l.x1 - c[c.length - 1].x1 <= 2.5) c.push(l); else clusters.push([l]); }
        const gone = new Set<Line>();
        for (const c of clusters) {
          if (c.length < 3) continue;
          const pairs = c.map((nl) => {
            const row = (o: Line) => Math.abs(o.base - nl.base) <= 0.4 * Math.max(o.size, nl.size);
            const t = rest.filter((o) => o !== nl && !num.test(o.text) && !gone.has(o) && o.x1 <= nl.x0 + 1 && row(o)).sort((a2, b2) => b2.x1 - a2.x1)[0];
            if (!t || mathy(t) || !/\p{L}{3}/u.test(t.text) || (t.text.length >= 50 && running(t))) return null;
            // an entry is the first thing on its row after the column of numbers to its left (or the page's edge) — in a
            // table of three columns the middle cell has another cell before it, and the row stays a table's
            const edge = Math.max(0, ...clusters.filter((c2) => c2.length >= 3 && c2[0].x1 < nl.x0).map((c2) => c2[c2.length - 1].x1));
            return rest.some((o) => o !== t && o !== nl && row(o) && o.x0 >= edge - 1 && o.x1 <= t.x0 + 1) ? null : [t, nl] as const;
          });
          if (pairs.filter(Boolean).length < Math.max(3, 0.7 * c.length)) continue;
          for (const pr of pairs) {
            if (!pr) continue;
            const [t, nl] = pr;
            if (t.pruns || nl.pruns) t.pruns = [...(t.pruns ?? t.runs), { t: ' … ' }, ...(nl.pruns ?? nl.runs)];
            t.runs = [...t.runs, { t: ' … ' }, ...nl.runs];
            t.text = `${t.text} … ${nl.text}`;
            t.x1 = nl.x1; t.y0 = Math.min(t.y0, nl.y0); t.y1 = Math.max(t.y1, nl.y1);
            t.chars += nl.chars; t.math += nl.math; t.bad += nl.bad; t.frags = [...t.frags, ...nl.frags]; t.keep = true;
            gone.add(nl);
          }
        }
        if (gone.size) rest = rest.filter((l) => !gone.has(l));
      }
      // tables without rules. A line of running text is no cell: in two columns a row of the other column's text beside a
      // formula's pieces made a "table" across the page (test_2, 21 Nov 2026), and neither is an entry of a contents page.
      // Rows that are mostly maths are a formula, and a paragraph's line inside the rows ends the table
      const aligned = alignedTables(rest.filter((l) => !running(l) && !l.keep), pg.W, body).filter((t) => {
        const ins = rest.filter((l) => centreIn(l, t, 1)), all = ins.reduce((k, l) => k + l.chars, 0);
        return !ins.some(running) && ins.reduce((k, l) => k + l.math, 0) < 0.5 * all;
      });
      (globalThis as any).__epubDebugTables?.(pageNo, tables, aligned);
      // (a table's cells are no body text: on a page of plots set as a table of numbers in a smaller face, the numbers outnumbered
      // the words, and every line of the text was taken for a heading)
      if (aligned.length) { tables = mergeBoxes([...tables, ...aligned], 1); rest = rest.filter((l) => !inTable(l)); body = sizeOf(rest); }
      // display equations: lines mostly in a maths font or without text (a formula), with the parts stacked above and below
      // them (a fraction's numerator and denominator), and what stands inside them; the equation's number beside it
      // a fraction set in display style: the lines right over and under its bar are one piece of a formula (the numerator
      // "D_max" over "3.03" read as a line of text, and stood apart from its equation — to-do #42)
      const fracOf = new Map<Line, Line[]>();
      for (const r of hr) {
        if (r.y1 - r.y0 > 1.5 || r.x1 - r.x0 < 0.5 * body || r.x1 - r.x0 > 0.5 * pg.W || inTable(r)) continue;
        // (a numerator or denominator holds no word of a sentence: a heading over a column's rule with text under it is none)
        // (an operator's name is no word: "cos a(1+ε)" is a denominator)
        const fitsBar = (l: Line) => !running(l) && (l.x0 + l.x1) / 2 >= r.x0 - 1 && (l.x0 + l.x1) / 2 <= r.x1 + 1 && l.x0 >= r.x0 - 0.6 * body && l.x1 <= r.x1 + 0.6 * body
          && !ownWords(l).some((w) => /\p{L}{3}/u.test(w.replace(FUNC, '')));
        // by their baselines (a display's closing comma, set on its main baseline, makes the denominator's box start above the
        // bar: "2 QE P_rx λ," of arvix1's (16))
        // (and by their letters, not MuPDF's boxes: a glyph of CMSY has the font's depth, nearly an em — the 𝒪 of a numerator
        // reached past the bar, a thesis, p. 71)
        // (or by its glyphs' edge right at the bar: a sum's lower limit under a numerator's baseline sets that baseline further up —
        // "m p_t(t_now | t_a) λexp(−λt_a)/(1−exp(−λT)) ∑_{N_life=1}^N p(N_life)" over its bar, 12.8 pt, arXiv 2610.22896's (D17))
        const over = rest.filter((l) => fitsBar(l) && l.base < r.y0 && (r.y0 - l.base <= 1.0 * body || (l.y1 <= r.y0 + 1 && r.y0 - l.y1 <= 0.3 * body)) && Math.min(l.y1, l.cy1) <= r.y1 + 0.3 * body);
        const under = rest.filter((l) => fitsBar(l) && l.base > r.y1 && (l.base - r.y1 <= 1.3 * body || (l.y0 >= r.y1 - 1 && l.y0 - r.y1 <= 0.3 * body)) && Math.max(l.y0, l.cy0) >= r.y0 - 1.0 * body);
        if (!over.length || !under.length) continue;
        const unit = [...over, ...under];
        for (const l of unit) fracOf.set(l, [...(fracOf.get(l) || []), ...unit]);
      }
      // a line with an equation's number at its right, alone on that row of its column, is a display ("S^{1/2}_θ = (…)^{1/2}, (4)"
      // ran into its paragraph as text — to-do #42)
      const numbered = (l: Line) => !running(l) && rest.some((o) => o !== l && LABEL.test(o.text) && o.x0 >= l.x1 - 1 && o.x0 - l.x1 < 0.6 * pg.W
        && Math.min(o.y1, l.y1) - Math.max(o.y0, l.y0) > 0.5 * Math.min(o.y1 - o.y0, l.y1 - l.y0)
        && !rest.some((q) => q !== l && q !== o && q.x0 >= l.x1 - 1 && q.x1 <= o.x0 + 1 && Math.min(q.y1, l.y1) - Math.max(q.y0, l.y0) > 0)
        && rest.some((q) => running(q) && q.x0 <= l.x0 + 1 && q.x1 >= o.x0 - 1));
      // a piece of a sentence: a line of a paragraph, or a part of one — words of the sentence at the text's size in a line that
      // is not mostly maths, reaching where the column's lines start (an indent allowed) or end. A line of words in the middle
      // of a display ("+ (sextic term).", "for all x") is the display's
      const edgesOf = (l: Line) => {
        const col = rest.filter((o) => running(o) && o.x0 < l.x1 && o.x1 > l.x0);
        return col.length ? { x0: Math.min(...col.map((o) => o.x0)), x1: Math.max(...col.map((o) => o.x1)) } : null;
      };
      const atEdge = (l: Line, e: { x0: number; x1: number }) => l.x0 <= e.x0 + 2.5 * body || l.x1 >= e.x1 - 1.0 * body;
      // a line that begins — after a list's label — with two words of the text, set where its column's lines start (or a
      // paragraph's indent in): a sentence's line, however much maths follows. arXiv 2612.01941 is set in Computer Modern Sans,
      // every digit and bracket of its formulas a maths font's: "For all n₁ = 0, 1, …, and n₂ = 0, 1, …:" and "i) for all t ∈ (0, b),
      // N₁(t) ∼ G₀(…), where …" were mostly maths, and were drawn into the displays under them with their words (pp. 4, 7). A
      // display's row never begins with words of the text at the column's edge (TeX's \intertext is a sentence)
      const leadMemo = new Map<Line, boolean>();
      const leads = (l: Line) => {
        let v = leadMemo.get(l);
        if (v !== undefined) return v;
        let lead = '';
        for (const r of l.runs) {
          if ('pic' in r || r.sup || r.sub || r.in) break;
          if (!r.tw && /[\p{L}\p{N}]/u.test(r.t.replace(ITEM, ''))) break;   // a run of maths
          lead += r.t;
        }
        const w = lead.replace(ITEM, '').trim().split(/\s+/);
        const e = w.length >= 2 && w.slice(0, 2).every((x) => /^[\p{L}]{2,}$/u.test(x) && !OPNAME.test(x)) ? edgesOf(l) : null;
        v = !!e && l.size >= 0.85 * body && l.x0 >= e.x0 - 1.5 && l.x0 <= e.x0 + 2.5 * body;
        leadMemo.set(l, v);
        return v;
      };
      const wordy = (l: Line) => !((l.size < 0.9 * body && !(l.size >= 0.75 * body && sentenceWords(l).length >= 3)) || (mathy(l) && !leads(l)) || !sentenceWords(l).length);
      const pieceMemo = new Map<Line, boolean>();
      const sentencePiece = (l: Line) => {
        if (running(l)) return true;
        // (a footnote's or a caption's sentence in smaller type, three words of it and more: "¹⁸We have used the identity" before a sum
        // and a fraction set in display style in a footnote at 9 pt — the body 10.95 — was drawn into the formula's picture, arXiv
        // 2612.02647, p. 36)
        if (!wordy(l)) return false;
        const e = edgesOf(l);
        if (!e) return false;
        if (atEdge(l, e)) return true;
        let v = pieceMemo.get(l);
        if (v !== undefined) return v;
        // (or between two formulas set in the sentence's line: "if n is odd. If n is even, ρ_j ≤" between the fractions (n−1)/(n−2f+1)
        // and n/(n−2f), "when MV_j = +1, and ρ_j ≤" after the second, reach no edge of the column — the row they stand on does: the
        // pieces on its baseline and the formulas between them, each within an em and a half of the next, lead to a piece of that
        // sentence at the column's edge. The second fraction and the words after it were drawn as a display, its picture holding
        // "when" and "and", once the short-box fonts' lines were a text line's height: arXiv 2612.02170, p. 6)
        const row = rest.filter((o) => o.x1 > e.x0 - 1 && o.x0 < e.x1 + 1 && (o.y0 + o.y1) / 2 >= l.base - l.size && (o.y0 + o.y1) / 2 <= l.base + 0.6 * l.size);
        let a = l.x0, b = l.x1;
        const joined = new Set<Line>([l]);
        for (let grew = true; grew;) {
          grew = false;
          for (const o of row) if (!joined.has(o) && o.x0 <= b + 1.5 * body && o.x1 >= a - 1.5 * body) { joined.add(o); a = Math.min(a, o.x0); b = Math.max(b, o.x1); grew = true; }
        }
        v = [...joined].some((o) => o !== l && Math.abs(o.base - l.base) <= 0.3 * Math.max(o.size, l.size) && wordy(o) && atEdge(o, e));
        pieceMemo.set(l, v);
        return v;
      };
      // a formula set in a sentence's line: a piece of that sentence beside it on its row — to its left or right, up to an em and
      // a half away (a line under or over it, touching, is not beside it: the next paragraph's line under a display, a thesis,
      // p. 86)
      const besideOf = (l: Line) => rest.find((o) => {
        if (o === l || !sentencePiece(o)) return false;
        const vo = Math.min(o.y1, l.y1) - Math.max(o.y0, l.y0), gap = Math.max(o.x0, l.x0) - Math.min(o.x1, l.x1);
        return vo >= 0.3 * Math.min(o.y1 - o.y0, l.y1 - l.y0) && gap >= -0.2 * body && gap <= 1.5 * Math.max(o.size, body);
      });
      const inSentence = (l: Line) => !!besideOf(l);
      // a line of words between two pieces, over each other (a sentence between two rows is no part of a formula)
      const sentenceBetween = (p: Box, q: Box) => {
        const top = Math.min(p.y1, q.y1), bot = Math.max(p.y0, q.y0), a2 = Math.max(p.x0, q.x0), b2 = Math.min(p.x1, q.x1);
        return rest.some((o) => o !== p && o !== q && !mathy(o) && sentenceWords(o).length > 0 && (o.y0 + o.y1) / 2 > top && (o.y0 + o.y1) / 2 < bot && o.x1 > a2 && o.x0 < b2);
      };
      // the rest of a sentence's line after a formula set in it: a piece on the sentence's row that begins with a word of the text
      // (upright, not an operator's name) — "if α ≠ β" after "blows up at t = ±π/(4|α²−β²|)" — is the sentence's, however much
      // maths it holds
      const sentenceTail = (l: Line) => {
        const first = l.runs.find((r) => !('pic' in r) && r.t.trim()) as { t: string; i?: boolean; sup?: boolean; sub?: boolean } | undefined;
        const w = first && !first.i && !first.sup && !first.sub ? /^\s*([a-z]{2,})(?:\s|$)/.exec(first.t)?.[1] : undefined;
        return !!w && !OPNAME.test(w) && rest.some((o) => o !== l && sentencePiece(o) && Math.abs(o.base - l.base) <= 0.3 * Math.max(o.size, l.size)
          && Math.max(o.x0, l.x0) - Math.min(o.x1, l.x1) <= 6 * body);
      };
      // a line of a paragraph, however much maths it holds, is no display's: set from its column's left edge (or its paragraph's
      // indent) to the column's right edge — justified —, with words of a sentence ("For …, and"): IEEE's robotics papers write
      // whole sentences of symbols, and two such lines with an inline matrix between them were drawn as one display, the
      // sentence's line under them whitened in its picture (arXiv 2612.03851, p. 3)
      const cols0 = textColumns(rest);
      const paraLine = (l: Line) => {
        const c = cols0.find((k) => l.x0 >= k.x0 - 3 && l.x1 <= k.x1 + 3);
        // (a list's item further in, by its label's room: "ii) For all 0 ≤ t₁ < t₂ < b, the increment N₁(t₂) − N₁(t₁) =ᵈ …, where" of an
        // italic theorem, 15.5 pt in, was drawn as a display with the item's next line: arXiv 2612.01941, p. 4)
        // (or at its extent's: on a page of formulas few lines run on, and the commonest right end may be a short one's — 487 pt
        // where the margin is at 516, the same theorem, p. 7)
        return !!c && (Math.abs(l.x1 - c.right) <= 1.5 || Math.abs(l.x1 - c.x1) <= 2) && l.x0 >= c.left - 1.5 && l.x0 <= c.left + (ITEM.test(l.text) ? 3 : 1.5) * body && sentenceWords(l).length >= 2;
      };
      // (a fraction's pieces at the text's size; at script size where the fraction is set in a sentence's line — TeX's text style:
      // it is read between the sentence's halves. "we obtain u_ε(x₀) ≤ 1/(cos a(1+ε)). Hence, …" was cut in three, the numerator
      // before the sentence and the denominator after it: arXiv 2612.03523, p. 8)
      const cand = rest.filter((l) => (mathy(l) || (fracOf.has(l) && (l.size >= 0.85 * body || fracOf.get(l)!.some(inSentence))) || numbered(l)) && !LABEL.test(l.text) && !sentenceTail(l) && !paraLine(l) && !leads(l)), up = cand.map((_, i) => i);
      // a formula's pieces are never joined across the gutter between two text columns: IEEE sets its columns 12 pt apart, 1.2 em,
      // and two pieces on one row of the two columns — a matrix in a sentence of the left column, a line of maths in the right —
      // were joined by the 1.5 em rule below; the display then filled the page's width and its columns were read across, a line of
      // each in turn (arXiv 2612.03851, p. 3)
      const gutters0 = columnGutters(rest);
      // (and by the reading order's gutters, which a line set across the page does not hide — on a page with a caption or a
      // title across both columns columnGutters() finds none: a display of the left column, (C15) and (C8), and one of the
      // right, "λ± = …", 4.3 em apart on one row, became one picture across the page, and the lines under it were read across
      // the page, "oppo-" of the right column joined to "tion" of the left: arXiv 2611.41441, p. 8)
      const gutters1 = orderGutters(rest);
      const acrossGutter = (p: Box, q: Box) => gutters1.some(([ga, gb, gy0, gy1]) => Math.min(p.x1, q.x1) <= ga + 1 && Math.max(p.x0, q.x0) >= gb - 1 && Math.min(p.y1, q.y1) > gy0 && Math.max(p.y0, q.y0) < gy1);
      const across = (p: Box, q: Box) => gutters0.some(([ga, gb]) => Math.min(p.x1, q.x1) <= ga + 1 && Math.max(p.x0, q.x0) >= gb - 1) || acrossGutter(p, q);
      const looseLinks: Array<[number, number]> = [];
      const sentenceMemo = new Map<Line, boolean>(), inSentenceMemo = (l: Line) => { let v = sentenceMemo.get(l); if (v === undefined) sentenceMemo.set(l, v = inSentence(l)); return v; };
      // the vertical gap between two boxes; a group's extent with its lines of a sentence's line holding a radical taken by their
      // text bands (see below)
      const gapOf = (a: Box, b: Box) => Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
      const radBand = (l: Line): Box => (l.rad?.length ? bandOf(l) : l);
      const sentenceBand = (g: Line[]) => unionAll(g.map((l) => (inSentenceMemo(l) ? radBand(l) : l)));
      const find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])));
      for (let i = 0; i < cand.length; i++) for (let k2 = i + 1; k2 < cand.length; k2++) {
        // distances in ems of the page's text (a formula's pieces are often set small: limits, exponents)
        const p = cand[i], q = cand[k2], z = Math.max(p.size, q.size, body);
        const vgap = Math.max(p.y0, q.y0) - Math.min(p.y1, q.y1), hgap = Math.max(p.x0, q.x0) - Math.min(p.x1, q.x1);
        // on one row, up to 1.5 em apart (the space after a big sum); close above / below; or stacked over each other a little
        // further apart (the top and bottom of a tall bracket whose middle is drawn as a line, the limits of a sum)
        const over = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
        // pieces of one row further apart (the room around a big sum with wide limits, a quad between two formulas) — where
        // a line of running text spans the gap: a gutter between columns is never spanned (another_one (S150), 21 Nov 2026)
        const spanned = () => { const a2 = Math.min(p.x1, q.x1), b2 = Math.max(p.x0, q.x0); return rest.some((l) => running(l) && l.x0 <= a2 + 1 && l.x1 >= b2 - 1); };
        // (stacked further apart: never a line of a paragraph, a piece set in a sentence's line, or across a sentence's line —
        // the denominator of "±π/(4|α²−β²|)" in a line under a display, a matrix in "where H_D = (…) and I is …", the rows of a
        // list with "and the all other parameters are zero." between them, a paragraph's line that is mostly maths: the NLS
        // paper, pp. 18 and 29, the Thirring paper, p. 4, a thesis, p. 151)
        // (judged once the close pieces are joined: a formula set in a sentence's line is the whole of it — the top of a matrix's
        // bracket stands over the sentence's line, its rows on it)
        if (across(p, q)) continue;
        // (a piece set in a sentence's line is never joined across a gap to one that is not: the numerator π of "This solution
        // blows up at t = ±π/(4|α²−β²|)" stands 6 pt under the display above — joined to it, the display's picture took "see this
        // solution blows": the NLS paper, p. 18, once a fraction's pieces at script size count)
        // (a fraction's piece across any gap: the numerator of "1/(Nĝ⁴)" in a sentence's line rose to 3 pt under the display (E.20)
        // above it, whose last row's denominators hang low — joined, the display's picture took the fractions and the sentence
        // "Here, the term proportional to", arXiv 2612.02647, p. 40; another piece across 0.4 em: the rows of a matrix set in a
        // sentence's line, "where H_D = (m ∂ₓ; −∂ₓ −m)", stand 2.6 pt apart — the maths paper, p. 4)
        // (a piece of the sentence's line with a radical by its text band, not its box — TeX's radical hangs from its bar, its box
        // a third of an em above its ink: the top of "O = Z[(1+√5)/2]" in a sentence reached 2 pt into the display above it, and
        // joined, the display's picture took "and Condition 1.2 is satisfied", arXiv 2612.02246, p. 3. Only there: a matrix set in
        // a sentence's line has its rows above and below it — "where H_D = (m ∂ₓ; −∂ₓ −m)", the maths paper, p. 4)
        // (never the two parts of one fraction, which the sentence's line may touch only one of: the denominator of "and n/(n−2f) for
        // even n" stood beside the sentence, its numerator over it — parted, the numerator was left as text: arXiv 2612.02170, p. 1)
        // (and a fraction's piece set in a sentence's line joins a piece that is not the sentence's only when one stands over the
        // other or they share a baseline — a display ending just above the sentence's line, its last glyphs' boxes touching the
        // top of "O = Z[(1+√5)/2]" diagonally, took the fraction and, through it, the next line's fractions: the maths paper,
        // p. 7, a display set without room under it)
        const pIn = inSentenceMemo(p), qIn = inSentenceMemo(q);
        // (a line of running text is never joined to a piece that stands over or under its text band — a piece of a formula set in
        // another sentence's line: the top of the matrix of "let W be the unitary matrix (1/√2)(1 e^{iθ}; 1 −e^{iθ}), and let" touched
        // the line above, "Let ℓ = 1/√2 …, so that ‖ψ′‖ = 2. Choose θ ∈ R", and the display took both lines with their words — arXiv
        // 2610.22823, p. 33; also the matrix's closing bracket alone, which no sentence's line holds: the test paper maths-lm.pdf)
        const off = (r: Line, o: Line) => { const b = bandOf(r), mid = (o.y0 + o.y1) / 2; return mid < b.y0 || mid > b.y1; };
        if ((running(p) && off(p, q)) || (running(q) && off(q, p))) continue;
        if (pIn !== qIn && !fracOf.get(p)?.includes(q) && gapOf(pIn ? radBand(p) : p, qIn ? radBand(q) : q) > (fracOf.has(pIn ? p : q) ? 0 : 0.4 * body)) continue;
        if (pIn !== qIn && fracOf.has(pIn ? p : q) && !fracOf.get(pIn ? p : q)!.includes(pIn ? q : p) && over < 0.3 * Math.min(p.x1 - p.x0, q.x1 - q.x0) && Math.abs(p.base - q.base) > 0.3 * z) continue;
        if ((vgap < 0 && (hgap <= 1.5 * z || (hgap <= 4 * z && spanned()))) || (vgap <= 0.6 * z && hgap <= 1.0 * z)) up[find(i)] = find(k2);
        else if (over >= 0.5 * Math.min(p.x1 - p.x0, q.x1 - q.x0) && vgap <= 1.5 * z && !running(p) && !running(q) && !sentenceBetween(p, q)) looseLinks.push([i, k2]);
      }
      {
        const setIn = new Map<number, boolean>();
        const compIn = (i: number) => { const r2 = find(i); if (!setIn.has(r2)) setIn.set(r2, cand.some((l, k3) => find(k3) === r2 && inSentence(l))); return setIn.get(r2)!; };
        for (const [i, k2] of looseLinks) {
          if (find(i) === find(k2) || compIn(i) || compIn(k2)) continue;
          const a2 = find(i), b2 = find(k2), merged = setIn.get(a2) || setIn.get(b2) || false;
          up[a2] = b2; setIn.delete(a2); setIn.set(b2, merged);
        }
      }
      const groups0 = new Map<number, Line[]>();
      for (let i = 0; i < cand.length; i++) { const g = groups0.get(find(i)) || []; g.push(cand[i]); groups0.set(find(i), g); }
      // the lines of one display (an equation over two lines, an array) are less than an em apart and overlap
      const gl = [...groups0.values()];
      // a line of a paragraph that happens to be mostly maths ("Here δξ₊ = … are the") stays text: a display stands apart,
      // with more room above and below it than the lines of a paragraph have
      const inPara = (g: Line[]) => {
        if (g.length !== 1 || (!ITEM.test(g[0].text) && !/\p{L}{3}/u.test(g[0].runs.map((r) => ('pic' in r ? '' : r.t)).join(' ')))) return false;
        // (a line of running text with words of a sentence — "where π̂ ≡ …, and … = cπ(η/s)(…). The non-", the last line of a
        // thesis's page, p. 151, under a display — is a paragraph's, however much maths it holds and wherever it stands)
        if (running(g[0]) && sentenceWords(g[0]).length >= 3) return true;
        // (a line with an equation's number on its row is a display's, whatever stands above and below it: the rows of a thesis's
        // (6.64), set in the text's own italic, were read as a paragraph by their text bands — p. 145)
        if (numbered(g[0])) return false;
        const l = g[0], col = rest.filter((o) => o !== l && !cand.includes(o) && o.x0 < l.x1 && o.x1 > l.x0);
        // (by the lines' text bands: a sum with its limits in a sentence's line — "as B(A) = −∑_{i=1}^m log(…). This σ₊ bounds …" —
        // reaches into the lines above and below it, which then stood neither above nor below it: arXiv 2612.03851, p. 13)
        const lb = bandOf(l);
        // (a paragraph's line beside it has words of its own: two rows of a display, stacked 2 pt apart — the denominator of (D15)
        // over the numerator of (D16), arXiv 2610.22896 — are no paragraph's lines)
        const above0 = col.filter((o) => bandOf(o).y1 <= lb.y0 + 1).sort((a2, b2) => bandOf(b2).y1 - bandOf(a2).y1)[0], below0 = col.filter((o) => bandOf(o).y0 >= lb.y1 - 1).sort((a2, b2) => bandOf(a2).y0 - bandOf(b2).y0)[0];
        const above = above0 && ownWords(above0).length ? above0 : undefined, below = below0 && ownWords(below0).length ? below0 : undefined;
        // (in a list the next line of an item starts under the item's text, an em or two right of its number; a paragraph's
        // second line starts left of its first, by the indent — "tional to Δ^{μν}_{αβ} π^α_λ ω^{βλ} and another to …" of a thesis,
        // p. 244, under "We have essentially three terms …", was drawn as a display)
        // (only under a line of running text: the rows of an aligned display start a little left of each other, at their "=")
        // (an item of a list — its label first: "(iii)", "(b)", "2." — starts left of the line above it, the previous item's next
        // line, and its own next line starts under its text: the items of the NLS paper's theorem, p. 29, "(iv) (p_{2,1,1,1}, …) =
        // (−1, −1, 1, 1, …)" over "and the all other parameters are zero.")
        const item = ITEM.test(l.text);
        // (no two lines of a paragraph have a fraction's bar between them: the denominator of a display's fraction, "Nmλ exp(−λt_a) m
        // p_t(t_now | t_a)", stood 3 pt under the lower limit of the sum in its numerator, "N_life=1", and was taken for the next line
        // of a paragraph — the display, rows of fractions, was read as loose lines of text: arXiv 2610.22896's (D15) – (D17))
        const barBetween = (a2: Line, b2: Line) => hr.some((r) => r.y0 >= bandOf(a2).y1 - 1 && r.y1 <= bandOf(b2).y0 + 1 && r.x0 < Math.min(a2.x1, b2.x1) && r.x1 > Math.max(a2.x0, b2.x0));
        return (!!above && !barBetween(above, l) && lb.y0 - bandOf(above).y1 <= 0.5 * body && l.x0 >= above.x0 - (running(above) || item ? 2.5 * body : 2) && l.x0 <= above.x0 + 2.5 * body) || (!!below && !barBetween(l, below) && bandOf(below).y0 - lb.y1 <= 0.5 * body && below.x0 >= l.x0 - 2.5 * body && below.x0 <= l.x0 + (item ? 3.5 * body : 2));
      };
      for (let again = true; again;) {
        again = false;
        for (let i = 0; i < gl.length && !again; i++) for (let k2 = i + 1; k2 < gl.length; k2++) {
          const p = unionAll(gl[i]), q = unionAll(gl[k2]);
          const vgap = Math.max(p.y0, q.y0) - Math.min(p.y1, q.y1), over = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
          // (nor a formula set in a sentence's line with a display apart above or below it: the fraction of "we obtain u_ε(x₀) ≤
          // 1/(cos a(1+ε)). Hence, …" joined the display 6 pt above it, whose picture then took "Hence, for sufficiently small" —
          // arXiv 2612.03523, p. 8)
          const iIn = gl[i].some(inSentence), kIn = gl[k2].some(inSentence), fr = [...gl[i], ...gl[k2]].some((l) => fracOf.has(l) && inSentenceMemo(l));
          const setApart = iIn !== kIn && gapOf(iIn ? sentenceBand(gl[i]) : p, kIn ? sentenceBand(gl[k2]) : q) > (fr ? 0 : 0.4 * body);
          // (nor a paragraph's line, at its paragraph's pitch, with a display under it: "and then E_η{∇_ηℓ_D(η) | G} = 0 gives", the last
          // line of a paragraph 10.7 pt over its display — its box a short-box font's, made a text line's height — was drawn into the
          // display's picture, arXiv 2612.02128, p. 31)
          const ownPara = (g: Line[]) => g.length === 1 && inPara(g);
          if (vgap <= 0.9 * body && over >= 0.3 * Math.min(p.x1 - p.x0, q.x1 - q.x0) && !setApart && !(vgap > 0 && (gl[i].some(running) || gl[k2].some(running) || sentenceBetween(p, q) || ownPara(gl[i]) || ownPara(gl[k2])))) { gl[i] = [...gl[i], ...gl[k2]]; gl.splice(k2, 1); again = true; break; }
        }
      }
      const groups = new Map(gl.filter((g) => !inPara(g)).map((g, i) => [i, g]));
      const eqs: Array<Item & { kind: 'eq' }> = [], hrs: Array<Item & { kind: 'hr' }> = [];
      const taken = new Set<Line>();
      // (a line a group gave back to its sentence — cut at the formula's end, or whole — is no display of its own: ", including vague"
      // after "(3/L_f) ∑ δ_u ⟶ µ_Y.", given back by the fraction's group, was its own group too and drawn as a display, arXiv
      // 2612.01876, p. 82)
      const freed = new Set<Line>();
      for (const g of groups.values()) {
        for (let i = g.length - 1; i >= 0; i--) if (freed.has(g[i])) g.splice(i, 1);
        if (!g.length) continue;
        let f = unionAll(g);
        // (in a sentence too where a piece of it stands in the sentence's line inside its box — the ∑ of "We have used the identity
        // ∑_{q=1}^{k} q (2k k−q) = …" in a footnote, a line of its own beside the sentence's words with its limits over and under it:
        // left out, it was drawn twice, in the display and as an empty picture in the note)
        // (or set against it: the ∑ stands 2 pt left of the binomial; its limits, which put it inside, come later) — the formula
        // reaching over and under the piece, taller than the line: a display with no room under it over a sentence's formula, "Then
        // End(A) is the ring O = Z[(1+√5)/2]", is no formula of that sentence (the test paper's p. 7)
        const pieceIn = (b: Box) => rest.some((l) => {
          if (g.includes(l) || taken.has(l) || sentenceWords(l).length || !(l.math > 0 || l.runs.some((r) => 'pic' in r))) return false;
          const z = l.size, gap = Math.max(l.x0, b.x0) - Math.min(l.x1, b.x1);
          if (!(b.y0 < l.y0 - 0.2 * z && b.y1 > l.y1 + 0.2 * z)) return false;
          return (gap <= 0.7 * z && (gap >= -1 || -gap >= 0.5 * (l.x1 - l.x0))) && inSentenceMemo(l);
        });
        // (or where a line of it goes on with the sentence's words after the formula's end, the sentence's line before the formula
        // ending within an em and a half of it on that row: "the gamma function ∫₀^∞ x^{α−1}e^{−x}dx. For a > 0 and" — the integral's
        // limits lines of their own, its integrand and "For a > 0 and" one; the words were drawn into the integral's picture, arXiv
        // 2612.01941, p. 3. The line is cut below, at the formula's end)
        const goesOn = (l: Line) => g.length > 1 && !!l.split && sentenceWords(l).length > 0 && l.x0 >= f.x0 + 0.5 * body
          && rest.some((o) => !g.includes(o) && sentencePiece(o) && Math.abs(o.base - l.base) <= 0.3 * Math.max(o.size, l.size) && o.x1 <= f.x0 + 0.2 * body && f.x0 - o.x1 <= 1.5 * Math.max(o.size, body));
        let gIn = g.some(inSentence) || pieceIn(f) || g.some(goesOn);
        // what stands inside the formula (a word in a text font: "cos", "for") is part of it, and so are small pieces right
        // beside it — the limits under a sum, a denominator or a closing comma set in the text font
        for (let more = true; more;) {
          more = false;
          for (const l of rest) {
            // (a line of a paragraph is never inside a formula, and a piece of a sentence is never one of its small pieces —
            // "One has" over a display, "where H_D =" before a matrix set in its line: the NLS paper, p. 33, the Thirring paper, p. 4)
            if (g.includes(l) || taken.has(l) || LABEL.test(l.text) || area(l) <= 0 || running(l)) continue;
            // (nor a formula set in a sentence's line — a fraction's numerator and denominator, "±π/(4|α²−β²|)" in the line under a
            // display, the NLS paper, p. 18 — unless this formula is one in that sentence itself)
            if ((!gIn && (inSentence(l) || !!fracOf.get(l)?.some(inSentence))) || sentenceTail(l)) continue;
            const piece = sentencePiece(l);
            const ov = Math.max(0, Math.min(l.x1, f.x1) - Math.max(l.x0, f.x0)) * Math.max(0, Math.min(l.y1, f.y1) - Math.max(l.y0, f.y0));
            const z = Math.max(l.size, g[0].size), small = l.chars <= 6 && !/\p{L}{4}/u.test(l.text);
            const below = l.y0 >= f.y1 - 1 ? l.y0 - f.y1 : f.y0 - l.y1, beside = l.x0 >= f.x1 - 1 ? l.x0 - f.x1 : f.x0 - l.x1;
            const near = small && ((below <= 0.8 * z && l.x0 < f.x1 && l.x1 > f.x0) || (beside <= 1.2 * z && Math.min(l.y1, f.y1) - Math.max(l.y0, f.y0) > 0));
            // a short line right beside the formula within its height (the parts of a fraction set in the text font,
            // "Ω_compressed" over "Ω_expanded"): a display stands alone on its rows, so what is that close is its own
            const stacked = l.text.length <= 30 && !running(l) && beside <= 1.0 * z && (l.y0 + l.y1) / 2 >= f.y0 && (l.y0 + l.y1) / 2 <= f.y1;
            // words in small type right under or over it (the limits of a sum: "j at FS crossings", "along C")
            const limits = l.size <= 0.8 * body && l.text.length <= 40 && !running(l) && below <= 0.8 * z && l.x0 < f.x1 && l.x1 > f.x0;
            const frac = !!fracOf.get(l)?.some((o) => g.includes(o));   // the other part of a fraction in the formula
            // (not a small piece on the row of a sentence: the □ that ends a proof, flush right on the row of "using P,T ≥ 1. This
            // proves (E.27).", 9.5 pt under a display, was taken in — and the display's box then held the sentence, drawn into its
            // picture, arXiv 2612.02128, p. 51 — a display of its own: a formula of a sentence takes its pieces on the sentence's row,
            // the "=" of "We have used the identity ∑ … = (2k)!/((k−1)! k!)" in a footnote, the test paper's p. 8; and a sentence of its own
            // column — the "." closing a display of the left column stood on the baseline of a line of the right one, and was left out of
            // the display's picture, written as text: arXiv 2612.01841, p. 2; and only a piece under or over the display, not one on its
            // rows: the "," after "D(z) = (1−3t)/(1−2t)²" set with quads between two halves of a sentence, the "." after a display whose
            // first part is a line of words — "e(H) = max diam(D_u), …, k(H, A) = log₂ r(H, A)/4e(H).": arXiv 2612.01876, pp. 9, 4)
            const onSentenceRow = !gIn && Math.min(l.y1, f.y1) - Math.max(l.y0, f.y0) <= 0 && rest.some((o) => o !== l && !g.includes(o) && sentencePiece(o) && sentenceWords(o).length > 0 && Math.abs(o.base - l.base) <= 0.3 * Math.max(o.size, l.size) && !across(o, l));
            if (ov >= 0.5 * area(l) || (!piece && !onSentenceRow && (near || stacked || limits)) || frac) { g.push(l); f = union(f, l); more = true; }
          }
          if (!gIn && pieceIn(f)) { gIn = true; more = true; }
        }
        // (judged again once the formula's small pieces are in it: the limits of an integral set at the end of a sentence's line join
        // the line's tail only in the loop above, its tail then a group of its own — the test paper maths-sans.pdf)
        if (!gIn && g.some(goesOn)) gIn = true;
        // a formula of a sentence whose fraction or matrix TeX set taller than a line: its part in the sentence's line, set against
        // it — "t = ±" of "it blows up at t = ±π/(4|α²−β²|) if α ≠ β" (the NLS paper, p. 18), "H_D =" before its matrix — goes to
        // its picture, the line keeping its words: the formula one picture, not "±" written and its fraction drawn
        if (gIn) for (const l of [...rest]) {
          // (a line of the group itself that goes on with the sentence's words — or a line of running text, a sentence's, that the
          // group took in beside a formula set in it: "for r > 1. Moreover, j*(r) = …" after the fraction 1/(4(1−s)²r²) in the
          // sentence's line, its own formulas set in it too, was drawn into the fraction's picture with the half of the line before
          // it, arXiv 2612.03529, p. 14 — cut at the formula's end, its words leave the group)
          const member = g.includes(l) && g.length > 1 && (goesOn(l) || (running(l) && sentenceWords(l).length > 0 && (l.x0 >= f.x0 + 0.5 * body || l.x1 <= f.x1 - 0.5 * body)));
          if ((g.includes(l) && !member) || taken.has(l) || !(l.split || member)) continue;
          const fo = member ? unionAll(g.filter((o) => o !== l)) : f;
          const z = Math.max(l.size, body), vo = Math.min(l.y1, fo.y1) - Math.max(l.y0, fo.y0);
          if (vo < 0.3 * Math.min(l.y1 - l.y0, fo.y1 - fo.y0)) continue;
          // (TeX's room inside a formula: a thick space round a relation and the bearing of a big bracket — "H_D = (…)" stood 0.54
          // em from its matrix, the Thirring paper, p. 4 — less than a word space and a word between two formulas)
          const which = l.x1 <= fo.x0 + 0.2 * z && fo.x0 - l.x1 <= 0.7 * z ? 'tail' : l.x0 >= fo.x1 - 0.2 * z && l.x0 - fo.x1 <= 0.7 * z ? 'head' : null;
          const c = which && l.split ? l.split(which) : null;
          if (!c && !(member && which)) continue;
          if (member) {
            // (the words left must begin — after the formula — or end — before it — with a word of the text: "For a > 0 and", not the
            // formula's own "dx"; a line whose formula is not at that end leaves the group whole)
            const runs = (c ? c.kept.runs : l.runs).filter((r) => !('pic' in r) && r.t.trim()) as Array<{ t: string; sup?: boolean; sub?: boolean }>;
            const r = which === 'head' ? runs[0] : runs[runs.length - 1];
            const w = r && !r.sup && !r.sub ? (which === 'head' ? /^\s*[,.;:]?\s*([A-Za-z]{2,})(?:\s|[,.;:]|$)/ : /(?:^|\s)([A-Za-z]{2,})[,.;:]?\s*$/).exec(r.t)?.[1] : undefined;
            if (!w || OPNAME.test(w)) continue;
            g.splice(g.indexOf(l), 1);
            freed.add(l);
            if (!c) { f = unionAll(g); continue; }
          }
          if (!c) continue;
          const asLine = (q: Piece): Line => {
            const { runs, pruns, chars, math, bad, rad, ...b } = q;
            const frags = l.frags.map(([u, v]): [number, number] => [Math.max(u, b.x0), Math.min(v, b.x1)]).filter(([u, v]) => v > u);
            return { ...l, ...b, runs, pruns, chars, math, bad, rad, frags: frags.length ? frags : [[b.x0, b.x1]], text: runs.map((r) => ('pic' in r ? '\uFFFC' : r.t)).join(''), split: undefined };
          };
          const formula = asLine(c.gone);
          Object.assign(l, asLine(c.kept));
          g.push(formula); f = member ? unionAll(g) : union(f, formula);
          // (its glyphs stay the page's: a formula in a line under it must not take them in — the "−" of "p² − q²", the denominator
          // of a fraction gone to a display, was drawn in the picture of "p = q" in the line under it, arXiv 2612.02838)
          pg.lines.push(formula);
        }
        // the picture takes in the ink that runs out of the boxes (MuPDF's box of a big Σ or a tall bracket is too short),
        // up to an em and a bit each way, never into a line that is not the formula's
        {
          const darkIn = (b: Box) => {
            const y0 = Math.max(0, Math.floor(b.y0 * sy)), y1 = Math.min(small.height, Math.ceil(b.y1 * sy)), x0 = Math.max(0, Math.floor(b.x0 * sx)), x1 = Math.min(small.width, Math.ceil(b.x1 * sx));
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * small.width + x) * 4; if (small.data[i] + small.data[i + 1] + small.data[i + 2] < 600) return true; }
            return false;
          };
          const blocked = (b: Box) => rest.some((l) => !g.includes(l) && touches(l, b, 0.5));
          const st = 1 / sy, lim = 1.2 * body;
          for (let d = 0; d < lim; d += st) { const b: Box = { x0: f.x0, y0: f.y0 - st, x1: f.x1, y1: f.y0 }; if (b.y0 < 0 || !darkIn(b) || blocked(b)) break; f = { ...f, y0: b.y0 }; }
          for (let d = 0; d < lim; d += st) { const b: Box = { x0: f.x0, y0: f.y1, x1: f.x1, y1: f.y1 + st }; if (b.y1 > pg.H || !darkIn(b) || blocked(b)) break; f = { ...f, y1: b.y1 }; }
          for (let d = 0; d < lim; d += st) { const b: Box = { x0: f.x0 - st, y0: f.y0, x1: f.x0, y1: f.y1 }; if (b.x0 < 0 || !darkIn(b) || blocked(b)) break; f = { ...f, x0: b.x0 }; }
          for (let d = 0; d < lim; d += st) { const b: Box = { x0: f.x1, y0: f.y0, x1: f.x1 + st, y1: f.y1 }; if (b.x1 > pg.W || !darkIn(b) || blocked(b)) break; f = { ...f, x1: b.x1 }; }
        }
        // its number: on the same row, to the right, alone
        // (with nothing else between them on that row: the number of an equation in the next column is not its number)
        const between = (l: Line) => rest.some((o) => o !== l && !g.includes(o) && o.x0 >= f.x1 - 1 && o.x1 <= l.x0 + 1 && Math.min(o.y1, l.y1) - Math.max(o.y0, l.y0) > -2 && Math.min(o.y1, f.y1) - Math.max(o.y0, f.y0) > 0);
        // (in its own column: no column of text begins between the formula and the number — a display of the left column took
        // (A9) and (A12) of the right one, and the two displays became one picture across the page, over a line of text: the Z2
        // paper, p. 14)
        const ownColumn = (l: Line) => !rest.some((o) => running(o) && o.x0 > f.x1 + 1 && o.x0 < l.x0 - 1);
        const labels = rest.filter((l) => !g.includes(l) && !taken.has(l) && LABEL.test(l.text) && l.x0 >= f.x1 - 1 && l.x0 - f.x1 < 0.6 * pg.W && (l.y0 + l.y1) / 2 >= f.y0 - 2 && (l.y0 + l.y1) / 2 <= f.y1 + 2 && !between(l) && ownColumn(l));
        // (or alone on the row under it, at its right end: TeX sets the number there when the formula fills the line — (A1)
        // of the owner's paper was a paragraph of its own, the top of its brackets in the formula's picture)
        // (a formula wider than its column runs past the column's edge, where the number stands flush: the Thirring paper's (A11))
        const flush = (l: Line) => l.x1 >= f.x1 - 1 || (l.x1 >= f.x1 - 2 * l.size && rest.some((q) => q !== l && running(q) && Math.abs(q.x1 - l.x1) <= 1.5));
        if (!labels.length) labels.push(...rest.filter((l) => !g.includes(l) && !taken.has(l) && LABEL.test(l.text) && l.y0 >= f.y1 - 2 && l.y0 - f.y1 < 0.8 * l.size
          && flush(l) && l.x0 >= (f.x0 + f.x1) / 2 && ownColumn(l) && !rest.some((q) => q !== l && !g.includes(q) && Math.min(q.y1, l.y1) - Math.max(q.y0, l.y0) > 0 && q.x1 > f.x0 && q.x0 < l.x0)).slice(0, 1));
        // a lone letter or digit no larger than a speck is no equation, and it stays a line of the page — the header "J" set over
        // a table's columns, alone on its line in a maths font (the lone-letter rule made it maths): taken for a speck, it was
        // dropped from the page (arXiv 2612.02128, p. 19)
        if (!labels.length && f.x1 - f.x0 <= 0.6 * g[0].size && f.y1 - f.y0 <= 1.6 * g[0].size && g.some((l) => /[\p{L}\p{N}]/u.test(l.text))) continue;
        for (const l of g) taken.add(l);
        for (const l of labels) taken.add(l);
        // a line that only draws a rule (a footnote's separator made of glyphs) is a rule
        const inkRows = (() => {
          const y0 = Math.max(0, Math.floor(f.y0 * sy)), y1 = Math.min(small.height, Math.ceil(f.y1 * sy)), x0 = Math.max(0, Math.floor(f.x0 * sx)), x1 = Math.min(small.width, Math.ceil(f.x1 * sx));
          let rows = 0;
          for (let y = y0; y < y1; y++) { let dark = false; for (let x = x0; x < x1 && !dark; x++) { const i = (y * small.width + x) * 4; dark = small.data[i] + small.data[i + 1] + small.data[i + 2] < 600; } if (dark) rows++; }
          return rows;
        })();
        if (g.length === 1 && !labels.length && inkRows <= 3 && f.x1 - f.x0 > 30) { hrs.push({ kind: 'hr', f }); continue; }
        // a lone speck (a stroke, a dot of a font without a Unicode map, off by itself) is no equation
        if (!labels.length && f.x1 - f.x0 <= 0.6 * g[0].size && f.y1 - f.y0 <= 1.6 * g[0].size) continue;
        // (a formula set in a sentence's line keeps that line's row: it is read between the sentence's halves)
        const by = gIn ? g.map(besideOf).find(Boolean) : undefined, row = by ? { x0: by.x0, y0: by.y0, x1: by.x1, y1: by.y1 } : undefined;
        const rowBase = by?.base, rowSize = by?.size;
        if (labels.length > 1) { f = union(f, unionAll(labels)); eqs.push({ kind: 'eq', f, label: '', lines: g, row, rowBase, rowSize }); }
        else eqs.push({ kind: 'eq', f, label: labels[0]?.text || '', lines: g, num: labels[0], row, rowBase, rowSize });
      }
      rest = rest.filter((l) => !taken.has(l));
      // groups that grew into each other are one formula (else the same ink is drawn twice); and so are two on one row of a
      // column with nothing between them, up to 4 em apart (TeX's \qquad between "w₀ ≤ D_max/3.03," and "M = w₀/w_laser":
      // one display, one picture — to-do #42)
      const sameRow = (p: Box, q: Box) => {
        const vo = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0), gap = Math.max(p.x0, q.x0) - Math.min(p.x1, q.x1);
        if (vo < 0.5 * Math.min(p.y1 - p.y0, q.y1 - q.y0) || gap < 0 || gap > 4 * body || acrossGutter(p, q)) return false;
        const a2 = Math.min(p.x1, q.x1), b2 = Math.max(p.x0, q.x0), top = Math.min(p.y0, q.y0), bot = Math.max(p.y1, q.y1);
        return rest.some((l) => running(l) && l.x0 <= a2 + 1 && l.x1 >= b2 - 1)
          && !rest.some((l) => l.x0 >= a2 - 1 && l.x1 <= b2 + 1 && l.y1 > top && l.y0 < bot && !LABEL.test(l.text));
      };
      // (and the columns of one aligned display: TeX's align sets a column of conditions far to the right of its formulas — "π_i ≥ 1
      // [9 em] for every i ∈ N," of arXiv 2611.41829's (1). Two groups of two rows and more side by side over the same rows, with
      // nothing between them and no gutter, are one display: read apart, the conditions came after all the formulas)
      const rowsOf = (g: Line[]) => { const bs: number[] = []; for (const l of g) if (!bs.some((b) => Math.abs(b - l.base) <= 0.3 * l.size)) bs.push(l.base); return bs.length; };
      const columnsOfOne = (a: Extract<Item, { kind: 'eq' }>, b: Extract<Item, { kind: 'eq' }>) => {
        const p = a.f, q = b.f, vo = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0), x0 = Math.min(p.x1, q.x1), x1 = Math.max(p.x0, q.x0);
        if (a.row || b.row || x1 < x0 || rowsOf(a.lines) < 2 || rowsOf(b.lines) < 2 || vo < 0.8 * Math.max(p.y1 - p.y0, q.y1 - q.y0) || across(p, q)) return false;
        return !rest.some((l) => !a.lines.includes(l) && !b.lines.includes(l) && l.x0 >= x0 - 1 && l.x1 <= x1 + 1 && l.y1 > Math.max(p.y0, q.y0) && l.y0 < Math.min(p.y1, q.y1));
      };
      for (let again = true; again;) {
        again = false;
        for (let i = 0; i < eqs.length && !again; i++) for (let k2 = i + 1; k2 < eqs.length; k2++) {
          const p = eqs[i].f, q = eqs[k2].f, ov = Math.max(0, Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0)) * Math.max(0, Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0));
          // (a formula set in a sentence's line and a display are never on one row: the display above "Then End(A) is the ring
          // O = Z[(1+√5)/2], and …", set with less room under it than TeX's own, took the fraction and the sentence round it into its
          // picture — the maths paper, p. 7)
          if (ov > 0.1 * Math.min(area(p), area(q)) || (!eqs[i].row === !eqs[k2].row && sameRow(p, q)) || columnsOfOne(eqs[i], eqs[k2])) { eqs[i] = { kind: 'eq', f: union(p, q), label: eqs[i].label || eqs[k2].label, lines: [...eqs[i].lines, ...eqs[k2].lines], num: eqs[i].label ? eqs[i].num : eqs[k2].num, ...(eqs[i].row && eqs[k2].row ? { row: eqs[i].row, rowBase: eqs[i].rowBase, rowSize: eqs[i].rowSize } : {}) }; eqs.splice(k2, 1); again = true; break; }
        }
      }
      // a footnote's separator: a short rule at the left of the text with notes under it
      for (const r of hr) {
        // (not a fraction's bar: inside a formula — a footnote's rule under a display only touches it, the thesis p. 96)
        if (inTable(r) || inFig(r) || eqs.some((e) => centreIn(r, e.f, -0.5)) || r.x1 - r.x0 < 30 || r.x1 - r.x0 > 0.5 * pg.W || r.y0 < pg.H * 0.4) continue;
        // (a rule in a line: an underline, a strike-through — from 0.6 em above its baseline to 0.3 em under it, by the baseline,
        // not the boxes: a raised note number's box reaches up to a footnote rule above its line, and with the thesis's tall font
        // boxes the line over the rule reached down to it — its notes were taken for underlined text)
        if (rest.some((l) => r.y1 >= l.base - 0.6 * l.size && r.y0 <= l.base + 0.3 * l.size && l.x0 <= r.x1 && l.x1 >= r.x0)) continue;
        if (hrs.some((h) => (r.y0 + r.y1) / 2 >= h.f.y0 - 1 && (r.y0 + r.y1) / 2 <= h.f.y1 + 1 && Math.min(r.x1, h.f.x1) - Math.max(r.x0, h.f.x0) > 0.5 * (r.x1 - r.x0))) continue; // drawn twice: a rule inside a line of rule glyphs (AJUR)
        // (or the first line under it begins with a note's label, a little further down or indented: REVTeX sets its notes 18.7 pt
        // under the rule, a thesis indents the mark by 14 pt — to-do #42h)
        // — and the lines under it are smaller than the text: notes are set small, a rule above the Federal Register's
        // "SUMMARY:" is no footnote's)
        const first = rest.filter((l) => l.y0 >= r.y1 - 1 && l.y0 - r.y1 <= Math.max(18, 2.5 * body) && l.x0 >= r.x0 - 3 && l.x0 - r.x0 <= 2.2 * body).sort((a2, b2) => a2.y0 - b2.y0)[0];
        const near = rest.filter((l) => l.y0 >= r.y1 && l.y0 - r.y1 <= 18 && Math.abs(l.x0 - r.x0) <= 12).sort((a2, b2) => a2.y0 - b2.y0)[0];
        if ((near && near.size <= 0.92 * body) || (first && noteLabel(first))) hrs.push({ kind: 'hr', f: r });
      }
      const items: Item[] = [
        ...rest.map((l) => ({ kind: 'line' as const, l })), ...figs.map((f) => ({ kind: 'fig' as const, f })),
        ...tables.map((f) => ({ kind: 'table' as const, f })), ...eqs, ...hrs,
      ];
      const boxOf = (it: Item) => (it.kind === 'line' ? it.l : it.f);
      // for the reading order an equation is where its symbols are: the picture takes in ink beyond MuPDF's boxes (up to an em
      // each way), which reached into the gutter of two columns and joined them — their lines were then read across the page,
      // one from each column in turn (the owner's arvix1, p. 8, 29 Nov 2026)
      // and the page's text columns come from its running lines: what only juts into a gutter (an equation set wider than its
      // column — TeX's overfull line, 15 pt past it on arvix1 p. 8 —, a figure a little wide) is read as part of its own column
      // (and a page with a caption or an abstract across both columns has its gutters too: an overfull line of the left column ran
      // to within a point of the right one under a figure's caption across the page, the two columns were read across, a line of
      // each in turn — arXiv 2612.03851, p. 6: orderGutters)
      const gutters = orderGutters(rest);
      const toColumn = (b: Box): Box => {
        let r = b;
        for (const [ga, gb, gy0, gy1] of gutters) {
          if (r.y1 <= gy0 || r.y0 >= gy1) continue;
          if (r.x0 < ga - 1 && r.x1 > ga && r.x1 <= gb + 2) r = { ...r, x1: ga };        // the left column's, jutting right
          else if (r.x1 > gb + 1 && r.x0 < gb && r.x0 >= ga - 2) r = { ...r, x0: gb };   // the right column's, jutting left
        }
        return r;
      };
      // (a formula set in a sentence's line is read on that line's row, between its halves: the fraction of "blows up at
      // t = ±π/(4|α²−β²|) if α ≠ β" rises above the line, and came before the sentence — the NLS paper, p. 18)
      // (a line stands where its text stands — its band, with room for raised and lowered marks: a maths font's glyph boxes reach
      // far above and below its ink — a caption across two columns with symbols in it had lines 30 pt tall, which hid the gap
      // between the caption and the columns under it, and the columns were read across, a line of each in turn: arXiv
      // 2612.03851, p. 5)
      // (but a display group three rows tall and more is where its lines are: laid out on the one row of the sentence line beside
      // one of its pieces, the rest of its column looked empty, and the page was cut across there — the tops of its two columns
      // read before their feet, arXiv 2612.03851, p. 6)
      // (and the halves of that sentence stand on the formula's row: "and" before "Q_j(r) = C_{N,s}ω_N/(4(1−s)²r²)" and "for r > 1.
      // Moreover, j*(r) = …" after it — the second half's box rose with its raised marks, the first's did not, and "and" was read
      // after the second half: arXiv 2612.03529, p. 14)
      const rowOf = new Map<Line, Box>();
      for (const q of eqs) {
        if (!q.row || q.rowBase === undefined) continue;
        for (const l of rest) {
          if (rowOf.has(l) || Math.abs(l.base - q.rowBase) > 0.3 * Math.max(l.size, q.rowSize || l.size)) continue;
          const gap = l.x1 <= q.f.x0 + 1 ? q.f.x0 - l.x1 : l.x0 >= q.f.x1 - 1 ? l.x0 - q.f.x1 : -1;
          if (gap < -0.5 || gap > 1.5 * Math.max(l.size, body)) continue;
          if (gutters.some(([ga, gb, gy0, gy1]) => Math.min(l.x1, q.f.x1) <= ga + 1 && Math.max(l.x0, q.f.x0) >= gb - 1 && Math.min(l.y1, q.f.y1) > gy0 && Math.max(l.y0, q.f.y0) < gy1)) continue;
          rowOf.set(l, q.row);
        }
      }
      const layoutOf = (it: Item) => {
        // (tall by its lines of the text's size: the limits of an integral at the end of a sentence's line, over and under it, made a
        // formula of one row "three rows tall" — read before the sentence's first half, the test paper maths-sans.pdf)
        if (it.kind === 'eq' && it.row && it.lines.length) {
          const u = toColumn(unionAll(it.lines)), main = it.lines.filter((l) => l.size >= 0.85 * body), h = main.length ? unionAll(main) : u;
          if (h.y1 - h.y0 <= 3 * (it.row.y1 - it.row.y0)) return { x0: u.x0, y0: it.row.y0, x1: u.x1, y1: it.row.y1 };
          return u;
        }
        if (it.kind === 'line' && rowOf.has(it.l)) { const rw = rowOf.get(it.l)!; return toColumn({ x0: it.l.x0, y0: rw.y0, x1: it.l.x1, y1: rw.y1 }); }
        return toColumn(it.kind === 'eq' && it.lines.length ? unionAll(it.lines) : it.kind === 'line' ? bandOf(it.l) : boxOf(it));
      };
      // an equation, a table or a rule stands in its text column: for the reading order it is as wide as the lines just
      // above and below it (a short line beside a centred equation is no column of its own) — unless something stands
      // beside it on its own rows
      const wide = new Map<Item, Box>();
      for (const it of items) {
        if (it.kind === 'line' || it.kind === 'fig') continue;
        const f = layoutOf(it);
        // (a figure beside it too, across a gutter of the page's columns: two confusion matrices — tables — under a caption across
        // the page were made as wide as that caption, past the panels of the right column's figure beside them, and the page under
        // them could not be cut into its columns: the right column's upper panel was read with the left's matrices — arXiv
        // 2612.02260, p. 5; not a figure in its own column — a Feynman diagram beside its equation, "(66)" of a one-column paper:
        // its sentence after it was read before the equation, arXiv 2612.02695, p. 13)
        // (by where the gutter runs across the page, not how far down — the columns' text may start under the table —, each on its
        // side of the gutter's middle: a panel may jut a little into the gutter, 5 pt past where its column's text starts)
        const across = (g: Box) => gutters.some(([ga, gb]) => {
          const m = (ga + gb) / 2, cf = (f.x0 + f.x1) / 2, cg = (g.x0 + g.x1) / 2;
          return (cf < m && cg > m && f.x1 <= gb + 2 && g.x0 >= ga - 2) || (cf > m && cg < m && g.x1 <= gb + 2 && f.x0 >= ga - 2);
        });
        if ([...rest, ...figs.filter(across)].some((l) => Math.min(l.y1, f.y1) - Math.max(l.y0, f.y0) > 1 && (l.x1 <= f.x0 || l.x0 >= f.x1))) continue;
        const near = rest.filter((l) => (l.y1 <= f.y0 + 1 ? f.y0 - l.y1 : l.y0 >= f.y1 - 1 ? l.y0 - f.y1 : Infinity) <= 6 * body && l.x0 < f.x1 && l.x1 > f.x0);
        if (near.length) wide.set(it, { x0: Math.min(f.x0, ...near.map((l) => l.x0)), y0: f.y0, x1: Math.max(f.x1, ...near.map((l) => l.x1)), y1: f.y1 });
      }
      // gutters from 0.45 × the body text (the Federal Register's are 7.5 pt); a column holds three lines and is a tenth
      // of the page high (a note in the margin is none); a figure or a table beside text is a part of its own
      const heavy = items.map((it) => (it.kind === 'fig' || it.kind === 'table') && area(it.f) >= 0.015 * pg.W * pg.H);
      const r = tc.xycut(items.map((it) => { const b = wide.get(it) || layoutOf(it); return [b.x0, b.y0, b.x1, b.y1]; }), Math.max(3, 0.45 * body), 2, pg.H * 0.1, heavy, 0.8 * body, true);
      const partOf = r.part || r.order.map(() => 0);
      (globalThis as any).__epubDebug?.(pageNo, items.map((it, i) => ({ kind: it.kind, box: boxOf(it), xy: wide.get(it) || layoutOf(it), text: it.kind === 'line' ? it.l.text : it.kind === 'eq' ? `${it.label} ⟨${it.lines.map((l) => `${l.text}@${l.x0.toFixed(0)}–${l.x1.toFixed(0)},${l.y0.toFixed(0)}–${l.y1.toFixed(0)}`).join(' | ')}⟩` : '', pos: r.order.indexOf(i), part: partOf[r.order.indexOf(i)] })));
      // the page's usual line pitch (top to top, same column) decides what counts as a blank line
      const sorted = [...rest].sort((a, b) => a.x0 - b.x0 || a.cy0 - b.cy0), pagePitch = median(sorted.slice(1).map((l, i) => l.cy0 - sorted[i].cy0).filter((g, i) => g > 0 && g < 40 && Math.abs(sorted[i + 1].x0 - sorted[i].x0) < 30));
      // segments: runs of one part (the whole page when nothing stands side by side)
      const sided = partOf.some((p) => p > 0);
      const segs: Array<{ part: number; items: Item[] }> = [];
      r.order.forEach((ix, p) => { const c = sided ? partOf[p] : 0; if (!segs.length || segs[segs.length - 1].part !== c) segs.push({ part: c, items: [] }); segs[segs.length - 1].items.push(items[ix]); });
      // picture mode: a line set as text takes the runs with every expression a picture (its layout was read from the text, as
      // text mode reads it — the pictures are no maths to count, no text to measure)
      for (const sg of segs) for (const it of sg.items) {
        if (it.kind !== 'line' || !it.l.pruns) continue;
        const l = it.l, pr = it.l.pruns;
        l.stext = l.text;
        l.runs = pr.filter((q) => !('pic' in q) || inkIn(q.pic));
        l.pruns = undefined;
        const f = l.runs[0], z = l.runs[l.runs.length - 1];
        if (f && !('pic' in f)) f.t = f.t.replace(/^\s+/, '');
        if (z && !('pic' in z)) z.t = z.t.replace(/\s+$/, '');
        l.text = l.runs.map((q) => ('pic' in q ? '\uFFFC' : q.t)).join('');
      }
      const columns = new Set(r.col.filter((c) => c > 0)).size;
      const wOf = (its: Item[]) => { const b = its.map(boxOf); return Math.max(...b.map((x) => x.x1)) - Math.min(...b.map((x) => x.x0)); };
      const colW = Math.min(...segs.filter((sg) => sg.part > 0 || !sided).map((sg) => wOf(sg.items)).filter((w) => w > 40), pg.W);
      // figures, tables and equations are drawn so that a column is as wide as the e-reader's screen
      const scale = Math.min(o.width / colW, (3 * o.width) / pg.W);
      // (a figure wider than a column — across the page — is drawn as wide as the screen, not wider)
      const clampBox = (f: Fig) => ({ x0: Math.max(0, f.x0), y0: Math.max(0, f.y0), x1: Math.min(pg.W, f.x1), y1: Math.min(pg.H, f.y1) });
      const textLines = items.flatMap((it) => (it.kind === 'line' ? [it.l] : []));
      const crop = (f: Fig, attrs: string, others?: Box[]) => { const b = clampBox(f); return region(b, Math.min(scale, o.width / Math.max(1, b.x1 - b.x0)), attrs, others); };
      // a formula in a line: drawn about 56 px to the em on a Paperwhite, set in the line at the text's size
      const pxEm = o.width / 22;
      // a page's formulas are read from bands drawn once (to-do #42l): MuPDF's draw device draws every glyph of a page's text
      // for each drawing, however small (26 ms a drawing on the Thirring paper, a corner of 10 × 10 pt or a third of the page),
      // and at 170 px to the em a page's glyphs do not fit its glyph cache — each formula drawn on its own drew the whole page
      // again (30 of the Thirring paper's 54 s). A band — a formula and the next ones in reading order, at most 12 megapixels —
      // is drawn once at the formulas' scale and each formula read from it where it stands: the band's pixel grid is the
      // page's at that scale, so they are the pixels its own drawing had (every picture of the regression set the same, byte
      // for byte)
      type Band = { sc: number; x0: number; y0: number; x1: number; y1: number; pix: any };
      let bands: Band[] = [];
      const BAND_PX = 12e6;
      // the pixels drawPix() gives a region at `sc` (null where it would draw it smaller: drawn on its own then)
      const pixBox = (R: Box, sc: number) => {
        const w = Math.max(1, R.x1 - R.x0), h = Math.max(1, R.y1 - R.y0);
        if (sc > Math.min(16384 / w, 16384 / h, Math.sqrt(MAX_PIXELS / (w * h)))) return null;
        const x0 = Math.floor(R.x0 * sc), y0 = Math.floor(R.y0 * sc);
        return { x0, y0, x1: x0 + Math.max(1, Math.round(w * sc)), y1: y0 + Math.max(1, Math.round(h * sc)) };
      };
      // a formula's place: drawn at three times a Paperwhite's text size (about 170 px to the em: sharp when the reader makes
      // the font large); the formula's ink beyond MuPDF's boxes — a wide accent over its letter (TeX's extension font: F̃'s
      // tilde stands in the line above's descenders), a tall bracket — taken in: drawn with room above and below, the ink that
      // runs out of that room (the lines above and below) whitened, what is left the formula's (to-do #42: the accent was cut
      // off). Lines of one size have one scale
      // (lines of one size are measured a little differently line by line — 9.96 and 10.06 pt: their formulas are drawn at
      // one scale, the page's text size's, so that they share bands; another size to a quarter of a point)
      const scaleOf = (z: number) => (3 * pxEm) / (Math.abs(z - body) <= 0.06 * body ? body : Math.round(z * 4) / 4 || z);
      const roomOf = (l: Line, b: Box) => {
        const z = l.size;
        const core = { x0: b.x0 - 0.6, y0: Math.min(b.y0, l.cy0) - 0.4, x1: b.x1 + 0.6, y1: Math.max(b.y1, l.cy1) + 0.4 };
        return { z, sc: scaleOf(z), core, R: { x0: Math.max(0, core.x0 - 0.3 * z), y0: Math.max(0, core.y0 - 0.6 * z), x1: Math.min(pg.W, core.x1 + 0.3 * z), y1: Math.min(pg.H, core.y1 + 0.6 * z) } };
      };
      // a formula's pixels: a pixmap and where they stand in it (`own`: drawn for it alone, to be let go after)
      type Src = { pix: any; ox: number; oy: number; w: number; h: number; own: boolean };
      const alone = (R: Box, sc: number): Src => { const pix = drawPix(R, sc); return { pix, ox: 0, oy: 0, w: pix.getWidth(), h: pix.getHeight(), own: true }; };
      const drawFormula = (R: Box, sc: number, l: Line, ahead: Line[]): Src => {
        const pb = pixBox(R, sc);
        if (!pb) return alone(R, sc);
        let bd = bands.find((x) => x.sc === sc && pb.x0 >= x.x0 && pb.y0 >= x.y0 && pb.x1 <= x.x1 && pb.y1 <= x.y1);
        if (!bd) {
          // the band: this formula and the next ones in reading order at this scale (the lines ahead, the page's next
          // paragraphs), as many as the band's pixels allow — a band is drawn only where it holds two and more
          let u = pb, n = 0;
          grow: for (const q of ahead) {
            if (scaleOf(q.size) !== sc) continue;
            for (const r2 of q.runs) {
              if (!('pic' in r2) || r2.html) continue;
              const p2 = pixBox(roomOf(q, r2.pic).R, sc);
              if (!p2) continue;
              const v = { x0: Math.min(u.x0, p2.x0), y0: Math.min(u.y0, p2.y0), x1: Math.max(u.x1, p2.x1), y1: Math.max(u.y1, p2.y1) };
              if ((v.x1 - v.x0) * (v.y1 - v.y0) > BAND_PX || v.x1 - v.x0 > 16000 || v.y1 - v.y0 > 16000) break grow;
              u = v; n++;
            }
          }
          if (n < 2) return alone(R, sc);
          const bb = u;
          const pix = new m.Pixmap(m.ColorSpace.DeviceRGB, [bb.x0, bb.y0, bb.x1, bb.y1], false);
          try {
            pix.clear(255);
            const dev = new m.DrawDevice(m.Matrix.identity, pix);
            try { dl.run(dev, m.Matrix.scale(sc, sc)); dev.close(); } finally { dev.destroy?.(); }
          } catch (e) { pix.destroy?.(); throw e; }
          bd = { sc, ...bb, pix };
          bands.push(bd);
          if (bands.length > 1) bands.shift()!.pix.destroy?.();
        }
        return { pix: bd.pix, ox: pb.x0 - bd.x0, oy: pb.y0 - bd.y0, w: pb.x1 - pb.x0, h: pb.y1 - pb.y0, own: false };
      };
      const inline = async (l: Line, ahead: Line[] = [l]) => {
        for (const run of l.runs) {
          if (!('pic' in run) || run.html) continue;
          const b = run.pic, { z, sc, core, R } = roomOf(l, b);
          const src = drawFormula(R, sc, l, ahead), w = src.w, h = src.h;
          // its ink's pieces (the dark pixels' 8-connected components, imgproc's C) — read where the pixels stand, in a band or
          // in a pixmap of its own, let go at once
          let fp: ReturnType<typeof ip.fpic>;
          try { fp = ip.fpic(src.pix.getPixels(), src.oy * src.pix.getStride() + src.ox * src.pix.getNumberOfComponents(), src.pix.getStride(), src.pix.getNumberOfComponents(), w, h); }
          finally { if (src.own) src.pix.destroy?.(); }
          let out: Uint8ClampedArray, ow: number, oh: number, top: number, bottom: number, left: number, right: number;
          try {
            const bars = (l.rad || []).filter((rb) => rb.x1 > b.x0 - 1 && rb.x0 < b.x1 + 1);
            const comps: Array<{ x0: number; y0: number; x1: number; y1: number; keep: boolean }> = [];
            const cx0 = Math.floor((core.x0 - R.x0) * sc), cy0 = Math.floor((core.y0 - R.y0) * sc), cx1 = Math.ceil((core.x1 - R.x0) * sc), cy1 = Math.ceil((core.y1 - R.y0) * sc);
            // (what lies below the formula is measured from its glyphs that have a meaning: MuPDF puts the box of a glyph of TeX's
            // extension font below its baseline — the tilde of a subscript Q̃ reached into the next line, whose "result" was drawn
            // in the picture of W_Q̃; the owner's WGC paper)
            const sy1 = run.solid ? Math.max(l.cy1, run.solid.y1) + 0.4 : core.y1, cyS = Math.min(cy1, Math.ceil((sy1 - R.y0) * sc));
            for (let k = 0; k < fp.n; k++) {
              const c = { x0: fp.boxes[4 * k], y0: fp.boxes[4 * k + 1], x1: fp.boxes[4 * k + 2], y1: fp.boxes[4 * k + 3], keep: false };
              // the formula's: inside the room on every side, and over or under its own box or meeting it (a neighbour's glyph runs
              // out of the room at the side; the lines above and below run out of it at the top or the bottom)
              const inside = c.x0 > 0 && c.y0 > 0 && c.x1 < w - 1 && c.y1 < h - 1;
              c.keep = inside && c.x1 >= cx0 && c.x0 <= cx1;
              // (a radical's sign and bar of this formula are its own, however high they reach: the top of the √ of /√Hz stood in
              // the line above's band, and was cut off)
              const onBar = c.keep && bars.some((rb) => c.x0 <= (rb.x1 - R.x0) * sc && c.x1 >= (rb.x0 - R.x0) * sc && c.y0 <= (rb.y1 - R.y0) * sc + 1 && c.y1 >= (rb.y0 - R.y0) * sc - 1);
              // above or below the formula's own box, in another line's letters (an i's dot of the next line; not the line above's
              // descenders, where TeX's wide accents stand): that line's
              // (a line above: wherever the formula's box reaches — an accent's box stands far above its ink, x⃗'s took in "since" of
              // the line above; a line below only past the formula's box: a fraction's denominator stands where its letters would)
              // ink inside the box of a glyph the line writes as text is that glyph's — the "(" before x⃗ reached 0.14 pt into
              // the formula's box and was drawn in its picture and written as text: shown twice (to-do #42)
              if (c.keep && !onBar) {
                const gx0 = R.x0 + c.x0 / sc, gy0 = R.y0 + c.y0 / sc, gx1 = R.x0 + (c.x1 + 1) / sc, gy1 = R.y0 + (c.y1 + 1) / sc, ga = (gx1 - gx0) * (gy1 - gy0);
                // (and ink inside a glyph of another picture — a formula of the line below, "10^{−6}" under ω_c, whose "−6" was drawn
                // in ω_c's picture too)
                const area = (b: Box) => Math.max(0, Math.min(gx1, b.x1) - Math.max(gx0, b.x0)) * Math.max(0, Math.min(gy1, b.y1) - Math.max(gy0, b.y0));
                const over = (b: Box) => area(b) >= 0.6 * ga, deep = (b: Box, low?: number): Box => (low !== undefined && low > b.y1 ? { ...b, y1: low } : b);
                // (a line's letters where their ink can be — from 0.8 em above its baseline to 0.3 below: a font that gives its
                // bounding box as its height has letters with boxes 10 pt tall, which reached up over the subscript Q of J_Q̃ in the
                // line above and whitened it out of its picture; its raised and lowered marks as MuPDF gives them — the ² of x² and
                // an i's dot in a raised mark stand higher than 0.8 em)
                const band = (o: Line, q: { box: Box; sup?: boolean; sub?: boolean; in?: string }): Box => (q.sup || q.sub || q.in ? q.box
                  : { x0: q.box.x0, x1: q.box.x1, y0: Math.max(q.box.y0, o.base - 0.8 * o.size), y1: Math.min(q.box.y1, o.base + 0.3 * o.size) });
                // (inside the line's glyphs together: a component of two glyphs that touch — the ∆ and x of the next line's "∆x" — lies
                // in neither alone)
                const inText = (o: Line, clip = false) => o.runs.reduce((sum, q) => sum + (q === run ? 0 : 'pic' in q ? (q.glyphs || []).reduce((t, g) => t + area(g), 0)
                  : q.box && q.t.trim() ? area(clip ? band(o, q as { box: Box }) : q.box) : 0), 0) >= 0.6 * ga;
                if (inText(l)) c.keep = false;
                // — and so is ink inside a glyph a line below writes as text: MuPDF's boxes of a subscript and of an extension
                // font's accent reach past their ink, and "subscripts" of the next line was drawn in the picture of |J_Q̃⟩ (the
                // owner's WGC paper, p. 8); a line above is not asked (TeX's wide accents stand in its descenders)
                else if (pg.lines.some((o) => o !== l && o.base > l.base + 0.6 * z && inText(o, true))) c.keep = false;
                // — and ink inside a lowered mark of a line above: the comma of p_{T,J} hung down into the picture of "0.01 < y <
                // 0.20," of the line under it (the owner's lattice paper, p. 5); a wide accent stands over a letter, not in a mark
                // (the mark where its ink can be, down to `low`: Linux Libertine's maths italic declares almost no depth, MuPDF's box
                // of the comma of RR_{S,i} stopped at its baseline, and the comma's tail was drawn in the picture of RR^{solitary}_{S,i}
                // under it — arXiv 2612.00094, p. 10)
                else if (pg.lines.some((o) => o !== l && o.base < l.base - 0.6 * z && o.runs.some((q) => q !== run && ('pic' in q ? (q.glyphs || []).some((gb) => gb.script === -1 && over(deep(gb, gb.low)))
                  : !!q.box && !!q.t.trim() && (q.sub || q.in === 'sub') && over(deep(q.box, q.low)))))) c.keep = false;
              }
              if (c.keep && !onBar) {
                const px2 = R.x0 + (c.x0 + c.x1) / 2 / sc, py2 = R.y0 + (c.y0 + c.y1) / 2 / sc, below = c.y0 > cyS;
                // (a line above reaches down over its own lowered marks: F_µν's µν)
                const drop = (o: Line) => Math.max(o.base + 0.05 * o.size, ...o.runs.filter((q) => !('pic' in q) && (q.sub || q.in === 'sub') && q.box).map((q) => ((q as { box: Box }).box.y0 + (q as { box: Box }).box.y1) / 2 + 0.15 * o.size),
                  ...o.runs.flatMap((q) => ('pic' in q && q !== run ? (q.glyphs || []).filter((gb) => gb.script === -1).map((gb) => (gb.y0 + gb.y1) / 2 + 0.15 * o.size) : [])));
                // (and down to a quarter of an em under its baseline — the lower bar of its ≤ stood there, and was drawn in the picture
                // of the formula under it, a thesis, p. 157 — while nearer to it than to this line's capitals: a wide accent over them)
                const reach = (o: Line) => Math.max(drop(o), Math.min(o.base + 0.25 * o.size, (o.base + l.base - 0.75 * z) / 2));
                if (pg.lines.some((o) => o !== l && px2 >= o.x0 && px2 <= o.x1 && (o.base < l.base - 0.6 * z ? py2 >= o.base - 0.8 * o.size && py2 <= reach(o)
                  : below && py2 >= o.base - 0.8 * o.size && py2 <= o.base + 0.25 * o.size))) c.keep = false;
                // (nor ink that begins half an em and more under all of the formula's glyphs, between the lines below: the bar of a
                // V̄ two lines down, 12 pt under "B^{dx}_ρ := {x ∈ R^{dx}", was drawn in its picture once ":=" joined the formula and
                // the picture grew wide enough to hold the bar — arXiv 2612.03851, p. 3)
                else if (below && c.y0 > cyS + 0.5 * z * sc) c.keep = false;
              }
              comps.push(c);
            }
            // a bracket or a sign of the sentence set against the formula, its ink touching the formula's — the tail of the µ in
            // "(µ_g ∼ 29" runs under the "(": one piece of ink, drawn in the picture, and the bracket written as text too (shown
            // twice — arXiv 2612.01673). No line through the two can part them without cutting the formula's glyph: the sign goes
            // into the picture's description and out of the text. Its ink is the formula's piece's where a kept piece covers its
            // box and no piece whitened as text lies in it (a letter of a word is never taken)
            const ri = l.runs.indexOf(run), before = l.runs[ri - 1], after = l.runs[ri + 1];
            const merged = (g: Glyph | undefined, end: string | undefined) => {
              if (!g || end !== g.c || /[\p{L}\p{N}]/u.test(g.c)) return false;
              const bx0 = (g.box.x0 - R.x0) * sc, by0 = (g.box.y0 - R.y0) * sc, bx1 = (g.box.x1 - R.x0) * sc, by1 = (g.box.y1 - R.y0) * sc, ba = Math.max(1, (bx1 - bx0) * (by1 - by0));
              const ov = (c: { x0: number; y0: number; x1: number; y1: number }) => Math.max(0, Math.min(bx1, c.x1 + 1) - Math.max(bx0, c.x0)) * Math.max(0, Math.min(by1, c.y1 + 1) - Math.max(by0, c.y0));
              return comps.some((c) => c.keep && ov(c) >= 0.25 * ba) && !comps.some((c) => !c.keep && ov(c) >= 0.5 * (c.x1 + 1 - c.x0) * (c.y1 + 1 - c.y0));
            };
            if (before && !('pic' in before) && before.lc && merged(before.lc, [...before.t.trimEnd()].pop())) {
              const t = before.t.trimEnd(), g = before.lc;
              before.t = t.slice(0, t.length - g.c.length) + before.t.slice(t.length);
              before.lc = undefined;
              run.alt = g.c + (run.alt || '');
              run.glyphs?.push({ ...g.box, script: 0, t: g.c });
            }
            if (after && !('pic' in after) && after.fc && merged(after.fc, [...after.t.trimStart()][0])) {
              const lead = after.t.length - after.t.trimStart().length, g = after.fc;
              after.t = after.t.slice(0, lead) + after.t.slice(lead + g.c.length);
              after.fc = undefined;
              run.alt = (run.alt || '') + g.c;
              run.glyphs?.push({ ...g.box, script: 0, t: g.c });
            }
            (globalThis as any).__inlDebug?.(run.alt, comps.filter((c) => c.keep).map((c) => [R.x0 + c.x0 / sc, R.y0 + c.y0 / sc, R.x0 + (c.x1 + 1) / sc, R.y0 + (c.y1 + 1) / sc].map((v) => +v.toFixed(1))));
            // the picture is the formula's ink (its characters' boxes can reach far beyond it: an accent's into the line above)
            let qx0 = Infinity, qy0 = Infinity, qx1 = -Infinity, qy1 = -Infinity;
            for (const c of comps) if (c.keep) { qx0 = Math.min(qx0, c.x0); qy0 = Math.min(qy0, c.y0); qx1 = Math.max(qx1, c.x1 + 1); qy1 = Math.max(qy1, c.y1 + 1); }
            if (!(qx1 > qx0)) { qx0 = cx0; qy0 = cy0; qx1 = cx1; qy1 = cy1; }
            qx0 = Math.max(0, qx0 - 1); qy0 = Math.max(0, qy0 - 1); qx1 = Math.min(w, qx1 + 1); qy1 = Math.min(h, qy1 + 1);
            // only the formula's ink and the soft edge round it (two pixels): the faint edges of what was whitened go too
            const img = fp.out(Uint8Array.from(comps, (c) => (c.keep ? 1 : 0)), qx0, qy0, qx1, qy1);
            out = img.data; ow = img.width; oh = img.height;
            top = R.y0 + qy0 / sc; bottom = R.y0 + qy1 / sc; left = R.x0 + qx0 / sc; right = R.x0 + qx1 / sc;
          } finally { fp.done(); }
          const em = (v: number) => `${(v / z).toFixed(2)}em`;
          // a formula as tall as a line and a half and more (a fraction in display style), or wider than 20 em, stands on a line
          // of its own — the sentence goes on after it (the owner was told so, 29 Nov 2026); a smaller one stays in the line, its
          // size in em so that it grows with the reader's font
          // (an inline expression on a line of its own: the owner's choice, 3 Dec 2026 — or one too tall or too wide for a line)
          const own = !!run.expr || bottom - top > 2.2 * z || right - left > 20 * z, alt = esc(run.alt || '') || 'formula';
          run.html = await addImage({ data: out, width: ow, height: oh }, own ? `class="m own" alt="${alt}" style="width:${em(right - left)};max-width:100%;height:auto"`
            : `class="m" alt="${alt}" style="height:${em(bottom - top)};width:${em(right - left)};vertical-align:${em(l.base - bottom)}"`);
          regs.push(['inline', left, top, right, bottom, l.base, z, run.alt || '']);
        }
        l.text = l.runs.map((r) => ('pic' in r ? '\uFFFC' : r.t)).join('');
      };
      // a line's small drawings (`marks`): drawn as its formulas are, set in it at their place — between two words where they
      // stand inside a run of text —, their size in em
      const putMarks = async (l: Line) => {
        const ms = marks.get(l);
        if (!ms) return;
        marks.delete(l);
        for (const p of [...ms].sort((a, b) => a.x0 - b.x0)) {
          const z = l.size, b = { x0: p.x0 - 0.3, y0: p.y0 - 0.3, x1: p.x1 + 0.3, y1: p.y1 + 0.3 }, em = (v: number) => `${(v / z).toFixed(2)}em`;
          const html = await addImage(draw(b, scaleOf(z)), `class="m" alt="" style="height:${em(b.y1 - b.y0)};width:${em(b.x1 - b.x0)};vertical-align:${em(l.base - b.y1)}"`);
          reg('mark', b);
          const x = (p.x0 + p.x1) / 2, xOf = (r: Run) => ('pic' in r ? r.pic.x0 : r.box?.x0);
          let k = l.runs.findIndex((r) => { const v = xOf(r); return v !== undefined && v > x; });
          if (k < 0) k = l.runs.length;
          // (inside a run of text: split at the space nearest to where it stands)
          const host = l.runs[k - 1];
          if (host && !('pic' in host) && host.box && x > host.box.x0 && x < host.box.x1 && host.t.length > 1) {
            const t = host.t, est = ((x - host.box.x0) / (host.box.x1 - host.box.x0)) * t.length;
            let cut = Math.round(est), best = Infinity;
            for (let i = 1; i < t.length; i++) if ((t[i - 1] === ' ' || t[i] === ' ') && Math.abs(i - est) < best) { best = Math.abs(i - est); cut = i; }
            // (and the mark goes between the two halves: at k, after the first — it went after the second, at the line's end)
            if (cut > 0 && cut < t.length) l.runs.splice(k - 1, 1, { ...host, t: t.slice(0, cut), lc: undefined }, { ...host, t: t.slice(cut), box: undefined, fc: undefined });
          }
          const before = l.runs[k - 1], after = l.runs[k], put: Run[] = [];
          if (before && !('pic' in before) && !/\s$/.test(before.t)) put.push({ t: ' ' });
          put.push({ pic: { x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1 }, html });
          if (after && !('pic' in after) && !/^\s/.test(after.t)) put.push({ t: ' ' });
          l.runs.splice(k, 0, ...put);
        }
        l.text = l.runs.map((r) => ('pic' in r ? '￼' : r.t)).join('');
      };
      // a rule inside a line above its baseline — a radical's line over what is under it (3.03√(λL/π)), an inline fraction's bar,
      // an overline — makes what stands over and under it one picture with it: as text the radical's sign alone said nothing of
      // how far it reaches, a fraction's parts came out raised and lowered (to-do #42). Only runs that stand under the rule
      // (or the sign at its start); a run that reaches well beyond it keeps the line as it was
      const ruled = (l: Line) => {
        const z = l.size;
        // (not the bar of a radical the line wrote as text: √ and its radicand, in brackets where needed)
        const rs = hr.filter((r) => r.x1 - r.x0 >= 0.3 * z && r.x0 >= l.x0 - 1 && r.x1 <= l.x1 + 1 && (r.y0 + r.y1) / 2 < l.base - 0.15 * z && (r.y0 + r.y1) / 2 > l.y0 - 0.5 * z
          && !(l.rad || []).some((b) => Math.abs(b.x0 - r.x0) <= 1 && Math.abs(b.x1 - r.x1) <= 1));
        // picture mode: a fraction's bar inside a formula's picture — the picture takes the bar in, and its description says
        // "(numerator)/(denominator)" where it said "^3_2" (its parts raised and lowered off the line's baseline)
        const done = new Set<Box>();
        for (const host of l.runs) {
          if (!('pic' in host) || !host.glyphs || !host.expr) continue;
          const hp = host.pic, mine = rs.filter((r) => !done.has(r) && r.x0 >= hp.x0 - 0.6 * z && r.x1 <= hp.x1 + 0.6 * z && (r.y0 + r.y1) / 2 >= hp.y0 - 0.3 * z && (r.y0 + r.y1) / 2 <= hp.y1 + 0.3 * z);
          if (!mine.length) continue;
          const cx = (g: Box) => (g.x0 + g.x1) / 2, cy = (g: Box) => (g.y0 + g.y1) / 2, wrap = (t: string) => ([...t].length > 1 ? `(${t})` : t);
          // (in the order TeX drew them — a raised mark before the lowered one stacked under it, a fraction's numerator before its
          // denominator —, not by their left edges: "∆^{µν}_{αβ}" was described "∆_{αβ}^{µν}", and "M^{µν∆σ}_j" "M^{µν}_j^{∆σ}", its
          // raised mark cut in two by the j whose left edge stands inside it — the Times paper)
          const gs = host.glyphs, items: Array<[number, string]> = [];
          // (and the room TeX leaves round a relation, as the line's text has it: "= M", not "=M")
          let px1 = -Infinity;
          for (let i = 0; i < gs.length;) {
            const bar = mine.find((r) => cx(gs[i]) >= r.x0 - 0.1 * z && cx(gs[i]) <= r.x1 + 0.1 * z);
            if (!bar) {
              const g = gs[i], last = items[items.length - 1];
              const room = !g.script && !!last && !last[0] && g.x0 - px1 > 0.15 * z && !/\s$/.test(last[1]) && !/^\s/.test(g.t);
              items.push([g.script, room ? ' ' + g.t : g.t]); px1 = g.x1; i++; continue;
            }
            const mid = (bar.y0 + bar.y1) / 2, num: Array<[number, string]> = [], den: Array<[number, string]> = [];
            // (a radical's sign right before its bar — TeX's big radical of the extension font has no Unicode meaning: "√(λL/π)",
            // not "λL/π"; its radicand under the bar, nothing over it)
            const sign = i > 0 && Math.abs(gs[i - 1].x1 - bar.x0) <= 2.5 && (/^\s*[√∛∜]\s*$/u.test(gs[i - 1].t) || /^[\s\uFFFD\uE000-\uF8FF]+$/u.test(gs[i - 1].t));
            while (i < gs.length && cx(gs[i]) >= bar.x0 - 0.1 * z && cx(gs[i]) <= bar.x1 + 0.1 * z) { (cy(gs[i]) < mid ? num : den).push([0, gs[i].t]); i++; }
            if (sign && !num.length && den.length) { const root = /[∛∜]/u.exec(items[items.length - 1][1])?.[0] || '√'; items[items.length - 1] = [0, `${root}${wrap(texish(den))}`]; continue; }
            items.push([0, num.length && den.length ? ` ${wrap(texish(num))}/${wrap(texish(den))} ` : texish([...num, ...den])]);
            px1 = bar.x1;
          }
          host.alt = texish(items).replace(/\s+/g, ' ').trim();
          host.pic = mine.reduce<Box>((u, r) => union(u, r), hp);
          for (const r of mine) done.add(r);
        }
        for (const r of rs) {
          if (done.has(r)) continue;
          const bOf = (run: Run) => ('pic' in run ? run.pic : run.box);
          const idx: number[] = [];
          let spill = false;
          l.runs.forEach((run, k) => {
            const b = bOf(run);
            if (!b || b.x1 <= r.x0 + 0.3 || b.x0 >= r.x1 - 0.3) return;
            if (b.x0 < r.x0 - 0.6 * z || b.x1 > r.x1 + 0.6 * z) spill = true; else idx.push(k);
          });
          if (spill || !idx.length) continue;
          let a = Math.min(...idx), e = Math.max(...idx);
          const before = l.runs[a - 1], mine = l.runs.slice(a, e + 1);
          // (a rule over words of the text with nothing over it — a table's bottom rule right over its caption, as wide as the
          // caption's first line — is no overline and no fraction's bar: "Table 5. Comparison with a fixed trained learner. …" was
          // drawn as one formula's picture, arXiv 2612.02128, p. 57)
          const overIt = mine.some((q) => { const b = bOf(q); return !!b && (b.y0 + b.y1) / 2 < (r.y0 + r.y1) / 2; });
          if (!overIt && mine.flatMap((q) => ('pic' in q ? [] : q.t.match(/\p{L}{3,}/gu) || [])).filter((w) => !OPNAME.test(w)).length >= 3) continue;
          // the radical's sign — only a radical's: TeX's big radical of the extension font has no Unicode meaning, a small one is
          // "√"; not any picture that ends where the rule begins ("M^{µν∆ω}_j" right before the fraction du_j/dx_0 in a sentence
          // was taken for one, and the picture of the two described "√(^{duj}_{dx0})": the thesis, pp. 246 – 247)
          const radSign = !!before && 'pic' in before && Math.abs(before.pic.x1 - r.x0) <= 2.5
            && (before.glyphs?.length ? before.glyphs.every((g) => /^[\s√∛∜\uFFFD\uE000-\uF8FF]*$/u.test(g.t)) : /^\s*[√∛∜]\s*$/u.test(before.alt || ''));
          // (and a formula's picture set right against the rule — no room between: "M^{µν∆ω}_j" and the fraction du_j/dx_0 after it,
          // the same thesis — is one picture with what the rule makes, its description first)
          const lead = !radSign && !!before && 'pic' in before && !!before.expr && !before.html && r.x0 - before.pic.x1 <= 0.3 * z && r.x0 - before.pic.x1 >= -0.5 * z ? before : undefined;
          if (radSign || lead) a--;
          // (and one right after it that goes on with an operator or a relation, only that sign's room away — "+ F^{µν∆σ}" after the
          // fraction, the same formula)
          const end = Math.max(r.x1, ...mine.map(bOf).filter((b): b is Box => !!b).map((b) => b.x1));
          const n1 = l.runs[e + 1], n2 = n1 && !('pic' in n1) && !n1.t.trim() ? l.runs[e + 2] : n1;
          const tail = !radSign && !!n2 && 'pic' in n2 && !!n2.expr && !n2.html && /^[+\-−=<>≤≥≈∼≃·×±∓]/u.test((n2.alt || '').trim()) && n2.pic.x0 - end <= 0.6 * z && n2.pic.x0 - end >= -0.2 * z ? n2 : undefined;
          if (tail) e = l.runs.indexOf(tail);
          const pieces = l.runs.slice(a, e + 1), bs = pieces.map(bOf).filter((b): b is Box => !!b), pic = unionAll([r, ...bs]);
          const prev = l.runs[a - 1], next = l.runs[e + 1];
          // a word of its own where the PDF leaves room round it ("η = ½", "a factor 3/2 better")
          // its description: a fraction "num/den", a radical "√(…)", else what stands under the rule
          const said = (rs: Run[], marks: boolean) => texish(rs.map((q): [number, string] => ('pic' in q ? [0, q.alt || ''] : [marks && q.sup ? 1 : marks && q.sub ? -1 : 0, q.t])));
          const wrap = (t: string) => ([...t].length > 1 ? `(${t})` : t), mid = (r.y0 + r.y1) / 2;
          const over = mine.filter((q) => { const b = bOf(q); return !!b && (b.y0 + b.y1) / 2 < mid; }), under = mine.filter((q) => { const b = bOf(q); return !!b && (b.y0 + b.y1) / 2 >= mid; });
          const sign = radSign;
          const made = over.length && under.length && !sign ? `${wrap(said(over, false))}/${wrap(said(under, false))}` : sign ? `√${wrap(said(mine, true))}` : said(mine, true);
          const alt = [lead?.alt || '', made, tail?.alt || ''].filter(Boolean).join(' ');
          const sp: Run[] = [{ pic, alt, ...(exprPics || pieces.some((q) => 'pic' in q && q.expr) ? { expr: true } : {}) }];
          if (prev && !('pic' in prev) && prev.box && !/[\s([{‘“'"/]$/.test(prev.t) && pic.x0 - prev.box.x1 > 0.15 * z) sp.unshift({ t: ' ' });
          if (next && !('pic' in next) && next.box && !/^[\s.,;:!?)\]}’”'"%]/.test(next.t) && next.box.x0 - pic.x1 > 0.15 * z) sp.push({ t: ' ' });
          l.runs.splice(a, e - a + 1, ...sp);
        }
        l.text = l.runs.map((r) => ('pic' in r ? '\uFFFC' : r.t)).join('');
      };
      // a word broken at the foot of one part and finished at the head of the next ("re-" and "gion, we …"): whole at the end of
      // the first part, as a line's end joins it (to-do #42: "region" was "re-" in part 1 and "gion" in part 2)
      for (let k = 0; k + 1 < segs.length; k++) {
        // (the part's text ends where its notes begin: under a footnote rule)
        const its = segs[k].items, hrAt = its.findIndex((it) => it.kind === 'hr');
        const a = hrAt > 0 ? its[hrAt - 1] : its[its.length - 1], b = segs[k + 1].items[0];
        if (a?.kind !== 'line' || b?.kind !== 'line') continue;
        const ra = a.l.runs[a.l.runs.length - 1], rb = b.l.runs[0];
        if (!ra || !rb || 'pic' in ra || 'pic' in rb || ra.sup || ra.sub || rb.sup || rb.sub) continue;
        const ma = /(\p{L}{2,})([-\u00AD])$/u.exec(ra.t), mb = /^(\p{Ll}[\p{L}\p{M}]*)([.,;:!?)\]]*)\s*/u.exec(rb.t);
        if (!ma || !mb) continue;
        const kept = ma[2] === '-' && keepsHyphen(ma[1], mb[1], rctx.vocab, rb.t.slice(mb[1].length));
        ra.t = (kept ? ra.t : ra.t.slice(0, -1)) + mb[1] + mb[2];
        rb.t = rb.t.slice(mb[0].length);
        // (and the text its layout is read from, in picture mode)
        if (a.l.stext !== undefined) a.l.stext = (kept ? a.l.stext : a.l.stext.replace(/[-\u00AD]$/, '')) + mb[1] + mb[2];
        if (b.l.stext !== undefined) b.l.stext = b.l.stext.replace(/^(\p{Ll}[\p{L}\p{M}]*)([.,;:!?)\]]*)\s*/u, '');
        if (!rb.t) b.l.runs.shift();
        for (const l of [a.l, b.l]) l.text = l.runs.map((r) => ('pic' in r ? '\uFFFC' : r.t)).join('');
        if (!b.l.runs.length) segs[k + 1].items.shift();
      }
      const parts: string[] = [];
      let partNo = 0;
      // the page's lines in reading order (a formula's band takes in the formulas that follow it)
      const order = segs.flatMap((sg) => sg.items.flatMap((it) => (it.kind === 'line' ? [it.l] : []))), at = new Map(order.map((l, i) => [l, i]));
      for (const s of segs) {
        if (sided) { partNo++; if (o.labels) parts.push(`<h4 class="part">Page ${pageNo}, part ${partNo}</h4>`); }
        const segLines = s.items.flatMap((it) => (it.kind === 'line' ? [it.l] : it.kind === 'eq' ? it.lines : []));
        const chars = segLines.reduce((a, l) => a + l.chars, 0), bad = segLines.reduce((a, l) => a + l.bad, 0);
        if (o.mode === 'columns' || (chars && bad > 0.5 * chars)) {
          // the part as one picture (chosen, or most of its text cannot be read)
          const b = s.items.map(boxOf), whole = { x0: Math.min(...b.map((x) => x.x0)) - 2, y0: Math.min(...b.map((x) => x.y0)) - 2, x1: Math.max(...b.map((x) => x.x1)) + 2, y1: Math.max(...b.map((x) => x.y1)) + 2 };
          parts.push(`<div class="fig">${await crop(whole, 'alt=""')}</div>`); reg('part', whole);
          { const c = citedUnder(whole, 'picture'); if (c) parts.push(c); }
          continue;
        }
        // text as text (formulas in its lines as small pictures); a figure, a table, an equation as a picture
        let run: Line[] = [], notes = false;
        // (a formula of a note's sentence drawn already: its picture stands in the note's text, on a line of its own)
        const drawn = new Set<Line>();
        const emit = async () => {
          if (!run.length) return;
          if (notes) {
            // the lines under a footnote rule are notes (to-do #42h): a note from each line that begins with its label, the
            // lines without one running on (the first, without one, goes on with a note of the page before)
            // (a number at the text's height is a label only where no note's label is raised: "10 seconds." at a line's start
            // of the Federal Register's raised notes is its note's text)
            const groups: Line[][] = [], plain = !run.some((l) => noteLabel(l));
            for (const l of run) { if (!groups.length || noteLabel(l, plain)) groups.push([l]); else groups[groups.length - 1].push(l); }
            for (const g of groups) {
              for (const l of g) { if (drawn.has(l)) continue; ruled(l); await inline(l, order.slice(at.get(l) ?? order.length)); await putMarks(l); }
              parts.push(toHtml(g, body, pagePitch, rctx).replace(/<p( dir="rtl")?>/g, '<p class="fnote"$1>'));
            }
            run = [];
            return;
          }
          for (const l of run) { ruled(l); await inline(l, order.slice(at.get(l) ?? order.length)); await putMarks(l); }
          parts.push(toHtml(run, body, pagePitch, rctx)); run = [];
        };
        for (const it of s.items) {
          if (it.kind === 'line') { run.push(it.l); continue; }
          // a formula set in a note's sentence, taller than its line (a sum with its limits, a fraction in display style): a picture
          // on a line of its own inside the note — the note stays one paragraph, linked whole. Between the note's halves as a
          // block it made two notes, the second without its label, and a reader's pop-up showed "We have used the identity" alone
          // (arXiv 2612.02647, p. 36)
          if (notes && it.kind === 'eq' && it.row && !it.label && run.length) {
            const f = it.f, p = run[run.length - 1], pad = { x: 2, y: 1.5 };
            const box = { x0: f.x0 - pad.x, y0: f.y0 - pad.y, x1: f.x1 + pad.x, y1: f.y1 + pad.y };
            const asText = textLines.filter((l) => !it.lines.includes(l) && touches(l, box, 0.6 * l.size));
            lastTrim = null;
            keepRows = { y0: Math.min(...it.lines.map((l) => l.sy0 ?? l.y0)) - 0.5, y1: Math.max(...it.lines.map((l) => l.sy1 ?? l.y1)) + 0.5 };
            const img = await crop(box, `class="m own" alt="equation" style="width:${((f.x1 - f.x0 + 2 * pad.x) / p.size).toFixed(2)}em;max-width:100%;height:auto"`, asText);
            keepRows = null;
            const tr = lastTrim as { top: number; bottom: number } | null;
            if (tr) { box.y0 += tr.top; box.y1 -= tr.bottom; }
            reg('eq', box);
            // (on the note's row: joined to its words before and after with a space)
            const pic: Line = { ...p, x0: f.x0, x1: f.x1, runs: [{ pic: { x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1 }, html: img }], pruns: undefined, stext: undefined,
              text: '\uFFFC', chars: 0, math: 0, bad: 0, frags: [[f.x0, f.x1]], split: undefined, rad: undefined, keep: undefined };
            drawn.add(pic); run.push(pic);
            continue;
          }
          await emit();
          if (it.kind === 'hr') { parts.push('<hr class="fn"/>'); notes = true; continue; }
          const pad = it.kind === 'fig' ? { x: 3, y: 3 } : { x: 2, y: 1.5 }, f = it.f;
          // an equation or a table is set at the size of the text around it (in em: it grows with the reader's font)
          const em = it.kind === 'fig' ? '' : ` style="width:${((f.x1 - f.x0 + 2 * pad.x) / body).toFixed(2)}em;max-width:100%;height:auto"`;
          const box = { x0: f.x0 - pad.x, y0: f.y0 - pad.y, x1: f.x1 + pad.x, y1: f.y1 + pad.y };
          let img: string;
          if (it.kind === 'fig') {
            // a figure is as wide on the screen as it is in its column; a figure that is one picture of the PDF and nothing
            // else is that picture's own bytes (the strict rule)
            const attrs = `alt="figure" style="width:${Math.min(100, ((f.x1 - f.x0) / colW) * 100).toFixed(1)}%"`;
            const ps = pics.filter((p) => meetArea(p.vis, f) > 0.5 * area(p.vis));
            const one = ps.length === 1 && Math.abs(ps[0].vis.x0 - f.x0) <= 1.5 && Math.abs(ps[0].vis.y0 - f.y0) <= 1.5 && Math.abs(ps[0].vis.x1 - f.x1) <= 1.5 && Math.abs(ps[0].vis.y1 - f.y1) <= 1.5 ? ps[0] : null;
            const b = clampBox(box), sc = Math.min(scale, o.width / Math.max(1, b.x1 - b.x0));
            img = one ? await exact(one, b, sc, attrs) : await region(b, sc, attrs);
          } else {
            // (an equation's picture holds none of the glyphs written as text: the page's lines of text and its own number)
            const asText = it.kind === 'eq' ? [...textLines, ...(it.num ? [it.num] : [])].filter((l) => !it.lines.includes(l) && touches(l, box, 0.6 * l.size)) : undefined;
            lastTrim = null;
            keepRows = it.kind === 'eq' ? { y0: Math.min(...it.lines.map((l) => l.sy0 ?? l.y0)) - 0.5, y1: Math.max(...it.lines.map((l) => l.sy1 ?? l.y1)) + 0.5 } : null;
            const nm = it.kind === 'eq' ? it.num : undefined;
            if (keepRows && nm) keepRows = { y0: Math.min(keepRows.y0, nm.y0), y1: Math.max(keepRows.y1, nm.y1) };
            img = await crop(box, `alt="${it.kind === 'table' ? 'table' : 'equation'}"${em}`, asText);
            keepRows = null;
            const tr = lastTrim as { top: number; bottom: number } | null;
            if (tr) { box.y0 += tr.top; box.y1 -= tr.bottom; }
          }
          parts.push(`<div class="fig${it.kind === 'table' ? ' tbl' : ''}">${img}</div>`); reg(it.kind, box);
          if (it.kind !== 'eq') { const c = citedUnder(box, it.kind === 'table' ? 'table' : 'figure'); if (c) parts.push(c); }
          if (it.kind === 'eq' && it.label) parts.push(`<p class="eqno">${esc(it.label.trim())}</p>`);
        }
        await emit();
      }
      for (const bd of bands) bd.pix.destroy?.();
      bands = [];
      // a picture under the page's running text (a slide's background): first, exactly as it is
      for (const b of [...backdrops].reverse()) { parts.unshift(`<div class="fig full">${await exact(b, b.vis, o.width / pg.W, 'alt="picture" style="width:100%"', true)}</div>`); reg('fig', b.vis); }
      html = parts.join('\n');
      rep = { page: pageNo, columns: columns > 1 ? columns : 0, parts: sided ? partNo : 0, figures: figs.length + backdrops.length, tables: tables.length, equations: eqs.length, how: o.mode === 'columns' ? 'columns' : 'text' };
    }
    dl.destroy?.(); rl.release();
    rep.regions = regs;
    report.push(rep);
    const firstHeading = /<h[23]>([^<]{1,80})<\/h[23]>/.exec(html)?.[1];
    // (and across a page break: the last paragraph of the page before ends "re-", this page begins "gion, …" — its first paragraph of
    // running text, past the figures, tables, captions, equations' numbers and citation lines at its head: "Standing flap-" at the
    // foot of arXiv 2611.23582's p. 12 goes on with "pers with two to four lobes" under p. 13's figure and its caption — it took the
    // figure's legend, "flap-linear", and the legend's "linear" was lost)
    const before = made[made.length - 1];
    if (before && before.pageNo === pageNo - 1) {
      const ma = /(\p{L}{2,})([-\u00AD])<\/p>\s*$/u.exec(before.html), mb = HEAD_OF_TEXT.exec(html);
      if (ma && mb) {
        const keep = ma[2] === '-' && keepsHyphen(ma[1], mb[2], rctx.vocab, html.slice(mb[1].length + mb[2].length));
        before.html = before.html.slice(0, ma.index) + ma[1] + (keep ? '-' : '') + mb[2] + mb[3] + before.html.slice(ma.index + ma[1].length + ma[2].length);
        html = mb[1] + html.slice(mb[0].length);
      }
    }
    const asText = rep.how !== 'image';
    made.push({ file, pageNo, html, top: asText ? headTop.join('\n') : '', bottom: asText ? [...headBottom, ...marginNotes].join('\n') : '', printed: asText && printed && printed !== String(pageNo) ? printed : '' });
    manifest.push(`<item id="pg${pageNo}" href="${file}" media-type="application/xhtml+xml"/>`); spine.push(`<itemref idref="pg${pageNo}"/>`);
    toc.push({ file, label: `Page ${pageNo}${firstHeading ? ` — ${firstHeading}` : ''}`, kids: [] });
    fileOfPage.set(pg.i, file);
    await pause();
  }
  onProgress?.(pages.length, pages.length, 'pages');
  // citations linked to their references; then the pages' files
  // (and one link round each web address the text writes in pieces)
  const final = linkReferences(made, rctx).map((h, k) => linkNotes(h, made[k].pageNo));
  made.forEach(({ file, pageNo, top, bottom, printed }, k) => {
    const marker = `<p class="pgno">Page ${pageNo}${printed ? ` (printed ${esc(printed)})` : ''}</p>`, body = [top, final[k], bottom].filter(Boolean).map(joinLinks).join('\n');
    files[`OEBPS/${file}`] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}"><head><meta charset="utf-8"/><title>Page ${pageNo}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>\n<body><section class="page" id="page${pageNo}" epub:type="chapter">${marker}\n${body}\n</section></body></html>\n`);
  });
  // the PDF's bookmarks are the contents when they point at converted pages (a bookmark of a page left out → the next one)
  const chosen = [...fileOfPage.keys()].sort((a, b) => a - b);
  const fileOf = (p: number) => { const at = chosen.find((c) => c >= p); return at === undefined ? null : fileOfPage.get(at)!; };
  const marks = outlineToc(doc, fileOf), contents = marks.length ? marks : toc;
  const title = esc(o.title || 'Document') || 'Document', author = esc(o.author || ''), id = `urn:uuid:${crypto.randomUUID()}`;
  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const ol = (items: TocItem[]): string => `<ol>${items.map((t) => `<li><a href="${t.file}">${t.label}</a>${t.kids.length ? ol(t.kids) : ''}</li>`).join('')}</ol>`;
  // NCX: every navPoint has its own id; navPoints that lead to the same file share its play order (the NCX rule)
  let ids = 0;
  const plays = new Map<string, number>(), play = (f: string) => { if (!plays.has(f)) plays.set(f, plays.size + 1); return plays.get(f)!; };
  const navPoints = (items: TocItem[]): string => items.map((t) => { const k = ++ids; return `<navPoint id="n${k}" playOrder="${play(t.file)}"><navLabel><text>${t.label}</text></navLabel><content src="${t.file}"/>${navPoints(t.kids)}</navPoint>`; }).join('');
  const pageList = `<nav epub:type="page-list" hidden=""><ol>${report.map((r) => `<li><a href="p${String(r.page).padStart(4, '0')}.xhtml#page${r.page}">${r.page}</a></li>`).join('')}</ol></nav>`;
  files['OEBPS/style.css'] = strToU8(STYLE);
  files['OEBPS/nav.xhtml'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}"><head><meta charset="utf-8"/><title>${title}</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1>${ol(contents)}</nav>${pageList}</body></html>\n`);
  files['OEBPS/toc.ncx'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/></head><docTitle><text>${title}</text></docTitle><navMap>${navPoints(contents)}</navMap></ncx>\n`);
  files['OEBPS/content.opf'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${id}</dc:identifier><dc:title>${title}</dc:title>${author ? `<dc:creator>${author}</dc:creator>` : ''}<dc:language>${lang}</dc:language><meta property="dcterms:modified">${modified}</meta></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>${manifest.join('')}</manifest>
<spine toc="ncx">${spine.join('')}</spine></package>\n`);
  const epub = zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8('<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n'),
    ...files,
  });
  return { epub, report };
}
